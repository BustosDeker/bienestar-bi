/** Los 9 KPI: cada uno es Σmedida ÷ Σmedida de conteo sobre su tabla de hechos. */
import { config } from '../config.js';
import { martPool, query, showSql, type Params } from './db.js';
import { baseConds, where, type Filters } from './filters.js';
import { hidden } from './kanon.js';
import { FACTS, type Fact, type Measure } from './model.js';
import { estado, round2, type Estado, type Umbral } from './semaforo.js';

export type KpiId = 'KPI-01' | 'KPI-02' | 'KPI-03' | 'KPI-04' | 'KPI-05' | 'KPI-06' | 'KPI-07' | 'KPI-08' | 'KPI-09';
export interface KpiDef {
  id: KpiId; oe: 'OE1' | 'OE2' | 'OE3' | 'OE4'; num: Measure; den: Measure; fact: Fact; reporte: number;
  /** ultima: por defecto la última medición (encuesta). periodo: por defecto todo el periodo. */
  alcance: 'ultima' | 'periodo';
}
export const KPIS: KpiDef[] = [
  { id: 'KPI-01', oe: 'OE1', num: 'PuntajeSWLS', den: 'NroEncuestas', fact: 'bienestar', reporte: 6, alcance: 'ultima' },
  { id: 'KPI-02', oe: 'OE1', num: 'BalanceAfectivo', den: 'NroEncuestas', fact: 'bienestar', reporte: 6, alcance: 'ultima' },
  { id: 'KPI-03', oe: 'OE1', num: 'PuntajeFlorecimiento', den: 'NroEncuestas', fact: 'bienestar', reporte: 6, alcance: 'ultima' },
  { id: 'KPI-04', oe: 'OE1', num: 'BienestarSuficiente', den: 'NroEncuestas', fact: 'bienestar', reporte: 6, alcance: 'ultima' },
  { id: 'KPI-05', oe: 'OE1', num: 'CambioSWLS', den: 'NroConVariacion', fact: 'bienestar', reporte: 2, alcance: 'ultima' },
  { id: 'KPI-06', oe: 'OE2', num: 'HorasSemana', den: 'NroRegistrosSemana', fact: 'habito', reporte: 5, alcance: 'periodo' },
  { id: 'KPI-07', oe: 'OE3', num: 'DiasActividadFisica', den: 'NroRegistrosSemana', fact: 'habito', reporte: 5, alcance: 'periodo' },
  { id: 'KPI-08', oe: 'OE4', num: 'AlertaBienestar', den: 'NroEncuestas', fact: 'bienestar', reporte: 6, alcance: 'ultima' },
  { id: 'KPI-09', oe: 'OE2', num: 'ValoracionInteraccion', den: 'NroInteracciones', fact: 'interaccion', reporte: 3, alcance: 'periodo' },
];

export interface ConfigKpi extends Umbral { kpi: KpiId; nombre: string }
export async function configKpi(): Promise<Record<string, ConfigKpi>> {
  const rows = await query<ConfigKpi>(martPool, 'SELECT kpi, nombre, sentido, umbral_bueno, umbral_regular FROM CONFIG_KPI ORDER BY kpi');
  return Object.fromEntries(rows.map((r) => [r.kpi, r]));
}

export type Resolved = Filters & { periodo: string; ultima: number };
/** Periodo y última medición con encuestas. */
export async function defaults(f: Filters): Promise<Resolved> {
  const [r] = await query<{ periodo: string; ultima: number }>(martPool,
    `SELECT TOP 1 periodo = t.PeriodoAcademico, ultima = MAX(CAST(t.OlaMedicion AS INT))
     FROM Hecho_Bienestar h JOIN DimTiempo t ON t.KeyTiempo = h.KeyTiempo
     WHERE t.PeriodoAcademico IS NOT NULL AND (@p IS NULL OR t.PeriodoAcademico = @p)
     GROUP BY t.PeriodoAcademico ORDER BY MAX(t.idfecha) DESC`, { p: f.periodo ?? null });
  return { ...f, periodo: f.periodo ?? r?.periodo ?? '', ultima: r?.ultima ?? 1 };
}

const ratio = (num: Measure, den: Measure) => `CAST(SUM(h.${num}) * 1.0 / NULLIF(SUM(h.${den}), 0) AS DECIMAL(9,2))`;
const kpiFrom = (fact: Fact) => `FROM ${FACTS[fact].table} h
JOIN vw_Calendario c ON c.KeyTiempo = h.KeyTiempo
JOIN DimProgramaAcademico p ON p.KeyPrograma = h.KeyPrograma`;

/** Consulta que demuestra el valor de un KPI: una fila con numerador, denominador, valor y semáforo. */
export function kpiQuery(d: KpiDef, nombre: string, f: Resolved, ola: number | null) {
  const p: Params = {};
  const conds = baseConds(f, p);
  if (ola !== null) { conds.push(`${FACTS[d.fact].ola} = @ola`); p.ola = ola; }
  const text = `-- ${d.id} ${nombre} = Σ${d.num} ÷ Σ${d.den}
SELECT Numerador = SUM(h.${d.num}),
       Denominador = SUM(h.${d.den}),
       Valor = ${ratio(d.num, d.den)},
       Estado = dbo.fn_Semaforo('${d.id}', ${ratio(d.num, d.den)}),
       Estudiantes = COUNT(DISTINCT h.KeyEstudiante)
${kpiFrom(d.fact)}
${where(conds)}`;
  return { text, params: p, sql: showSql(text, p) };
}
const medicionDe = (d: KpiDef, f: Resolved) => f.ola ?? (d.alcance === 'ultima' ? f.ultima : null);

