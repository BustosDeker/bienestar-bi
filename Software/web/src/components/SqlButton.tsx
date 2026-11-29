import { Check, Copy, Database } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useGet } from '../lib/hooks';
import { ErrorState, Loading, Modal } from './ui';

/** Botón «Ver consulta SQL»: muestra la consulta que demuestra el dato y permite ejecutarla en el laboratorio. */
export default function SqlButton({ sql, path, title, compact }: { sql?: string[]; path?: string; title: string; compact?: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<number | null>(null);
  const go = useNavigate();
  const q = useGet<{ sql: string }>('sql', path ?? '', open && Boolean(path));
  const list = sql ?? (q.data ? [q.data.sql] : []);
  const copy = async (s: string, i: number) => {
    await navigator.clipboard?.writeText(s).catch(() => undefined);
    setCopied(i); setTimeout(() => setCopied(null), 1500);
  };
  return (
    <>
      <button className={compact ? 'btn btn-ghost !px-2 text-label text-muted' : 'btn'} onClick={() => setOpen(true)} aria-label={`${t('sql.show')}: ${title}`}>
        <Database size={14} aria-hidden /> {t('sql.show')}
      </button>
      <Modal open={open} onOpenChange={setOpen} title={`${t('sql.title')}: ${title}`} description={t('sql.hint')} wide>
        {path && q.isLoading ? <Loading /> : null}
        {q.error ? <ErrorState error={q.error} retry={() => q.refetch()} /> : null}
        <div className="space-y-4">
          {list.map((s, i) => (
            <div key={i}>
              <div className="mb-1 flex flex-wrap justify-end gap-2">
                <button className="btn" onClick={() => copy(s, i)}>{copied === i ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />} {copied === i ? t('common.copied') : t('common.copy')}</button>
                <button className="btn" onClick={() => go('/sql', { state: { sql: s.replace(/^USE .*\nGO\n/, '') } })}>{t('sql.openLab')}</button>
              </div>
              <pre tabIndex={0} className="max-h-80 overflow-auto rounded-card border border-line bg-bg p-3 text-label leading-5"><code>{s}</code></pre>
            </div>
          ))}
        </div>
      </Modal>
    </>
  );
}
