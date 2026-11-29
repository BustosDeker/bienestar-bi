import clsx from 'clsx';
import {
  BookOpen, BrainCircuit, ChevronDown, ChevronsLeft, ChevronsRight, ClipboardList, Compass, Database, FileSpreadsheet, Filter, HeartPulse, LayoutDashboard, LifeBuoy, LogOut, MoreHorizontal, NotebookPen, RotateCcw, Search, Settings2, ShieldCheck, SlidersHorizontal, Sparkles, UserRound, Workflow, type LucideIcon,
} from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { canOpen, homeOf, logout, useAuth, type User } from '../lib/auth';
import { useMeta } from '../lib/hooks';
import { useUI } from '../lib/store';
import ConsentGate from './ConsentGate';
import { Sheet, Toaster } from './ui';

export interface NavItem { to: string; key: string; icon: LucideIcon }
const loadPalette = () => import('./Palette');
const Palette = lazy(loadPalette);
const NAV: NavItem[] = [
  { to: '/', key: 'overview', icon: LayoutDashboard },
  { to: '/reportes', key: 'reports', icon: FileSpreadsheet },
  { to: '/explorador', key: 'explorer', icon: Compass },
  { to: '/seguimientos', key: 'followups', icon: LifeBuoy },
  { to: '/recomendaciones', key: 'recs', icon: Sparkles },
  { to: '/drivers', key: 'drivers', icon: BrainCircuit },
  { to: '/etl', key: 'etl', icon: Workflow },
  { to: '/configuracion', key: 'config', icon: SlidersHorizontal },
  { to: '/sql', key: 'sql', icon: Database },
  { to: '/evidencia', key: 'evidence', icon: BookOpen },
  { to: '/mi', key: 'myResults', icon: HeartPulse },
  { to: '/mi/encuesta', key: 'survey', icon: ClipboardList },
  { to: '/mi/registro', key: 'logs', icon: NotebookPen },
  { to: '/mi/recomendaciones', key: 'myRecs', icon: Sparkles },
  { to: '/mi/seguimiento', key: 'myFollow', icon: LifeBuoy },
];
/** Páginas en las que aplican los filtros globales y cuáles de ellos. */
const FILTERED: Record<string, { ola: boolean }> = { '/': { ola: true }, '/reportes': { ola: true }, '/explorador': { ola: true }, '/recomendaciones': { ola: true }, '/drivers': { ola: false } };

