/** Perfil Bienestar: seguimientos, recomendaciones agregadas, configuración, ETL y calidad. */
import { z } from 'zod';
import { config, hoy } from '../config.js';
import { etlPool, martPool, oltpPool, query, type Params } from './db.js';
import { httpErr } from './errors.js';
import { baseConds, where, type Filters } from './filters.js';
import { hidden } from './kanon.js';
import { configKpi, defaults } from './kpi.js';
import { fromFact } from './model.js';

const iso = (d: Date | string | null) => (d === null ? null : new Date(d).toISOString().slice(0, 10));
export const ESTADOS = ['ABIERTO', 'EN_CONTACTO', 'DERIVADO', 'CERRADO'] as const;
/** Flujo ABIERTO → EN_CONTACTO → DERIVADO → CERRADO: solo se avanza (se puede cerrar desde cualquier paso). */
export const canMove = (from: string, to: string) => ESTADOS.indexOf(to as never) >= ESTADOS.indexOf(from as never) && !(from === 'CERRADO' && to !== 'CERRADO');

/** Solo estudiantes cuyo consentimiento más reciente acepta el seguimiento. */
const CONSENTED = `(SELECT TOP 1 c.acepta_seguimiento FROM CONSENTIMIENTO c WHERE c.cod_estudiante = s.cod_estudiante
   ORDER BY c.fecha_aceptacion DESC, c.id_consentimiento DESC) = 1`;

export const followFilterSchema = z.object({
  estado: z.enum(ESTADOS).optional(), escuela: z.string().max(100).optional(), facultad: z.string().max(100).optional(),
});

export async function followUps(f: z.infer<typeof followFilterSchema>) {
  const p: Params = {};
  const conds = [CONSENTED];
  if (f.estado) { conds.push('s.estado = @estado'); p.estado = f.estado; }
  if (f.escuela) { conds.push('es.nombre = @escuela'); p.escuela = f.escuela; }
  if (f.facultad) { conds.push('fa.nombre = @facultad'); p.facultad = f.facultad; }
  const [rows, responsables] = await Promise.all([
    query<any>(oltpPool, `WITH ultima AS (
  SELECT v.cod_estudiante, v.PuntajeSWLS, v.DominiosSuficientes, medicion = o.numero,
         rn = ROW_NUMBER() OVER (PARTITION BY v.cod_estudiante ORDER BY o.fecha_inicio DESC)
  FROM Mart_Bienestar.dbo.v_hechoBienestar v
  JOIN ENCUESTA_BIENESTAR e ON e.id_encuesta = v.id_encuesta
  JOIN OLA_MEDICION o ON o.id_ola = e.id_ola)
SELECT s.id_seguimiento, s.cod_estudiante, escuela = es.nombre, s.estado, s.fecha_apertura, s.fecha_cierre, s.observacion,
       s.id_responsable, responsable = u.correo, motivo = r.codigo, medicionOrigen = om.numero,
       ultimaMedicion = x.medicion, ultimoSWLS = x.PuntajeSWLS, ultimosDominios = x.DominiosSuficientes
FROM SEGUIMIENTO s
JOIN REGLA_BIENESTAR r ON r.id_regla = s.id_regla
JOIN ENCUESTA_BIENESTAR en ON en.id_encuesta = s.id_encuesta
JOIN OLA_MEDICION om ON om.id_ola = en.id_ola
JOIN ESTUDIANTE et ON et.cod_estudiante = s.cod_estudiante
JOIN ESCUELA es ON es.id_escuela = et.id_escuela
JOIN FACULTAD fa ON fa.id_facultad = es.id_facultad
LEFT JOIN USUARIO u ON u.id_usuario = s.id_responsable
LEFT JOIN ultima x ON x.cod_estudiante = s.cod_estudiante AND x.rn = 1
${where(conds)}
ORDER BY IIF(s.estado = 'CERRADO', 1, 0), s.fecha_apertura DESC, s.id_seguimiento DESC`, p),
    query<any>(oltpPool, "SELECT id_usuario, correo FROM USUARIO WHERE rol = 'BIENESTAR' AND activo = 1 ORDER BY correo"),
  ]);
  return { seguimientos: rows.map((r) => ({ ...r, fecha_apertura: iso(r.fecha_apertura), fecha_cierre: iso(r.fecha_cierre) })), responsables };
}

