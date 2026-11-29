import { ShieldCheck } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useGet, useSend } from '../lib/hooks';
import { useUI } from '../lib/store';
import { ErrorState, Loading } from './ui';

export interface ConsentInfo { version: string; texto: string[]; registro: { version: string; acepta_seguimiento: boolean; fecha: string } | null }
export const useConsent = () => {
  const lang = useUI((s) => s.lang);
  return useGet<ConsentInfo>('consentimiento', `/api/consentimiento?lang=${lang}`);
};

/** Primer ingreso: el estudiante lee el consentimiento (Anexo F) antes de participar. */
export default function ConsentGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const q = useConsent();
  const save = useSend<{ acepta_seguimiento: boolean }>('POST', '/api/consentimiento', t('consent.saved'));
  const [read, setRead] = useState(false);
  const [follow, setFollow] = useState(false);
  if (q.isLoading) return <Loading rows={4} />;
  if (q.error) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  if (q.data?.registro) return <>{children}</>;
  return (
    <div className="mx-auto max-w-2xl">
      <section className="card space-y-4" aria-labelledby="consent-title">
        <div className="flex items-center gap-2"><ShieldCheck size={22} className="text-accent-strong" aria-hidden /><h1 id="consent-title" className="text-title">{t('consent.title')}</h1></div>
        <p className="text-muted">{t('consent.intro')}</p>
        <ConsentText texto={q.data!.texto} />
        <label className="flex min-h-[44px] items-start gap-3 rounded-card border border-line p-3">
          <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={read} onChange={(e) => setRead(e.target.checked)} />
          <span>{t('consent.accept')}</span>
        </label>
        <label className="flex min-h-[44px] items-start gap-3 rounded-card border border-line p-3">
          <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={follow} onChange={(e) => setFollow(e.target.checked)} />
          <span>{t('consent.follow')} <span className="block text-label text-muted">{t('consent.followHint')}</span></span>
        </label>
        <button className="btn btn-primary touch w-full" disabled={!read || save.isPending} onClick={() => save.mutate({ acepta_seguimiento: follow })}>{t('consent.continue')}</button>
      </section>
    </div>
  );
}

export const ConsentText = ({ texto }: { texto: string[] }) => (
  <ol className="list-decimal space-y-2 pl-5">{texto.map((p) => <li key={p}>{p}</li>)}</ol>
);
