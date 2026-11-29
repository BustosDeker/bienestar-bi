/** Capturas a 1440 px y 390 px, en claro y oscuro, en docs/capturas/. Además comprueba que no haya desbordes ni errores. */
import { expect, test } from '@playwright/test';
import { BIENESTAR, login, prepare, student } from './helpers';

const PAGES: [string, string, readonly [string, string] | null][] = [
  ['00-ingreso', '/login', null],
  ['01-resumen', '/', BIENESTAR],
  ['02-reporte-r1', '/reportes?r=1', BIENESTAR],
  ['03-reporte-r3', '/reportes?r=3', BIENESTAR],
  ['04-reporte-r6', '/reportes?r=6', BIENESTAR],
  ['05-reporte-r8', '/reportes?r=8', BIENESTAR],
  ['06-explorador', '/explorador', BIENESTAR],
  ['07-seguimientos', '/seguimientos', BIENESTAR],
  ['08-recomendaciones', '/recomendaciones', BIENESTAR],
  ['09-drivers', '/drivers', BIENESTAR],
  ['10-etl', '/etl', BIENESTAR],
  ['11-configuracion', '/configuracion', BIENESTAR],
  ['12-laboratorio-sql', '/sql', BIENESTAR],
  ['13-evidencia', '/evidencia', BIENESTAR],
  ['14-mis-resultados', '/mi', student(1001)],
  ['15-encuesta', '/mi/encuesta', student(1001)],
  ['16-registro', '/mi/registro', student(1001)],
  ['17-mis-recomendaciones', '/mi/recomendaciones', student(1001)],
  ['18-mi-seguimiento', '/mi/seguimiento', student(1001)],
  ['19-consentimiento', '/mi', student(1359)],
];

for (const theme of ['light', 'dark'] as const) {
  for (const [device, viewport] of [['desktop', { width: 1440, height: 900 }], ['mobile', { width: 390, height: 844 }]] as const) {
    test(`capturas ${device} ${theme}`, async ({ browser }) => {
      test.setTimeout(240_000);
      const problems: string[] = [];
      for (const [name, path, user] of PAGES) {
        const context = await browser.newContext({ viewport, reducedMotion: 'reduce', serviceWorkers: 'block', isMobile: device === 'mobile', hasTouch: device === 'mobile' });
        const page = await context.newPage();
        page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
        await prepare(page, theme);
        if (user) await login(page, user);
        await page.goto(path);
        await page.waitForLoadState('networkidle');
        await expect(page.locator('.skeleton')).toHaveCount(0);
        // recorre la página para que se dibujen los gráficos que aparecen al desplazarse
        const height = await page.evaluate(() => document.documentElement.scrollHeight);
        for (let y = 0; y < height; y += viewport.height / 2) { await page.evaluate((top) => window.scrollTo(0, top), y); await page.waitForTimeout(60); }
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForTimeout(500);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (overflow > 1) problems.push(`${name}: desborde horizontal de ${overflow}px`);
        await page.screenshot({ path: `../docs/capturas/${name}-${device}-${theme}.png`, fullPage: true });
        await context.close();
      }
      expect(problems).toEqual([]);
    });
  }
}
