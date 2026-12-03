/** Perfil Estudiante. El código del estudiante llega SIEMPRE desde la sesión; ningún endpoint lo acepta como parámetro. */
import sql from 'mssql';
import { z } from 'zod';
import { recommend } from '../ai/index.js';
import { interpretStudent } from '../ai/interpret.js';
import { triggered } from '../ai/rules.js';
import type { AiInput, Lang, Recomendacion } from '../ai/types.js';
import { hoy } from '../config.js';
import { martPool, oltpPool, query } from './db.js';
import { httpErr } from './errors.js';
import { configKpi, type KpiId } from './kpi.js';
import type { Estado } from './semaforo.js';
import { estado, round2 } from './semaforo.js';

export const CONSENT_VERSION = '1.0';
/** Anexo F del informe. */
export const CONSENT_TEXT: Record<Lang, string[]> = {
  es: [
    'Participo de forma voluntaria en el seguimiento del bienestar universitario. Entiendo que responderé encuestas sobre mi satisfacción con la vida, mis emociones y mi florecimiento, y que registraré mis interacciones, mis actividades y el cierre de cada semana.',
    'Entiendo que mis datos se identifican con un código y no con mi nombre, que solo yo veo mis resultados individuales y que el equipo de bienestar ve resultados agregados de todos los estudiantes.',
    'Autorizo, si lo acepto de forma expresa, que el equipo de bienestar me contacte cuando mis resultados indiquen que podría necesitar apoyo. Puedo retirar esta autorización en cualquier momento desde mi perfil.',
    'Entiendo que las recomendaciones que recibo, algunas redactadas con inteligencia artificial, son sugerencias prácticas, no un diagnóstico ni una atención profesional, y que a la herramienta de inteligencia artificial solo se envía el estado de mis indicadores, sin mi identidad.',
  ],
  en: [
    'I take part voluntarily in the university wellbeing follow-up. I understand I will answer surveys about my life satisfaction, emotions and flourishing, and log my interactions, activities and weekly closing.',
    'I understand my data is identified by a code and not my name, that only I see my individual results, and that the wellbeing team sees aggregated results of all students.',
    'I authorise, only if I expressly accept it, the wellbeing team to contact me when my results suggest I may need support. I can withdraw this authorisation at any time from my profile.',
    'I understand the recommendations I receive, some written with artificial intelligence, are practical suggestions, not a diagnosis or professional care, and that only the status of my indicators is sent to the AI tool, without my identity.',
  ],
};

const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d), 'fecha inválida');
export const consentSchema = z.object({ acepta_seguimiento: z.boolean() });
export const surveySchema = z.object({
  respuestas: z.array(z.object({ id_item: z.number().int().positive(), valor: z.number().int().min(1).max(7) })).length(25, 'La encuesta requiere las 25 respuestas'),
});
export const interactionSchema = z.object({
  id_vinculo: z.number().int().positive(), id_modalidad: z.number().int().positive(), fecha,
  duracion_horas: z.number().gt(0).lte(24), valoracion: z.number().int().min(1).max(5),
});
export const activitySchema = z.object({ id_actividad: z.number().int().positive(), fecha, duracion_min: z.number().int().gt(0).lte(600) });
export const weekSchema = z.object({ semana_inicio: fecha });
export const recStateSchema = z.object({ id_recomendacion: z.number().int().positive(), estado: z.enum(['VISTA', 'APLICADA', 'DESCARTADA']) });

const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
export const monday = (d: string) => addDays(d, -((new Date(d).getUTCDay() + 6) % 7));
const iso = (d: Date | string | null) => (d === null ? null : new Date(d).toISOString().slice(0, 10));
const sqlConflict = (e: any, message: string): never => {
  if (e?.number === 2627 || e?.number === 2601) throw httpErr(409, message);
  if (e?.number === 547) throw httpErr(422, 'Valor fuera de rango o catálogo inexistente');
  throw e;
};

export async function consent(cod: number) {
  const [r] = await query<any>(oltpPool,
    'SELECT TOP 1 version, acepta_seguimiento, fecha_aceptacion FROM CONSENTIMIENTO WHERE cod_estudiante = @c ORDER BY fecha_aceptacion DESC, id_consentimiento DESC', { c: cod });
  return r ? { version: r.version as string, acepta_seguimiento: Boolean(r.acepta_seguimiento), fecha: iso(r.fecha_aceptacion) } : null;
}
export const consentInfo = async (cod: number, lang: Lang) => ({ version: CONSENT_VERSION, texto: CONSENT_TEXT[lang], registro: await consent(cod) });

