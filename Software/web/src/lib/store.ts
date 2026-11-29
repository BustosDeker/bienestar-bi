import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Theme = 'light' | 'dark' | 'system';
export type Accent = 'teal' | 'blue' | 'violet' | 'rose';
export interface Filters { periodo?: string; ola?: number; facultad?: string; escuela?: string }

export const ACCENTS: Record<Accent, { light: string; strong: string; dark: string }> = {
  teal: { light: '#0F9D8A', strong: '#0B7A6B', dark: '#2DD4BF' },
  blue: { light: '#3B82F6', strong: '#1D4ED8', dark: '#60A5FA' },
  violet: { light: '#A855F7', strong: '#7E22CE', dark: '#C084FC' },
  rose: { light: '#EC4899', strong: '#BE185D', dark: '#F472B6' },
};

interface UI {
  theme: Theme; accent: Accent; lang: 'es' | 'en'; filters: Filters; sidebarCollapsed: boolean;
  set: (p: Partial<Omit<UI, 'set' | 'setFilters' | 'resetFilters'>>) => void;
  setFilters: (f: Filters) => void;
  resetFilters: () => void;
}

export const useUI = create<UI>()(
  persist(
    (set) => ({
      theme: 'system', accent: 'teal', lang: (navigator.language ?? 'es').startsWith('en') ? 'en' : 'es', filters: {}, sidebarCollapsed: false,
      set: (p) => set(p),
      setFilters: (f) => set((s) => {
        const next: Filters = { ...s.filters, ...f };
        if ('facultad' in f && f.facultad !== s.filters.facultad) delete next.escuela;
        for (const k of Object.keys(next) as (keyof Filters)[]) if (!next[k]) delete next[k];
        return { filters: next };
      }),
      resetFilters: () => set({ filters: {} }),
    }),
    { name: 'bienestar-ui', version: 1, migrate: (s) => ({ ...(s as object), filters: {} }) as UI },
  ),
);
export const isDark = (theme: Theme) => theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
