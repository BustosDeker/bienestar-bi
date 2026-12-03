/** Drivers: asociaciones descriptivas entre hábitos y satisfacción con la vida. Correlación no es causalidad. */
import { config } from '../config.js';
import { martPool, query, showSql, type Params } from './db.js';
import { baseConds, where, type Filters } from './filters.js';
import { hidden } from './kanon.js';
import { defaults, type Resolved } from './kpi.js';
import { CLOSED_WEEK, fromFact } from './model.js';
import { spearman } from './stats.js';

export const DRIVER_VARS = ['HorasSemana', 'ValoracionInteraccion', 'DiasActividadFisica', 'MinutosActividad', 'PuntajeSWLS'] as const;

/** Cláusula OPTION configurada (DB_QUERY_OPTIONS); cada sentencia del lote la lleva porque `query` solo la añade a los SELECT de una sentencia. */
const opt = () => (config.db.queryOptions.trim() ? `\nOPTION (${config.db.queryOptions})` : '');

/* Cada bloque por estudiante se guarda en una tabla temporal: así SQL Server planifica cada paso con sus tamaños reales. Todo junto en un solo
   plan, en una instancia pequeña (RDS) pedía más memoria de la libre y la consulta esperaba más de 30 s. El resultado es el mismo. */

/** SWLS promedio de cada estudiante en el periodo. */
const swlsInto = (conds: string[]) => `SELECT h.KeyEstudiante, swls = AVG(h.PuntajeSWLS * 1.0) INTO #swls
FROM ${fromFact('bienestar')}
${where(conds)}
GROUP BY h.KeyEstudiante${opt()};`;

/** Ranking: por grupo, SWLS de la mitad de estudiantes con más tiempo semanal menos el de la mitad con menos. */
function ranking(kind: 'vinculo' | 'actividad', f: Resolved) {
  const p: Params = {};
  const conds = baseConds(f, p);
  const isV = kind === 'vinculo';
  const grupo = isV ? 'i.TipoVinculo' : 'a.Actividad';
  const medida = isV ? 'HorasSignificativas' : 'MinutosActividad';
  const sql = `-- Drivers (${isV ? 'vínculos' : 'actividades'}): ranking descriptivo
DROP TABLE IF EXISTS #swls, #semanas, #x;
${swlsInto(conds)}
SELECT h.KeyEstudiante, n = SUM(h.NroRegistrosSemana) INTO #semanas
FROM ${fromFact('habito')}
${where(conds)}
GROUP BY h.KeyEstudiante${opt()};
SELECT h.KeyEstudiante, grupo = ${grupo}, total = SUM(h.${medida} * 1.0) INTO #x
FROM ${fromFact(isV ? 'interaccion' : 'actividad')}
${where([...conds, CLOSED_WEEK])}
GROUP BY h.KeyEstudiante, ${grupo}${opt()};
WITH base AS (   -- todos los estudiantes con semanas, tengan o no registros del grupo (0)
  SELECT g.grupo, s.KeyEstudiante, porSemana = ISNULL(x.total, 0) / s.n, w.swls
  FROM #semanas s
  CROSS JOIN (SELECT DISTINCT grupo FROM #x) g
  JOIN #swls w ON w.KeyEstudiante = s.KeyEstudiante
  LEFT JOIN #x x ON x.KeyEstudiante = s.KeyEstudiante AND x.grupo = g.grupo),
y AS (SELECT *, mitad = NTILE(2) OVER (PARTITION BY grupo ORDER BY porSemana, KeyEstudiante) FROM base)
SELECT grupo, n = COUNT(*), porSemana = CAST(AVG(porSemana) AS DECIMAL(9,2)),
  swlsMas = CAST(AVG(CASE WHEN mitad = 2 THEN swls END) AS DECIMAL(9,2)),
  swlsMenos = CAST(AVG(CASE WHEN mitad = 1 THEN swls END) AS DECIMAL(9,2)),
  difSWLS = CAST(AVG(CASE WHEN mitad = 2 THEN swls END) - AVG(CASE WHEN mitad = 1 THEN swls END) AS DECIMAL(9,2))
FROM y
GROUP BY grupo
ORDER BY difSWLS DESC${opt()}`;
  return { sql, p };
}

