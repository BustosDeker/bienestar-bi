import { useTranslation } from 'react-i18next';
import Chart, { axisStyle } from '../components/Chart';
import SqlButton from '../components/SqlButton';
import { EmptyState, ErrorState, Loading, PageHeader, Warning, useTitle } from '../components/ui';
import { useGet, useQS } from '../lib/hooks';
import { fmt, fmtSigned } from '../lib/util';

interface Rank { grupo: string; n: number; porSemana: number; swlsMas: number; swlsMenos: number; difSWLS: number }
interface Habito { variable: string; kpi: string; rho: number | null; tramos: { tramo: 'Malo' | 'Regular' | 'Bueno'; n: number; swls: number }[] }
interface Data { periodo: string; n: number; suppressed: boolean; vars: string[]; matrix: (number | null)[][]; vinculos: Rank[]; actividades: Rank[]; habitos: Habito[]; sql: string[] }

const TONE = { Malo: '#C2410C', Regular: '#D97706', Bueno: '#0F9D8A' } as const;


function Ranking({ title, unit, rows }: { title: string; unit: string; rows: Rank[] }) {
  const { t } = useTranslation();
  const ax = axisStyle();
  return (
    <section className="card">
      <h2 className="text-section">{title}</h2>
      <p className="mb-2 text-label text-muted">{t('drivers.rankHint', { unit })}</p>
      {rows.length ? (
        <>
          <Chart height={rows.length * 44 + 40} label={title}
            option={{ tooltip: { trigger: 'axis', confine: true, valueFormatter: (v: number) => fmtSigned(v) },
              yAxis: { type: 'category', inverse: true, data: rows.map((r) => r.grupo), ...ax, axisLabel: { ...ax.axisLabel, width: 140, overflow: 'break' } }, xAxis: { type: 'value', ...ax },
              grid: { left: 8, right: 48, top: 8, bottom: 8, containLabel: true },
              series: [{ type: 'bar', data: rows.map((r) => ({ value: r.difSWLS, itemStyle: { color: r.difSWLS >= 0 ? '#0F9D8A' : '#D97706' } })), label: { show: true, position: 'right', color: ax.axisLabel.color, formatter: (p: { value: number }) => fmtSigned(p.value) } }] }} />
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[420px] text-label tnum">
              <thead><tr className="text-muted">{[t('drivers.group'), unit, t('drivers.more'), t('drivers.less'), t('drivers.diff')].map((h) => <th key={h} scope="col" className="px-2 py-1 text-right font-medium first:text-left">{h}</th>)}</tr></thead>
              <tbody>{rows.map((r) => <tr key={r.grupo} className="border-t border-line"><th scope="row" className="px-2 py-1 text-left font-normal">{r.grupo}</th>{[fmt(r.porSemana), fmt(r.swlsMas), fmt(r.swlsMenos), fmtSigned(r.difSWLS)].map((v, i) => <td key={i} className="px-2 py-1 text-right">{v}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </>
      ) : <EmptyState title={t('common.noData')} />}
    </section>
  );
}

/** SWLS promedio según el semáforo de cada hábito: ¿se ve la diferencia entre quien cumple la meta y quien no? */
function Habits({ habitos }: { habitos: Habito[] }) {
  const { t } = useTranslation();
  const ax = axisStyle();
  const strength = (r: number | null) => (r === null ? '' : Math.abs(r) >= 0.5 ? t('drivers.strong') : Math.abs(r) >= 0.3 ? t('drivers.moderate') : t('drivers.weak'));
  return (
    <section className="space-y-3" aria-labelledby="habits-swls">
      <div>
        <h2 id="habits-swls" className="text-section">{t('drivers.habitsTitle')}</h2>
        <p className="text-label text-muted">{t('drivers.habitsHint')}</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-3" data-testid="habit-bands">
        {habitos.map((h) => (
          <div className="card" key={h.variable} data-habit={h.kpi}>
            <h3 className="text-section">{t(`kpi.name.${h.kpi}`)}</h3>
            <p className="text-label text-muted">{h.kpi} · {h.rho === null ? '—' : `ρ = ${fmt(h.rho)} (${strength(h.rho)}) · SWLS 5–35`}</p>
            {h.tramos.length ? (
              <Chart height={190} label={t(`kpi.name.${h.kpi}`)}
                option={{ tooltip: { trigger: 'axis', confine: true }, grid: { left: 8, right: 16, top: 24, bottom: 8, containLabel: true },
                  xAxis: { type: 'category', data: h.tramos.map((x) => `${t(`estado.${x.tramo.toLowerCase()}`)} (n=${x.n})`), ...ax, axisLabel: { ...ax.axisLabel, interval: 0 } }, yAxis: { type: 'value', min: 5, max: 35, ...ax },
                  series: [{ type: 'bar', data: h.tramos.map((x) => ({ value: x.swls, itemStyle: { color: TONE[x.tramo] } })), label: { show: true, position: 'top', color: ax.axisLabel.color } }] }}
                table={{ columns: [t('drivers.band'), 'n', 'SWLS'], rows: h.tramos.map((x) => [t(`estado.${x.tramo.toLowerCase()}`), x.n, x.swls]) }} />
            ) : <EmptyState title={t('common.noData')} />}
          </div>
        ))}
      </div>
      <p className="text-label text-muted">{t('drivers.marker')}</p>
    </section>
  );
}

export default function Drivers() {
  const { t } = useTranslation();
  useTitle(t('nav.drivers'));
  const qs = useQS();
  const q = useGet<Data>('drivers', `/api/drivers?${qs}`);
  const ax = axisStyle();
  return (
    <div className="space-y-4">
      <PageHeader title={t('drivers.title')} subtitle={t('drivers.subtitle')} actions={q.data && <SqlButton title={t('nav.drivers')} sql={q.data.sql} />} />
      <Warning><b>{t('drivers.warning')}</b> {t('drivers.warningDetail')}</Warning>
      {q.isLoading && <Loading rows={6} />}
      {q.error ? <ErrorState error={q.error} retry={() => q.refetch()} /> : null}
      {q.data && (q.data.suppressed ? <EmptyState title={t('privacy.suppressed')} /> : (
        <>
          <Habits habitos={q.data.habitos} />
          <div className="grid gap-4 lg:grid-cols-2">
            <Ranking title={t('drivers.ties')} unit={t('drivers.hoursWeek')} rows={q.data.vinculos} />
            <Ranking title={t('drivers.activities')} unit={t('drivers.minutesWeek')} rows={q.data.actividades} />
          </div>
          <section className="card">
            <h2 className="text-section">{t('drivers.matrix')}</h2>
            <p className="mb-2 text-label text-muted">{t('drivers.matrixHint', { n: q.data.n })}</p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-separate border-spacing-1 text-label tnum">
                <caption className="sr-only">{t('drivers.matrix')}</caption>
                <thead><tr><td />{q.data.vars.map((v) => <th key={v} scope="col" className="px-1 font-medium text-muted" style={{ color: ax.axisLabel.color }}>{v}</th>)}</tr></thead>
                <tbody>{q.data.vars.map((v, i) => (
                  <tr key={v}><th scope="row" className="text-left font-medium">{v}</th>
                    {q.data!.matrix[i]!.map((x, j) => <td key={j} className="rounded-ctl border border-line px-2 py-2 text-center" style={x === null ? undefined : { background: `color-mix(in srgb, ${x >= 0 ? '#0F9D8A' : '#D97706'} ${Math.round(Math.abs(x) * 45)}%, transparent)` }}>{fmt(x)}</td>)}
                  </tr>))}</tbody>
              </table>
            </div>
          </section>
        </>
      ))}
    </div>
  );
}