export interface Point { grupo: string; valor: number | null; n: number; sup?: boolean }
export interface KpiResult {
  id: KpiId; nombre: string; oe: string; num: Measure; den: Measure; reporte: number;
  valor: number | null; numerador: number | null; denominador: number | null; n: number; estado: Estado | null;
  umbral: Umbral; medicion: number | null; variacion: number | null; variacionDe: [number, number] | null;
  porOla: Point[]; serie: Point[]; escuelas: (Point & { escuela: string; estado: Estado | null })[]; suppressed?: boolean;
}

export async function computeKpi(d: KpiDef, cfg: ConfigKpi, f: Resolved): Promise<KpiResult> {
  const medicion = medicionDe(d, f);
  const main = kpiQuery(d, cfg.nombre, f, medicion);
  const p: Params = {};
  const conds = baseConds(f, p);
  const olaExpr = FACTS[d.fact].ola;
  const weekly = d.fact === 'habito' || d.fact === 'interaccion';
  const [[row], groups, weeks] = await Promise.all([
    query<any>(martPool, main.text, main.params),
    query<any>(martPool, `SELECT escuela = p.Escuela, ola = ${olaExpr}, valor = ${ratio(d.num, d.den)}, n = COUNT(DISTINCT h.KeyEstudiante)
${kpiFrom(d.fact)}
${where([...conds, `${olaExpr} IS NOT NULL`])}
GROUP BY GROUPING SETS ((${olaExpr}), (p.Escuela, ${olaExpr}))`, p),   // sin ORDER BY: en SQL Server 2019 (RDS) ordenar aquí multiplica el tiempo por 25; se ordena abajo
    weekly ? query<any>(martPool, `SELECT semana = CONVERT(VARCHAR(10), c.InicioSemana, 23), valor = ${ratio(d.num, d.den)}, n = COUNT(DISTINCT h.KeyEstudiante)
${kpiFrom(d.fact)}
${where(conds)}
GROUP BY c.InicioSemana ORDER BY c.InicioSemana`, p) : Promise.resolve([] as any[]),
  ]);
  const point = (grupo: string, r: any): Point => (hidden(r.n, config.k) ? { grupo, valor: null, n: r.n, sup: true } : { grupo, valor: r.valor, n: r.n });
  groups.sort((x, y) => Number(x.ola) - Number(y.ola) || String(x.escuela ?? '').localeCompare(String(y.escuela ?? '')));
  const porOla = groups.filter((g) => g.escuela === null).map((g) => point(String(g.ola), g));
  const escuelas = groups.filter((g) => g.escuela !== null).map((g) => {
    const pt = point(String(g.ola), g);
    return { ...pt, escuela: g.escuela as string, estado: estado(pt.valor, cfg) };
  });
  const cur = medicion ?? Number(porOla.at(-1)?.grupo ?? 0);
  const a = porOla.find((x) => Number(x.grupo) === cur)?.valor ?? null;
  const b = porOla.find((x) => Number(x.grupo) === cur - 1)?.valor ?? null;
  const n: number = row?.Estudiantes ?? 0;
  const sup = hidden(n, config.k);
  const { sentido, umbral_bueno, umbral_regular } = cfg;
  return {
    id: d.id, nombre: cfg.nombre, oe: d.oe, num: d.num, den: d.den, reporte: d.reporte,
    valor: sup ? null : row?.Valor ?? null, numerador: sup ? null : row?.Numerador ?? null, denominador: sup ? null : row?.Denominador ?? null, n,
    estado: sup ? null : ((row?.Estado?.toLowerCase() ?? null) as Estado | null),
    umbral: { sentido, umbral_bueno, umbral_regular }, medicion,
    variacion: !sup && a !== null && b !== null ? round2(a - b) : null,
    variacionDe: a !== null && b !== null ? [cur, cur - 1] : null,
    porOla, serie: weekly ? weeks.map((w) => point(w.semana, w)) : porOla, escuelas, ...(sup ? { suppressed: true } : {}),
  };
}

export async function allKpis(filters: Filters) {
  const [f, cfg] = await Promise.all([defaults(filters), configKpi()]);
  return { periodo: f.periodo, ultima: f.ultima, k: config.k, kpis: await Promise.all(KPIS.map((d) => computeKpi(d, cfg[d.id], f))) };
}

export async function kpiSql(id: string, filters: Filters) {
  const d = KPIS.find((x) => x.id === id);
  if (!d) return null;
  const [f, cfg] = await Promise.all([defaults(filters), configKpi()]);
  return { id: d.id, sql: kpiQuery(d, cfg[d.id].nombre, f, medicionDe(d, f)).sql };
}
