import { useTranslation } from 'react-i18next';
import { ConsentText, useConsent } from '../../components/ConsentGate';
import { EmptyState, ErrorState, Loading, PageHeader, useTitle } from '../../components/ui';
import { useResults, useSend } from '../../lib/hooks';
import { fmtDate } from '../../lib/util';
import { SupportBanner } from './shared';

export default function FollowUp() {
  const { t } = useTranslation();
  useTitle(t('nav.myFollow'));
  const r = useResults();
  const consent = useConsent();
  const save = useSend<{ acepta_seguimiento: boolean }>('POST', '/api/consentimiento', t('consent.saved'));
  if (r.isLoading || consent.isLoading) return <Loading rows={5} />;
  if (!r.data || !consent.data?.registro) return <ErrorState error={r.error ?? consent.error} retry={() => { r.refetch(); consent.refetch(); }} />;
  const accepted = consent.data.registro.acepta_seguimiento;
  const open = r.data.seguimientos.some((s) => s.estado !== 'CERRADO');
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title={t('myFollow.title')} subtitle={t('myFollow.subtitle')} />
      {(open || r.data.alerta) && <SupportBanner />}
      {r.data.seguimientos.length === 0 ? <EmptyState title={t('myFollow.empty')} hint={t('myFollow.emptyHint')} /> : (
        <ul className="space-y-2">
          {r.data.seguimientos.map((s) => (
            <li key={s.id_seguimiento} className="card">
              <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-medium">{t(`rule.${s.motivo}`)}</p><span className="rounded-full border border-line px-2 py-0.5 text-label">{t(`followState.${s.estado}`)}</span></div>
              <p className="text-label text-muted">{t('follow.opened')} {fmtDate(s.fecha_apertura)}{s.fecha_cierre ? ` · ${t('myFollow.closedOn')} ${fmtDate(s.fecha_cierre)}` : ''}</p>
            </li>
          ))}
        </ul>
      )}
      <section className="card space-y-3" data-testid="consent-panel">
        <h2 className="text-section">{t('consent.title')}</h2>
        <p role="status">{accepted ? t('myFollow.accepted') : t('myFollow.notAccepted')} <span className="text-muted">({t('myFollow.since', { date: fmtDate(consent.data.registro.fecha), version: consent.data.registro.version })})</span></p>
        <button className={`btn touch ${accepted ? '' : 'btn-primary'}`} disabled={save.isPending} onClick={() => save.mutate({ acepta_seguimiento: !accepted })}>{accepted ? t('myFollow.withdraw') : t('myFollow.accept')}</button>
        <details><summary className="min-h-[44px] cursor-pointer py-3 text-accent-strong">{t('myFollow.readText')}</summary><ConsentText texto={consent.data.texto} /></details>
      </section>
    </div>
  );
}
