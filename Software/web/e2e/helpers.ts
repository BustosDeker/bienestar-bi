import { expect, type Page } from '@playwright/test';

export const BIENESTAR = ['bienestar@demo.edu', 'BIENESTAR'] as const;
export const DOCENTE = ['docente@demo.edu', 'ADMIN'] as const;
export const student = (cod: number) => [`estudiante${cod}@demo.edu`, 'ESTUDIANTE'] as const;

/** Estado local: español y tema indicado. Debe llamarse antes de la primera navegación. */
export async function prepare(page: Page, theme: 'light' | 'dark' = 'light') {
  await page.addInitScript((th) => {
    if (!sessionStorage.getItem('prepared')) {
      localStorage.setItem('bienestar-ui', JSON.stringify({ state: { lang: 'es', theme: th, accent: 'teal', filters: {} }, version: 1 }));
      sessionStorage.setItem('prepared', '1');
    }
  }, theme);
}

/** Inicia sesión por API (la cookie httpOnly queda en el contexto del navegador). */
export async function login(page: Page, [correo, rol]: readonly [string, string]) {
  const r = await page.request.post('/api/auth/login', { data: { correo, rol } });
  expect(r.ok(), `login ${correo}`).toBeTruthy();
}