export const followPatchSchema = z.object({
  estado: z.enum(ESTADOS),
  observacion: z.string().max(500).nullish(),
  id_responsable: z.number().int().positive().nullish(),
  fecha_cierre: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(),
});

export async function updateFollowUp(id: number, b: z.infer<typeof followPatchSchema>) {
  const [cur] = await query<any>(oltpPool, `SELECT s.estado, s.fecha_apertura, s.fecha_cierre, s.observacion, s.id_responsable FROM SEGUIMIENTO s WHERE s.id_seguimiento = @id AND ${CONSENTED}`, { id });
  if (!cur) throw httpErr(404, 'Seguimiento inexistente o sin consentimiento vigente');
  if (!canMove(cur.estado, b.estado)) throw httpErr(422, `No se puede pasar de ${cur.estado} a ${b.estado}`);
  const closed = b.estado === 'CERRADO';
  const cierre = closed ? b.fecha_cierre ?? iso(cur.fecha_cierre) ?? hoy() : null;
  if (cierre && (cierre < iso(cur.fecha_apertura)! || cierre > hoy())) throw httpErr(422, 'La fecha de cierre debe estar entre la apertura y hoy');
  const resp = b.id_responsable === undefined ? cur.id_responsable : b.id_responsable;
  if (resp) {
    const [u] = await query(oltpPool, "SELECT 1 AS x FROM USUARIO WHERE id_usuario = @u AND rol = 'BIENESTAR' AND activo = 1", { u: resp });
    if (!u) throw httpErr(422, 'El responsable debe ser un usuario de Bienestar');
  }
  await query(oltpPool, 'UPDATE SEGUIMIENTO SET estado = @e, fecha_cierre = @f, observacion = @o, id_responsable = @r WHERE id_seguimiento = @id',
    { id, e: b.estado, f: cierre, o: b.observacion === undefined ? cur.observacion : b.observacion, r: resp });
  return { id_seguimiento: id, estado: b.estado, fecha_cierre: cierre };
}

export async function generateFollowUps() {
  const [r] = await query<any>(oltpPool, 'EXEC usp_GenerarSeguimiento @hoy = @h', { h: hoy() });
  return { generados: (r?.generados ?? 0) as number };
}

/** Recomendaciones emitidas (agregado, nunca por estudiante) e índice de aplicación declarado. */
export async function recommendationSummary(filters: Filters) {
  const f = await defaults(filters);
  const p: Params = {};
  const conds = baseConds(f, p);
  if (f.ola) { conds.push('c.MedicionAcompanamiento = @ola'); p.ola = f.ola; }
  const rows = await query<any>(martPool, `SELECT categoria = dr.Categoria, origen = dr.Origen, estado = dr.Estado,
  total = SUM(h.NroRecomendaciones), aplicadas = SUM(h.NroRecomendacionesAplicadas), n = COUNT(DISTINCT h.KeyEstudiante),
  g = GROUPING_ID(dr.Categoria, dr.Origen, dr.Estado)
FROM ${fromFact('recomendacion')}
${where(conds)}
GROUP BY GROUPING SETS ((dr.Categoria), (dr.Origen), (dr.Estado), ())`, p);
  const pick = (g: number, key: string) => rows.filter((r) => r.g === g).map((r) => (hidden(r.n, config.k) ? { nombre: r[key], total: null, sup: true } : { nombre: r[key], total: r.total }));
  const all = rows.find((r) => r.g === 7);
  return {
    periodo: f.periodo, total: all?.total ?? 0,
    indiceAplicacion: all && !hidden(all.n, config.k) && all.total ? Math.round((all.aplicadas / all.total) * 100) / 100 : null,
    porCategoria: pick(3, 'categoria'), porOrigen: pick(5, 'origen'), porEstado: pick(6, 'estado'),
  };
}