/** Aceptar el texto habilita la participación; acepta_seguimiento autoriza (o retira) el contacto. Cada cambio es un registro nuevo. */
export async function saveConsent(cod: number, b: z.infer<typeof consentSchema>) {
  await query(oltpPool, 'INSERT INTO CONSENTIMIENTO (cod_estudiante, version, acepta_seguimiento) VALUES (@c, @v, @a)',
    { c: cod, v: CONSENT_VERSION, a: b.acepta_seguimiento ? 1 : 0 });
  return consent(cod);
}
async function requireConsent(cod: number) {
  if (!(await consent(cod))) throw httpErr(403, 'Primero debes leer y aceptar el consentimiento informado');
}

async function currentWave() {
  const [o] = await query<any>(oltpPool,
    `SELECT TOP 1 o.id_ola, o.numero, o.fecha_inicio, o.fecha_fin, periodo = p.codigo
     FROM OLA_MEDICION o JOIN PERIODO_ACADEMICO p ON p.id_periodo = o.id_periodo
     WHERE @h BETWEEN o.fecha_inicio AND o.fecha_fin`, { h: hoy() });
  return o ? { id_ola: o.id_ola as number, numero: o.numero as number, periodo: o.periodo as string, inicio: iso(o.fecha_inicio)!, fin: iso(o.fecha_fin)! } : null;
}

export async function surveyForm(cod: number) {
  const [items, wave] = await Promise.all([
    query<any>(oltpPool, `SELECT i.id_item, i.numero, i.enunciado, i.subescala, s.codigo, instrumento = s.nombre, s.escala_min, s.escala_max
      FROM ITEM i JOIN INSTRUMENTO s ON s.id_instrumento = i.id_instrumento ORDER BY s.id_instrumento, i.numero`),
    currentWave(),
  ]);
  const done = wave ? (await query(oltpPool, 'SELECT 1 AS x FROM ENCUESTA_BIENESTAR WHERE cod_estudiante = @c AND id_ola = @o', { c: cod, o: wave.id_ola })).length > 0 : false;
  const next = wave ? null : (await query<any>(oltpPool, 'SELECT TOP 1 numero, fecha_inicio FROM OLA_MEDICION WHERE fecha_inicio > @h ORDER BY fecha_inicio', { h: hoy() }))[0];
  return { hoy: hoy(), ola: wave, respondida: done, proxima: next ? { numero: next.numero, inicio: iso(next.fecha_inicio) } : null, items };
}

export async function submitSurvey(cod: number, b: z.infer<typeof surveySchema>, lang: Lang) {
  await requireConsent(cod);
  const wave = await currentWave();
  if (!wave) throw httpErr(422, 'Hoy no hay una ola de medición abierta');
  const items = await query<any>(oltpPool, 'SELECT i.id_item, s.escala_min, s.escala_max FROM ITEM i JOIN INSTRUMENTO s ON s.id_instrumento = i.id_instrumento');
  const answers = new Map(b.respuestas.map((r) => [r.id_item, r.valor]));
  if (answers.size !== items.length || items.some((i) => !answers.has(i.id_item))) throw httpErr(422, 'Debes responder los 25 ítems, una sola vez cada uno');
  if (items.some((i) => answers.get(i.id_item)! < i.escala_min || answers.get(i.id_item)! > i.escala_max)) throw httpErr(422, 'Hay un valor fuera de la escala de su instrumento');

  const tx = new sql.Transaction(await oltpPool());
  await tx.begin();
  try {
    const r = await new sql.Request(tx).input('c', cod).input('o', wave.id_ola).input('f', hoy())
      .query('INSERT INTO ENCUESTA_BIENESTAR (cod_estudiante, id_ola, fecha_aplicacion) VALUES (@c, @o, @f); SELECT id = CAST(SCOPE_IDENTITY() AS INT)');
    const id = r.recordset[0].id as number;
    const req = new sql.Request(tx).input('e', id);
    const values = [...answers].map(([item, v], n) => { req.input(`i${n}`, item).input(`v${n}`, v); return `(@e, @i${n}, @v${n})`; });
    await req.query(`INSERT INTO RESPUESTA (id_encuesta, id_item, valor) VALUES ${values.join(', ')}`);
    await tx.commit();
  } catch (e) {
    await tx.rollback().catch(() => undefined);
    return sqlConflict(e, 'Ya respondiste la encuesta de esta medición');
  }
  // alertas (solo si hay consentimiento de seguimiento) y recomendaciones por regla
  await query(oltpPool, 'EXEC usp_GenerarSeguimiento @hoy = @h', { h: hoy() });
  const nuevas = await generateRules(cod, lang);
  return { ola: wave.numero, recomendacionesNuevas: nuevas };
}

