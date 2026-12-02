/** Los 8 reportes de gestión del informe. Cada celda es Σmedida ÷ Σconteo calculado en SQL sobre el mart. */
import { config } from '../config.js';
import { martPool, query, showSql, type Params } from './db.js';
import { baseConds, where, type Filters } from './filters.js';
import { hidden } from './kanon.js';
import { configKpi, defaults, type ConfigKpi, type Resolved } from './kpi.js';
import { CLOSED_WEEK, FACTS, fromFact, MESES, MONTHS, type Fact } from './model.js';
import { estado, round2, type Estado } from './semaforo.js';

export interface Cell { v: number | string | null; e?: Estado | null; sup?: boolean; signed?: boolean; int?: boolean; hint?: string }
export interface Row { type: 'group' | 'data' | 'subtotal' | 'total'; label: string; cells: Record<string, Cell> }
export interface Block { title: string; subtitle: string; colGroup: string; rowHeader: string; columns: { key: string; label: string; kpi?: string }[]; rows: Row[] }
export interface Report { n: number; title: string; periodo: string; medicion: number | null; blocks: Block[]; note: string; measures: string[]; sql: string[] }
type Built = Omit<Report, 'n' | 'periodo' | 'sql'>;

type Ctx = Resolved & { cfg: Record<string, ConfigKpi>; sql: string[]; es: boolean };
const L = (c: Ctx, es: string, en: string) => (c.es ? es : en);

async function run<T = any>(c: Ctx, title: string, text: string, p: Params): Promise<T[]> {
  c.sql.push(showSql(`-- ${title}\n${text}`, p));
  return query<T>(martPool, text, p);
}
const sub = (c: Ctx, medicion: number | null) =>
  `${L(c, 'Período', 'Term')}: ${c.periodo}${medicion ? `, ${L(c, 'Medición', 'Wave')} ${medicion}` : ''} · ${c.escuela ?? c.facultad ?? L(c, 'Todas las escuelas', 'All schools')}`;

interface Rec { [k: string]: any; v: number | null; n: number; gc: number }

/** Agregación con GROUPING SETS: filas jerárquicas (0 a 2 niveles) × una columna opcional, con todos sus subtotales. */
async function cube(c: Ctx, title: string, fact: Fact, rows: string[], col: string | null, measures: string, conds: string[], p: Params) {
  const sets: string[] = [];
  for (let depth = rows.length; depth >= 0; depth--) {
    if (col) sets.push(`(${[...rows.slice(0, depth), col].join(', ')})`);
    sets.push(`(${rows.slice(0, depth).join(', ')})`);
  }
  const sel = [
    ...rows.map((x, i) => `r${i} = ${x}, g${i} = GROUPING(${x})`),
    col ? `col = ${col}, gc = GROUPING(${col})` : 'gc = 1',
    measures, 'n = COUNT(DISTINCT h.KeyEstudiante)',
  ].join(',\n       ');
  const group = rows.length || col ? `\nGROUP BY GROUPING SETS (${sets.join(', ')})` : '';
  const data = await run<Rec>(c, title, `SELECT ${sel}\nFROM ${fromFact(fact)}\n${where(conds)}${group}`, p);
  /** keys: valores de los niveles de fila (menos = subtotal); colValue omitido = columna Total. */
  const get = (keys: (string | number)[], colValue?: string | number) => data.find((d) =>
    rows.every((_, i) => (i < keys.length ? d[`g${i}`] === 0 && String(d[`r${i}`]) === String(keys[i]) : d[`g${i}`] === 1))
    && (colValue === undefined ? d.gc === 1 : d.gc === 0 && String(d.col) === String(colValue)));
  return { data, get };
}

const ratio = (num: string, den: string) => `v = CAST(SUM(h.${num}) * 1.0 / NULLIF(SUM(h.${den}), 0) AS DECIMAL(9,2))`;

function cell(c: Ctx, r: Rec | undefined, kpi?: string, extra: Partial<Cell> = {}): Cell {
  if (!r || r.n === 0) return { v: null };
  if (hidden(r.n, config.k)) return { v: null, sup: true };
  return { v: r.v, ...(kpi ? { e: estado(r.v, c.cfg[kpi]) } : {}), ...extra };
}
/** Celdas de conteo: sin filas es 0; grupos de 1 a k-1 estudiantes se ocultan. */
const count = (r: Rec | undefined): Cell => (!r || r.n === 0 ? { v: 0, int: true } : hidden(r.n, config.k) ? { v: null, sup: true } : { v: r.v, int: true });

async function schools(c: Ctx) {
  const p: Params = {};
  const conds: string[] = [];
  if (c.facultad) { conds.push('Facultad = @facultad'); p.facultad = c.facultad; }
  if (c.escuela) { conds.push('Escuela = @escuela'); p.escuela = c.escuela; }
  const rows = await query<{ Facultad: string; Escuela: string }>(martPool,
    `SELECT Facultad, Escuela FROM DimProgramaAcademico ${where(conds)} ORDER BY Facultad DESC, id_escuela`, p);
  const by = new Map<string, string[]>();
  for (const r of rows) by.set(r.Facultad, [...(by.get(r.Facultad) ?? []), r.Escuela]);
  return [...by.entries()];
}

/** Filas Facultad → Escuela con promedio por facultad y general. */
async function schoolRows(c: Ctx, build: (keys: string[]) => Record<string, Cell>): Promise<Row[]> {
  const out: Row[] = [];
  for (const [fac, list] of await schools(c)) {
    out.push({ type: 'group', label: fac, cells: {} });
    for (const e of list) out.push({ type: 'data', label: e, cells: build([fac, e]) });
    out.push({ type: 'subtotal', label: `${L(c, 'Promedio', 'Average')} ${fac}`, cells: build([fac]) });
  }
  out.push({ type: 'total', label: L(c, 'Promedio general', 'Overall average'), cells: build([]) });
  return out;
}