/* ---------------- Configuración de reglas y umbrales ---------------- */
const RANGOS: Record<string, [number, number, boolean]> = {
  SUF_SWLS: [5, 35, false], SUF_AFECTO: [-24, 24, false], SUF_FLOR: [8, 56, false], MIN_DOMINIOS: [1, 3, true],
  ALR_SWLS_BAJO: [5, 35, false], ALR_DOMINIOS: [0, 2, true], ALR_CAIDA: [1, 30, false],
  CAMBIO_RELEVANTE: [1, 30, false], REC_HORAS: [1, 40, false], REC_VALORACION: [1, 5, false], REC_DIAS: [1, 7, false],
};
export const rulesSchema = z.object({ reglas: z.array(z.object({ codigo: z.string().max(20), valor: z.number() })).min(1) });
export const kpiConfigSchema = z.object({ kpi: z.array(z.object({ kpi: z.string().max(10), umbral_bueno: z.number().min(-1000).max(1000), umbral_regular: z.number().min(-1000).max(1000) })).min(1) });

export const getRules = () => query(oltpPool, 'SELECT codigo, tipo, descripcion, valor FROM REGLA_BIENESTAR ORDER BY id_regla');

export async function putRules(b: z.infer<typeof rulesSchema>) {
  for (const r of b.reglas) {
    const range = RANGOS[r.codigo];
    if (!range) throw httpErr(422, `Regla desconocida: ${r.codigo}`);
    const [min, max, int] = range;
    if (r.valor < min || r.valor > max || (int && !Number.isInteger(r.valor))) throw httpErr(422, `${r.codigo} debe estar entre ${min} y ${max}${int ? ' (entero)' : ''}`);
  }
  for (const r of b.reglas) await query(oltpPool, 'UPDATE REGLA_BIENESTAR SET valor = @v WHERE codigo = @c', { v: r.valor, c: r.codigo });
  return getRules();
}

export async function putKpiConfig(b: z.infer<typeof kpiConfigSchema>) {
  const cfg = await configKpi();
  for (const k of b.kpi) {
    const cur = cfg[k.kpi];
    if (!cur) throw httpErr(422, `KPI desconocido: ${k.kpi}`);
    const ok = cur.sentido === 'MAYOR' ? k.umbral_bueno >= k.umbral_regular : k.umbral_bueno <= k.umbral_regular;
    if (!ok) throw httpErr(422, `${k.kpi}: el umbral "bueno" debe ser ${cur.sentido === 'MAYOR' ? 'mayor' : 'menor'} o igual que el "regular"`);
  }
  for (const k of b.kpi) await query(martPool, 'UPDATE CONFIG_KPI SET umbral_bueno = @b, umbral_regular = @r WHERE kpi = @k', { b: k.umbral_bueno, r: k.umbral_regular, k: k.kpi });
  return Object.values(await configKpi());
}

/* ---------------- ETL y calidad ---------------- */
export const etlRuns = (limit = 40) => query(martPool,
  `SELECT TOP (@l) id_run, paso, inicio, fin, ms = DATEDIFF(MILLISECOND, inicio, fin), leidas, insertadas, rechazadas, estado, mensaje
   FROM AUDITORIA_ETL ORDER BY id_run DESC`, { l: Math.min(Math.max(Math.trunc(limit) || 40, 1), 200) });

let running = false;
export async function runEtl() {
  if (running) throw httpErr(409, 'Ya hay una ejecución del ETL en curso');
  running = true;
  const t0 = Date.now();
  try {
    await query(etlPool, 'EXEC usp_ETL_Completo');
    return { ok: true, ms: Date.now() - t0, pasos: (await etlRuns(2)).reverse() };
  } finally { running = false; }
}

