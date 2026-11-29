import * as Dialog from '@radix-ui/react-dialog';
import { Command } from 'cmdk';
import { Languages, LogOut, Settings2, SunMoon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { logout } from '../lib/auth';
import { useActions } from '../lib/actions';
import type { NavItem } from './Layout';

/** Paleta Ctrl/⌘+K: ir a cualquier página permitida o ejecutar una acción. */
export default function Palette({ open, setOpen, items }: { open: boolean; setOpen: (o: boolean) => void; items: NavItem[] }) {
  const { t } = useTranslation();
  const go = useNavigate();
  const act = useActions();
  const run = (f: () => void) => () => { setOpen(false); f(); };
  const row = 'flex min-h-[44px] cursor-pointer items-center gap-3 rounded-ctl px-3 data-[selected=true]:bg-line/60';
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <Dialog.Content className="fixed left-1/2 top-[12vh] z-50 w-[min(560px,calc(100vw-24px))] -translate-x-1/2 overflow-hidden rounded-panel border border-line bg-surface shadow-float">
          <Dialog.Title className="sr-only">{t('palette.title')}</Dialog.Title>
          <Dialog.Description className="sr-only">{t('palette.placeholder')}</Dialog.Description>
          <Command label={t('palette.title')}>
            <Command.Input className="w-full border-b border-line bg-transparent px-4 py-3 text-section outline-none" placeholder={t('palette.placeholder')} />
            <Command.List className="max-h-[50vh] overflow-auto p-2">
              <Command.Empty className="p-4 text-center text-muted">{t('palette.empty')}</Command.Empty>
              <Command.Group heading={t('palette.go')} className="text-label text-muted [&_[cmdk-item]]:text-body [&_[cmdk-item]]:text-fg">
                {items.map((n) => <Command.Item key={n.to} className={row} onSelect={run(() => go(n.to))}><n.icon size={16} aria-hidden /> {t(`nav.${n.key}`)}</Command.Item>)}
              </Command.Group>
              <Command.Group heading={t('palette.actions')} className="text-label text-muted [&_[cmdk-item]]:text-body [&_[cmdk-item]]:text-fg">
                <Command.Item className={row} onSelect={run(act.toggleTheme)}><SunMoon size={16} aria-hidden /> {t('palette.theme')}</Command.Item>
                <Command.Item className={row} onSelect={run(act.toggleLang)}><Languages size={16} aria-hidden /> {t('palette.lang')}</Command.Item>
                <Command.Item className={row} onSelect={run(() => go('/ajustes'))}><Settings2 size={16} aria-hidden /> {t('nav.settings')}</Command.Item>
                <Command.Item className={row} onSelect={run(logout)}><LogOut size={16} aria-hidden /> {t('auth.logout')}</Command.Item>
              </Command.Group>
            </Command.List>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

