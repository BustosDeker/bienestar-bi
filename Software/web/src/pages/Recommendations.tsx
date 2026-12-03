import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import Chart, { axisStyle } from '../components/Chart';
import Interpretation from '../components/Interpretation';
import SqlButton from '../components/SqlButton';
import { ErrorState, Loading, PageHeader, Warning, useTitle } from '../components/ui';
import { useGet, useQS } from '../lib/hooks';
import type { Report } from '../lib/types';
import { fmt, fmtSigned } from '../lib/util';

interface Item { nombre: string; total: number | null; sup?: boolean }
interface Data { periodo: string; total: number; indiceAplicacion: number | null; porCategoria: Item[]; porOrigen: Item[]; porEstado: Item[] }

function Bars({ title, items }: { title: string; items: Item[] }) {
  const { t } = useTranslation();
  const ax = axisStyle();
  const label = (n: string) => t(`recValue.${n}`);
  return (
    <section className="card">
      <h2 className="mb-1 text-section">{title}</h2>
      <Chart height={220} label={title}
        option={{ tooltip: { trigger: 'axis', confine: true }, xAxis: { type: 'category', data: items.map((i) => label(i.nombre)), ...ax, axisLabel: { ...ax.axisLabel, interval: 0, width: 80, overflow: 'break' } }, yAxis: { type: 'value', ...ax },
          series: [{ type: 'bar', data: items.map((i) => i.total), barMaxWidth: 48, label: { show: true, position: 'top', color: ax.axisLabel.color } }] }}
        table={{ columns: [title, t('explorer.value')], rows: items.map((i) => [label(i.nombre), i.sup ? 'k' : i.total]) }} />
    </section>
  );
}

/** ¿Ayudan las recomendaciones? Es el bloque B del Reporte 8 (KPI-05 según el uso), con la lectura de la IA. */
function Helps({ qs }: { qs: string }) {
  const { t } = useTranslation();
  const r8 = useGet<Report>('report', `/api/reports/8?${qs}`);
  const block = r8.data?.blocks[1];
  const rows = block?.rows.filter((x) => x.type === 'data').slice(0, 3) ?? [];
  const cols = block?.columns ?? [];
  return (
    <section className="space-y-3" aria-labelledby="helps">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="helps" className="text-section">{t('recsAdmin.helps')}</h2>
          <p className="text-label text-muted">{t('recsAdmin.helpsHint')}</p>
        </div>
        {r8.data && <SqlButton title={t('recsAdmin.helps')} sql={r8.data.sql} />}
      </div>
      {r8.isLoading && <Loading rows={3} />}
      {r8.error ? <ErrorState error={r8.error} retry={() => r8.refetch()} /> : null}
      {block && (
        <div className="card overflow-x-auto" data-testid="helps-table">
          <table className="w-full text-left">
            <thead><tr><th className="py-1 pr-3">{t('recsAdmin.useOf')}</th>{cols.map((c) => <th key={c.key} className="px-2 py-1 text-right">{c.label}</th>)}</tr></thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label} className="border-t border-line">
                  <td className="py-1 pr-3">{row.label}</td>
                  {cols.map((c) => { const cell = row.cells[c.key]; return <td key={c.key} className="px-2 py-1 text-right tnum">{!cell || cell.v === null ? (cell?.sup ? 'k' : '—') : typeof cell.v === 'number' ? fmtSigned(cell.v) : cell.v}</td>; })}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-label text-muted">{t('recsAdmin.helpsNote')}</p>
        </div>
      )}
      <Interpretation key={qs} path={`/api/ai/interpretar/agregado?${qs}`} body={{ tipo: 'reporte', n: 8, bloque: 1 }} title={t('interp.helpsTitle')} hint={t('interp.adminHint')} />
    </section>
  );
}

export default function Recommendations() {
  const { t } = useTranslation();
  useTitle(t('nav.recs'));
  const qs = useQS();
  const q = useGet<Data>('recomendaciones', `/api/recomendaciones?${qs}`);
  return (
    <div className="space-y-4">
      <PageHeader title={t('recsAdmin.title')} subtitle={t('recsAdmin.subtitle')} actions={<Link className="btn" to="/reportes?r=8">{t('recsAdmin.toReport')}</Link>} />
      {q.isLoading && <Loading rows={5} />}
      {q.error ? <ErrorState error={q.error} retry={() => q.refetch()} /> : null}
      {q.data && (
        <>
          <div className="grid gap-3 md:grid-cols-2">
            <section className="card flex flex-col justify-center">
              <p className="label">{t('recsAdmin.total')} · {q.data.periodo}</p>
              <p className="text-kpi tnum" data-testid="rec-total">{q.data.total}</p>
              <p className="text-label text-muted">NroRecomendaciones</p>
            </section>
            <section className="card flex flex-col justify-center">
              <p className="label">{t('recsAdmin.index')}</p>
              <p className="text-kpi tnum" data-testid="rec-index">{q.data.indiceAplicacion === null ? '—' : fmt(q.data.indiceAplicacion)}</p>
              <p className="text-label text-muted">ΣNroRecomendacionesAplicadas ÷ ΣNroRecomendaciones</p>
            </section>
          </div>
          <Warning>{t('recsAdmin.note')}</Warning>
          <div className="grid gap-3 lg:grid-cols-3">
            <Bars title={t('recsAdmin.byCategory')} items={q.data.porCategoria} />
            <Bars title={t('recsAdmin.bySource')} items={q.data.porOrigen} />
            <Bars title={t('recsAdmin.byState')} items={q.data.porEstado} />
          </div>
          <Helps qs={qs} />
        </>
      )}
    </div>
  );
}