/** Reglas comunes de un registro semanal: dentro del periodo, no futuro y en una semana sin cerrar. */
async function assertOpenDate(cod: number, f: string) {
  if (f > hoy()) throw httpErr(422, 'La fecha no puede ser futura');
  const [p] = await query(oltpPool, 'SELECT 1 AS x FROM PERIODO_ACADEMICO WHERE @f BETWEEN fecha_inicio AND fecha_fin', { f });
  if (!p) throw httpErr(422, 'La fecha está fuera del periodo académico');
  const [c] = await query(oltpPool, 'SELECT 1 AS x FROM REGISTRO_SEMANAL WHERE cod_estudiante = @c AND semana_inicio = @s', { c: cod, s: monday(f) });
  if (c) throw httpErr(409, 'Esa semana ya está cerrada');
}

export async function logInteraction(cod: number, b: z.infer<typeof interactionSchema>) {
  await requireConsent(cod);
  await assertOpenDate(cod, b.fecha);
  const [t] = await query<any>(oltpPool, 'SELECT id_tipo_inter FROM TIPO_INTERACCION WHERE id_vinculo = @v AND id_modalidad = @m', { v: b.id_vinculo, m: b.id_modalidad });
  if (!t) throw httpErr(422, 'Combinación de vínculo y modalidad inexistente');
  const [sum] = await query<any>(oltpPool, 'SELECT h = ISNULL(SUM(duracion_horas), 0) FROM REGISTRO_INTERACCION WHERE cod_estudiante = @c AND fecha = @f', { c: cod, f: b.fecha });
  if (sum.h + b.duracion_horas > 24) throw httpErr(422, 'Las interacciones de un día no pueden sumar más de 24 horas');
  await query(oltpPool, 'INSERT INTO REGISTRO_INTERACCION (cod_estudiante, id_tipo_inter, fecha, duracion_horas, valoracion) VALUES (@c, @t, @f, @d, @v)',
    { c: cod, t: t.id_tipo_inter, f: b.fecha, d: b.duracion_horas, v: b.valoracion });
  return { semana: monday(b.fecha), significativa: b.valoracion >= 4 };
}

export async function logActivity(cod: number, b: z.infer<typeof activitySchema>) {
  await requireConsent(cod);
  await assertOpenDate(cod, b.fecha);
  try {
    await query(oltpPool, 'INSERT INTO REGISTRO_ACTIVIDAD (cod_estudiante, id_actividad, fecha, duracion_min) VALUES (@c, @a, @f, @d)',
      { c: cod, a: b.id_actividad, f: b.fecha, d: b.duracion_min });
  } catch (e) { return sqlConflict(e, 'Registro duplicado'); }
  return { semana: monday(b.fecha), minutos: b.duracion_min };
}

/** Semanas del periodo hasta hoy, con su estado de cierre y lo registrado. */
export async function weeks(cod: number) {
  const h = hoy();
  const [p] = await query<any>(oltpPool, 'SELECT TOP 1 fecha_inicio, fecha_fin FROM PERIODO_ACADEMICO WHERE fecha_inicio <= @h ORDER BY fecha_inicio DESC', { h });
  if (!p) return { hoy: h, inicio: h, semanas: [] };
  const inicio = iso(p.fecha_inicio)!;
  const [closed, logs] = await Promise.all([
    query<any>(oltpPool, 'SELECT semana_inicio FROM REGISTRO_SEMANAL WHERE cod_estudiante = @c', { c: cod }),
    query<any>(oltpPool, `SELECT fecha, tipo = 'i', cantidad = duracion_horas FROM REGISTRO_INTERACCION WHERE cod_estudiante = @c AND fecha >= @i
      UNION ALL SELECT fecha, 'a', duracion_min FROM REGISTRO_ACTIVIDAD WHERE cod_estudiante = @c AND fecha >= @i`, { c: cod, i: inicio }),
  ]);
  const set = new Set(closed.map((x) => iso(x.semana_inicio)));
  const out = [];
  for (let s = monday(inicio); s <= h && s <= iso(p.fecha_fin)!; s = addDays(s, 7)) {
    const mine = logs.filter((l) => monday(iso(l.fecha)!) === s);
    out.push({
      semana: s, fin: addDays(s, 6), cerrada: set.has(s), puedeCerrar: !set.has(s) && h >= addDays(s, 6),
      interacciones: mine.filter((l) => l.tipo === 'i').length, actividades: mine.filter((l) => l.tipo === 'a').length,
    });
  }
  return { hoy: h, inicio, semanas: out.reverse() };
}

