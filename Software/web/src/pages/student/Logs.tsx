import clsx from 'clsx';
import { CalendarCheck, CheckCircle2, Lock } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ErrorState, Field, Loading, Modal, PageHeader, useTitle } from '../../components/ui';
import { useGet, useMeta, useSend } from '../../lib/hooks';
import type { Meta } from '../../lib/types';
import { addDays, fmtDate } from '../../lib/util';

interface Week { semana: string; fin: string; cerrada: boolean; puedeCerrar: boolean; interacciones: number; actividades: number }
interface Weeks { hoy: string; inicio: string; semanas: Week[] }
type Tab = 'interaction' | 'activity' | 'week';

/** Fecha más reciente (hasta hoy) que cae en una semana abierta. */
function defaultDate(w: Weeks) {
  const open = w.semanas.find((s) => !s.cerrada);
  if (!open) return w.hoy;
  return open.fin < w.hoy ? open.fin : w.hoy;
}

function InteractionForm({ meta, weeks }: { meta: Meta; weeks: Weeks }) {
  const { t } = useTranslation();
  const [v, setV] = useState({ id_vinculo: 1, id_modalidad: 1, fecha: defaultDate(weeks), duracion_horas: '1', valoracion: 0 });
  const send = useSend<object>('POST', '/api/interaccion', t('logs.savedInteraction'));
  return (
    <form className="card space-y-3" onSubmit={(e) => { e.preventDefault(); send.mutate({ ...v, duracion_horas: Number(v.duracion_horas) }); }}>
      <Field label={t('logs.whenInteraction')}><input type="date" className="input touch" required min={weeks.inicio} max={weeks.hoy} value={v.fecha} onChange={(e) => setV({ ...v, fecha: e.target.value })} /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('logs.who')}><select className="input touch" value={v.id_vinculo} onChange={(e) => setV({ ...v, id_vinculo: Number(e.target.value) })}>{meta.vinculos.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></Field>
        <Field label={t('logs.how')}><select className="input touch" value={v.id_modalidad} onChange={(e) => setV({ ...v, id_modalidad: Number(e.target.value) })}>{meta.modalidades.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></Field>
      </div>
      <Field label={t('logs.hours')} hint={t('logs.hoursHint')}><input type="number" className="input touch tnum" required min={0.25} max={24} step={0.25} value={v.duracion_horas} onChange={(e) => setV({ ...v, duracion_horas: e.target.value })} /></Field>
      <fieldset>
        <legend className="label mb-1">{t('logs.rating')}</legend>
        <div className="grid grid-cols-5 gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className={clsx('flex min-h-[44px] cursor-pointer items-center justify-center rounded-ctl border text-section focus-within:outline focus-within:outline-2 focus-within:outline-accent-strong', v.valoracion === n ? 'border-accent-strong bg-accent-strong text-on-accent' : 'border-line')}>
              <input type="radio" name="valoracion" className="sr-only" required checked={v.valoracion === n} onChange={() => setV({ ...v, valoracion: n })} aria-label={`${n}`} />{n}
            </label>
          ))}
        </div>
        <p className="mt-1 text-label text-muted">{t('logs.ratingHint')}</p>
      </fieldset>
      <button className="btn btn-primary touch w-full" disabled={send.isPending || !v.valoracion}>{t('logs.saveInteraction')}</button>
    </form>
  );
}

