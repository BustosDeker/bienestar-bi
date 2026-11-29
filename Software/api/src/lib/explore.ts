/** Explorador analítico: solo permite cruces válidos según la matriz medidas × dimensiones; usa drill-across para dividir entre medidas de otro hecho. */
import { z } from 'zod';
import { config } from '../config.js';
import { martPool, query, showSql, type Params } from './db.js';
import { httpErr } from './errors.js';
import { baseConds, filtersSchema, where } from './filters.js';
import { hidden } from './kanon.js';
import { defaults } from './kpi.js';
import { CLOSED_WEEK, COUNT_MEASURES, DIMENSIONS, FACTS, fromFact, MEASURES, validFor, type DimName, type Fact, type Measure } from './model.js';

const dim = z.enum(Object.keys(DIMENSIONS) as [DimName, ...DimName[]]);
export const exploreSchema = z.object({
  measure: z.enum(Object.keys(MEASURES) as [Measure, ...Measure[]]),
  denominator: z.enum(COUNT_MEASURES).nullish(),
  rows: z.array(dim).max(3).default([]),
  cols: z.array(dim).max(1).default([]),
  slicers: z.array(z.object({ dim, values: z.array(z.union([z.string().max(250), z.number()])).min(1).max(60) })).max(8).default([]),
  filters: filtersSchema.default({}),
});
export type ExploreRequest = z.infer<typeof exploreSchema>;

export async function explore(r: ExploreRequest) {
  const fact: Fact = MEASURES[r.measure];
  const denFact: Fact | null = r.denominator ? MEASURES[r.denominator] : null;
  const dims = [...r.rows, ...r.cols];
  if (new Set(dims).size !== dims.length) throw httpErr(422, 'Hay una dimensión repetida');
  const invalid = [...dims, ...r.slicers.map((s) => s.dim)].filter((d) => !validFor(d, fact));
  if (invalid.length) {
    throw httpErr(422, `Cruce no válido: ${r.measure} no puede analizarse por ${[...new Set(invalid)].join(', ')} (matriz de medidas × dimensiones del informe).`);
  }
  const f = await defaults(r.filters);
  const drillAcross = denFact !== null && denFact !== fact;
  const warnings: string[] = [];

  const p: Params = {};
  let np = 0;
  /** Condiciones para un hecho: los filtros de dimensiones que no le aplican se omiten (solo ocurre en el denominador). */
  const condsFor = (ft: Fact) => {
    const c = baseConds(f, p);
    if (f.ola) { c.push(`${FACTS[ft].ola} = @ola`); p.ola = f.ola; }
    for (const s of r.slicers) {
      if (!validFor(s.dim, ft)) continue;
      const names = s.values.map((v) => { const k = `s${np++}`; p[k] = String(v); return `@${k}`; });
      c.push(`CAST(${DIMENSIONS[s.dim].expr(ft)} AS NVARCHAR(250)) IN (${names.join(', ')})`);
    }
    return c;
  };
  const common = dims.filter((d) => !denFact || validFor(d, denFact));
  if (drillAcross) {
    const only = dims.filter((d) => !common.includes(d));
    warnings.push(`Drill-across: ${r.measure} y ${r.denominator} son de hechos distintos; se cruzan por las dimensiones comunes${only.length ? ` (${only.join(', ')} solo desagrega el numerador)` : ''}.`);
  }
  const alias = (d: DimName) => `d${dims.indexOf(d)}`;
  const selDims = (ft: Fact, list: DimName[]) => list.map((d) => `${alias(d)} = ${DIMENSIONS[d].expr(ft)}`);
  const orderDims = dims.map((d) => { const o = DIMENSIONS[d].order; return o ? `o${dims.indexOf(d)} = MIN(${o})` : null; }).filter(Boolean) as string[];
  const group = (ft: Fact, list: DimName[]) => (list.length ? `GROUP BY ${list.map((d) => DIMENSIONS[d].expr(ft)).join(', ')}` : '');
  const numConds = condsFor(fact);
  if (r.denominator === 'NroRegistrosSemana' && (fact === 'interaccion' || fact === 'actividad')) numConds.push(CLOSED_WEEK);

  let sql: string;
  if (!drillAcross) {
    const value = r.denominator
      ? `CAST(SUM(h.${r.measure}) * 1.0 / NULLIF(SUM(h.${r.denominator}), 0) AS DECIMAL(12,2))`
      : `SUM(h.${r.measure})`;
    sql = `SELECT TOP 2000 ${[...selDims(fact, dims), ...orderDims, `valor = ${value}`, 'n = COUNT(DISTINCT h.KeyEstudiante)'].join(',\n  ')}
FROM ${fromFact(fact)}
${where(numConds)}
${group(fact, dims)}`;
  } else {
    const on = common.map((d) => `den.${alias(d)} = num.${alias(d)}`).join(' AND ');
    sql = `WITH num AS (
  SELECT ${[...selDims(fact, dims), ...orderDims, `total = SUM(h.${r.measure})`].join(', ')}
  FROM ${fromFact(fact)}
  ${where(numConds)}
  ${group(fact, dims)}
), den AS (
  SELECT ${[...selDims(denFact!, common), `total = SUM(h.${r.denominator})`, 'n = COUNT(DISTINCT h.KeyEstudiante)'].join(', ')}
  FROM ${fromFact(denFact!)}
  ${where(condsFor(denFact!))}
  ${group(denFact!, common)}
)
SELECT TOP 2000 ${['num.*', 'valor = CAST(num.total * 1.0 / NULLIF(den.total, 0) AS DECIMAL(12,2))', 'den.n'].join(', ')}
FROM num ${on ? `JOIN den ON ${on}` : 'CROSS JOIN den'}`;
  }
  const raw = await query<any>(martPool, sql, p);
  const rows = raw
    .sort((a, b) => {
      for (let i = 0; i < dims.length; i++) {
        const x = a[`o${i}`] ?? a[`d${i}`], y = b[`o${i}`] ?? b[`d${i}`];
        const d = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'es');
        if (d) return d;
      }
      return 0;
    })
    .filter((x) => x.n > 0)
    .map((x) => ({
      keys: dims.map((_, i) => x[`d${i}`] as string | number | null),
      valor: hidden(x.n, config.k) ? null : (x.valor as number | null),
      sup: hidden(x.n, config.k) || undefined,
      n: x.n as number,
    }));
  return { measure: r.measure, denominator: r.denominator ?? null, dims, rows, warnings, periodo: f.periodo, sql: showSql(sql, p) };
}

/** Valores posibles de una dimensión (segmentadores). */
export async function dimensionValues(name: string) {
  const d = dim.parse(name);
  const def = DIMENSIONS[d];
  const facts = (def.facts === 'all' ? ['bienestar', 'habito'] : def.facts) as Fact[];
  const sql = facts.map((ft) => `SELECT v = CAST(${def.expr(ft)} AS NVARCHAR(250)), o = ${def.order ? `CAST(${def.order} AS INT)` : '0'} FROM ${fromFact(ft)}`).join('\nUNION\n');
  const rows = await query<{ v: string | null; o: number }>(martPool, sql);
  return rows.filter((x) => x.v !== null).sort((a, b) => a.o - b.o || a.v!.localeCompare(b.v!, 'es', { numeric: true })).map((x) => x.v!);
}