export async function closeWeek(cod: number, b: z.infer<typeof weekSchema>, lang: Lang) {
  await requireConsent(cod);
  const s = b.semana_inicio;
  if (monday(s) !== s) throw httpErr(422, 'La semana debe empezar en lunes');
  const [p] = await query(oltpPool, 'SELECT 1 AS x FROM PERIODO_ACADEMICO WHERE @f BETWEEN fecha_inicio AND fecha_fin', { f: s });
  if (!p) throw httpErr(422, 'La semana está fuera del periodo académico');
  if (hoy() < addDays(s, 6)) throw httpErr(422, 'La semana se cierra cuando termina (desde su domingo)');
  try {
    await query(oltpPool, 'INSERT INTO REGISTRO_SEMANAL (cod_estudiante, semana_inicio) VALUES (@c, @s)', { c: cod, s });
  } catch (e) { return sqlConflict(e, 'Esa semana ya está cerrada'); }
  return { semana: s, recomendacionesNuevas: await generateRules(cod, lang) };
}

export async function myResults(cod: number) {
  const m = { c: cod };
  const [cfg, rulesRows, surveys, habits, inter, mins, follow, cons] = await Promise.all([
    configKpi(),
    query<{ codigo: string; valor: number }>(oltpPool, 'SELECT codigo, valor FROM REGLA_BIENESTAR'),
    query<any>(martPool, `SELECT ola = o.numero, v.fecha_aplicacion, v.PuntajeSWLS, v.AfectoPositivo, v.AfectoNegativo, v.BalanceAfectivo,
        v.PuntajeFlorecimiento, v.DominiosSuficientes, v.BienestarSuficiente, v.AlertaBienestar, v.VariacionPuntajeSWLS
      FROM v_hechoBienestar v
      JOIN BienestarOLTP.dbo.ENCUESTA_BIENESTAR e ON e.id_encuesta = v.id_encuesta
      JOIN BienestarOLTP.dbo.OLA_MEDICION o ON o.id_ola = e.id_ola
      WHERE v.cod_estudiante = @c ORDER BY o.fecha_inicio`, m),
    query<any>(martPool, 'SELECT semana = semana_inicio, HorasSemana, DiasActividadFisica FROM v_hechoHabitoSemanal WHERE cod_estudiante = @c ORDER BY semana_inicio', m),
    query<any>(oltpPool, `SELECT semana = DATEADD(DAY, -(DATEDIFF(DAY, '19000101', fecha) % 7), fecha), ValoracionInteraccion = SUM(valoracion), NroInteracciones = COUNT(*),
        HorasSignificativas = SUM(IIF(valoracion >= 4, duracion_horas, 0))
      FROM REGISTRO_INTERACCION WHERE cod_estudiante = @c GROUP BY DATEADD(DAY, -(DATEDIFF(DAY, '19000101', fecha) % 7), fecha)`, m),
    query<any>(oltpPool, `SELECT semana = DATEADD(DAY, -(DATEDIFF(DAY, '19000101', fecha) % 7), fecha), MinutosActividad = SUM(duracion_min)
      FROM REGISTRO_ACTIVIDAD WHERE cod_estudiante = @c GROUP BY DATEADD(DAY, -(DATEDIFF(DAY, '19000101', fecha) % 7), fecha)`, m),
    query<any>(oltpPool, `SELECT s.id_seguimiento, s.estado, s.fecha_apertura, s.fecha_cierre, motivo = r.codigo
      FROM SEGUIMIENTO s JOIN REGLA_BIENESTAR r ON r.id_regla = s.id_regla WHERE s.cod_estudiante = @c ORDER BY s.fecha_apertura DESC, s.id_seguimiento DESC`, m),
    consent(cod),
  ]);
  const byI = new Map(inter.map((x) => [iso(x.semana), x]));
  const byA = new Map(mins.map((x) => [iso(x.semana), x]));
  const semanas = habits.map((h) => {
    const k = iso(h.semana)!;
    return { semana: k, HorasSemana: h.HorasSemana as number, DiasActividadFisica: h.DiasActividadFisica as number,
      ValoracionInteraccion: (byI.get(k)?.ValoracionInteraccion ?? 0) as number, NroInteracciones: (byI.get(k)?.NroInteracciones ?? 0) as number,
      HorasSignificativas: (byI.get(k)?.HorasSignificativas ?? 0) as number, MinutosActividad: (byA.get(k)?.MinutosActividad ?? 0) as number };
  });
  const encuestas = surveys.map((s) => ({ ...s, fecha_aplicacion: iso(s.fecha_aplicacion) }));
  const last = encuestas.at(-1) ?? null, prev = encuestas.at(-2) ?? null;
  // Hábitos: promedio de las últimas 4 semanas cerradas
  const recent = semanas.slice(-4);
  const sum = (f: (s: (typeof semanas)[number]) => number) => recent.reduce((a, s) => a + f(s), 0);
  const per = (f: (s: (typeof semanas)[number]) => number) => (recent.length ? round2(sum(f) / recent.length) : null);
  const nInt = sum((s) => s.NroInteracciones);
  const rule = Object.fromEntries(rulesRows.map((r) => [r.codigo, r.valor])) as Record<string, number>;
  const ind = (codigo: KpiId, valor: number | null, variacion: number | null = null) =>
    ({ codigo: codigo as string, nombre: cfg[codigo]!.nombre, valor, estado: estado(valor, cfg[codigo]), variacion });
  const diff = (k: string) => (last && prev ? round2(last[k] - prev[k]) : null);
  const indicadores = [
    ind('KPI-01', last?.PuntajeSWLS ?? null, last?.VariacionPuntajeSWLS ?? null),
    ind('KPI-02', last?.BalanceAfectivo ?? null, diff('BalanceAfectivo')),
    ind('KPI-03', last?.PuntajeFlorecimiento ?? null, diff('PuntajeFlorecimiento')),
    ind('KPI-06', per((s) => s.HorasSemana)),
    ind('KPI-09', nInt ? round2(sum((s) => s.ValoracionInteraccion) / nInt) : null),   // calidad de las interacciones (valoración media 1 a 5)
    ind('KPI-07', per((s) => s.DiasActividadFisica)),
  ];
  // Qué había detrás de cada medición: promedio de hábitos de las 4 semanas que la preceden (descriptivo, no causal)
  const picos = encuestas.map((e) => {
    const w = semanas.filter((s) => s.semana <= e.fecha_aplicacion && s.semana > addDays(e.fecha_aplicacion, -28));
    const m = (f: (s: (typeof semanas)[number]) => number) => (w.length ? round2(w.reduce((a, s) => a + f(s), 0) / w.length) : null);
    const n = w.reduce((a, s) => a + s.NroInteracciones, 0);
    return { ola: e.ola as number, swls: e.PuntajeSWLS as number, semanas: w.length, horas: m((s) => s.HorasSemana), dias: m((s) => s.DiasActividadFisica),
      valoracion: n ? round2(w.reduce((a, s) => a + s.ValoracionInteraccion, 0) / n) : null };
  });
  const racha = (ok: (s: (typeof semanas)[number]) => boolean) => { let n = 0; for (let i = semanas.length - 1; i >= 0 && ok(semanas[i]!); i--) n++; return n; };
  return {
    encuestas, semanas, indicadores, picos,
    resumen: { semanasConsideradas: recent.length, HorasSignificativas: per((s) => s.HorasSignificativas), MinutosActividad: per((s) => s.MinutosActividad) },
    rachas: { actividad: racha((s) => s.DiasActividadFisica >= rule.REC_DIAS!), interaccion: racha((s) => s.HorasSemana >= rule.REC_HORAS!) },
    seguimientos: follow.map((f) => ({ ...f, fecha_apertura: iso(f.fecha_apertura), fecha_cierre: iso(f.fecha_cierre) })),
    alerta: Boolean(last?.AlertaBienestar), consentimiento: cons,
  };
}