function Filters({ path, stacked }: { path: string; stacked?: boolean }) {
  const { t } = useTranslation();
  const { data: meta } = useMeta();
  const f = useUI((s) => s.filters);
  const setFilters = useUI((s) => s.setFilters);
  const faculties = [...new Set(meta?.programas.map((p) => p.Facultad))];
  const schools = meta?.programas.filter((p) => !f.facultad || p.Facultad === f.facultad).map((p) => p.Escuela) ?? [];
  const sel = (id: string, label: string, value: string, onChange: (v: string) => void, opts: [string, string][], all = label) => (
    <label className={stacked ? 'block' : 'min-w-0'}>
      <span className={stacked ? 'label mb-1 block' : 'sr-only'}>{label}</span>
      <select id={id} className={clsx('input', stacked ? 'touch' : '!w-auto max-w-[170px] truncate')} value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        <option value="">{all}</option>
        {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
  return (
    <div className={stacked ? 'space-y-3' : 'flex flex-wrap items-center gap-2'}>
      {sel('f-periodo', t('filters.term'), f.periodo ?? '', (v) => setFilters({ periodo: v || undefined }), (meta?.periodos ?? []).map((x) => [x, x]), t('filters.termAll'))}
      {FILTERED[path]?.ola && sel('f-ola', t('filters.wave'), f.ola ? String(f.ola) : '', (v) => setFilters({ ola: v ? Number(v) : undefined }), (meta?.olas ?? []).map((o) => [String(o.numero), `${t('common.wave')} ${o.numero}`]))}
      {sel('f-facultad', t('filters.faculty'), f.facultad ?? '', (v) => setFilters({ facultad: v || undefined }), faculties.map((x) => [x, x]))}
      {sel('f-escuela', t('filters.school'), f.escuela ?? '', (v) => setFilters({ escuela: v || undefined }), schools.map((x) => [x, x]))}
    </div>
  );
}

/** Guarda de acceso: exige sesión y que la ruta esté permitida para el rol. */
export default function Layout() {
  const user = useAuth((s) => s.user);
  const loc = useLocation();
  if (!user) return <Navigate to="/login" replace />;
  if (!canOpen(user.rol, loc.pathname)) return <Navigate to={homeOf(user.rol)} replace />;
  return <Shell user={user} />;
}

function Shell({ user }: { user: User }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const go = useNavigate();
  const { sidebarCollapsed: collapsed, set, filters, resetFilters } = useUI();
  const [more, setMore] = useState(false);
  const [filterSheet, setFilterSheet] = useState(false);
  const [palette, setPalette] = useState(false);
  const [menu, setMenu] = useState(false);
  const { data: meta } = useMeta();

  const nav = NAV.filter((n) => canOpen(user.rol, n.to));
  const main = nav.slice(0, 4), rest = nav.slice(4);
  const showFilters = user.rol !== 'ESTUDIANTE' && pathname in FILTERED;
  const active = Object.keys(filters).length;
  const name = user.rol === 'ESTUDIANTE' ? `${t('common.student')} ${user.cod_estudiante}` : user.correo.split('@')[0];

  useEffect(() => { setMore(false); setMenu(false); }, [pathname]);
  // precarga la paleta poco después de entrar para que responda a la primera pulsación
  useEffect(() => { const id = window.setTimeout(loadPalette, 1500); return () => window.clearTimeout(id); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette((o) => !o); }
      else if (e.key === 'Escape') setMenu(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const link = ({ isActive }: { isActive: boolean }) => clsx('flex min-h-[44px] items-center gap-3 rounded-ctl px-3 text-body', isActive ? 'bg-accent/10 font-medium text-accent-strong' : 'text-muted hover:bg-line/50 hover:text-fg');
  return (
    <div className="flex min-h-full">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[80] focus:rounded-ctl focus:bg-surface focus:p-2">{t('common.skip')}</a>
      <aside className={clsx('chrome sticky top-0 hidden h-screen shrink-0 flex-col border-r border-line bg-surface md:flex', collapsed ? 'w-[68px]' : 'w-[232px]')}>
        <div className="flex h-14 items-center gap-2 px-4">
          <img src="/icon.svg" alt="" width={28} height={28} className="h-7 w-7 rounded-lg" />
          {!collapsed && <span className="text-section">{t('app.name')}</span>}
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 py-2" aria-label={t('nav.main')}>
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} end title={collapsed ? t(`nav.${n.key}`) : undefined} aria-label={collapsed ? t(`nav.${n.key}`) : undefined} className={link}>
              <n.icon size={18} strokeWidth={1.5} aria-hidden className="shrink-0" /> {!collapsed && t(`nav.${n.key}`)}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-line p-2">
          <button className="btn btn-ghost touch w-full justify-start" onClick={() => set({ sidebarCollapsed: !collapsed })} aria-label={collapsed ? t('nav.expand') : t('nav.collapse')}>
            {collapsed ? <ChevronsRight size={16} aria-hidden /> : <><ChevronsLeft size={16} aria-hidden /> {t('nav.collapse')}</>}
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header data-testid="topbar" className="chrome sticky top-0 z-30 flex min-h-14 items-center gap-2 border-b border-line bg-bg/95 px-4 py-2 backdrop-blur">
          {showFilters ? <div className="hidden min-w-0 flex-1 lg:block"><Filters path={pathname} /></div> : null}
          {showFilters && (
            <button className="btn touch lg:hidden" onClick={() => setFilterSheet(true)}><Filter size={16} aria-hidden /> {t('filters.title')}{active ? ` (${active})` : ''}</button>
          )}
          {showFilters && active > 0 && <button className="btn btn-ghost touch" onClick={resetFilters} aria-label={t('filters.reset')}><RotateCcw size={16} aria-hidden /></button>}
          <div className={clsx('flex-1', showFilters && 'lg:hidden')} />
          {showFilters && <span className="hidden items-center gap-1 rounded-full border border-line px-2 py-1 text-label text-muted 2xl:inline-flex" title={t('filters.kHint', { k: meta?.k ?? 5 })}><ShieldCheck size={14} aria-hidden /> k={meta?.k ?? 5}</span>}
          <button className="btn touch" onClick={() => setPalette(true)} aria-label={t('palette.title')}>
            <Search size={16} aria-hidden /> <span className="hidden text-muted xl:inline">{t('palette.search')}</span><kbd className="hidden rounded border border-line px-1.5 text-label text-muted xl:inline">Ctrl K</kbd>
          </button>
          <div className="relative" data-testid="user-menu">
            <button className="btn touch" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((o) => !o)} aria-label={t('auth.menu', { name })}>
              <UserRound size={16} aria-hidden /> <span className="hidden max-w-[150px] truncate md:inline">{name}</span> <ChevronDown size={14} aria-hidden />
            </button>
            {menu && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setMenu(false)} aria-hidden />
                <div role="menu" className="absolute right-0 top-full z-50 mt-1 w-60 rounded-card border border-line bg-surface p-1 shadow-float">
                  <div className="px-3 py-2"><p className="truncate font-medium">{user.correo}</p><p className="text-label text-muted">{t(`login.role.${user.rol}`)}</p></div>
                  <button role="menuitem" className="btn btn-ghost touch w-full justify-start" onClick={() => go('/ajustes')}><Settings2 size={16} aria-hidden /> {t('nav.settings')}</button>
                  <button role="menuitem" className="btn btn-ghost touch w-full justify-start" onClick={logout}><LogOut size={16} aria-hidden /> {t('auth.logout')}</button>
                </div>
              </>
            )}
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-content px-4 pb-28 pt-5 md:px-6 md:pb-10" tabIndex={-1}>
          <div key={pathname} className="page-enter">
            {user.rol === 'ESTUDIANTE' && pathname !== '/ajustes' ? <ConsentGate><Outlet /></ConsentGate> : <Outlet />}
          </div>
        </main>
      </div>

      <nav className="chrome fixed inset-x-0 bottom-0 z-40 grid border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden" style={{ gridTemplateColumns: `repeat(${main.length + (rest.length ? 1 : 0)}, minmax(0, 1fr))` }} aria-label={t('nav.main')}>
        {main.map((n) => (
          <NavLink key={n.to} to={n.to} end className={({ isActive }) => clsx('flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-1 text-center text-[11px] leading-tight', isActive ? 'text-accent-strong' : 'text-muted')}>
            <n.icon size={20} strokeWidth={1.5} aria-hidden /> <span>{t(`navShort.${n.key}`)}</span>
          </NavLink>
        ))}
        {rest.length > 0 && <button className="flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] text-muted" onClick={() => setMore(true)}><MoreHorizontal size={20} aria-hidden /> <span>{t('nav.more')}</span></button>}
      </nav>
      <Sheet open={more} onOpenChange={setMore} title={t('nav.more')} side="bottom">
        <div className="grid grid-cols-2 gap-2">
          {rest.map((n) => <NavLink key={n.to} to={n.to} end className="btn touch justify-start text-left"><n.icon size={18} aria-hidden /> {t(`nav.${n.key}`)}</NavLink>)}
        </div>
      </Sheet>
      <Sheet open={filterSheet} onOpenChange={setFilterSheet} title={t('filters.title')} side="bottom">
        <Filters path={pathname} stacked />
        <div className="mt-4 flex gap-2"><button className="btn btn-primary touch flex-1" onClick={() => setFilterSheet(false)}>{t('common.apply')}</button><button className="btn touch" onClick={resetFilters}>{t('filters.reset')}</button></div>
      </Sheet>
      {palette && <Suspense fallback={null}><Palette open={palette} setOpen={setPalette} items={nav} /></Suspense>}
      <Toaster />
    </div>
  );
}