const EDADES = ['18 a 20', '21 a 23', '24 o más'];
const INGRESOS = ['Bajo', 'Medio', 'Alto', 'No informa'];
const VINCULOS = ['Familia', 'Amistades', 'Pareja', 'Compañeros de estudio'];
const MODS = ['Presencial', 'Virtual'];
const ACTS: [string, string[]][] = [['Actividad física', ['Caminata', 'Deporte colectivo', 'Gimnasio']], ['Autocuidado', ['Yoga o estiramiento', 'Meditación o respiración']]];
const INTENS = ['Leve', 'Moderada', 'Vigorosa'];
const SEXOS = ['F', 'M'];
const OLAS = [1, 2, 3];
const DOMINIOS = ['Satisfacción', 'Afecto', 'Florecimiento'];
const EN: Record<string, string> = {
  '18 a 20': '18–20', '21 a 23': '21–23', '24 o más': '24+', Bajo: 'Low', Medio: 'Middle', Alto: 'High', 'No informa': 'Not reported',
  Familia: 'Family', Amistades: 'Friends', Pareja: 'Partner', 'Compañeros de estudio': 'Classmates', Presencial: 'In person', Virtual: 'Online',
  'Actividad física': 'Physical activity', Autocuidado: 'Self-care', Caminata: 'Walking', 'Deporte colectivo': 'Team sport', Gimnasio: 'Gym',
  'Yoga o estiramiento': 'Yoga or stretching', 'Meditación o respiración': 'Meditation or breathing', Leve: 'Light', Moderada: 'Moderate', Vigorosa: 'Vigorous',
  Abierto: 'Open', 'En contacto': 'In contact', Derivado: 'Referred', Cerrado: 'Closed', Interacción: 'Interaction', Actividad: 'Activity', Apoyo: 'Support',
  Regla: 'System rule', IA: 'Artificial intelligence', 'Aplicó': 'Applied', 'No aplicó': 'Did not apply', 'Sin recomendaciones': 'No recommendations',
  Satisfacción: 'Satisfaction', Afecto: 'Affect', Florecimiento: 'Flourishing', Nueva: 'New', Vista: 'Seen', Aplicada: 'Applied', Descartada: 'Dismissed',
};
const tx = (c: Ctx, v: string) => (c.es ? v : EN[v] ?? v);
const sexo = (c: Ctx, s: string) => (s === 'F' ? L(c, 'Femenino', 'Female') : L(c, 'Masculino', 'Male'));
const cols = (keys: string[], label: (k: string) => string) => [...keys.map((k) => ({ key: k, label: label(k) })), { key: 'total', label: 'Total' }];
const wave = (c: Ctx) => (k: string) => `${L(c, 'Medición', 'Wave')} ${k}`;
const byCols = <T extends string | number>(keys: T[], f: (col?: T) => Cell): Record<string, Cell> =>
  Object.fromEntries([...keys.map((k) => [String(k), f(k)]), ['total', f(undefined)]]);

/* 1. Satisfacción con la vida por escuela, edad, ciclo e ingreso */
async function r1(c: Ctx): Promise<Built> {
  const med = c.ola ?? c.ultima;
  const p: Params = {}; const conds = [...baseConds(c, p), `${FACTS.bienestar.ola} = @ola`]; p.ola = med;
  const m = ratio('PuntajeSWLS', 'NroEncuestas');
  const a = await cube(c, 'Reporte 1, bloque A: SWLS por escuela y rango de edad', 'bienestar', ['p.Facultad', 'p.Escuela'], 'e.RangoEdad', m, conds, p);
  const b = await cube(c, 'Reporte 1, bloque B: SWLS por ciclo y rango de ingreso', 'bienestar', ['e.CicloEstudios'], 'e.RangoIngreso', m, conds, p);
  const rowsB: Row[] = [
    ...Array.from({ length: 10 }, (_, i) => i + 1).map((cy): Row => ({ type: 'data', label: `${L(c, 'Ciclo', 'Cycle')} ${cy}`, cells: byCols(INGRESOS, (k) => cell(c, b.get([cy], k), 'KPI-01')) })),
    { type: 'total', label: L(c, 'Promedio general', 'Overall average'), cells: byCols(INGRESOS, (k) => cell(c, b.get([], k), 'KPI-01')) },
  ];
  return {
    medicion: med, measures: ['PuntajeSWLS', 'NroEncuestas'],
    title: L(c, 'Satisfacción con la vida por escuela, edad, ciclo e ingreso', 'Life satisfaction by school, age, cycle and income'),
    note: L(c, 'Puntaje SWLS de 5 a 35 (ΣPuntajeSWLS ÷ ΣNroEncuestas). Los totales son promedios ponderados; el color es el semáforo del KPI-01.', 'SWLS score 5–35 (ΣPuntajeSWLS ÷ ΣNroEncuestas). Totals are weighted averages; colour is the KPI-01 light.'),
    blocks: [
      { title: L(c, 'RESUMEN DE SATISFACCIÓN CON LA VIDA (SWLS)', 'LIFE SATISFACTION SUMMARY (SWLS)'), subtitle: sub(c, med), colGroup: L(c, 'Rango de edad (años)', 'Age range (years)'), rowHeader: L(c, 'Escuela', 'School'),
        columns: cols(EDADES, (k) => tx(c, k)), rows: await schoolRows(c, (keys) => byCols(EDADES, (k) => cell(c, a.get(keys, k), 'KPI-01'))) },
      { title: L(c, 'SATISFACCIÓN CON LA VIDA POR CICLO Y RANGO DE INGRESO', 'LIFE SATISFACTION BY CYCLE AND INCOME RANGE'), subtitle: sub(c, med), colGroup: L(c, 'Rango de ingreso familiar', 'Family income range'), rowHeader: L(c, 'Ciclo de estudios', 'Study cycle'),
        columns: cols(INGRESOS, (k) => tx(c, k)), rows: rowsB },
    ],
  };
}