export async function aiInput(cod: number, lang: Lang): Promise<AiInput> {
  const [r, rulesRows] = await Promise.all([myResults(cod), query<{ codigo: string; valor: number }>(oltpPool, 'SELECT codigo, valor FROM REGLA_BIENESTAR')]);
  const rule = Object.fromEntries(rulesRows.map((x) => [x.codigo, x.valor])) as Record<string, number>;
  return {
    lang, indicadores: r.indicadores,
    dominiosSuficientes: r.encuestas.at(-1)?.DominiosSuficientes ?? null,
    alerta: r.alerta,
    seguimientoAbierto: r.seguimientos.some((s: any) => s.estado !== 'CERRADO'),
    umbrales: { horas: rule.REC_HORAS!, valoracion: rule.REC_VALORACION!, dias: rule.REC_DIAS!, balance: rule.SUF_AFECTO! },
  };
}

/** Guarda recomendaciones evitando repetir las que el estudiante aún tiene pendientes. */
async function insertRecs(cod: number, recs: Recomendacion[], origen: 'REGLA' | 'IA', dedupe: 'categoria' | 'texto') {
  let n = 0;
  const [open] = await query<any>(oltpPool, "SELECT TOP 1 id_seguimiento FROM SEGUIMIENTO WHERE cod_estudiante = @c AND estado <> 'CERRADO' ORDER BY fecha_apertura DESC", { c: cod });
  for (const r of recs) {
    const clause = dedupe === 'categoria' ? 'categoria = @cat AND origen = @o' : 'texto = @t';
    const rows = await query<any>(oltpPool,
      `INSERT INTO RECOMENDACION (cod_estudiante, id_seguimiento, fecha, categoria, texto, origen)
       SELECT @c, @s, @f, @cat, @t, @o
       WHERE NOT EXISTS (SELECT 1 FROM RECOMENDACION WHERE cod_estudiante = @c AND estado IN ('NUEVA','VISTA') AND ${clause});
       SELECT n = @@ROWCOUNT`,
      { c: cod, s: r.categoria === 'APOYO' ? open?.id_seguimiento ?? null : null, f: hoy(), cat: r.categoria, t: r.texto.slice(0, 600), o: origen });
    n += rows[0]?.n ?? 0;
  }
  return n;
}

