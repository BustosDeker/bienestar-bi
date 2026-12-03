/** Datos AGREGADOS que se entregan a la IA para interpretarlos: salen siempre de las mismas consultas que ve la pantalla (ya con k-anonimato). */
import { z } from 'zod';
import type { AggregateKind } from '../ai/interpret.js';
import { httpErr } from './errors.js';
import type { Filters } from './filters.js';
import { allKpis } from './kpi.js';
import { runReport, type Report } from './reports.js';

export const interpretSchema = z.object({ tipo: z.enum(['kpis', 'reporte']), n: z.number().int().min(1).max(8).optional(), bloque: z.number().int().min(0).max(5).optional() });

/** Reporte reducido a lo que importa para leerlo: títulos, columnas y celdas (valor y semáforo); las suprimidas van en null. */
export function compactReport(r: Report, bloque?: number) {
  return {
    titulo: r.title, periodo: r.periodo, medicion: r.medicion,
    bloques: (bloque === undefined ? r.blocks.slice(0, 6) : r.blocks.slice(bloque, bloque + 1)).map((b) => ({
      titulo: b.title, columnas: b.columns.map((c) => c.label),
      filas: b.rows.slice(0, 40).map((row) => ({
        fila: row.label, tipo: row.type,
        celdas: Object.fromEntries(b.columns.map((c) => {
          const cell = row.cells[c.key];
          return [c.label, cell ? { v: cell.sup ? null : cell.v, ...(cell.e ? { e: cell.e } : {}) } : { v: null }];
        })),
      })),
    })),
  };
}

export async function aggregateData(kind: AggregateKind, filters: Filters, n?: number, bloque?: number) {
  if (kind === 'kpis') {
    const r = await allKpis(filters);
    return { periodo: r.periodo, k: r.k, kpis: r.kpis.map((x) => ({ codigo: x.id, nombre: x.nombre, valor: x.valor, semaforo: x.estado, variacion: x.variacion })) };
  }
  const rep = await runReport(n ?? 1, filters);
  if (!rep) throw httpErr(404, 'Reporte inexistente');
  return compactReport(rep, bloque);
}
