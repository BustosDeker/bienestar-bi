import clsx from 'clsx';
import { AlertTriangle, CheckCircle2, CircleAlert, Download, EyeOff, Printer } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import Interpretation from '../components/Interpretation';
import SqlButton from '../components/SqlButton';
import { ErrorState, Loading, PageHeader, useTitle } from '../components/ui';
import { useGet, useQS } from '../lib/hooks';
import type { Block, Cell, Report } from '../lib/types';
import { downloadFile, ESTADO_CLASS, fmt, fmtSigned, toCSV } from '../lib/util';

const text = (c: Cell | undefined) => (!c || c.sup ? (c?.sup ? 'k' : '') : c.v === null ? '' : typeof c.v === 'string' ? c.v : c.int ? String(c.v) : c.signed ? fmtSigned(c.v) : fmt(c.v));

function CellView({ c }: { c?: Cell }) {
  const { t } = useTranslation();
  if (!c) return null;
  if (c.sup) return <span className="inline-flex items-center gap-1 text-muted" title={t('privacy.suppressed')}><EyeOff size={12} aria-hidden /> k<span className="sr-only">{t('privacy.suppressed')}</span></span>;
  if (c.v === null) return <span className="text-muted">—</span>;
  const Icon = c.e === 'bueno' ? CheckCircle2 : c.e === 'regular' ? CircleAlert : AlertTriangle;
  return (
    <span title={c.hint} className={clsx('inline-flex items-center gap-1 whitespace-nowrap rounded px-1.5 py-0.5', c.e && [ESTADO_CLASS[c.e].bg, ESTADO_CLASS[c.e].text])}>
      {text(c)}{c.e && typeof c.v !== 'string' && <><Icon size={12} aria-hidden /><span className="sr-only">{t(`estado.${c.e}`)}</span></>}
    </span>
  );
}

function ReportBlock({ b }: { b: Block }) {
  return (
    <section className="card">
      <h3 className="text-section uppercase">{b.title}</h3>
      <p className="mb-2 text-label text-muted">{b.subtitle}</p>
      <div className="overflow-x-auto rounded-card border border-line" tabIndex={0}>
        <table className="w-full min-w-[520px] border-collapse tnum">
          <caption className="sr-only">{b.title}. {b.subtitle}</caption>
          <thead className="bg-bg">
            <tr>
              <th scope="col" rowSpan={2} className="sticky-col !bg-bg border-b border-r border-line px-3 py-2 text-left align-bottom text-label font-medium text-muted">{b.rowHeader}</th>
              <th scope="colgroup" colSpan={b.columns.length} className="border-b border-line px-3 py-1.5 text-center text-label font-medium text-muted">{b.colGroup}</th>
            </tr>
            <tr>{b.columns.map((c) => <th key={c.key} scope="col" className="border-b border-line px-3 py-2 text-right text-label font-medium text-muted">{c.label}</th>)}</tr>
          </thead>
          <tbody>
            {b.rows.map((r, i) => r.type === 'group' ? (
              <tr key={i}><th scope="rowgroup" colSpan={b.columns.length + 1} className="border-b border-line bg-accent/10 px-3 py-1.5 text-left text-label font-semibold"><span className="sticky left-3">{r.label}</span></th></tr>
            ) : (
              <tr key={i} data-row={r.type} className={clsx('border-b border-line/60', r.type === 'subtotal' && 'bg-bg font-medium', r.type === 'total' && 'border-t-2 border-t-line bg-bg font-semibold')}>
                <th scope="row" className={clsx('sticky-col border-r border-line px-3 py-1.5 text-left', r.type === 'data' ? 'pl-5 font-normal' : '!bg-bg')}>{r.label}</th>
                {b.columns.map((c) => <td key={c.key} data-col={c.key} className="px-3 py-1.5 text-right"><CellView c={r.cells[c.key]} /></td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function Reports() {
  const { t } = useTranslation();
  useTitle(t('nav.reports'));
  const [params, setParams] = useSearchParams();
  const n = Math.min(8, Math.max(1, Number(params.get('r')) || 1));
  const qs = useQS();
  const q = useGet<Report>('report', `/api/reports/${n}?${qs}`);
  const csv = (r: Report) => downloadFile(`reporte-${r.n}-${r.periodo}.csv`, toCSV(r.blocks.flatMap((b) => [
    [b.title], [b.subtitle], [b.rowHeader, ...b.columns.map((c) => c.label)],
    ...b.rows.map((row) => [row.label, ...b.columns.map((c) => text(row.cells[c.key]))]), [],
  ])));
  return (
    <div>
      <PageHeader title={t('reports.title')} subtitle={t('reports.subtitle')} />
      <div role="tablist" aria-label={t('reports.title')} className="no-print mb-4 flex gap-1 overflow-x-auto pb-1">
        {Array.from({ length: 8 }, (_, i) => i + 1).map((i) => (
          <button key={i} role="tab" aria-selected={i === n} onClick={() => setParams({ r: String(i) })} className={clsx('btn shrink-0', i === n && 'btn-primary')}>R{i} · {t(`reports.short.${i}`)}</button>
        ))}
      </div>
      {q.isLoading && <Loading rows={6} />}
      {q.error ? <ErrorState error={q.error} retry={() => q.refetch()} /> : null}
      {q.data && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-section">{t('reports.report')} {n}: {q.data.title}</h2>
              <p className="text-label text-muted">{t('reports.measures')}: {q.data.measures.join(', ')}</p>
            </div>
            <div className="no-print flex flex-wrap gap-2">
              <SqlButton title={`${t('reports.report')} ${n}`} sql={q.data.sql} />
              <button className="btn" onClick={() => csv(q.data!)}><Download size={14} aria-hidden /> CSV</button>
              <button className="btn" onClick={() => window.print()}><Printer size={14} aria-hidden /> PDF</button>
            </div>
          </div>
          <div className="no-print"><Interpretation key={`${n}|${qs}`} path={`/api/ai/interpretar/agregado?${qs}`} body={{ tipo: 'reporte', n }} title={t('interp.reportTitle', { n })} hint={t('interp.adminHint')} /></div>
          {q.data.blocks.map((b) => <ReportBlock key={b.title} b={b} />)}
          <p className="text-label text-muted">{q.data.note} {t('reports.kNote')}</p>
        </div>
      )}
    </div>
  );
}
