import { isDark, useUI } from './store';

export function useActions() {
  const { set, theme, lang } = useUI();
  return { toggleTheme: () => set({ theme: isDark(theme) ? 'light' : 'dark' }), toggleLang: () => set({ lang: lang === 'es' ? 'en' : 'es' }) };
}
