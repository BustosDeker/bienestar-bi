import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '../lib/api';
import { toast } from './ui';

export interface Interp {
  resumen: string; hallazgos: string[]; atencion?: string[]; nivel?: 'BAJO' | 'MEDIO' | 'ALTO'; razones?: string[];
  provider: string; origen: 'REGLA' | 'IA'; fallback: boolean; aviso: string;
}

const NIVEL = { BAJO: 'bg-good/15 text-good-t', MEDIO: 'bg-warn/20 text-warn-t', ALTO: 'bg-bad/15 text-bad-t' } as const;

/** «Interpretar con IA»: la IA explica en palabras lo que ya calcularon el SQL y las reglas; si falla, responde el respaldo por reglas. */
export default function Interpretation({ path, body, title, hint }: { path: string; body?: unknown; title: string; hint?: string }) {
  const { t } = useTranslation();
  const [data, setData] = useState<Interp | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try { setData(await api<Interp>(path, { method: 'POST', body: body ?? {} })); }
    catch (e) { toast.error(e instanceof ApiError && e.status === 0 ? t('error.offline') : (e as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <section className="card space-y-3" aria-labelledby="interp-h" data-testid="interpretation">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="interp-h" className="text-section">{title}</h2>
          {hint && <p className="text-label text-muted">{hint}</p>}
        </div>
        <button className="btn btn-primary touch" onClick={run} disabled={busy}><Sparkles size={14} aria-hidden /> {busy ? t('interp.running') : data ? t('interp.again') : t('interp.run')}</button>
      </div>
      {data && (
        <div role="status" className="space-y-3 border-t border-line pt-3">
          <p className="flex flex-wrap items-center gap-2 text-label text-muted">
            <span className="rounded-full border border-line px-2 py-0.5">{data.origen === 'IA' ? t('interp.byAi', { name: data.provider }) : t('interp.byRules')}</span>
            {data.fallback && <span>{t('interp.fallback')}</span>}
            {data.nivel && <span className={`rounded-full px-2 py-0.5 font-medium ${NIVEL[data.nivel]}`} data-testid="interp-level">{t('interp.level')}: {t(`interp.levels.${data.nivel}`)}</span>}
          </p>
          <p data-testid="interp-summary">{data.resumen}</p>
          <ul className="list-disc space-y-1 pl-5">{data.hallazgos.map((h, i) => <li key={i}>{h}</li>)}</ul>
          {(data.razones?.length ?? 0) > 0 && (
            <div><p className="label">{t('interp.reasons')}</p><ul className="list-disc space-y-1 pl-5">{data.razones!.map((h, i) => <li key={i}>{h}</li>)}</ul></div>
          )}
          {(data.atencion?.length ?? 0) > 0 && (
            <div><p className="label">{t('interp.attention')}</p><ul className="list-disc space-y-1 pl-5">{data.atencion!.map((h, i) => <li key={i}>{h}</li>)}</ul></div>
          )}
          <p className="text-label text-muted">{data.aviso}</p>
        </div>
      )}
    </section>
  );
}
