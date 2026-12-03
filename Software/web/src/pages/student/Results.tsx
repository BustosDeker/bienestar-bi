import { ArrowDownRight, ArrowUpRight, Flame } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import Chart, { axisStyle } from '../../components/Chart';
import Interpretation from '../../components/Interpretation';
import { EmptyState, ErrorState, EstadoBadge, Loading, PageHeader, useTitle } from '../../components/ui';
import { useResults } from '../../lib/hooks';
import { useUI } from '../../lib/store';
import { fmt, fmtDate, fmtSigned, SERIES } from '../../lib/util';
import { SupportBanner } from './shared';

function Stat({ label, value, hint, children }: { label: string; value: string; hint: string; children?: React.ReactNode }) {
  return (
    <div className="card" data-stat={label}>
      <p className="label">{label}</p>
      <p className="text-kpi tnum">{value}</p>
      <p className="text-label text-muted">{hint}</p>
      {children}
    </div>
  );
}

export default function Results() {
  const { t } = useTranslation();
  useTitle(t('nav.myResults'));
  const q = useResults();
  const lang = useUI((s) => s.lang);
  if (q.isLoading) return <Loading rows={6} />;
  if (q.error || !q.data) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  const r = q.data;
  const last = r.encuestas.at(-1);
  const ind = (c: string) => r.indicadores.find((i) => i.codigo === c);
  const open = r.seguimientos.some((s) => s.estado !== 'CERRADO');
  const ax = axisStyle();
  const waves = r.encuestas.map((e) => `${t('common.wave')} ${e.ola}`);
  /* Radar de los tres dominios, normalizados al rango de cada escala (0 a 100) */
  const radar = last ? [
    { name: t('student.satisfaction'), raw: last.PuntajeSWLS, v: ((last.PuntajeSWLS - 5) / 30) * 100 },
    { name: t('student.affect'), raw: last.BalanceAfectivo, v: ((last.BalanceAfectivo + 24) / 48) * 100 },
    { name: t('student.flourishing'), raw: last.PuntajeFlorecimiento, v: ((last.PuntajeFlorecimiento - 8) / 48) * 100 },
  ] : [];
  const weeks = r.semanas.map((s) => s.semana.slice(5));
  return (
    <div className="space-y-4">
      <PageHeader title={t('student.title')} subtitle={t('student.subtitle')} actions={<Link className="btn btn-primary" to="/mi/encuesta">{t('student.toSurvey')}</Link>} />
      {(r.alerta || open) && <SupportBanner />}
      {last && <Interpretation key={lang} path={`/api/ai/interpretar?lang=${lang}`} title={t('interp.studentTitle')} hint={t('interp.studentHint')} />}
      {!last ? <EmptyState title={t('student.noSurveys')} hint={t('student.noSurveysHint')} /> : (
        <>
          <section aria-labelledby="latest">
            <h2 id="latest" className="mb-2 text-section">{t('student.latest', { n: last.ola, date: fmtDate(last.fecha_aplicacion) })}</h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              <Stat label={t('student.satisfaction')} value={String(last.PuntajeSWLS)} hint="SWLS · 5–35">
                <div className="mt-1 flex flex-wrap items-center gap-2"><EstadoBadge estado={ind('KPI-01')?.estado} />
                  {last.VariacionPuntajeSWLS !== null && <span className="inline-flex items-center gap-1 text-label text-muted" data-testid="variation">{last.VariacionPuntajeSWLS >= 0 ? <ArrowUpRight size={14} aria-hidden /> : <ArrowDownRight size={14} aria-hidden />}{fmtSigned(last.VariacionPuntajeSWLS, 0)} {t('student.vsPrev')}</span>}
                </div>
              </Stat>
              <Stat label={t('student.positive')} value={String(last.AfectoPositivo)} hint="SPANE · 6–30" />
              <Stat label={t('student.negative')} value={String(last.AfectoNegativo)} hint="SPANE · 6–30" />
              <Stat label={t('student.balance')} value={fmtSigned(last.BalanceAfectivo, 0)} hint="−24 … +24"><div className="mt-1"><EstadoBadge estado={ind('KPI-02')?.estado} /></div></Stat>
              <Stat label={t('student.flourishing')} value={String(last.PuntajeFlorecimiento)} hint="8–56"><div className="mt-1"><EstadoBadge estado={ind('KPI-03')?.estado} /></div></Stat>
              <Stat label={t('student.domains')} value={`${last.DominiosSuficientes} / 3`} hint={last.BienestarSuficiente ? t('student.sufficient') : t('student.insufficient')} />
            </div>
          </section>
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="card">
              <h2 className="text-section">{t('student.radar')}</h2>
              <p className="text-label text-muted">{t('student.radarHint')}</p>
              <Chart height={260} label={t('student.radar')}
                option={{ tooltip: { confine: true }, radar: { radius: '62%', indicator: radar.map((d) => ({ name: d.name, max: 100 })), axisName: { color: ax.axisLabel.color }, splitLine: { lineStyle: ax.splitLine.lineStyle }, splitArea: { show: false } },
                  series: [{ type: 'radar', data: [{ value: radar.map((d) => Math.round(d.v)), name: t('student.mine') }], areaStyle: { opacity: 0.2 }, itemStyle: { color: SERIES[0] } }] }}
                table={{ columns: [t('student.domain'), t('explorer.value'), '%'], rows: radar.map((d) => [d.name, d.raw, Math.round(d.v)]) }} />
            </section>
            <section className="card">
              <h2 className="text-section">{t('student.timeline')}</h2>
              <Chart height={282} label={t('student.timeline')}
                option={{ color: SERIES, legend: { bottom: 0, textStyle: { color: ax.axisLabel.color } }, tooltip: { trigger: 'axis', confine: true }, grid: { left: 8, right: 16, top: 16, bottom: 60, containLabel: true },
                  xAxis: { type: 'category', data: waves, ...ax }, yAxis: { type: 'value', ...ax },
                  series: [[t('student.satisfaction'), 'PuntajeSWLS'], [t('student.balance'), 'BalanceAfectivo'], [t('student.flourishing'), 'PuntajeFlorecimiento']].map(([name, k]) => ({ name, type: 'line', symbolSize: 8, data: r.encuestas.map((e) => e[k as 'PuntajeSWLS']) })) }}
                table={{ columns: [t('common.wave'), 'SWLS', t('student.balance'), t('student.flourishing'), t('student.variation')], rows: r.encuestas.map((e) => [e.ola, e.PuntajeSWLS, e.BalanceAfectivo, e.PuntajeFlorecimiento, e.VariacionPuntajeSWLS]) }} />
            </section>
          </div>
        </>
      )}
      <section aria-labelledby="habits">
        <h2 id="habits" className="mb-2 text-section">{t('student.habits', { n: r.resumen.semanasConsideradas })}</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label={t('student.hours')} value={fmt(r.resumen.HorasSignificativas)} hint={t('student.hoursHint')}><div className="mt-1"><EstadoBadge estado={ind('KPI-06')?.estado} /></div></Stat>
          <Stat label={t('student.rating')} value={fmt(ind('KPI-09')?.valor)} hint="1–5"><div className="mt-1"><EstadoBadge estado={ind('KPI-09')?.estado} /></div></Stat>
          <Stat label={t('student.minutes')} value={fmt(r.resumen.MinutosActividad, 0)} hint={t('student.minutesHint')} />
          <Stat label={t('student.days')} value={fmt(ind('KPI-07')?.valor)} hint={t('student.daysHint')}><div className="mt-1"><EstadoBadge estado={ind('KPI-07')?.estado} /></div></Stat>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {(['actividad', 'interaccion'] as const).map((k) => <span key={k} className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-3 py-1"><Flame size={14} className={r.rachas[k] ? 'text-warn-t' : 'text-muted'} aria-hidden /> {t(`student.streak.${k}`, { count: r.rachas[k] })}</span>)}
        </div>
      </section>
      {r.picos.length > 0 && (
        <section className="card" aria-labelledby="peaks" data-testid="peaks">
          <h2 id="peaks" className="text-section">{t('student.peaksTitle')}</h2>
          <p className="mb-2 text-label text-muted">{t('student.peaksHint')}</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-label tnum">
              <thead><tr className="text-muted">{[t('common.wave'), 'SWLS', t('student.hours'), t('student.days'), t('student.rating')].map((h) => <th key={h} scope="col" className="px-2 py-1 text-right font-medium first:text-left">{h}</th>)}</tr></thead>
              <tbody>{r.picos.map((p) => {
                const best = p.swls === Math.max(...r.picos.map((x) => x.swls));
                return <tr key={p.ola} className={`border-t border-line ${best ? 'font-semibold' : ''}`}><th scope="row" className="px-2 py-1 text-left font-normal">{t('common.wave')} {p.ola}{best ? ` · ${t('student.peak')}` : ''}</th>{[p.swls, p.horas, p.dias, p.valoracion].map((v, i) => <td key={i} className="px-2 py-1 text-right">{v === null ? '—' : fmt(v)}</td>)}</tr>;
              })}</tbody>
            </table>
          </div>
        </section>
      )}
      {r.semanas.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          {([['HorasSemana', 'student.hours'], ['DiasActividadFisica', 'student.days'], ['ValoracionInteraccion', 'student.rating'], ['MinutosActividad', 'student.minutes']] as const).map(([k, label], i) => {
            const values = r.semanas.map((s) => (k === 'ValoracionInteraccion' ? (s.NroInteracciones ? Number((s.ValoracionInteraccion / s.NroInteracciones).toFixed(2)) : null) : s[k]));
            return (
              <section className="card" key={k}>
                <h3 className="text-section">{t(label)} · {t('student.perWeek')}</h3>
                <Chart height={200} label={t(label)} option={{ color: [SERIES[i]], tooltip: { trigger: 'axis', confine: true }, xAxis: { type: 'category', data: weeks, ...ax }, yAxis: { type: 'value', ...ax }, series: [{ type: k === 'ValoracionInteraccion' ? 'line' : 'bar', data: values }] }}
                  table={{ columns: [t('common.week'), t(label)], rows: r.semanas.map((s, j) => [s.semana, values[j] ?? null]) }} />
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