/* 2. Evolución del bienestar por medición */
async function r2base(c: Ctx): Promise<Built> {
  const p: Params = {}; const conds = [...baseConds(c, p), 'c.OlaMedicion IS NOT NULL'];
  const a = await cube(c, 'Reporte 2, bloque A: SWLS por escuela y medición (incluye la variación individual media)', 'bienestar', ['p.Facultad', 'p.Escuela'], FACTS.bienestar.ola,
    `${ratio('PuntajeSWLS', 'NroEncuestas')}, variacionIndividual = CAST(AVG(h.VariacionPuntajeSWLS * 1.0) AS DECIMAL(9,2))`, conds, p);
  const b = await cube(c, 'Reporte 2, bloque B: índice de seguimiento por escuela y medición', 'bienestar', ['p.Facultad', 'p.Escuela'], FACTS.bienestar.ola, ratio('AlertaBienestar', 'NroEncuestas'), conds, p);
  const last = OLAS.filter((o) => a.get([], o)).at(-1) ?? 1, prev = last - 1;
  const mcols = OLAS.map((o) => ({ key: String(o), label: wave(c)(String(o)) }));
  const label: Record<Estado, string> = { bueno: L(c, 'Bueno', 'Good'), regular: 'Regular', malo: L(c, 'Malo', 'Poor') };
  const build = (cb: typeof a, kpi: string, withState: boolean) => (keys: string[]) => {
    const cells: Record<string, Cell> = {};
    for (const o of OLAS) cells[String(o)] = cell(c, cb.get(keys, o), !withState && o === last ? kpi : undefined);
    const x = cells[String(last)]?.v, y = cells[String(prev)]?.v;
    const hint = withState ? cb.get(keys, last)?.variacionIndividual : null;
    cells.var = typeof x === 'number' && typeof y === 'number'
      ? { v: round2(x - y), signed: true, ...(hint !== null && hint !== undefined ? { hint: `VariacionPuntajeSWLS (${L(c, 'media individual', 'individual mean')}): ${hint}` } : {}) }
      : { v: null };
    if (withState) { const e = estado(typeof x === 'number' ? x : null, c.cfg[kpi]); cells.estado = { v: e ? label[e] : null, e }; }
    return cells;
  };
  const varLabel = `${L(c, 'Variación', 'Change')} (M${last} − M${Math.max(prev, 1)})`;
  return {
    medicion: null, measures: ['PuntajeSWLS', 'NroEncuestas', 'VariacionPuntajeSWLS', 'AlertaBienestar'],
    title: L(c, 'Evolución del bienestar por medición', 'Wellbeing trend by wave'),
    note: L(c, `La variación es la Medición ${last} menos la ${Math.max(prev, 1)} y no tiene semáforo; el estado es el semáforo del KPI-01 en la Medición ${last}. Segundo bloque: ΣAlertaBienestar ÷ ΣNroEncuestas, con el semáforo del KPI-08 en la Medición ${last}.`,
      `Change is wave ${last} minus wave ${Math.max(prev, 1)} and has no light; status is the KPI-01 light in wave ${last}. Second block: ΣAlertaBienestar ÷ ΣNroEncuestas, with the KPI-08 light in wave ${last}.`),
    blocks: [
      { title: L(c, 'SEGUIMIENTO DE LA SATISFACCIÓN CON LA VIDA POR MEDICIÓN', 'LIFE SATISFACTION BY WAVE'), subtitle: sub(c, null), colGroup: L(c, 'Medición', 'Wave'), rowHeader: L(c, 'Escuela', 'School'),
        columns: [...mcols, { key: 'var', label: varLabel }, { key: 'estado', label: L(c, 'Estado', 'Status') }], rows: await schoolRows(c, build(a, 'KPI-01', true)) },
      { title: L(c, 'ÍNDICE DE SEGUIMIENTO POR MEDICIÓN', 'FOLLOW-UP INDEX BY WAVE'), subtitle: sub(c, null), colGroup: L(c, 'Medición', 'Wave'), rowHeader: L(c, 'Escuela', 'School'),
        columns: [...mcols, { key: 'var', label: varLabel }], rows: await schoolRows(c, build(b, 'KPI-08', false)) },
    ],
  };
}

/** Bloque C del reporte 2: cuántos mejoran, se mantienen o empeoran respecto de la medición anterior (KPI-05). */
async function r2(c: Ctx): Promise<Built> {
  const base = await r2base(c);
  const p: Params = {}; const conds = [...baseConds(c, p), 'c.OlaMedicion IS NOT NULL'];
  const q = await cube(c, 'Reporte 2, bloque C: cambio del SWLS entre mediciones (KPI-05)', 'bienestar', ['nb.CategoriaCambio'], FACTS.bienestar.ola,
    `v = SUM(h.NroEncuestas), conv = SUM(h.NroConVariacion), idx = CAST(SUM(h.CambioSWLS) * 1.0 / NULLIF(SUM(h.NroConVariacion), 0) AS DECIMAL(9,2))`, conds, p);
  const counts = (key: string) => byCols(OLAS, (o) => count(q.get([key], o)));
  const rows: Row[] = [
    { type: 'data', label: L(c, 'Mejoraron', 'Improved'), cells: counts('Mejora') },
    { type: 'data', label: L(c, 'Se mantuvieron', 'Stayed the same'), cells: counts('Estable') },
    { type: 'data', label: L(c, 'Empeoraron', 'Worsened'), cells: counts('Deterioro') },
    { type: 'subtotal', label: L(c, 'Con medición previa', 'With a previous wave'), cells: byCols(OLAS, (o) => { const r = q.get([], o); return r ? count({ ...r, v: r.conv }) : { v: 0, int: true }; }) },
    { type: 'total', label: L(c, 'KPI-05 Índice de cambio neto', 'KPI-05 Net change index'), cells: byCols(OLAS, (o) => { const r = q.get([], o); return cell(c, r && { ...r, v: r.idx }, 'KPI-05', { signed: true }); }) },
  ];
  base.blocks.push({ title: L(c, 'CAMBIO DEL SWLS ENTRE MEDICIONES', 'SWLS CHANGE BETWEEN WAVES'), subtitle: sub(c, null), colGroup: L(c, 'Medición', 'Wave'), rowHeader: L(c, 'Cambio relevante respecto de la medición anterior', 'Relevant change vs previous wave'),
    columns: cols(OLAS.map(String), wave(c)), rows });
  base.measures = [...base.measures, 'CambioSWLS', 'NroConVariacion'];
  base.note += ' ' + L(c, 'Bloque C: mejora o deterioro es un cambio del SWLS de CAMBIO_RELEVANTE puntos o más; KPI-05 = ΣCambioSWLS ÷ ΣNroConVariacion (de −1 a +1). La primera medición no tiene con qué compararse.',
    'Block C: improvement or decline is an SWLS change of CAMBIO_RELEVANTE points or more; KPI-05 = ΣCambioSWLS ÷ ΣNroConVariacion (−1 to +1). The first wave has nothing to compare with.');
  return base;
}

