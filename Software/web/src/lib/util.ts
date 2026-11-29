import { useUI } from './store';
import type { Estado } from './types';

const locale = () => (useUI.getState().lang === 'en' ? 'en-US' : 'es-PE');
/** Cifras con punto decimal en ambos idiomas, como en el informe. */
export const fmt = (v: number | null | undefined, d = 2) => {
  if (v === null || v === undefined || Number.isNaN(v)) return '—';
  return new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
};
export const fmtSigned = (v: number | null | undefined, d = 2) => (v === null || v === undefined ? '—' : (v > 0 ? '+' : '') + fmt(v, d));
export const fmtDate = (iso: string | null | undefined) => (iso ? new Intl.DateTimeFormat(locale(), { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso)) : '—');
export const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);

export const ESTADO_CLASS: Record<NonNullable<Estado>, { text: string; bg: string; color: string }> = {
  bueno: { text: 'text-good-t', bg: 'bg-good/10', color: 'var(--good)' },
  regular: { text: 'text-warn-t', bg: 'bg-warn/10', color: 'var(--warn)' },
  malo: { text: 'text-bad-t', bg: 'bg-bad/10', color: 'var(--bad)' },
};
export const SERIES = ['#0F9D8A', '#3B82F6', '#F59E0B', '#A855F7', '#EF4444', '#64748B', '#14B8A6', '#EC4899'];

export function downloadFile(name: string, content: string, mime = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob(['﻿' + content], { type: mime }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}
export function toCSV(rows: unknown[][]) {
  const esc = (v: unknown) => {
    let s = v === null || v === undefined ? '' : String(v);
    if (typeof v === 'string' && /^[=+\-@]/.test(s) && Number.isNaN(Number(s))) s = `'${s}`; // evita fórmulas al abrir en hojas de cálculo
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(esc).join(',')).join('\n');
}