export async function dataQuality() {
  const one = async (id: string, nombre: string, detalle: string, total: string, bad: string) => {
    const [r] = await query<any>(oltpPool, `SELECT total = (${total}), fallas = (${bad})`);
    return { id, nombre, detalle, total: r.total as number, fallas: r.fallas as number, ok: r.fallas === 0 };
  };
  const enc = 'SELECT COUNT(*) FROM ENCUESTA_BIENESTAR';
  return Promise.all([
    one('DQ-01', 'Encuestas con 25 respuestas', 'Las encuestas incompletas se excluyen del ETL', enc,
      'SELECT COUNT(*) FROM ENCUESTA_BIENESTAR e WHERE (SELECT COUNT(*) FROM RESPUESTA r WHERE r.id_encuesta = e.id_encuesta) <> 25'),
    one('DQ-02', 'Respuestas dentro de la escala', 'SWLS y Florecimiento 1–7; SPANE 1–5', 'SELECT COUNT(*) FROM RESPUESTA',
      'SELECT COUNT(*) FROM RESPUESTA r JOIN ITEM i ON i.id_item = r.id_item JOIN INSTRUMENTO s ON s.id_instrumento = i.id_instrumento WHERE r.valor NOT BETWEEN s.escala_min AND s.escala_max'),
    one('DQ-03', 'Valoración de interacciones entre 1 y 5', 'REGISTRO_INTERACCION.valoracion', 'SELECT COUNT(*) FROM REGISTRO_INTERACCION',
      'SELECT COUNT(*) FROM REGISTRO_INTERACCION WHERE valoracion NOT BETWEEN 1 AND 5'),
    one('DQ-04', 'Duraciones válidas', 'Interacciones 0–24 h por día; actividades 1–600 min',
      'SELECT (SELECT COUNT(*) FROM REGISTRO_INTERACCION) + (SELECT COUNT(*) FROM REGISTRO_ACTIVIDAD)',
      'SELECT (SELECT COUNT(*) FROM (SELECT cod_estudiante, fecha FROM REGISTRO_INTERACCION GROUP BY cod_estudiante, fecha HAVING SUM(duracion_horas) > 24) x) + (SELECT COUNT(*) FROM REGISTRO_ACTIVIDAD WHERE duracion_min NOT BETWEEN 1 AND 600)'),
    one('DQ-05', 'Semanas terminadas sin cerrar', 'Estudiante-semana con registros y sin cierre (no entran en los promedios semanales)',
      "SELECT COUNT(*) FROM (SELECT DISTINCT cod_estudiante, s = DATEDIFF(DAY, '19000101', fecha) / 7 FROM REGISTRO_INTERACCION) t",
      `SELECT COUNT(*) FROM (SELECT DISTINCT cod_estudiante, s = DATEDIFF(DAY, '19000101', fecha) / 7 FROM REGISTRO_INTERACCION WHERE DATEADD(DAY, 6 - DATEDIFF(DAY, '19000101', fecha) % 7, fecha) < '${hoy().replace(/[^0-9-]/g, '')}') t
       WHERE NOT EXISTS (SELECT 1 FROM REGISTRO_SEMANAL w WHERE w.cod_estudiante = t.cod_estudiante AND DATEDIFF(DAY, '19000101', w.semana_inicio) / 7 = t.s)`),
    one('DQ-06', 'Encuestas fechadas dentro de su ola', 'fecha_aplicacion entre el inicio y el fin de la ola', enc,
      'SELECT COUNT(*) FROM ENCUESTA_BIENESTAR e JOIN OLA_MEDICION o ON o.id_ola = e.id_ola WHERE e.fecha_aplicacion NOT BETWEEN o.fecha_inicio AND o.fecha_fin'),
    one('DQ-07', 'Hechos al día con el OLTP', 'Filas del OLTP que aún no están en el mart (ejecuta el ETL)', enc,
      `SELECT (SELECT COUNT(*) FROM Mart_Bienestar.dbo.v_hechoBienestar v WHERE NOT EXISTS (SELECT 1 FROM Mart_Bienestar.dbo.Hecho_Bienestar h WHERE h.id_encuesta = v.id_encuesta))
        + (SELECT COUNT(*) FROM REGISTRO_SEMANAL w WHERE NOT EXISTS (SELECT 1 FROM Mart_Bienestar.dbo.Hecho_HabitoSemanal h WHERE h.id_registro_semanal = w.id_registro_semanal))
        + (SELECT COUNT(*) FROM SEGUIMIENTO s WHERE NOT EXISTS (SELECT 1 FROM Mart_Bienestar.dbo.Hecho_Seguimiento h WHERE h.id_seguimiento = s.id_seguimiento))`),
    one('DQ-08', 'Seguimientos abiertos sin consentimiento', 'Estudiantes que retiraron la autorización con seguimientos no cerrados (se ocultan)', 'SELECT COUNT(*) FROM SEGUIMIENTO',
      `SELECT COUNT(*) FROM SEGUIMIENTO s WHERE s.estado <> 'CERRADO' AND NOT ${CONSENTED}`),
  ]);
}