/** Drill-across: numerador de un hecho (solo semanas cerradas) ÷ semanas cerradas, por una dimensión del estudiante. */
async function perWeek(c: Ctx, title: string, fact: Fact, measure: string, rows: string[], col: 'e.RangoEdad' | 'e.Sexo') {
  const p: Params = {}; const conds = baseConds(c, p);
  if (c.ola) { conds.push('c.MedicionHabitos = @ola'); p.ola = c.ola; }
  const sets: string[] = [];
  for (let d = rows.length; d >= 0; d--) sets.push(`(${[...rows.slice(0, d), col].join(', ')})`, `(${rows.slice(0, d).join(', ')})`);
  const data = await run<any>(c, title, `WITH semanas AS (
  SELECT col = ${col}, gc = GROUPING(${col}), den = SUM(h.NroRegistrosSemana), n = COUNT(DISTINCT h.KeyEstudiante)
  FROM ${fromFact('habito')}
  ${where(conds)}
  GROUP BY GROUPING SETS ((${col}), ())
), medida AS (
  SELECT ${rows.map((x, i) => `r${i} = ${x}, g${i} = GROUPING(${x})`).join(', ')},
         col = ${col}, gc = GROUPING(${col}), num = SUM(h.${measure})
  FROM ${fromFact(fact)}
  ${where([...conds, CLOSED_WEEK])}
  GROUP BY GROUPING SETS (${sets.join(', ')})
)
SELECT m.*, s.den, s.n, v = CAST(m.num * 1.0 / NULLIF(s.den, 0) AS DECIMAL(9,2))
FROM medida m
JOIN semanas s ON s.gc = m.gc AND (m.gc = 1 OR s.col = m.col)`, p);
  const students = new Map<string, number>(data.map((d) => [d.gc ? '*' : String(d.col), d.n]));
  return (keys: string[], colValue?: string): Cell => {
    const r = data.find((d) => rows.every((_, i) => (i < keys.length ? d[`g${i}`] === 0 && d[`r${i}`] === keys[i] : d[`g${i}`] === 1))
      && (colValue === undefined ? d.gc === 1 : d.gc === 0 && d.col === colValue));
    if (r) return cell(c, r);
    const n = students.get(colValue ?? '*');
    return n ? (hidden(n, config.k) ? { v: null, sup: true } : { v: 0 }) : { v: null };
  };
}

/* 3. Interacción social significativa */
async function r3(c: Ctx): Promise<Built> {
  const a = await perWeek(c, 'Reporte 3, bloque A: horas significativas por semana (drill-across Hecho_Interaccion / Hecho_HabitoSemanal)', 'interaccion', 'HorasSignificativas', ['i.Modalidad', 'i.TipoVinculo'], 'e.RangoEdad');
  const p: Params = {}; const conds = baseConds(c, p);
  if (c.ola) { conds.push('c.MedicionHabitos = @ola'); p.ola = c.ola; }
  const b = await cube(c, 'Reporte 3, bloque B: valoración promedio por vínculo y sexo', 'interaccion', ['i.TipoVinculo'], 'e.Sexo', ratio('ValoracionInteraccion', 'NroInteracciones'), conds, p);
  const rowsA: Row[] = [];
  for (const m of MODS) {
    rowsA.push({ type: 'group', label: tx(c, m), cells: {} });
    for (const v of VINCULOS) rowsA.push({ type: 'data', label: tx(c, v), cells: byCols(EDADES, (k) => a([m, v], k)) });
    rowsA.push({ type: 'subtotal', label: `Total ${tx(c, m)}`, cells: byCols(EDADES, (k) => a([m], k)) });
  }
  rowsA.push({ type: 'total', label: L(c, 'Total horas por semana', 'Total hours per week'), cells: byCols(EDADES, (k) => a([], k)) });
  const rowsB: Row[] = [
    ...VINCULOS.map((v): Row => ({ type: 'data', label: tx(c, v), cells: byCols(SEXOS, (k) => cell(c, b.get([v], k), 'KPI-06')) })),
    { type: 'total', label: L(c, 'Valoración promedio', 'Average rating'), cells: byCols(SEXOS, (k) => cell(c, b.get([], k), 'KPI-06')) },
  ];
  return {
    medicion: c.ola ?? null, measures: ['HorasSignificativas', 'NroRegistrosSemana', 'ValoracionInteraccion', 'NroInteracciones'],
    title: L(c, 'Interacción social significativa', 'Meaningful social interaction'),
    note: L(c, 'Bloque A: horas por semana por estudiante de interacciones valoradas con 4 o 5 (ΣHorasSignificativas ÷ ΣNroRegistrosSemana, semanas cerradas); los subtotales son sumas y la columna Total es el promedio ponderado. Bloque B: ΣValoracionInteraccion ÷ ΣNroInteracciones.',
      'Block A: weekly hours per student of interactions rated 4 or 5 (ΣHorasSignificativas ÷ ΣNroRegistrosSemana, closed weeks); subtotals are sums and Total is the weighted average. Block B: ΣValoracionInteraccion ÷ ΣNroInteracciones.'),
    blocks: [
      { title: L(c, 'RESUMEN DE INTERACCIÓN SOCIAL SIGNIFICATIVA', 'MEANINGFUL SOCIAL INTERACTION SUMMARY'), subtitle: sub(c, c.ola ?? null), colGroup: L(c, 'Rango de edad (años)', 'Age range (years)'), rowHeader: L(c, 'Modalidad y vínculo', 'Mode and tie'),
        columns: cols(EDADES, (k) => tx(c, k)), rows: rowsA },
      { title: L(c, 'CALIDAD DE LA INTERACCIÓN POR TIPO DE VÍNCULO', 'INTERACTION QUALITY BY TIE'), subtitle: sub(c, c.ola ?? null), colGroup: L(c, 'Sexo', 'Sex'), rowHeader: L(c, 'Valoración (1 a 5)', 'Rating (1–5)'),
        columns: cols(SEXOS, (k) => sexo(c, k)), rows: rowsB },
    ],
  };
}

