import clsx from 'clsx';
import { Check, Eye, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, ErrorState, Loading, PageHeader, useTitle } from '../../components/ui';
import { useGet, useMeta, useResults, useSend } from '../../lib/hooks';
import type { Rec } from '../../lib/types';
import { fmtDate } from '../../lib/util';
import { SupportBanner } from './shared';

const FILTERS = ['pendientes', 'todas'] as const;

export default function Recs() {
  const { t } = useTranslation();
  useTitle(t('nav.myRecs'));
  const { data: meta } = useMeta();
  const results = useResults();
  const q = useGet<{ propias: Rec[] }>('recomendaciones', '/api/recomendaciones');
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('pendientes');
  const mark = useSend<{ id_recomendacion: number; estado: string }>('PATCH', '/api/recomendaciones', t('myRecs.saved'));
  const ai = useSend<object, { guardadas: number; fallback: boolean }>('POST', '/api/ai/recommend', (r) => t('myRecs.generated', { count: r.guardadas }));
  const alert = results.data && (results.data.alerta || results.data.seguimientos.some((s) => s.estado !== 'CERRADO'));
  const list = (q.data?.propias ?? []).filter((r) => filter === 'todas' || r.estado === 'NUEVA' || r.estado === 'VISTA');
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title={t('myRecs.title')} subtitle={t('myRecs.subtitle')} />
      {alert && <SupportBanner />}
      <section className="card space-y-2">
        <button className="btn btn-primary touch w-full" onClick={() => ai.mutate({})} disabled={ai.isPending}><Sparkles size={16} aria-hidden /> {t('myRecs.generate')}</button>
        <p className="text-label text-muted">{meta?.ia && meta.ia !== 'rules' ? t('myRecs.providerAi', { name: meta.ia }) : t('myRecs.providerRules')} {t('myRecs.privacy')}</p>
        {ai.data?.fallback && <p className="text-label text-warn-t">{t('myRecs.fallback')}</p>}
      </section>
      <div role="radiogroup" aria-label={t('myRecs.show')} className="flex gap-1">
        {FILTERS.map((f) => <button key={f} role="radio" aria-checked={filter === f} className={clsx('btn touch', filter === f && 'btn-primary')} onClick={() => setFilter(f)}>{t(`myRecs.${f}`)}</button>)}
      </div>
      {q.isLoading && <Loading rows={4} />}
      {q.error ? <ErrorState error={q.error} retry={() => q.refetch()} /> : null}
      {q.data && !list.length && <EmptyState title={t('myRecs.empty')} hint={t('myRecs.emptyHint')} />}
      <ul className="space-y-3">
        {list.map((r) => (
          <li key={r.id_recomendacion} data-rec={r.id_recomendacion} className="card space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-label">
              <span className="rounded-full bg-accent/10 px-2 py-0.5 font-medium text-accent-strong">{t(`category.${r.categoria}`)}</span>
              <span className="rounded-full border border-line px-2 py-0.5">{t(`source.${r.origen}`)}</span>
              <span className="rounded-full border border-line px-2 py-0.5" data-testid="rec-state">{t(`recState.${r.estado}`)}</span>
              <span className="ml-auto text-muted">{fmtDate(r.fecha)}</span>
            </div>
            <p>{r.texto}</p>
            <div className="flex flex-wrap gap-2">
              {([['VISTA', Eye], ['APLICADA', Check], ['DESCARTADA', X]] as const).filter(([s]) => s !== r.estado && !(s === 'VISTA' && r.estado !== 'NUEVA')).map(([s, Icon]) => (
                <button key={s} className="btn touch" disabled={mark.isPending} onClick={() => mark.mutate({ id_recomendacion: r.id_recomendacion, estado: s })}><Icon size={16} aria-hidden /> {t(`myRecs.mark.${s}`)}</button>
              ))}
            </div>
          </li>
        ))}
      </ul>
      <p className="text-label text-muted">{t('kpi.note10')}</p>
    </div>
  );
}