function ActivityForm({ meta, weeks }: { meta: Meta; weeks: Weeks }) {
  const { t } = useTranslation();
  const [v, setV] = useState({ id_actividad: 1, fecha: defaultDate(weeks), duracion_min: '30' });
  const send = useSend<object>('POST', '/api/actividad', t('logs.savedActivity'));
  const a = meta.actividades.find((x) => x.id === v.id_actividad);
  return (
    <form className="card space-y-3" onSubmit={(e) => { e.preventDefault(); send.mutate({ ...v, duracion_min: Number(v.duracion_min) }); }}>
      <Field label={t('logs.whenActivity')}><input type="date" className="input touch" required min={weeks.inicio} max={weeks.hoy} value={v.fecha} onChange={(e) => setV({ ...v, fecha: e.target.value })} /></Field>
      <Field label={t('logs.what')} hint={a ? `${a.tipo} · ${t('logs.intensity')} ${a.intensidad.toLowerCase()}` : undefined}>
        <select className="input touch" value={v.id_actividad} onChange={(e) => setV({ ...v, id_actividad: Number(e.target.value) })}>{meta.actividades.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select>
      </Field>
      <Field label={t('logs.minutes')} hint={t('logs.minutesHint')}><input type="number" className="input touch tnum" required min={1} max={600} step={1} value={v.duracion_min} onChange={(e) => setV({ ...v, duracion_min: e.target.value })} /></Field>
      <button className="btn btn-primary touch w-full" disabled={send.isPending}>{t('logs.saveActivity')}</button>
    </form>
  );
}

function WeekList({ weeks }: { weeks: Weeks }) {
  const { t } = useTranslation();
  const [confirm, setConfirm] = useState<Week | null>(null);
  const close = useSend<{ semana_inicio: string }>('POST', '/api/semana/cerrar', t('logs.closed'));
  return (
    <section className="space-y-2">
      <p className="text-muted">{t('logs.weekIntro')}</p>
      <ul className="space-y-2">
        {weeks.semanas.map((w) => (
          <li key={w.semana} data-week={w.semana} className="card flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-medium">{fmtDate(w.semana)} – {fmtDate(addDays(w.semana, 6))}</p>
              <p className="text-label text-muted">{t('logs.counts', { i: w.interacciones, a: w.actividades })}</p>
            </div>
            {w.cerrada ? <span className="inline-flex items-center gap-1 text-good-t"><CheckCircle2 size={16} aria-hidden /> {t('logs.isClosed')}</span>
              : w.puedeCerrar ? <button className="btn btn-primary touch" onClick={() => setConfirm(w)}><CalendarCheck size={16} aria-hidden /> {t('logs.close')}</button>
              : <span className="inline-flex items-center gap-1 text-label text-muted"><Lock size={14} aria-hidden /> {t('logs.inProgress')}</span>}
          </li>
        ))}
      </ul>
      <Modal open={Boolean(confirm)} onOpenChange={(o) => !o && setConfirm(null)} title={t('logs.close')} description={confirm ? `${fmtDate(confirm.semana)} – ${fmtDate(confirm.fin)}` : ''}>
        <p>{t('logs.confirm')}</p>
        {confirm && confirm.interacciones + confirm.actividades === 0 && <p className="mt-2 text-label text-muted">{t('logs.emptyWeek')}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn touch" onClick={() => setConfirm(null)}>{t('common.cancel')}</button>
          <button className="btn btn-primary touch" disabled={close.isPending} onClick={() => close.mutate({ semana_inicio: confirm!.semana }, { onSettled: () => setConfirm(null) })}>{t('logs.confirmYes')}</button>
        </div>
      </Modal>
    </section>
  );
}

export default function Logs() {
  const { t } = useTranslation();
  useTitle(t('nav.logs'));
  const meta = useMeta();
  const weeks = useGet<Weeks>('semana', '/api/semana');
  const [tab, setTab] = useState<Tab>('interaction');
  if (meta.isLoading || weeks.isLoading) return <Loading rows={5} />;
  if (!meta.data || !weeks.data) return <ErrorState error={meta.error ?? weeks.error} retry={() => { meta.refetch(); weeks.refetch(); }} />;
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title={t('logs.title')} subtitle={t('logs.subtitle')} />
      <div role="tablist" aria-label={t('logs.title')} className="grid grid-cols-3 gap-1">
        {(['interaction', 'activity', 'week'] as Tab[]).map((x) => <button key={x} role="tab" aria-selected={tab === x} className={clsx('btn touch', tab === x && 'btn-primary')} onClick={() => setTab(x)}>{t(`logs.tab.${x}`)}</button>)}
      </div>
      {tab === 'interaction' && <InteractionForm meta={meta.data} weeks={weeks.data} />}
      {tab === 'activity' && <ActivityForm meta={meta.data} weeks={weeks.data} />}
      {tab === 'week' && <WeekList weeks={weeks.data} />}
    </div>
  );
}