/* 4. Actividad física y autocuidado */
async function r4(c: Ctx): Promise<Built> {
  const a = await perWeek(c, 'Reporte 4, bloque A: minutos por semana por actividad (drill-across)', 'actividad', 'MinutosActividad', ['a.TipoActividad', 'a.Actividad'], 'e.RangoEdad');
  const b = await perWeek(c, 'Reporte 4, bloque B: minutos por semana por intensidad (drill-across)', 'actividad', 'MinutosActividad', ['a.Intensidad'], 'e.Sexo');
  const rowsA: Row[] = [];
  for (const [tipo, list] of ACTS) {
    rowsA.push({ type: 'group', label: tx(c, tipo), cells: {} });
    for (const x of list) rowsA.push({ type: 'data', label: tx(c, x), cells: byCols(EDADES, (k) => a([tipo, x], k)) });
    rowsA.push({ type: 'subtotal', label: L(c, `Minutos de ${tipo.toLowerCase()}`, `${tx(c, tipo)} minutes`), cells: byCols(EDADES, (k) => a([tipo], k)) });
  }
  rowsA.push({ type: 'total', label: L(c, 'Minutos por semana', 'Minutes per week'), cells: byCols(EDADES, (k) => a([], k)) });
  const rowsB: Row[] = [
    ...INTENS.map((x): Row => ({ type: 'data', label: tx(c, x), cells: byCols(SEXOS, (k) => b([x], k)) })),
    { type: 'total', label: L(c, 'Minutos por semana', 'Minutes per week'), cells: byCols(SEXOS, (k) => b([], k)) },
  ];
  return {
    medicion: c.ola ?? null, measures: ['MinutosActividad', 'NroRegistrosSemana'],
    title: L(c, 'Actividad física y autocuidado', 'Physical activity and self-care'),
    note: L(c, 'Minutos por semana por estudiante (ΣMinutosActividad ÷ ΣNroRegistrosSemana, semanas cerradas). El total es el mismo en los dos bloques.', 'Weekly minutes per student (ΣMinutosActividad ÷ ΣNroRegistrosSemana, closed weeks). Both blocks share the same total.'),
    blocks: [
      { title: L(c, 'RESUMEN DE ACTIVIDAD FÍSICA Y AUTOCUIDADO', 'PHYSICAL ACTIVITY AND SELF-CARE SUMMARY'), subtitle: sub(c, c.ola ?? null), colGroup: L(c, 'Rango de edad (años)', 'Age range (years)'), rowHeader: L(c, 'Actividad', 'Activity'),
        columns: cols(EDADES, (k) => tx(c, k)), rows: rowsA },
      { title: L(c, 'MINUTOS DE ACTIVIDAD POR INTENSIDAD', 'ACTIVITY MINUTES BY INTENSITY'), subtitle: sub(c, c.ola ?? null), colGroup: L(c, 'Sexo', 'Sex'), rowHeader: L(c, 'Intensidad', 'Intensity'),
        columns: cols(SEXOS, (k) => sexo(c, k)), rows: rowsB },
    ],
  };
}

/* 5. Seguimiento semanal por mes */
async function r5(c: Ctx): Promise<Built> {
  const p: Params = {}; const conds = baseConds(c, p);
  if (c.ola) { conds.push('c.MedicionHabitos = @ola'); p.ola = c.ola; }
  const mes = 'MONTH(c.InicioSemana)', sem = '(DAY(c.InicioSemana) - 1) / 7 + 1';
  const h = await cube(c, 'Reporte 5: horas semanales de interacción significativa por semana del mes', 'habito', [mes], sem, ratio('HorasSemana', 'NroRegistrosSemana'), conds, p);
  const d = await cube(c, 'Reporte 5: días semanales de actividad física por semana del mes', 'habito', [mes], sem, ratio('DiasActividadFisica', 'NroRegistrosSemana'), conds, p);
  const months = [...new Set(h.data.filter((x) => x.g0 === 0).map((x) => x.r0 as number))].sort((x, y) => x - y);
  const weeks = [...new Set(h.data.filter((x) => x.gc === 0).map((x) => x.col as number))].sort((x, y) => x - y);
  const rows: Row[] = [];
  for (const [cb, kpi, title] of [
    [h, 'KPI-05', L(c, 'Horas semanales de interacción social significativa', 'Weekly hours of meaningful interaction')],
    [d, 'KPI-07', L(c, 'Días semanales de actividad física', 'Weekly days of physical activity')]] as const) {
    rows.push({ type: 'group', label: title, cells: {} });
    const cells = (keys: number[]) => byCols(weeks, (w) => cell(c, cb.get(keys, w), kpi));
    for (const m of months) rows.push({ type: 'data', label: (c.es ? MESES : MONTHS)[m - 1]!, cells: cells([m]) });
    rows.push({ type: 'total', label: L(c, 'Promedio del periodo', 'Term average'), cells: cells([]) });
  }
  return {
    medicion: c.ola ?? null, measures: ['HorasSemana', 'DiasActividadFisica', 'NroRegistrosSemana'],
    title: L(c, 'Seguimiento semanal', 'Weekly follow-up'),
    note: L(c, 'ΣHorasSemana ÷ ΣNroRegistrosSemana y ΣDiasActividadFisica ÷ ΣNroRegistrosSemana. La semana empieza el lunes y pertenece al mes de ese lunes.', 'ΣHorasSemana ÷ ΣNroRegistrosSemana and ΣDiasActividadFisica ÷ ΣNroRegistrosSemana. Weeks start on Monday and belong to that Monday’s month.'),
    blocks: [{ title: L(c, 'SEGUIMIENTO SEMANAL DE INTERACCIÓN Y ACTIVIDAD FÍSICA', 'WEEKLY INTERACTION AND PHYSICAL ACTIVITY'), subtitle: sub(c, c.ola ?? null), colGroup: L(c, 'Semana del mes', 'Week of month'), rowHeader: L(c, 'Mes', 'Month'),
      columns: [...weeks.map((w) => ({ key: String(w), label: `${L(c, 'Semana', 'Week')} ${w}` })), { key: 'total', label: L(c, 'Promedio', 'Average') }], rows }],
  };
}

