/** Laboratorio SQL (modo docente): un solo SELECT sobre objetos permitidos del mart, con límite de filas y tiempo.
 *  La barrera real son los permisos del usuario bienestar_sqllab; esta validación da mensajes claros y corta antes. */
import { z } from 'zod';
import { labPool } from './db.js';
import { httpErr } from './errors.js';
import { configKpi, defaults, KPIS, kpiQuery } from './kpi.js';

export const MAX_ROWS = 500;
export const ALLOWED = [
  'DimTiempo', 'DimEstudiante', 'DimProgramaAcademico', 'DimInteraccionSocial', 'DimActividad', 'DimNivelBienestar', 'DimSeguimiento', 'DimRecomendacion',
  'Hecho_Bienestar', 'Hecho_Interaccion', 'Hecho_Actividad', 'Hecho_HabitoSemanal', 'Hecho_Seguimiento', 'Hecho_Recomendacion',
  'vw_KPI_Bienestar', 'vw_KPI_Habitos', 'vw_KPI_Interaccion', 'vw_KPI_Acompanamiento', 'vw_Calendario', 'CONFIG_KPI',
];
export const sqlSchema = z.object({ sql: z.string().min(1).max(8000) });

const FORBIDDEN = /\b(insert|update|delete|merge|drop|alter|create|exec|execute|grant|revoke|deny|truncate|into|use|go|waitfor|openrowset|openquery|opendatasource|openxml|backup|restore|shutdown|kill|set|declare|begin|commit|rollback|dbcc|bulk|reconfigure)\b/i;

/** Devuelve la consulta lista para ejecutar o lanza un error 422 explicando el rechazo. */
export function validateSelect(input: string): string {
  const reject = (m: string) => { throw httpErr(422, m); };
  // quita comentarios y cadenas, en una sola pasada para no confundir unos con otras
  const code = input.replace(/'(?:[^']|'')*'|--[^\n]*|\/\*[\s\S]*?\*\//g, (m) => (m.startsWith("'") ? "''" : ' ')).trim().replace(/;\s*$/, '');
  if (/['"]/.test(code.replace(/''/g, ''))) reject('Comillas sin cerrar o no permitidas');
  if (code.includes('/*')) reject('Comentario sin cerrar');
  if (!/^(select|with)\b/i.test(code)) reject('Solo se permiten consultas SELECT (pueden empezar con WITH)');
  if (code.includes(';')) reject('Solo se permite una sentencia');
  const word = code.match(FORBIDDEN);
  if (word) reject(`Palabra no permitida: ${word[0].toUpperCase()}`);
  const plain = code.replace(/[[\]]/g, '');
  if (/\b(xp_|sp_)\w+/i.test(plain) || /\b(sys|information_schema|master|msdb|tempdb|model|bienestaroltp)\s*\./i.test(plain)) reject('Esquema u objeto fuera de la lista permitida');
  const ctes = new Set([...plain.matchAll(/(?:\bwith|,)\s*([A-Za-z_]\w*)\s*(?:\([^()]*\))?\s+as\s*\(/gi)].map((m) => m[1]!.toLowerCase()));
  const allowed = new Set(ALLOWED.map((a) => a.toLowerCase()));
  for (const m of plain.matchAll(/\b(?:from|join|apply)\s+([A-Za-z_#@][\w.#@]*)(\s*\()?/gi)) {
    if (m[2]) continue; // función con valores de tabla: la controlan los permisos
    const name = m[1]!.toLowerCase().replace(/^(mart_bienestar\.)?dbo\./, '');
    if (!allowed.has(name) && !ctes.has(name)) reject(`Objeto no permitido: ${m[1]}`);
  }
  return input.trim().replace(/;\s*$/, '');
}

export async function runSelect(input: string) {
  const text = validateSelect(input);
  const req = (await labPool()).request();
  req.arrayRowMode = true;
  const t0 = performance.now();
  try {
    const r: any = await req.batch(`SET NOCOUNT ON;\nSET ROWCOUNT ${MAX_ROWS};\n${text}\n;SET ROWCOUNT 0;`);
    const columns: string[] = Object.values<any>(r.recordset?.columns ?? {}).map((c: any, i: number) => c.name || `(${i + 1})`);
    const rows: unknown[][] = r.recordsets?.[0] ?? [];
    return { columns, rows, ms: Math.round(performance.now() - t0), truncated: rows.length >= MAX_ROWS, limit: MAX_ROWS };
  } catch (e: any) {
    if (e?.code === 'ETIMEOUT') throw httpErr(408, 'La consulta superó el tiempo máximo');
    if (e?.number) throw httpErr(422, String(e.message));
    throw e;
  }
}

/** Consultas de ejemplo: la que demuestra cada KPI y las vistas del informe. */
export async function examples() {
  const [f, cfg] = await Promise.all([defaults({ lang: 'es' }), configKpi()]);
  const clean = (s: string) => s.replace(/^USE .*\nGO\n/, '').replace(/;$/, '');
  return [
    ...KPIS.map((d) => ({ nombre: `${d.id} ${cfg[d.id]!.nombre}`, sql: clean(kpiQuery(d, cfg[d.id]!.nombre, f, d.alcance === 'ultima' ? f.ultima : null).sql) })),
    { nombre: 'Semáforo por escuela (vista del informe)', sql: `SELECT Escuela, OlaMedicion, KPI01, dbo.fn_Semaforo('KPI-01', KPI01) AS Estado01,\n       KPI08, dbo.fn_Semaforo('KPI-08', KPI08) AS Estado08\nFROM vw_KPI_Bienestar\nWHERE PeriodoAcademico = '${f.periodo}' AND OlaMedicion = '${f.ultima}'` },
    { nombre: 'Hábitos por mes y escuela', sql: `SELECT * FROM vw_KPI_Habitos WHERE PeriodoAcademico = '${f.periodo}' ORDER BY Escuela, Mes` },
    { nombre: 'Umbrales del semáforo', sql: 'SELECT * FROM CONFIG_KPI ORDER BY kpi' },
  ];
}
