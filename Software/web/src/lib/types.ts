export type Estado = 'bueno' | 'regular' | 'malo' | null | undefined;
export interface Umbral { sentido: 'MAYOR' | 'MENOR'; umbral_bueno: number; umbral_regular: number }
export interface ConfigKpi extends Umbral { kpi: string; nombre: string }
export interface Meta {
  hoy: string; k: number; ia: string; periodos: string[];
  olas: { numero: number; periodo: string; inicio: string; fin: string }[];
  programas: { Facultad: string; Escuela: string }[];
  vinculos: { id: number; nombre: string }[]; modalidades: { id: number; nombre: string }[];
  actividades: { id: number; nombre: string; tipo: string; intensidad: string }[];
  kpis: ConfigKpi[];
  medidas: { id: string; fact: string }[]; conteos: string[];
  dimensiones: { id: string; dimension: string; facts: string[] }[];
  jerarquias: { name: string; levels: string[] }[];
}
export interface Point { grupo: string; valor: number | null; n: number; sup?: boolean }
export interface Kpi {
  id: string; nombre: string; oe: string; num: string; den: string; reporte: number;
  valor: number | null; numerador: number | null; denominador: number | null; n: number; estado: Estado;
  umbral: Umbral; medicion: number | null; variacion: number | null; variacionDe: [number, number] | null;
  porOla: Point[]; serie: Point[]; escuelas: (Point & { escuela: string; estado: Estado })[]; suppressed?: boolean;
}
export interface KpiResponse { periodo: string; ultima: number; k: number; kpis: Kpi[] }
export interface Cell { v: number | string | null; e?: Estado; sup?: boolean; signed?: boolean; int?: boolean; hint?: string }
export interface Block { title: string; subtitle: string; colGroup: string; rowHeader: string; columns: { key: string; label: string; kpi?: string }[]; rows: { type: 'group' | 'data' | 'subtotal' | 'total'; label: string; cells: Record<string, Cell> }[] }
export interface Report { n: number; title: string; periodo: string; medicion: number | null; blocks: Block[]; note: string; measures: string[]; sql: string[] }
export interface Rec { id_recomendacion: number; fecha: string; categoria: 'INTERACCION' | 'ACTIVIDAD' | 'AUTOCUIDADO' | 'APOYO'; texto: string; origen: 'REGLA' | 'IA'; estado: 'NUEVA' | 'VISTA' | 'APLICADA' | 'DESCARTADA' }
export interface Results {
  encuestas: { ola: number; fecha_aplicacion: string; PuntajeSWLS: number; AfectoPositivo: number; AfectoNegativo: number; BalanceAfectivo: number; PuntajeFlorecimiento: number; DominiosSuficientes: number; BienestarSuficiente: number; AlertaBienestar: number; VariacionPuntajeSWLS: number | null }[];
  semanas: { semana: string; HorasSemana: number; DiasActividadFisica: number; ValoracionInteraccion: number; NroInteracciones: number; HorasSignificativas: number; MinutosActividad: number }[];
  indicadores: { codigo: string; nombre: string; valor: number | null; estado: Estado; variacion: number | null }[];
  resumen: { semanasConsideradas: number; HorasSignificativas: number | null; MinutosActividad: number | null };
  picos: { ola: number; swls: number; semanas: number; horas: number | null; dias: number | null; valoracion: number | null }[];
  rachas: { actividad: number; interaccion: number };
  seguimientos: { id_seguimiento: number; estado: string; fecha_apertura: string; fecha_cierre: string | null; motivo: string }[];
  alerta: boolean;
  consentimiento: { version: string; acepta_seguimiento: boolean; fecha: string } | null;
}