/* 6. Bienestar integral por escuela */
async function r6(c: Ctx): Promise<Built> {
  const med = c.ola ?? c.ultima;
  const p: Params = {}; const conds = [...baseConds(c, p), `${FACTS.bienestar.ola} = @ola`]; p.ola = med;
  const ms: [string, string, string][] = [
    ['KPI-01', 'PuntajeSWLS', L(c, 'Satisfacción (SWLS)', 'Satisfaction (SWLS)')], ['KPI-02', 'BalanceAfectivo', L(c, 'Balance afectivo', 'Affect balance')],
    ['KPI-03', 'PuntajeFlorecimiento', L(c, 'Florecimiento', 'Flourishing')], ['KPI-04', 'BienestarSuficiente', L(c, 'Índice de bienestar suficiente', 'Sufficient wellbeing index')],
    ['KPI-05', 'CambioSWLS', L(c, 'Índice de cambio neto', 'Net change index')], ['KPI-08', 'AlertaBienestar', L(c, 'Índice de alerta', 'Alert index')]];
  const q = await cube(c, 'Reporte 6: bienestar integral por escuela (KPI-01 a KPI-05 y KPI-08)', 'bienestar', ['p.Facultad', 'p.Escuela'], null,
    ms.map(([, m]) => `${m} = CAST(SUM(h.${m}) * 1.0 / NULLIF(SUM(h.${m === 'CambioSWLS' ? 'NroConVariacion' : 'NroEncuestas'}), 0) AS DECIMAL(9,2))`).join(',\n       '), conds, p);
  return {
    medicion: med, measures: ['PuntajeSWLS', 'BalanceAfectivo', 'PuntajeFlorecimiento', 'BienestarSuficiente', 'CambioSWLS', 'NroConVariacion', 'AlertaBienestar', 'NroEncuestas'],
    title: L(c, 'Bienestar integral por escuela', 'Overall wellbeing by school'),
    note: L(c, 'Cada columna es la suma de su medida entre ΣNroEncuestas; el color es el semáforo del KPI. En el índice de alerta, menor es mejor; el cambio neto usa ΣNroConVariacion.', 'Each column is its measure sum over ΣNroEncuestas; colour is the KPI light. For the alert index, lower is better; net change uses ΣNroConVariacion.'),
    blocks: [{ title: L(c, 'RESUMEN DE BIENESTAR INTEGRAL', 'OVERALL WELLBEING SUMMARY'), subtitle: sub(c, med), colGroup: L(c, 'Indicador', 'Indicator'), rowHeader: L(c, 'Escuela', 'School'),
      columns: ms.map(([kpi, key, label]) => ({ key, label, kpi })),
      rows: await schoolRows(c, (keys) => { const r = q.get(keys); return Object.fromEntries(ms.map(([kpi, m]) => [m, cell(c, r && { ...r, v: r[m] }, kpi, { signed: m === 'BalanceAfectivo' })])); }) }],
  };
}

