/** Modelo analítico del informe: 6 hechos, 20 medidas, 8 dimensiones y la matriz medidas × dimensiones (Tabla 19). */
export type Fact = 'bienestar' | 'dominio' | 'interaccion' | 'actividad' | 'habito' | 'seguimiento' | 'recomendacion';

export const FACTS: Record<Fact, { table: string; ola: string; joins: string[] }> = {
  bienestar: { table: 'Hecho_Bienestar', ola: 'CAST(c.OlaMedicion AS INT)', joins: ['JOIN DimTrayectoria nb ON nb.KeyTrayectoria = h.KeyTrayectoria'] },
  dominio: { table: 'Hecho_Dominio', ola: 'CAST(c.OlaMedicion AS INT)', joins: ['JOIN DimDominio dd ON dd.KeyDominio = h.KeyDominio'] },
  interaccion: { table: 'Hecho_Interaccion', ola: 'c.MedicionHabitos', joins: ['JOIN DimInteraccionSocial i ON i.KeyInteraccion = h.KeyInteraccion'] },
  actividad: { table: 'Hecho_Actividad', ola: 'c.MedicionHabitos', joins: ['JOIN DimActividad a ON a.KeyActividad = h.KeyActividad'] },
  habito: { table: 'Hecho_HabitoSemanal', ola: 'c.MedicionHabitos', joins: [] },
  seguimiento: { table: 'Hecho_Seguimiento', ola: 'c.MedicionAcompanamiento', joins: ['JOIN DimSeguimiento ds ON ds.KeySeguimiento = h.KeySeguimiento'] },
  recomendacion: { table: 'Hecho_Recomendacion', ola: 'c.MedicionAcompanamiento', joins: ['JOIN DimRecomendacion dr ON dr.KeyRecomendacion = h.KeyRecomendacion'] },
};

export const MEASURES = {
  PuntajeSWLS: 'bienestar', AfectoPositivo: 'bienestar', AfectoNegativo: 'bienestar', BalanceAfectivo: 'bienestar',
  PuntajeFlorecimiento: 'bienestar', BienestarSuficiente: 'bienestar', AlertaBienestar: 'bienestar',
  VariacionPuntajeSWLS: 'bienestar', CambioSWLS: 'bienestar', NroConVariacion: 'bienestar', NroEncuestas: 'bienestar',
  DominioSuficiente: 'dominio', NroEvaluaciones: 'dominio',
  HorasSignificativas: 'interaccion', ValoracionInteraccion: 'interaccion', NroInteracciones: 'interaccion',
  MinutosActividad: 'actividad',
  HorasSemana: 'habito', DiasActividadFisica: 'habito', NroRegistrosSemana: 'habito',
  NroSeguimientos: 'seguimiento', NroSeguimientosCerrados: 'seguimiento',
  NroRecomendaciones: 'recomendacion', NroRecomendacionesAplicadas: 'recomendacion',
} as const satisfies Record<string, Fact>;
export type Measure = keyof typeof MEASURES;
export const COUNT_MEASURES = ['NroEncuestas', 'NroConVariacion', 'NroEvaluaciones', 'NroInteracciones', 'NroRegistrosSemana', 'NroSeguimientos', 'NroRecomendaciones'] as const;

export const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Setiembre', 'Octubre', 'Noviembre', 'Diciembre'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const mesSql = `CHOOSE(MONTH(c.InicioSemana), ${MESES.map((m) => `'${m}'`).join(', ')})`;

export interface Dim { dim: string; expr: (f: Fact) => string; order?: string; facts: 'all' | Fact[] }
const own = (dim: string, expr: string, facts: 'all' | Fact[] = 'all', order?: string): Dim => ({ dim, expr: () => expr, order, facts });

