import { Download, PlayCircle } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { EmptyState, ErrorState, PageHeader, useTitle } from '../components/ui';
import { useGet, useSend } from '../lib/hooks';
import { downloadFile, toCSV } from '../lib/util';

interface Result { columns: string[]; rows: unknown[][]; ms: number; truncated: boolean; limit: number }

export default function SqlLab() {
  const { t } = useTranslation();
  useTitle(t('nav.sql'));
  const state = useLocation().state as { sql?: string } | null;
  const [sql, setSql] = useState(state?.sql ?? 'SELECT * FROM CONFIG_KPI ORDER BY kpi');
  const examples = useGet<{ nombre: string; sql: string }[]>('sql-examples', '/api/sql/examples');
  const run = useSend<{ sql: string }, Result>('POST', '/api/sql');
  const exec = () => run.mutate({ sql });
  const cell = (v: unknown) => (v === null ? 'NULL' : typeof v === 'string' ? v.replace('T00:00:00.000Z', '') : String(v));
  return (
    <div className="space-y-4">
      <PageHeader title={t('lab.title')} subtitle={t('lab.subtitle')} />
      <section className="card space-y-3">
        <select className="input" aria-label={t('lab.examples')} value="" onChange={(e) => { const x = examples.data?.[Number(e.target.value)]; if (x) setSql(x.sql); }}>
          <option value="">{t('lab.examples')}</option>
          {examples.data?.map((x, i) => <option key={x.nombre} value={i}>{x.nombre}</option>)}
        </select>
        <textarea className="input min-h-[240px] py-2 font-mono text-label leading-5" spellCheck={false} aria-label={t('lab.editor')} value={sql} onChange={(e) => setSql(e.target.value)}
          onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); exec(); } }} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-label text-muted">{t('lab.rules')}</p>
          <button className="btn btn-primary touch" onClick={exec} disabled={run.isPending || !sql.trim()}><PlayCircle size={16} aria-hidden /> {t('lab.run')}</button>
        </div>
      </section>
      {run.error ? <ErrorState error={run.error} /> : null}
      {run.data && !run.error && (
        <section className="card" data-testid="sql-result" aria-live="polite">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-label text-muted tnum">{t('lab.result', { count: run.data.rows.length, ms: run.data.ms })}{run.data.truncated ? ` · ${t('lab.truncated', { limit: run.data.limit })}` : ''}</p>
            <button className="btn" onClick={() => downloadFile('consulta.csv', toCSV([run.data!.columns, ...run.data!.rows]))}><Download size={14} aria-hidden /> CSV</button>
          </div>
          {run.data.rows.length ? (
            <div className="max-h-[480px] overflow-auto rounded-card border border-line" tabIndex={0}>
              <table className="w-full tnum">
                <caption className="sr-only">{t('lab.title')}</caption>
                <thead className="sticky top-0 bg-bg"><tr>{run.data.columns.map((c, i) => <th key={i} scope="col" className="whitespace-nowrap border-b border-line px-3 py-2 text-left text-label font-medium text-muted">{c}</th>)}</tr></thead>
                <tbody>{run.data.rows.map((r, i) => <tr key={i} className="border-b border-line/60">{r.map((v, j) => <td key={j} className="whitespace-nowrap px-3 py-1">{cell(v)}</td>)}</tr>)}</tbody>
              </table>
            </div>
          ) : <EmptyState title={t('common.noData')} />}
        </section>
      )}
    </div>
  );
}