/* 7. Encuestas según el nivel de bienestar y suficiencia por dominio */
async function r7(c: Ctx): Promise<Built> {
  const p: Params = {}; const conds = [...baseConds(c, p), 'c.OlaMedicion IS NOT NULL'];
  const q = await cube(c, 'Reporte 7, bloque A: encuestas por nivel de bienestar y medición', 'bienestar', ['nb.CategoriaBienestar', 'nb.DominiosSuficientes'], FACTS.bienestar.ola, 'v = SUM(h.NroEncuestas)', conds, p);
  const cells = (keys: (string | number)[]) => byCols(OLAS, (o) => count(q.get(keys, o)));
  const dom = (d: number) => (d === 0 ? L(c, 'Ningún dominio suficiente', 'No sufficient domain') : d === 1 ? L(c, '1 dominio suficiente', '1 sufficient domain') : L(c, `${d} dominios suficientes`, `${d} sufficient domains`));
  const rows: Row[] = [];
  for (const [cat, doms, title, total] of [
    ['Suficiente', [3, 2], L(c, 'Bienestar suficiente', 'Sufficient wellbeing'), L(c, 'Total con bienestar suficiente', 'Total with sufficient wellbeing')],
    ['No suficiente', [1, 0], L(c, 'Bienestar no suficiente', 'Insufficient wellbeing'), L(c, 'Total con bienestar no suficiente', 'Total with insufficient wellbeing')]] as const) {
    rows.push({ type: 'group', label: title, cells: {} });
    for (const d of doms) rows.push({ type: 'data', label: dom(d), cells: cells([cat, d]) });
    rows.push({ type: 'subtotal', label: total, cells: cells([cat]) });
  }
  rows.push({ type: 'total', label: L(c, 'Total de encuestas', 'Total surveys'), cells: cells([]) });

  // Bloque B: suficiencia por dominio y medición
  const d = await cube(c, 'Reporte 7, bloque B: índice de suficiencia por dominio y medición', 'dominio', ['dd.Dominio'], FACTS.dominio.ola, ratio('DominioSuficiente', 'NroEvaluaciones'), conds, p);
  const rowsB: Row[] = [
    ...DOMINIOS.map((x): Row => ({ type: 'data', label: tx(c, x), cells: byCols(OLAS, (o) => cell(c, d.get([x], o))) })),
    { type: 'total', label: L(c, 'Todos los dominios', 'All domains'), cells: byCols(OLAS, (o) => cell(c, d.get([], o))) },
  ];
  // Bloque C: suficiencia por dominio y escuela en la medición elegida (¿qué dominio falla en cada escuela?)
  const med = c.ola ?? c.ultima;
  const p2: Params = {}; const conds2 = [...baseConds(c, p2), `${FACTS.dominio.ola} = @ola`]; p2.ola = med;
  const e = await cube(c, 'Reporte 7, bloque C: índice de suficiencia por escuela y dominio', 'dominio', ['p.Facultad', 'p.Escuela'], 'dd.Dominio', ratio('DominioSuficiente', 'NroEvaluaciones'), conds2, p2);
  return {
    medicion: null, measures: ['NroEncuestas', 'BienestarSuficiente', 'DominioSuficiente', 'NroEvaluaciones'],
    title: L(c, 'Encuestas según el nivel de bienestar', 'Surveys by wellbeing level'),
    note: L(c, 'Bloque A: ΣNroEncuestas por dominios suficientes; el total con bienestar suficiente entre el total es el KPI-04. Bloques B y C: ΣDominioSuficiente ÷ ΣNroEvaluaciones (de 0 a 1), es decir, en qué dominio falla la suficiencia.',
      'Block A: ΣNroEncuestas by sufficient domains; sufficient total over all is KPI-04. Blocks B and C: ΣDominioSuficiente ÷ ΣNroEvaluaciones (0 to 1), i.e. which domain fails sufficiency.'),
    blocks: [
      { title: L(c, 'ENCUESTAS SEGÚN EL NIVEL DE BIENESTAR', 'SURVEYS BY WELLBEING LEVEL'), subtitle: sub(c, null), colGroup: L(c, 'Medición', 'Wave'), rowHeader: L(c, 'Nivel', 'Level'),
        columns: cols(OLAS.map(String), wave(c)), rows },
      { title: L(c, 'SUFICIENCIA POR DOMINIO Y MEDICIÓN', 'SUFFICIENCY BY DOMAIN AND WAVE'), subtitle: sub(c, null), colGroup: L(c, 'Medición', 'Wave'), rowHeader: L(c, 'Dominio', 'Domain'),
        columns: cols(OLAS.map(String), wave(c)), rows: rowsB },
      { title: L(c, 'SUFICIENCIA POR ESCUELA Y DOMINIO', 'SUFFICIENCY BY SCHOOL AND DOMAIN'), subtitle: sub(c, med), colGroup: L(c, 'Dominio', 'Domain'), rowHeader: L(c, 'Escuela', 'School'),
        columns: cols(DOMINIOS, (k) => tx(c, k)), rows: await schoolRows(c, (keys) => byCols(DOMINIOS, (k) => cell(c, e.get(keys, k)))) },
    ],
  };
}

