import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import Chart, { axisStyle } from '../components/Chart';
import { ErrorState, Loading, PageHeader, Warning, useTitle } from '../components/ui';
import { useGet, useQS } from '../lib/hooks';
import { fmt } from '../lib/util';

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
        </>
      )}
    </div>
  );
}
