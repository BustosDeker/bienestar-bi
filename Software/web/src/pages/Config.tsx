import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ErrorState, Loading, PageHeader, Warning, useTitle } from '../components/ui';
import { useAuth } from '../lib/auth';
import { useGet, useSend } from '../lib/hooks';
import type { ConfigKpi } from '../lib/types';
import { AiSettings, type AiSettingsData } from './AiSettings';

interface Rule { codigo: string; tipo: 'SUFICIENCIA' | 'ALERTA' | 'CAMBIO' | 'RECOMENDACION'; descripcion: string; valor: number }

function Rules({ data, readOnly }: { data: Rule[]; readOnly: boolean }) {
  const { t } = useTranslation();
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(data.map((r) => [r.codigo, String(r.valor)])));
  const save = useSend<object>('PUT', '/api/config/reglas', t('config.saved'));
  return (
    <form className="card space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate({ reglas: data.map((r) => ({ codigo: r.codigo, valor: Number(values[r.codigo]) })) }); }}>
      <h2 className="text-section">{t('config.rules')} (REGLA_BIENESTAR)</h2>
      {(['SUFICIENCIA', 'ALERTA', 'CAMBIO', 'RECOMENDACION'] as const).map((tipo) => (
        <fieldset key={tipo} className="space-y-2">
          <legend className="label">{t(`config.type.${tipo}`)}</legend>
          {data.filter((r) => r.tipo === tipo).map((r) => (
            <label key={r.codigo} className="grid grid-cols-[1fr_96px] items-center gap-3">
              <span><span className="block">{r.descripcion}</span><span className="text-label text-muted">{r.codigo}</span></span>
              <input className="input touch tnum" type="number" step="1" required disabled={readOnly} value={values[r.codigo]} onChange={(e) => setValues({ ...values, [r.codigo]: e.target.value })} aria-label={r.codigo} />
            </label>
          ))}
        </fieldset>
      ))}
      {!readOnly && <button className="btn btn-primary touch" disabled={save.isPending}>{t('config.saveRules')}</button>}
    </form>
  );
}

function Thresholds({ data, readOnly }: { data: ConfigKpi[]; readOnly: boolean }) {
  const { t } = useTranslation();
  const [values, setValues] = useState<Record<string, { b: string; r: string }>>(() => Object.fromEntries(data.map((k) => [k.kpi, { b: String(k.umbral_bueno), r: String(k.umbral_regular) }])));
  const save = useSend<object>('PUT', '/api/config/kpi', t('config.saved'));
  return (
    <form className="card space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate({ kpi: data.map((k) => ({ kpi: k.kpi, umbral_bueno: Number(values[k.kpi]!.b), umbral_regular: Number(values[k.kpi]!.r) })) }); }}>
      <h2 className="text-section">{t('config.thresholds')} (CONFIG_KPI)</h2>
      <p className="text-label text-muted">{t('config.proposal')}</p>
      <ul className="space-y-3">
        {data.map((k) => (
          <li key={k.kpi} className="grid grid-cols-2 items-end gap-2 border-t border-line pt-2 sm:grid-cols-[1fr_96px_96px]">
            <div className="col-span-2 sm:col-span-1"><p>{k.kpi} · {t(`kpi.name.${k.kpi}`)}</p><p className="text-label text-muted">{k.sentido === 'MENOR' ? t('config.lower') : t('config.higher')}</p></div>
            {(['b', 'r'] as const).map((f) => (
              <label key={f}><span className="label block">{f === 'b' ? t('estado.bueno') : t('estado.regular')}</span>
                <input className="input touch tnum" type="number" step="0.01" required disabled={readOnly} value={values[k.kpi]![f]} onChange={(e) => setValues({ ...values, [k.kpi]: { ...values[k.kpi]!, [f]: e.target.value } })} aria-label={`${k.kpi} ${f === 'b' ? t('estado.bueno') : t('estado.regular')}`} />
              </label>
            ))}
          </li>
        ))}
      </ul>
      {!readOnly && <button className="btn btn-primary touch" disabled={save.isPending}>{t('config.saveThresholds')}</button>}
    </form>
  );
}

export default function Config() {
  const { t } = useTranslation();
  useTitle(t('nav.config'));
  const readOnly = useAuth((s) => s.user?.rol !== 'BIENESTAR');
  const rules = useGet<Rule[]>('reglas', '/api/config/reglas');
  const kpi = useGet<ConfigKpi[]>('config-kpi', '/api/config/kpi');
  const ai = useGet<AiSettingsData>('config-ia', '/api/config/ia');
  return (
    <div className="space-y-4">
      <PageHeader title={t('config.title')} subtitle={t('config.subtitle')} />
      <Warning>{t('config.warning')} <Link className="font-medium underline" to="/etl">{t('config.toEtl')}</Link></Warning>
      {readOnly && <p className="text-label text-muted">{t('config.readOnly')}</p>}
      {(rules.isLoading || kpi.isLoading) && <Loading rows={6} />}
      {rules.error || kpi.error ? <ErrorState error={rules.error ?? kpi.error} retry={() => { rules.refetch(); kpi.refetch(); }} /> : null}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {rules.data && <Rules key={rules.dataUpdatedAt} data={rules.data} readOnly={readOnly} />}
        {kpi.data && <Thresholds key={kpi.dataUpdatedAt} data={kpi.data} readOnly={readOnly} />}
      </div>
      {ai.data && <AiSettings key={ai.dataUpdatedAt} data={ai.data} readOnly={readOnly} />}
    </div>
  );
}
