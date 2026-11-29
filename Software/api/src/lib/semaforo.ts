export type Estado = 'bueno' | 'regular' | 'malo';
export interface Umbral { sentido: 'MAYOR' | 'MENOR'; umbral_bueno: number; umbral_regular: number }

/** Redondeo a 2 decimales como CAST(... AS DECIMAL(9,2)) de SQL Server (medio hacia afuera). */
export const round2 = (v: number) => (Math.sign(v) * Math.round((Math.abs(v) + 1e-9) * 100)) / 100;

/** Réplica de dbo.fn_Semaforo. MAYOR: >= bueno; >= regular. MENOR (KPI-08): < bueno; <= regular. */
export function estado(valor: number | null | undefined, u: Umbral | undefined): Estado | null {
  if (valor === null || valor === undefined || Number.isNaN(valor) || !u) return null;
  const v = round2(valor);
  if (u.sentido === 'MENOR') return v < u.umbral_bueno ? 'bueno' : v <= u.umbral_regular ? 'regular' : 'malo';
  return v >= u.umbral_bueno ? 'bueno' : v >= u.umbral_regular ? 'regular' : 'malo';
}