/* 8. Seguimientos y recomendaciones por medición */
async function r8(c: Ctx): Promise<Built> {
  const section = async (title: string, label: string, fact: Fact, dim: string, members: [string | number, string][], measure: string, totalLabel: string): Promise<Row[]> => {
    const p: Params = {}; const conds = baseConds(c, p);
    const q = await cube(c, title, fact, [dim], FACTS[fact].ola, `v = SUM(h.${measure})`, conds, p);
    const cells = (keys: (string | number)[]) => byCols(OLAS, (o) => count(q.get(keys, o)));
    return [{ type: 'group', label, cells: {} }, ...members.map(([k, l]): Row => ({ type: 'data', label: l, cells: cells([k]) })), { type: 'subtotal', label: totalLabel, cells: cells([]) }];
  };
  const reglas = await query<{ id_regla: number; MotivoAlerta: string }>(martPool, 'SELECT DISTINCT id_regla, MotivoAlerta FROM DimSeguimiento ORDER BY id_regla');
  const motivo = [L(c, 'Satisfacción baja (SWLS)', 'Low satisfaction (SWLS)'), L(c, 'Dominios insuficientes', 'Insufficient domains'), L(c, 'Caída del puntaje SWLS', 'SWLS score drop')];
  const m = (list: string[]) => list.map((x) => [x, tx(c, x)] as [string, string]);
  const ts = L(c, 'Total de seguimientos', 'Total follow-ups'), tr = L(c, 'Total de recomendaciones', 'Total recommendations');
  const rows = [
    ...(await section('Reporte 8: seguimientos según su estado', L(c, 'Seguimientos según su estado', 'Follow-ups by status'), 'seguimiento', 'ds.Estado', m(['Abierto', 'En contacto', 'Derivado', 'Cerrado']), 'NroSeguimientos', ts)),
    ...(await section('Reporte 8: seguimientos según el motivo de alerta', L(c, 'Seguimientos según el motivo de alerta', 'Follow-ups by alert reason'), 'seguimiento', 'ds.id_regla', reglas.map((r, i) => [r.id_regla, motivo[i] ?? r.MotivoAlerta] as [number, string]), 'NroSeguimientos', ts)),
    ...(await section('Reporte 8: recomendaciones según su categoría', L(c, 'Recomendaciones según su categoría', 'Recommendations by category'), 'recomendacion', 'dr.Categoria', m(['Interacción', 'Actividad', 'Autocuidado', 'Apoyo']), 'NroRecomendaciones', tr)),
    ...(await section('Reporte 8: recomendaciones según su origen', L(c, 'Recomendaciones según su origen', 'Recommendations by source'), 'recomendacion', 'dr.Origen', m(['Regla', 'IA']), 'NroRecomendaciones', tr)),
    ...(await section('Reporte 8: recomendaciones según su estado', L(c, 'Recomendaciones según su estado', 'Recommendations by status'), 'recomendacion', 'dr.Estado', m(['Nueva', 'Vista', 'Aplicada', 'Descartada']), 'NroRecomendaciones', tr)),
  ];
  for (const [fact, num, den, label] of [
    ['seguimiento', 'NroSeguimientosCerrados', 'NroSeguimientos', L(c, 'Índice de cierre de seguimientos', 'Follow-up closing index')],
    ['recomendacion', 'NroRecomendacionesAplicadas', 'NroRecomendaciones', L(c, 'Índice de aplicación de recomendaciones (declarado)', 'Recommendation uptake index (self-reported)')]] as const) {
    const p: Params = {}; const conds = baseConds(c, p);
    const q = await cube(c, `Reporte 8: ${label} por medición`, fact, [], FACTS[fact].ola, ratio(num, den), conds, p);
    rows.push({ type: 'total', label, cells: byCols(OLAS, (o) => cell(c, q.get([], o))) });
  }
  // Bloque B: ¿cambia distinto el SWLS de quienes aplicaron recomendaciones? (descriptivo, no causal)
  const p: Params = {}; const conds = [...baseConds(c, p), 'c.OlaMedicion IS NOT NULL'];
  const u = await cube(c, 'Reporte 8, bloque B: cambio neto según el uso de recomendaciones', 'bienestar', ['nb.UsoRecomendaciones'], FACTS.bienestar.ola,
    `conv = SUM(h.NroConVariacion), idx = CAST(SUM(h.CambioSWLS) * 1.0 / NULLIF(SUM(h.NroConVariacion), 0) AS DECIMAL(9,2)), v = SUM(h.NroConVariacion)`, conds, p);
  const usos = ['Aplicó', 'No aplicó', 'Sin recomendaciones'];
  const rowsB: Row[] = [
    { type: 'group', label: L(c, 'KPI-05 Índice de cambio neto', 'KPI-05 Net change index'), cells: {} },
    ...usos.map((x): Row => ({ type: 'data', label: tx(c, x), cells: byCols(OLAS, (o) => { const r = u.get([x], o); return cell(c, r && { ...r, v: r.idx }, 'KPI-05', { signed: true }); }) })),
    { type: 'total', label: L(c, 'Todos', 'All'), cells: byCols(OLAS, (o) => { const r = u.get([], o); return cell(c, r && { ...r, v: r.idx }, 'KPI-05', { signed: true }); }) },
    { type: 'group', label: L(c, 'Encuestas con medición previa', 'Surveys with a previous wave'), cells: {} },
    ...usos.map((x): Row => ({ type: 'data', label: tx(c, x), cells: byCols(OLAS, (o) => count(u.get([x], o))) })),
    { type: 'subtotal', label: L(c, 'Total con medición previa', 'Total with a previous wave'), cells: byCols(OLAS, (o) => count(u.get([], o))) },
  ];
  return {
    medicion: null, measures: ['NroSeguimientos', 'NroSeguimientosCerrados', 'NroRecomendaciones', 'NroRecomendacionesAplicadas', 'CambioSWLS', 'NroConVariacion'],
    title: L(c, 'Seguimientos y recomendaciones', 'Follow-ups and recommendations'),
    note: L(c, 'La medición de un seguimiento o recomendación es la última ola iniciada en su fecha. Los índices de cierre y de aplicación son de gestión (la aplicación la declara el estudiante: mide uso, no efecto). Bloque B: compara el cambio neto de quienes aplicaron recomendaciones desde su medición anterior con el de quienes no; es una asociación descriptiva, no una prueba de causalidad (quien aplica puede ser quien ya venía mejorando).',
      'A follow-up or recommendation belongs to the latest wave started by its date. Closing and uptake indexes are management figures (uptake is self-reported: use, not effect). Block B compares the net change of students who applied recommendations since their previous wave with those who did not; a descriptive association, not proof of causality (those who apply may already be improving).'),
    blocks: [
      { title: L(c, 'SEGUIMIENTOS Y RECOMENDACIONES POR MEDICIÓN', 'FOLLOW-UPS AND RECOMMENDATIONS BY WAVE'), subtitle: sub(c, null), colGroup: L(c, 'Medición', 'Wave'), rowHeader: L(c, 'Concepto', 'Item'),
        columns: cols(OLAS.map(String), wave(c)), rows },
      { title: L(c, 'CAMBIO DEL SWLS SEGÚN EL USO DE RECOMENDACIONES', 'SWLS CHANGE BY USE OF RECOMMENDATIONS'), subtitle: sub(c, null), colGroup: L(c, 'Medición', 'Wave'), rowHeader: L(c, 'Uso de recomendaciones desde la medición anterior', 'Use of recommendations since the previous wave'),
        columns: cols(OLAS.map(String), wave(c)), rows: rowsB },
    ],
  };
}

const BUILDERS = [r1, r2, r3, r4, r5, r6, r7, r8];

export async function runReport(n: number, filters: Filters): Promise<Report | null> {
  const build = BUILDERS[n - 1];
  if (!build) return null;
  const [f, cfg] = await Promise.all([defaults(filters), configKpi()]);
  const c: Ctx = { ...f, cfg, sql: [], es: filters.lang !== 'en' };
  const r = await build(c);
  return { n, periodo: c.periodo, ...r, sql: c.sql };
}
