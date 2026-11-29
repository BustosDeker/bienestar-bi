import { z } from 'zod';
import type { Params } from './db.js';

export const filtersSchema = z.object({
  periodo: z.string().max(10).optional(),
  ola: z.coerce.number().int().min(1).max(3).optional(),
  facultad: z.string().max(100).optional(),
  escuela: z.string().max(100).optional(),
  lang: z.enum(['es', 'en']).default('es'),
});
export type Filters = z.infer<typeof filtersSchema>;

export function parseFilters(q: Record<string, string | undefined>): Filters {
  return filtersSchema.parse(Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined && v !== '')));
}

/** Condiciones de periodo (alias del calendario) y programa (alias p). Agrega parámetros. */
export function baseConds(f: Filters & { periodo: string }, p: Params, cal = 'c'): string[] {
  const c = [`${cal}.PeriodoAcademico = @periodo`];
  p.periodo = f.periodo;
  if (f.facultad) { c.push('p.Facultad = @facultad'); p.facultad = f.facultad; }
  if (f.escuela) { c.push('p.Escuela = @escuela'); p.escuela = f.escuela; }
  return c;
}
export const where = (c: string[]) => (c.length ? 'WHERE ' + c.join('\n  AND ') : '');