export const generateRules = async (cod: number, lang: Lang) => insertRecs(cod, triggered(await aiInput(cod, lang)), 'REGLA', 'categoria');

export async function aiRecommend(cod: number, lang: Lang) {
  await requireConsent(cod);
  const out = await recommend(await aiInput(cod, lang));
  const guardadas = await insertRecs(cod, out.recomendaciones, out.origen, 'texto');
  return { ...out, guardadas };
}

/** Interpretación del diagnóstico del propio estudiante (requiere consentimiento; solo el estado de sus indicadores llega a la IA). */
export async function interpretMe(cod: number, lang: Lang) {
  await requireConsent(cod);
  return interpretStudent(await aiInput(cod, lang));
}

export async function myRecommendations(cod: number) {
  const rows = await query<any>(oltpPool, 'SELECT id_recomendacion, fecha, categoria, texto, origen, estado FROM RECOMENDACION WHERE cod_estudiante = @c ORDER BY fecha DESC, id_recomendacion DESC', { c: cod });
  return rows.map((r) => ({ ...r, fecha: iso(r.fecha) }));
}

export async function setRecState(cod: number, b: z.infer<typeof recStateSchema>) {
  const [r] = await query<any>(oltpPool,
    `UPDATE RECOMENDACION SET estado = @e WHERE id_recomendacion = @id AND cod_estudiante = @c AND (estado <> @e);
     SELECT n = @@ROWCOUNT, existe = (SELECT COUNT(*) FROM RECOMENDACION WHERE id_recomendacion = @id AND cod_estudiante = @c)`,
    { id: b.id_recomendacion, c: cod, e: b.estado });
  if (!r.existe) throw httpErr(404, 'Recomendación inexistente');
  return { id_recomendacion: b.id_recomendacion, estado: b.estado };
}
