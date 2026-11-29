import { AlertTriangle, CheckCircle2, Loader2, PlayCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ErrorState, Loading, PageHeader, useTitle } from '../components/ui';
import { useGet, useSend } from '../lib/hooks';
import { fmt } from '../lib/util';

interface Run { id_run: number; paso: string; inicio: string; ms: number | null; leidas: number | null; insertadas: number | null; rechazadas: number | null; estado: string; mensaje: string | null }
interface Check { id: string; nombre: string; detalle: string; total: number; fallas: number; ok: boolean }

export default function Etl() {
  const { t } = useTranslation();
  useTitle(t('nav.etl'));
  const runs = useGet<Run[]>('etl', '/api/etl/runs');
  const dq = useGet<Check[]>('dq', '/api/dq');
  const run = useSend<object, { ms: number; pasos: Run[] }>('POST', '/api/etl/run', (r) => t('etl.done', { s: fmt(r.ms / 1000, 1) }));
  const status = (s: string) => (
    <span className={`inline-flex items-center gap-1 ${s === 'OK' ? 'text-good-t' : 'text-bad-t'}`}>{s === 'OK' ? <CheckCircle2 size={14} aria-hidden /> : <AlertTriangle size={14} aria-hidden />} {s}</span>
  );
  return (
    <div className="space-y-4">
      <PageHeader title={t('etl.title')} subtitle={t('etl.subtitle')}
        actions={<button className="btn btn-primary" onClick={() => run.mutate({})} disabled={run.isPending}>{run.isPending ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <PlayCircle size={16} aria-hidden />} {t('etl.run')}</button>} />
      {run.data && (
        <section className="grid gap-3 sm:grid-cols-2" aria-live="polite" data-testid="etl-last">
          {run.data.pasos.map((p) => (
            <div key={p.id_run} className="card">
              <div className="flex items-center justify-between"><h2 className="text-section">{p.paso}</h2>{status(p.estado)}</div>
              <p className="text-label text-muted tnum">{t('etl.stats', { read: p.leidas ?? '—', ins: p.insertadas ?? '—', rej: p.rechazadas ?? '—', ms: p.ms ?? '—' })}</p>
            </div>
          ))}
        </section>
      )}
      <section className="card">
        <h2 className="mb-2 text-section">{t('etl.quality')}</h2>
        {dq.isLoading && <Loading rows={5} />}
        {dq.error ? <ErrorState error={dq.error} retry={() => dq.refetch()} /> : null}
        <ul className="grid gap-2 md:grid-cols-2">
          {dq.data?.map((c) => (
            <li key={c.id} className="flex items-start gap-2 rounded-card border border-line p-3">
              {c.ok ? <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-good-t" aria-hidden /> : <AlertTriangle size={18} className="mt-0.5 shrink-0 text-warn-t" aria-hidden />}
              <div><p className="font-medium">{c.id} · {c.nombre}</p><p className="text-label text-muted">{c.detalle}</p><p className="text-label tnum">{c.ok ? t('etl.ok', { total: c.total }) : t('etl.fail', { n: c.fallas, total: c.total })}</p></div>
            </li>
          ))}
        </ul>
      </section>
      <section className="card">
        <h2 className="mb-2 text-section">{t('etl.history')} (AUDITORIA_ETL)</h2>
        {runs.isLoading && <Loading />}
        {runs.error ? <ErrorState error={runs.error} retry={() => runs.refetch()} /> : null}
        <div className="max-h-96 overflow-auto" tabIndex={0}>
          <table className="w-full min-w-[640px] tnum">
            <caption className="sr-only">{t('etl.history')}</caption>
            <thead className="sticky top-0 bg-surface"><tr className="text-label text-muted">{['id', t('etl.step'), t('etl.start'), 'ms', t('etl.read'), t('etl.inserted'), t('etl.rejected'), t('etl.status')].map((h) => <th key={h} scope="col" className="border-b border-line px-2 py-1 text-left font-medium">{h}</th>)}</tr></thead>
            <tbody>{runs.data?.map((r) => (
              <tr key={r.id_run} className="border-b border-line/60">
                <td className="px-2 py-1">{r.id_run}</td><td className="px-2 py-1">{r.paso}</td><td className="whitespace-nowrap px-2 py-1">{r.inicio.replace('T', ' ').slice(0, 19)}</td>
                <td className="px-2 py-1">{r.ms ?? '—'}</td><td className="px-2 py-1">{r.leidas ?? '—'}</td><td className="px-2 py-1">{r.insertadas ?? '—'}</td><td className="px-2 py-1">{r.rechazadas ?? '—'}</td>
                <td className="px-2 py-1" title={r.mensaje ?? undefined}>{status(r.estado)}</td>
              </tr>))}</tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
