/** Drivers: asociaciones descriptivas entre hábitos y satisfacción con la vida. Correlación no es causalidad. */
import { config } from '../config.js';
import { martPool, query, showSql, type Params } from './db.js';
import { baseConds, where, type Filters } from './filters.js';
import { hidden } from './kanon.js';
import { defaults, type Resolved } from './kpi.js';
import { CLOSED_WEEK, fromFact } from './model.js';
import { spearman } from './stats.js';

export const DRIVER_VARS = ['HorasSemana', 'ValoracionInteraccion', 'DiasActividadFisica', 'MinutosActividad', 'PuntajeSWLS'] as const;

/** SWLS promedio de cada estudiante en el periodo. */
const swlsCte = (conds: string[]) => `swls AS (
  SELECT h.KeyEstudiante, swls = AVG(h.PuntajeSWLS * 1.0)
  FROM ${fromFact('bienestar')}
  ${where(conds)}
  GROUP BY h.KeyEstudiante)`;

/** Ranking: por grupo, SWLS de la mitad de estudiantes con más tiempo semanal menos el de la mitad con menos. */
function ranking(kind: 'vinculo' | 'actividad', f: Resolved) {
  const p: Params = {};
  const conds = baseConds(f, p);
  const isV = kind === 'vinculo';
  const grupo = isV ? 'i.TipoVinculo' : 'a.Actividad';
  const medida = isV ? 'HorasSignificativas' : 'MinutosActividad';
  const sql = `-- Drivers (${isV ? 'vínculos' : 'actividades'}): ranking descriptivo
WITH ${swlsCte(conds)},
semanas AS (
  SELECT h.KeyEstudiante, n = SUM(h.NroRegistrosSemana)
  FROM ${fromFact('habito')}
  ${where(conds)}
  GROUP BY h.KeyEstudiante),
x AS (
  SELECT h.KeyEstudiante, grupo = ${grupo}, total = SUM(h.${medida} * 1.0)
  FROM ${fromFact(isV ? 'interaccion' : 'actividad')}
  ${where([...conds, CLOSED_WEEK])}
  GROUP BY h.KeyEstudiante, ${grupo}),
base AS (   -- todos los estudiantes con semanas, tengan o no registros del grupo (0)
  SELECT g.grupo, s.KeyEstudiante, porSemana = ISNULL(x.total, 0) / s.n, w.swls
  FROM semanas s
  CROSS JOIN (SELECT DISTINCT grupo FROM x) g
  JOIN swls w ON w.KeyEstudiante = s.KeyEstudiante
  LEFT JOIN x ON x.KeyEstudiante = s.KeyEstudiante AND x.grupo = g.grupo),
y AS (SELECT *, mitad = NTILE(2) OVER (PARTITION BY grupo ORDER BY porSemana, KeyEstudiante) FROM base)
SELECT grupo, n = COUNT(*), porSemana = CAST(AVG(porSemana) AS DECIMAL(9,2)),
  swlsMas = CAST(AVG(CASE WHEN mitad = 2 THEN swls END) AS DECIMAL(9,2)),
  swlsMenos = CAST(AVG(CASE WHEN mitad = 1 THEN swls END) AS DECIMAL(9,2)),
  difSWLS = CAST(AVG(CASE WHEN mitad = 2 THEN swls END) - AVG(CASE WHEN mitad = 1 THEN swls END) AS DECIMAL(9,2))
FROM y
GROUP BY grupo
ORDER BY difSWLS DESC`;
  return { sql, p };
}

function perStudent(f: Resolved) {
  const p: Params = {};
  const conds = baseConds(f, p);
  const sql = `-- Drivers: una fila por estudiante para la correlación de Spearman
WITH ${swlsCte(conds)},
hab AS (
  SELECT h.KeyEstudiante, HorasSemana = SUM(h.HorasSemana) / SUM(h.NroRegistrosSemana),
         DiasActividadFisica = SUM(h.DiasActividadFisica * 1.0) / SUM(h.NroRegistrosSemana), semanas = SUM(h.NroRegistrosSemana)
  FROM ${fromFact('habito')}
  ${where(conds)}
  GROUP BY h.KeyEstudiante),
val AS (
  SELECT h.KeyEstudiante, ValoracionInteraccion = SUM(h.ValoracionInteraccion * 1.0) / SUM(h.NroInteracciones)
  FROM ${fromFact('interaccion')}
  ${where(conds)}
  GROUP BY h.KeyEstudiante),
mins AS (
  SELECT h.KeyEstudiante, total = SUM(h.MinutosActividad * 1.0)
  FROM ${fromFact('actividad')}
  ${where([...conds, CLOSED_WEEK])}
  GROUP BY h.KeyEstudiante)
SELECT hab.HorasSemana, val.ValoracionInteraccion, hab.DiasActividadFisica,
       MinutosActividad = ISNULL(mins.total, 0) / hab.semanas, PuntajeSWLS = swls.swls
FROM swls
JOIN hab ON hab.KeyEstudiante = swls.KeyEstudiante
LEFT JOIN val ON val.KeyEstudiante = swls.KeyEstudiante
LEFT JOIN mins ON mins.KeyEstudiante = swls.KeyEstudiante`;
  return { sql, p };
}

export async function drivers(filters: Filters) {
  const f = await defaults(filters);
  const v = ranking('vinculo', f), a = ranking('actividad', f), s = perStudent(f);
  const [vinculos, actividades, students] = await Promise.all([
    query<any>(martPool, v.sql, v.p), query<any>(martPool, a.sql, a.p), query<any>(martPool, s.sql, s.p),
  ]);
  const small = students.length < config.k;
  const matrix = DRIVER_VARS.map((x) => DRIVER_VARS.map((y) => {
    if (small) return null;
    const pairs = students.filter((r) => r[x] !== null && r[y] !== null);
    const rho = spearman(pairs.map((r) => r[x]), pairs.map((r) => r[y]));
    return rho === null ? null : Math.round(rho * 1000) / 1000;
  }));
  const safe = (rows: any[]) => rows.filter((r) => !hidden(r.n, config.k));
  return {
    periodo: f.periodo, n: students.length, suppressed: small, vars: DRIVER_VARS, matrix,
    vinculos: safe(vinculos), actividades: safe(actividades),
    sql: [showSql(v.sql, v.p), showSql(a.sql, a.p), showSql(s.sql, s.p)],
  };
}
