import { useTranslation } from 'react-i18next';
import { PageHeader, useTitle } from '../components/ui';
import { goal } from '../components/KpiCard';
import { useMeta } from '../lib/hooks';
import { useUI } from '../lib/store';
import { ANTECEDENTS, FRAMEWORK, LIMITS, MEASURE_DEFS, REFERENCES, TRACE } from '../content/evidence';

const KPI_TRACE: Record<string, [string, string, string]> = {
  'KPI-01': ['OE1', 'PuntajeSWLS ÷ NroEncuestas', 'Hecho_Bienestar'], 'KPI-02': ['OE1', 'BalanceAfectivo ÷ NroEncuestas', 'Hecho_Bienestar'],
  'KPI-03': ['OE1', 'PuntajeFlorecimiento ÷ NroEncuestas', 'Hecho_Bienestar'], 'KPI-04': ['OE1', 'BienestarSuficiente ÷ NroEncuestas', 'Hecho_Bienestar'],
  'KPI-05': ['OE2', 'HorasSemana ÷ NroRegistrosSemana', 'Hecho_HabitoSemanal'], 'KPI-06': ['OE2', 'ValoracionInteraccion ÷ NroInteracciones', 'Hecho_Interaccion'],
  'KPI-07': ['OE3', 'DiasActividadFisica ÷ NroRegistrosSemana', 'Hecho_HabitoSemanal'], 'KPI-08': ['OE4', 'AlertaBienestar ÷ NroEncuestas', 'Hecho_Bienestar'],
  'KPI-09': ['OE4', 'NroSeguimientosCerrados ÷ NroSeguimientos', 'Hecho_Seguimiento'], 'KPI-10': ['OE4', 'NroRecomendacionesAplicadas ÷ NroRecomendaciones', 'Hecho_Recomendacion'],
};

function Table({ title, head, rows }: { title: string; head: string[]; rows: string[][] }) {
  return (
    <section className="card">
      <h2 className="mb-2 text-section">{title}</h2>
      <div className="overflow-x-auto" tabIndex={0}>
        <table className="w-full min-w-[640px] text-left">
          <caption className="sr-only">{title}</caption>
          <thead><tr>{head.map((h) => <th key={h} scope="col" className="border-b border-line px-2 py-2 text-label font-medium text-muted">{h}</th>)}</tr></thead>
          <tbody>{rows.map((r) => <tr key={r.join('|')} className="border-b border-line/60 align-top">{r.map((c, i) => <td key={i} className="px-2 py-2">{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </section>
  );
}

export default function Evidence() {
  const { t } = useTranslation();
  useTitle(t('nav.evidence'));
  const lang = useUI((s) => s.lang);
  const { data: meta } = useMeta();
  const src = [t('evidence.source'), t('evidence.design'), t('evidence.variables'), t('evidence.finding'), t('evidence.use')];
  return (
    <div className="space-y-4">
      <PageHeader title={t('evidence.title')} subtitle={t('evidence.subtitle')} />
      {lang === 'en' && <p className="text-label text-muted">{t('evidence.spanishOnly')}</p>}
      <Table title={t('evidence.antecedents')} head={src} rows={ANTECEDENTS} />
      <Table title={t('evidence.framework')} head={src} rows={FRAMEWORK} />
      <p className="text-label text-muted">{t('evidence.frameworkNote')}</p>
      <Table title={t('evidence.trace')} head={[t('evidence.source'), t('evidence.finding'), t('evidence.dimension'), t('evidence.objective'), 'KPI']} rows={TRACE} />
      <Table title={t('evidence.kpiTrace')} head={[t('evidence.objective'), 'KPI', t('evidence.formula'), t('evidence.table'), t('estado.bueno'), t('estado.regular')]}
        rows={(meta?.kpis ?? []).map((k) => { const [oe, f, tb] = KPI_TRACE[k.kpi]!; return [oe, `${k.kpi} ${t(`kpi.name.${k.kpi}`)}`, f, tb, goal(k), k.sentido === 'MENOR' ? `${k.umbral_bueno} – ${k.umbral_regular}` : `${k.umbral_regular} – < ${k.umbral_bueno}`]; })} />
      <Table title={t('evidence.measures')} head={[t('evidence.measure'), t('evidence.origin'), t('evidence.calc'), t('evidence.table')]} rows={MEASURE_DEFS} />
      <section className="card"><h2 className="mb-2 text-section">{t('evidence.limits')}</h2><ul className="list-disc space-y-1 pl-5">{LIMITS.map((l) => <li key={l}>{l}</li>)}</ul></section>
      <section className="card"><h2 className="mb-2 text-section">{t('evidence.references')}</h2><ul className="space-y-2 text-label">{REFERENCES.map((r) => <li key={r} className="break-words">{r}</li>)}</ul></section>
    </div>
  );
}
