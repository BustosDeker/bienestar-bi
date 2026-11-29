import clsx from 'clsx';
import { GraduationCap, HeartHandshake, HeartPulse, Languages, LogIn, SunMoon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate } from 'react-router-dom';
import { Field, useTitle } from '../components/ui';
import { homeOf, login, useAuth, type Rol } from '../lib/auth';
import { isDark, useUI } from '../lib/store';

const ROLES: { rol: Rol; correo: string; icon: typeof HeartPulse }[] = [
  { rol: 'ESTUDIANTE', correo: 'estudiante1001@demo.edu', icon: HeartPulse },
  { rol: 'BIENESTAR', correo: 'bienestar@demo.edu', icon: HeartHandshake },
  { rol: 'ADMIN', correo: 'docente@demo.edu', icon: GraduationCap },
];

/** Ingreso de demostración: correo de USUARIO y selector de rol. */
export default function Login() {
  const { t } = useTranslation();
  useTitle(t('login.title'));
  const user = useAuth((s) => s.user);
  const { set, theme, lang } = useUI();
  const [rol, setRol] = useState<Rol>('BIENESTAR');
  const [correo, setCorreo] = useState('bienestar@demo.edu');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={homeOf(user.rol)} replace />;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    const err = await login(correo, rol);
    setBusy(false);
    if (err) setError(err === 'offline' ? t('error.offline') : err);
  };
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-4">
      <div className="flex w-full max-w-md justify-end gap-2">
        <button className="btn touch" onClick={() => set({ lang: lang === 'es' ? 'en' : 'es' })}><Languages size={16} aria-hidden /> {lang === 'es' ? 'English' : 'Español'}</button>
        <button className="btn touch" onClick={() => set({ theme: isDark(theme) ? 'light' : 'dark' })} aria-label={t('palette.theme')}><SunMoon size={16} aria-hidden /></button>
      </div>
      <form className="card w-full max-w-md space-y-4 !p-6" onSubmit={submit}>
        <div className="flex items-center gap-3">
          <img src="/icon.svg" alt="" width={40} height={40} className="h-10 w-10 rounded-card" />
          <div><h1 className="text-title">{t('app.name')} BI</h1><p className="text-label text-muted">{t('login.subtitle')}</p></div>
        </div>
        <fieldset>
          <legend className="label mb-1">{t('login.roleLabel')}</legend>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t('login.roleLabel')}>
            {ROLES.map((r) => (
              <button type="button" role="radio" aria-checked={rol === r.rol} key={r.rol} onClick={() => { setRol(r.rol); setCorreo(r.correo); setError(null); }}
                className={clsx('flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-card border text-body', rol === r.rol ? 'border-accent-strong bg-accent/10 font-medium text-accent-strong' : 'border-line text-muted hover:text-fg')}>
                <r.icon size={20} strokeWidth={1.5} aria-hidden /> {t(`login.role.${r.rol}`)}
              </button>
            ))}
          </div>
        </fieldset>
        <Field label={t('login.email')}><input className="input touch" type="email" required autoComplete="username" value={correo} onChange={(e) => setCorreo(e.target.value)} /></Field>
        {error && <p role="alert" className="text-body text-bad-t">{error}</p>}
        <button className="btn btn-primary touch w-full" disabled={busy}><LogIn size={16} aria-hidden /> {t('login.submit')}</button>
        <p className="text-label text-muted">{t('login.demo')}</p>
      </form>
    </main>
  );
}
