import { useTranslation } from 'react-i18next';
import { Field, PageHeader, useTitle } from '../components/ui';
import { logout, useAuth } from '../lib/auth';
import { ACCENTS, useUI, type Accent, type Theme } from '../lib/store';

export default function Settings() {
  const { t } = useTranslation();
  useTitle(t('nav.settings'));
  const s = useUI();
  const user = useAuth((x) => x.user)!;
  const seg = <T extends string>(value: T, opts: T[], onChange: (v: T) => void, label: (v: T) => string, name: string) => (
    <div role="radiogroup" aria-label={name} className="flex flex-wrap gap-1">
      {opts.map((o) => <button key={o} role="radio" aria-checked={value === o} onClick={() => onChange(o)} className={`btn touch ${value === o ? 'btn-primary' : ''}`}>{label(o)}</button>)}
    </div>
  );
  return (
    <div className="space-y-4">
      <PageHeader title={t('nav.settings')} />
      <section className="card max-w-xl space-y-4">
        <div><span className="label mb-1 block">{t('settings.language')}</span>{seg<'es' | 'en'>(s.lang, ['es', 'en'], (v) => s.set({ lang: v }), (v) => (v === 'es' ? 'Español' : 'English'), t('settings.language'))}</div>
        <div><span className="label mb-1 block">{t('settings.themeLabel')}</span>{seg<Theme>(s.theme, ['light', 'dark', 'system'], (v) => s.set({ theme: v }), (v) => t(`settings.theme.${v}`), t('settings.themeLabel'))}</div>
        <Field label={t('settings.accentLabel')}>
          <div role="radiogroup" aria-label={t('settings.accentLabel')} className="flex gap-2">
            {(Object.keys(ACCENTS) as Accent[]).map((a) => (
              <button key={a} type="button" role="radio" aria-checked={s.accent === a} aria-label={t(`settings.accent.${a}`)} onClick={() => s.set({ accent: a })}
                className={`touch flex items-center justify-center rounded-full border-2 ${s.accent === a ? 'border-fg' : 'border-transparent'}`}><span className="block h-7 w-7 rounded-full" style={{ background: ACCENTS[a].light }} /></button>
            ))}
          </div>
        </Field>
      </section>
      <section className="card flex max-w-xl flex-wrap items-center justify-between gap-3">
        <p>{user.correo} · {t(`login.role.${user.rol}`)}</p>
        <button className="btn touch" onClick={logout}>{t('auth.logout')}</button>
      </section>
    </div>
  );
}
