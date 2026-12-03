import { AlertTriangle, Info, TrendingDown, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import Chart, { axisStyle } from '../components/Chart';
import Interpretation from '../components/Interpretation';
import KpiCard, { goal } from '../components/KpiCard';
import { EmptyState, ErrorState, Loading, PageHeader, useTitle } from '../components/ui';
import { useKpis, useQS } from '../lib/hooks';
import type { Kpi } from '../lib/types';
import { ESTADO_CLASS, fmt, fmtSigned, SERIES } from '../lib/util';

const OES = ['OE1', 'OE2', 'OE3', 'OE4'];

function KpiSelect({ kpis, value, onChange, label }: { kpis: Kpi[]; value: string; onChange: (v: string) => void; label: string }) {
  const { t } = useTranslation();
  return (
    <select className="input !w-auto max-w-full" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      {kpis.map((k) => <option key={k.id} value={k.id}>{k.id} · {t(`kpi.name.${k.id}`)}</option>)}
    </select>
  );
}

/** Mapa de calor Escuela × Medición: cada celda lleva el color del semáforo, su icono y el valor. */
function Heatmap({ kpi }: { kpi: Kpi }) {
  const { t } = useTranslation();
  const schools = [...new Set(kpi.escuelas.map((e) => e.escuela))].sort();
  const waves = [...new Set(kpi.escuelas.map((e) => e.grupo))].sort();
  if (!schools.length) return <EmptyState title={t('common.noData')} />;
  const icon = { bueno: '✓', regular: '!', malo: '▲' } as const;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[340px] border-separate border-spacing-1 tnum">
        <caption className="sr-only">{t('overview.heatmap')} {kpi.id}</caption>
        <thead><tr><th scope="col" className="text-left text-label font-medium text-muted">{t('filters.school')}</th>{waves.map((w) => <th key={w} scope="col" className="text-label font-medium text-muted">{t('common.wave')} {w}</th>)}</tr></thead>
        <tbody>
          {schools.map((s) => (
            <tr key={s}>
              <th scope="row" className="text-left font-normal">{s}</th>
              {waves.map((w) => {
                const c = kpi.escuelas.find((e) => e.escuela === s && e.grupo === w);
                const cls = c?.estado ? ESTADO_CLASS[c.estado] : null;
                return (
                  <td key={w} className={`rounded-ctl border border-line px-2 py-2 text-center ${cls ? `${cls.bg} ${cls.text}` : 'text-muted'}`}>
                    {c?.sup ? <span title={t('privacy.suppressed')}>k</span> : c && c.valor !== null ? <><span aria-hidden>{icon[c.estado!]} </span>{fmt(c.valor)}<span className="sr-only"> {t(`estado.${c.estado}`)}</span></> : '—'}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function findings(kpis: Kpi[], t: (k: string, o?: Record<string, unknown>) => string) {
  const out: { id: string; icon: typeof Info; tone: string; text: string }[] = [];
  for (const k of kpis.filter((x) => x.estado === 'malo')) out.push({ id: `m${k.id}`, icon: AlertTriangle, tone: 'text-bad-t', text: t('findings.red', { id: k.id, name: t(`kpi.name.${k.id}`), value: fmt(k.valor), goal: goal(k.umbral) }) });
  // escuela con el valor menos favorable en la última medición disponible
  for (const id of ['KPI-01', 'KPI-08', 'KPI-06']) {
    const k = kpis.find((x) => x.id === id);
    const waves = k?.escuelas.map((e) => e.grupo).sort() ?? [];
    const w = k?.medicion ? String(k.medicion) : waves.at(-1);
    const list = k?.escuelas.filter((e) => e.grupo === w && e.valor !== null) ?? [];
    if (!k || list.length < 2) continue;
    const worst = [...list].sort((a, b) => (k.umbral.sentido === 'MAYOR' ? a.valor! - b.valor! : b.valor! - a.valor!))[0]!;
    out.push({ id: `w${id}`, icon: Info, tone: 'text-accent-strong', text: t('findings.worst', { id, school: worst.escuela, value: fmt(worst.valor), wave: w }) });
  }
  const moves = kpis.filter((k) => k.variacion !== null && k.variacion !== 0)
    .map((k) => ({ k, rel: Math.abs(k.variacion! / (Math.abs(k.valor ?? 1) || 1)) })).sort((a, b) => b.rel - a.rel).slice(0, 2);
  for (const { k } of moves) {
    const good = (k.variacion! > 0) === (k.umbral.sentido === 'MAYOR');
    out.push({ id: `v${k.id}`, icon: good ? TrendingUp : TrendingDown, tone: good ? 'text-good-t' : 'text-warn-t', text: t(good ? 'findings.up' : 'findings.down', { id: k.id, delta: fmtSigned(k.variacion), last: k.variacionDe![0], prev: k.variacionDe![1] }) });
  }
  return out;
}

export default function Overview() {
  const { t } = useTranslation();
  useTitle(t('nav.overview'));
  const q = useKpis();
  const qs = useQS();
  const [trendId, setTrend] = useState('KPI-01');
  const [heatId, setHeat] = useState('KPI-01');
  if (q.isLoading) return <><PageHeader title={t('overview.title')} /><Loading rows={6} /></>;
  if (q.error || !q.data) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  const { kpis, periodo, ultima } = q.data;
  const trend = kpis.find((k) => k.id === trendId)!;
  const schools = [...new Set(trend.escuelas.map((e) => e.escuela))].sort();
  const waves = trend.porOla.map((p) => p.grupo);
  const series = [
    { name: t('overview.overall'), data: trend.porOla.map((p) => p.valor), width: 3 },
    ...schools.map((s) => ({ name: s, data: waves.map((w) => trend.escuelas.find((e) => e.escuela === s && e.grupo === w)?.valor ?? null), width: 1.5 })),
  ];
  const ax = axisStyle();
  const list = findings(kpis, t);
  let index = 0;
  return (
    <div className="space-y-5">
      <PageHeader title={t('overview.title')} subtitle={t('overview.subtitle', { periodo, ultima })} actions={<Link className="btn" to="/reportes">{t('overview.toReports')}</Link>} />
      <Interpretation key={qs} path={`/api/ai/interpretar/agregado?${qs}`} body={{ tipo: 'kpis' }} title={t('interp.overviewTitle')} hint={t('interp.adminHint')} />
      {OES.map((oe) => (
        <section key={oe} aria-labelledby={oe}>
          <h2 id={oe} className="mb-2 text-section"><span className="text-accent-strong">{oe}</span> · {t(`oe.${oe}`)}</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {kpis.filter((k) => k.oe === oe).map((k) => <KpiCard key={k.id} kpi={k} index={index++} periodo={periodo} />)}
          </div>
        </section>
      ))}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h2 className="text-section">{t('overview.trend')}</h2><KpiSelect kpis={kpis} value={trendId} onChange={setTrend} label={t('overview.trend')} /></div>
          <Chart height={300} label={`${t('overview.trend')} ${trendId}`}
            option={{ color: SERIES, legend: { bottom: 0, textStyle: { color: ax.axisLabel.color } }, grid: { left: 8, right: 16, top: 16, bottom: 64, containLabel: true },
              tooltip: { trigger: 'axis', confine: true, valueFormatter: (v: number | null) => fmt(v) },
              xAxis: { type: 'category', data: waves.map((w) => `${t('common.wave')} ${w}`), ...ax }, yAxis: { type: 'value', scale: true, ...ax },
              series: series.map((s) => ({ name: s.name, type: 'line', data: s.data, lineStyle: { width: s.width }, symbolSize: 7 })) }}
            table={{ columns: [t('filters.school'), ...waves.map((w) => `${t('common.wave')} ${w}`)], rows: series.map((s) => [s.name, ...s.data.map((v) => (v === null ? null : fmt(v)))]) }} />
        </section>
        <section className="card">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h2 className="text-section">{t('overview.heatmap')}</h2><KpiSelect kpis={kpis} value={heatId} onChange={setHeat} label={t('overview.heatmap')} /></div>
          <Heatmap kpi={kpis.find((k) => k.id === heatId)!} />
        </section>
      </div>
      <section className="card">
        <h2 className="mb-2 text-section">{t('overview.findings')}</h2>
        {list.length ? (
          <ul className="grid gap-2 md:grid-cols-2">{list.map((f) => <li key={f.id} className="flex items-start gap-2 rounded-card border border-line p-3"><f.icon size={16} className={`mt-0.5 shrink-0 ${f.tone}`} aria-hidden /> <span>{f.text}</span></li>)}</ul>
        ) : <p className="text-muted">{t('common.noData')}</p>}
        <p className="mt-2 text-label text-muted">{t('overview.thresholdsNote')}</p>
      </section>
    </div>
  );
}
