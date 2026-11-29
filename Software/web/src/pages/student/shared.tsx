import { LifeBuoy } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** Se muestra siempre que hay una alerta o un seguimiento abierto. */
export function SupportBanner() {
  const { t } = useTranslation();
  return (
    <div role="note" data-testid="support" className="flex items-start gap-3 rounded-card border border-accent-strong/50 bg-accent/10 p-4">
      <LifeBuoy size={22} className="mt-0.5 shrink-0 text-accent-strong" aria-hidden />
      <div><p className="font-semibold">{t('support.title')}</p><p>{t('support.text')}</p><p className="mt-1 text-label text-muted">{t('support.disclaimer')}</p></div>
    </div>
  );
}
