import clsx from 'clsx';
import { ArrowLeft, ArrowRight, CalendarClock, CheckCircle2, Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ErrorState, Loading, PageHeader, useTitle } from '../../components/ui';
import { useGet, useSend } from '../../lib/hooks';
import { fmtDate } from '../../lib/util';
import { SupportBanner } from './shared';

interface Item { id_item: number; numero: number; enunciado: string; subescala: 'P' | 'N' | null; codigo: 'SWLS' | 'SPANE' | 'FLOR'; instrumento: string; escala_min: number; escala_max: number }
interface Form { hoy: string; ola: { numero: number; periodo: string; fin: string } | null; respondida: boolean; proxima: { numero: number; inicio: string } | null; items: Item[] }
const STEPS = ['SWLS', 'SPANE', 'FLOR'] as const;

export default function Survey() {
  const { t } = useTranslation();
  useTitle(t('nav.survey'));
  const q = useGet<Form>('encuesta', '/api/encuesta');
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [missing, setMissing] = useState(false);
  const [sent, setSent] = useState<{ recomendacionesNuevas: number } | null>(null);
  const send = useSend<object, { recomendacionesNuevas: number }>('POST', '/api/encuesta', t('survey.sent'));
  useEffect(() => { window.scrollTo(0, 0); }, [step]);

  if (q.isLoading) return <Loading rows={6} />;
  if (q.error || !q.data) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  const { ola, respondida, proxima, items } = q.data;
  const done = sent || respondida;
  if (done || !ola) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <PageHeader title={t('survey.title')} />
        <section className="card space-y-3 text-center" data-testid="survey-status">
          {done ? <CheckCircle2 size={36} className="mx-auto text-good-t" aria-hidden /> : <CalendarClock size={36} className="mx-auto text-muted" aria-hidden />}
          <p className="text-section">{done ? t('survey.already', { n: ola?.numero ?? '' }) : t('survey.noWave')}</p>
          {!done && proxima && <p className="text-muted">{t('survey.next', { n: proxima.numero, date: fmtDate(proxima.inicio) })}</p>}
          {sent && sent.recomendacionesNuevas > 0 && <p className="text-muted">{t('survey.newRecs', { count: sent.recomendacionesNuevas })}</p>}
          <div className="flex flex-wrap justify-center gap-2"><Link className="btn btn-primary" to="/mi">{t('survey.seeResults')}</Link><Link className="btn" to="/mi/recomendaciones">{t('nav.myRecs')}</Link></div>
        </section>
        {sent && <SupportBanner />}
      </div>
    );
  }
  const code = STEPS[step]!;
  const list = items.filter((i) => i.codigo === code);
  const answered = Object.keys(answers).length;
  const complete = list.every((i) => answers[i.id_item] !== undefined);
  const advance = () => {
    if (!complete) {
      setMissing(true);
      document.getElementById(`item-${list.find((i) => answers[i.id_item] === undefined)!.id_item}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    setMissing(false);
    if (step < STEPS.length - 1) setStep(step + 1);
    else send.mutate({ respuestas: items.map((i) => ({ id_item: i.id_item, valor: answers[i.id_item] })) }, { onSuccess: setSent });
  };
  const range = Array.from({ length: list[0]!.escala_max - list[0]!.escala_min + 1 }, (_, i) => list[0]!.escala_min + i);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title={t('survey.title')} subtitle={t('survey.wave', { n: ola.numero, term: ola.periodo, date: fmtDate(ola.fin) })} />
      <div>
        <div className="mb-1 flex justify-between text-label text-muted"><span>{t('survey.step', { n: step + 1, total: 3 })}</span><span className="tnum" data-testid="survey-count">{answered} / {items.length}</span></div>
        <div className="h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-label={t('survey.progress')} aria-valuenow={answered} aria-valuemin={0} aria-valuemax={items.length}><div className="h-full bg-accent-strong transition-all" style={{ width: `${(answered / items.length) * 100}%` }} /></div>
      </div>
      <section className="card space-y-1">
        <h2 className="text-section">{t(`survey.${code}.title`)}</h2>
        <p className="text-muted">{t(`survey.${code}.intro`)}</p>
        <ol className="list-none text-label text-muted">{range.map((v) => <li key={v}>{v} = {t(`survey.${code}.labels.${v}`)}</li>)}</ol>
      </section>
      {list.map((i) => (
        <fieldset key={i.id_item} id={`item-${i.id_item}`} className={clsx('card', missing && answers[i.id_item] === undefined && '!border-bad')}>
          <legend className="sr-only">{i.numero}. {i.enunciado}</legend>
          <p className="mb-2 font-medium" aria-hidden>{i.numero}. {i.enunciado}</p>
          <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${range.length}, minmax(0, 1fr))` }}>
            {range.map((v) => (
              <label key={v} className={clsx('flex min-h-[44px] cursor-pointer items-center justify-center rounded-ctl border text-section tnum focus-within:outline focus-within:outline-2 focus-within:outline-accent-strong', answers[i.id_item] === v ? 'border-accent-strong bg-accent-strong text-on-accent' : 'border-line hover:bg-line/50')}>
                <input type="radio" className="sr-only" name={`q${i.id_item}`} value={v} checked={answers[i.id_item] === v} onChange={() => setAnswers({ ...answers, [i.id_item]: v })} aria-label={`${v}: ${t(`survey.${code}.labels.${v}`)}`} />
                {v}
              </label>
            ))}
          </div>
          <p className="mt-1 min-h-[16px] text-label text-muted">{answers[i.id_item] !== undefined ? t(`survey.${code}.labels.${answers[i.id_item]}`) : ''}</p>
        </fieldset>
      ))}
      {missing && !complete && <p role="alert" className="text-bad-t">{t('survey.missing')}</p>}
      <div className="flex justify-between gap-2">
        <button className="btn touch" disabled={step === 0} onClick={() => { setStep(step - 1); setMissing(false); }}><ArrowLeft size={16} aria-hidden /> {t('common.back')}</button>
        <button className="btn btn-primary touch" onClick={advance} disabled={send.isPending}>{step < 2 ? <>{t('common.next')} <ArrowRight size={16} aria-hidden /></> : <><Send size={16} aria-hidden /> {t('survey.submit')}</>}</button>
      </div>
    </div>
  );
}