/** Bloques por estudiante (hábitos y SWLS del periodo) en tablas temporales; la correlación y los tramos comparten la CTE `est`. */
function studentTables(conds: string[]) {
  return `DROP TABLE IF EXISTS #swls, #hab, #val, #mins;
${swlsInto(conds)}
SELECT h.KeyEstudiante, HorasSemana = SUM(h.HorasSemana) / SUM(h.NroRegistrosSemana),
       DiasActividadFisica = SUM(h.DiasActividadFisica * 1.0) / SUM(h.NroRegistrosSemana), semanas = SUM(h.NroRegistrosSemana) INTO #hab
FROM ${fromFact('habito')}
${where(conds)}
GROUP BY h.KeyEstudiante${opt()};
SELECT h.KeyEstudiante, ValoracionInteraccion = SUM(h.ValoracionInteraccion * 1.0) / SUM(h.NroInteracciones) INTO #val
FROM ${fromFact('interaccion')}
${where(conds)}
GROUP BY h.KeyEstudiante${opt()};
SELECT h.KeyEstudiante, total = SUM(h.MinutosActividad * 1.0) INTO #mins
FROM ${fromFact('actividad')}
${where([...conds, CLOSED_WEEK])}
GROUP BY h.KeyEstudiante${opt()};`;
}
const EST = `est AS (
  SELECT hab.HorasSemana, val.ValoracionInteraccion, hab.DiasActividadFisica,
         MinutosActividad = ISNULL(mins.total, 0) / hab.semanas, PuntajeSWLS = swls.swls
  FROM #swls swls
  JOIN #hab hab ON hab.KeyEstudiante = swls.KeyEstudiante
  LEFT JOIN #val val ON val.KeyEstudiante = swls.KeyEstudiante
  LEFT JOIN #mins mins ON mins.KeyEstudiante = swls.KeyEstudiante)`;

function perStudent(f: Resolved) {
  const p: Params = {};
  const conds = baseConds(f, p);
  const sql = `-- Drivers: una fila por estudiante para la correlación de Spearman
${studentTables(conds)}
WITH ${EST}
SELECT * FROM est${opt()}`;
  return { sql, p };
}

/** Los tramos de cada hábito son los del semáforo de su KPI (CONFIG_KPI): malo, regular y bueno. */
export const TRAMOS = [
  { variable: 'HorasSemana', kpi: 'KPI-06' },
  { variable: 'DiasActividadFisica', kpi: 'KPI-07' },
  { variable: 'ValoracionInteraccion', kpi: 'KPI-09' },
] as const;

function tramos(f: Resolved) {
  const p: Params = {};
  const conds = baseConds(f, p);
  const parte = ({ variable, kpi }: (typeof TRAMOS)[number]) => `  SELECT variable = '${variable}', tramo = fn.estado, n = COUNT(*), swls = CAST(AVG(e.PuntajeSWLS) AS DECIMAL(9,2))
  FROM est e CROSS APPLY (SELECT estado = dbo.fn_Semaforo('${kpi}', CAST(e.${variable} AS DECIMAL(9,2)))) fn
  WHERE e.${variable} IS NOT NULL
  GROUP BY fn.estado`;
  const sql = `-- Drivers: SWLS promedio según el semáforo de cada hábito (KPI-06, KPI-07 y KPI-09)
${studentTables(conds)}
WITH ${EST}
${TRAMOS.map(parte).join('\n  UNION ALL\n')}${opt()}`;
  return { sql, p };
}

export async function drivers(filters: Filters) {
  const f = await defaults(filters);
  const v = ranking('vinculo', f), a = ranking('actividad', f), s = perStudent(f), tr = tramos(f);
  const [vinculos, actividades, students, tramoRows] = await Promise.all([
    query<any>(martPool, v.sql, v.p), query<any>(martPool, a.sql, a.p), query<any>(martPool, s.sql, s.p), query<any>(martPool, tr.sql, tr.p),
  ]);
  const small = students.length < config.k;
  const matrix = DRIVER_VARS.map((x) => DRIVER_VARS.map((y) => {
    if (small) return null;
    const pairs = students.filter((r) => r[x] !== null && r[y] !== null);
    const rho = spearman(pairs.map((r) => r[x]), pairs.map((r) => r[y]));
    return rho === null ? null : Math.round(rho * 1000) / 1000;
  }));
  const safe = (rows: any[]) => rows.filter((r) => !hidden(r.n, config.k));
  const orden = ['Malo', 'Regular', 'Bueno'];
  const swlsRow = DRIVER_VARS.indexOf('PuntajeSWLS');
  const habitos = TRAMOS.map(({ variable, kpi }) => ({
    variable, kpi, rho: small ? null : matrix[swlsRow]![DRIVER_VARS.indexOf(variable)] ?? null,
    tramos: tramoRows.filter((r) => r.variable === variable && r.tramo && !hidden(r.n, config.k))
      .map((r) => ({ tramo: r.tramo as string, n: r.n as number, swls: r.swls as number }))
      .sort((x, y) => orden.indexOf(x.tramo) - orden.indexOf(y.tramo)),
  }));
  return {
    periodo: f.periodo, n: students.length, suppressed: small, vars: DRIVER_VARS, matrix,
    vinculos: safe(vinculos), actividades: safe(actividades), habitos: small ? [] : habitos,
    sql: [showSql(v.sql, v.p), showSql(a.sql, a.p), showSql(s.sql, s.p), showSql(tr.sql, tr.p)],
  };
}