export const DIMENSIONS = {
  Facultad: own('Programa Académico', 'p.Facultad'),
  Escuela: own('Programa Académico', 'p.Escuela'),
  RangoEdad: own('Estudiante', 'e.RangoEdad'),
  Sexo: own('Estudiante', 'e.Sexo'),
  CicloEstudios: own('Estudiante', 'e.CicloEstudios'),
  RangoIngreso: own('Estudiante', 'e.RangoIngreso'),
  PeriodoAcademico: own('Tiempo', 'c.PeriodoAcademico'),
  // La semana empieza el lunes y se asigna al mes de ese lunes
  Mes: own('Tiempo', mesSql, 'all', 'MONTH(c.InicioSemana)'),
  Semana: own('Tiempo', 'CONVERT(VARCHAR(10), c.InicioSemana, 23)'),
  Fecha: own('Tiempo', 'CONVERT(VARCHAR(10), c.idfecha, 23)'),
  OlaMedicion: { dim: 'Tiempo', expr: (f: Fact) => FACTS[f].ola, facts: 'all' } as Dim,
  TipoVinculo: own('Interacción Social', 'i.TipoVinculo', ['interaccion']),
  Modalidad: own('Interacción Social', 'i.Modalidad', ['interaccion']),
  TipoInteraccion: own('Interacción Social', 'i.TipoInteraccion', ['interaccion']),
  TipoActividad: own('Actividad', 'a.TipoActividad', ['actividad']),
  Intensidad: own('Actividad', 'a.Intensidad', ['actividad']),
  Actividad: own('Actividad', 'a.Actividad', ['actividad']),
  Dominio: own('Dominio', 'dd.Dominio', ['dominio']),
  CategoriaBienestar: own('Trayectoria', 'nb.CategoriaBienestar', ['bienestar']),
  DominiosSuficientes: own('Trayectoria', 'nb.DominiosSuficientes', ['bienestar']),
  CategoriaCambio: own('Trayectoria', 'nb.CategoriaCambio', ['bienestar'], "CASE nb.CategoriaCambio WHEN 'Primera medición' THEN 0 WHEN 'Mejora' THEN 1 WHEN 'Estable' THEN 2 ELSE 3 END"),
  UsoRecomendaciones: own('Trayectoria', 'nb.UsoRecomendaciones', ['bienestar']),
  EstadoSeguimiento: own('Seguimiento', 'ds.Estado', ['seguimiento']),
  MotivoAlerta: own('Seguimiento', 'ds.MotivoAlerta', ['seguimiento']),
  Categoria: own('Recomendación', 'dr.Categoria', ['recomendacion']),
  Origen: own('Recomendación', 'dr.Origen', ['recomendacion']),
  EstadoRecomendacion: own('Recomendación', 'dr.Estado', ['recomendacion']),
} satisfies Record<string, Dim>;
export type DimName = keyof typeof DIMENSIONS;

export const validFor = (d: DimName, f: Fact) => {
  const x = (DIMENSIONS[d] as Dim).facts;
  return x === 'all' || x.includes(f);
};

/** Jerarquías: del nivel más general al más detallado (orden del drill-down). */
export const HIERARCHIES: { name: string; levels: DimName[] }[] = [
  { name: 'Programa Académico', levels: ['Facultad', 'Escuela'] },
  { name: 'Calendario', levels: ['PeriodoAcademico', 'Mes', 'Semana', 'Fecha'] },
  { name: 'Medición', levels: ['OlaMedicion', 'Fecha'] },
  { name: 'Nivel de bienestar', levels: ['CategoriaBienestar', 'DominiosSuficientes'] },
  { name: 'Vínculo', levels: ['TipoVinculo', 'TipoInteraccion'] },
  { name: 'Modalidad', levels: ['Modalidad', 'TipoInteraccion'] },
  { name: 'Tipo de actividad', levels: ['TipoActividad', 'Actividad'] },
  { name: 'Intensidad', levels: ['Intensidad', 'Actividad'] },
];

/** FROM común de un hecho: calendario (c), programa (p), estudiante (e) y sus dimensiones propias. */
export const fromFact = (f: Fact) => [
  `${FACTS[f].table} h`,
  'JOIN vw_Calendario c ON c.KeyTiempo = h.KeyTiempo',
  'JOIN DimProgramaAcademico p ON p.KeyPrograma = h.KeyPrograma',
  'JOIN DimEstudiante e ON e.KeyEstudiante = h.KeyEstudiante',
  ...FACTS[f].joins,
].join('\n  ');

/** Solo interacciones o actividades de semanas cerradas (drill-across con Hecho_HabitoSemanal). */
export const CLOSED_WEEK = `EXISTS (SELECT 1 FROM Hecho_HabitoSemanal s JOIN DimTiempo ts ON ts.KeyTiempo = s.KeyTiempo
          WHERE s.KeyEstudiante = h.KeyEstudiante AND ts.idfecha = c.InicioSemana)`;
