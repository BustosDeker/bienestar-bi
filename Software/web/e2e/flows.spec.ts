import { expect, test, type Page } from '@playwright/test';
import { BIENESTAR, login, prepare, student } from './helpers';

const errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors.length = 0;
  page.on('pageerror', (e) => errors.push(e.message));
  await prepare(page);
});
test.afterEach(() => expect(errors, 'errores de JavaScript en la página').toEqual([]));

const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);

test('ingreso por correo y rol desde la pantalla', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/login/);
  await page.getByRole('radio', { name: 'Estudiante' }).click();
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page).toHaveURL(/\/mi$/);
});

test('consentimiento en el primer ingreso y encuesta de 25 respuestas', async ({ page }) => {
  await login(page, student(1360));
  await page.goto('/mi/encuesta');
  await expect(page.getByRole('heading', { name: 'Consentimiento informado' })).toBeVisible();
  const go = page.getByRole('button', { name: 'Continuar' });
  await expect(go).toBeDisabled();
  await page.getByLabel('He leído el texto y acepto participar.').check();
  await page.getByLabel(/Autorizo que el equipo de bienestar/).check();
  await go.click();
  await expect(page.getByText('0 / 25')).toBeVisible();
  await page.getByRole('button', { name: 'Siguiente' }).click(); // no avanza si faltan respuestas
  await expect(page.getByRole('alert')).toContainText('Responde todas');
  for (const [n, value] of [[5, 2], [12, 3], [8, 2]] as const) {
    const items = page.locator('fieldset[id^="item-"]');
    await expect(items).toHaveCount(n);
    for (let i = 0; i < n; i++) await items.nth(i).locator(`label:has(input[value="${value}"])`).click();
    if (n !== 8) await page.getByRole('button', { name: 'Siguiente' }).click();
  }
  await expect(page.getByTestId('survey-count')).toHaveText('25 / 25');
  await page.getByRole('button', { name: 'Enviar encuesta' }).click();
  await expect(page.getByTestId('survey-status')).toContainText('Ya respondiste la medición 3');
  await page.getByRole('link', { name: 'Ver mis resultados' }).click();
  await expect(page.getByTestId('support')).toBeVisible(); // SWLS 10: alerta
  await expect(page.locator('[data-stat="Satisfacción"]')).toContainText('10');
  await expect(page.locator('[data-stat="Dominios suficientes"]')).toContainText('/ 3');
});

test('registrar interacción y actividad y cerrar la semana', async ({ page }) => {
  await login(page, student(1002));
  await page.goto('/mi/registro');
  await page.getByRole('tab', { name: 'Interacción' }).click();
  await page.getByLabel('¿Cuándo ocurrió la interacción?').fill('2026-12-02');
  await page.getByLabel(/¿Cuántas horas duró\?/).fill('2');
  await page.locator('label:has(input[name="valoracion"][aria-label="5"])').click();
  await page.getByRole('button', { name: 'Guardar interacción' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Interacción registrada' })).toBeVisible();
  await page.getByRole('tab', { name: 'Actividad' }).click();
  await page.getByLabel('¿Cuándo realizaste la actividad?').fill('2026-12-03');
  await page.getByRole('button', { name: 'Guardar actividad' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Actividad registrada' })).toBeVisible();
  await page.getByRole('tab', { name: 'Cierre' }).click();
  const week = page.locator('[data-week="2026-11-30"]');
  await week.getByRole('button', { name: 'Cerrar semana' }).click();
  await page.getByRole('button', { name: 'Sí, cerrar' }).click();
  await expect(week).toContainText('Cerrada');
});

test('recomendación pedida y marcada como aplicada; retirar el consentimiento', async ({ page }) => {
  await login(page, student(1001));
  await page.goto('/mi/recomendaciones');
  await page.getByRole('button', { name: 'Pedir nuevas recomendaciones' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Recomendaciones nuevas' })).toBeVisible();
  await expect(page.locator('[data-rec]').first()).toBeVisible();
  await page.waitForLoadState('networkidle'); // espera a que la lista incluya las nuevas
  const id = await page.locator('[data-rec]').first().getAttribute('data-rec');
  await page.locator(`[data-rec="${id}"]`).getByRole('button', { name: 'La apliqué' }).click();
  await expect(page.locator(`[data-rec="${id}"]`)).toHaveCount(0); // sale de pendientes
  await page.getByRole('radio', { name: 'Todas' }).click();
  await expect(page.locator(`[data-rec="${id}"]`).getByTestId('rec-state')).toHaveText('Aplicada');
  await page.goto('/mi/seguimiento');
  await page.getByRole('button', { name: 'Retirar autorización' }).click();
  await expect(page.getByTestId('consent-panel')).toContainText('No autorizas');
  await page.getByRole('button', { name: 'Autorizar el seguimiento' }).click();
  await expect(page.getByTestId('consent-panel')).toContainText('Autorizas que');
});

test('el estudiante no puede abrir el panel de Bienestar', async ({ page }) => {
  await login(page, student(1001));
  for (const p of ['/', '/reportes', '/sql', '/seguimientos']) {
    await page.goto(p);
    await expect(page).toHaveURL(/\/mi$/);
  }
});

test('ejecutar el ETL y ver la auditoría', async ({ page }) => {
  await login(page, BIENESTAR);
  await page.goto('/etl');
  await page.getByRole('button', { name: 'Ejecutar ETL' }).click();
  await expect(page.getByTestId('etl-last')).toContainText('Hechos');
  await expect(page.getByTestId('etl-last')).toContainText('OK');
  await expect(page.getByText('DQ-01 · Encuestas con 25 respuestas')).toBeVisible();
});

test('9 KPI con semáforo, consulta SQL y mismo valor en el laboratorio y en el reporte 6', async ({ page }) => {
  await login(page, BIENESTAR);
  await page.goto('/');
  await expect(page.locator('article[data-kpi]')).toHaveCount(9);
  const card = page.locator('article[data-kpi="KPI-01"]');
  await expect(card.getByText(/^\s*(Bueno|Regular|Malo)$/)).toBeVisible();
  const value = (await card.getByTestId('kpi-value').textContent())!;
  await card.getByRole('button', { name: /Ver consulta SQL/ }).click();
  await expect(page.getByRole('dialog')).toContainText('SUM(h.PuntajeSWLS)');
  await page.getByRole('button', { name: 'Abrir en el laboratorio' }).click();
  await page.getByRole('button', { name: 'Ejecutar' }).click();
  await expect(page.getByTestId('sql-result')).toContainText(String(Number(value)));
  await page.goto('/reportes?r=6');
  await expect(page.locator('tr[data-row="total"] td[data-col="PuntajeSWLS"]')).toContainText(value);
  await page.goto('/'); // índices de 0 a 1, nunca en porcentaje
  await expect(page.locator('article[data-kpi="KPI-04"] [data-testid="kpi-value"]')).toHaveText(/^[01]\.\d\d$/);
});

test('los 8 reportes cargan con su consulta SQL', async ({ page }) => {
  await login(page, BIENESTAR);
  for (let n = 1; n <= 8; n++) {
    await page.goto(`/reportes?r=${n}`);
    await expect(page.getByRole('heading', { name: new RegExp(`^Reporte ${n}:`) })).toBeVisible();
    await expect(page.getByRole('table').first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Ver consulta SQL/ })).toBeVisible();
    await noOverflow(page);
  }
});

test('gestionar un seguimiento', async ({ page }) => {
  await login(page, BIENESTAR);
  await page.goto('/seguimientos');
  await page.getByRole('combobox', { name: 'Estado' }).selectOption('ABIERTO');
  const row = page.getByTestId('follow-row').first();
  await expect(row.getByTestId('follow-badge')).toHaveText('Abierto');
  await row.getByRole('button', { name: 'Gestionar' }).click();
  await page.getByTestId('follow-state').selectOption('CERRADO');
  await page.getByLabel(/^Observación/).fill('Contacto realizado en la prueba.');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Seguimiento actualizado' })).toBeVisible();
  await page.getByRole('button', { name: 'Generar seguimientos' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Seguimientos nuevos' })).toBeVisible();
});

test('explorador: drill-down, arrastre y cruce inválido deshabilitado', async ({ page }) => {
  await login(page, BIENESTAR);
  await page.goto('/explorador');
  await page.getByRole('radio', { name: 'Tabla' }).click();
  await page.getByRole('button', { name: 'Ingeniería' }).first().click();
  await expect(page.getByTestId('zone-rows')).toContainText('Escuela');
  await expect(page.getByRole('cell', { name: 'Ing. Civil' }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Subir de nivel' }).click();
  await expect(page.getByTestId('zone-rows')).toContainText('Facultad');
  await page.locator('li[draggable="true"]', { hasText: 'Rango de edad' }).dragTo(page.getByTestId('zone-rows'));
  await expect(page.getByTestId('zone-rows')).toContainText('Rango de edad');
  await expect(page.getByRole('button', { name: 'Tipo de vínculo → Filas' })).toBeDisabled();
  await page.getByTestId('measure').selectOption('HorasSignificativas');
  await expect(page.getByText('Drill-across')).toBeVisible();
});

test('configuración, drivers, recomendaciones y evidencia', async ({ page }) => {
  await login(page, BIENESTAR);
  await page.goto('/configuracion');
  await page.getByRole('button', { name: 'Guardar umbrales' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Configuración guardada' })).toBeVisible();
  await page.goto('/drivers');
  await expect(page.getByText('Correlación no es causalidad.')).toBeVisible();
  await expect(page.getByTestId('habit-bands').locator('[data-habit]')).toHaveCount(3);   // SWLS según el semáforo de KPI-06, KPI-07 y KPI-09
  await page.goto('/recomendaciones');
  await expect(page.getByTestId('rec-index')).toBeVisible();
  await page.goto('/evidencia');
  await expect(page.getByRole('heading', { name: 'Antecedentes (5)' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Marco de referencia' })).toBeVisible();
});

test('paleta Ctrl+K, idioma y tema', async ({ page }) => {
  await login(page, BIENESTAR);
  await page.goto('/');
  await expect(page.locator('article[data-kpi]')).toHaveCount(9);
  await page.keyboard.press('Control+k');
  await expect(page.getByPlaceholder('Escribe una página o acción…')).toBeFocused();
  await page.keyboard.type('Evidencia');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/evidencia/);
  await page.keyboard.press('Control+k');
  await page.getByRole('option', { name: 'Switch to English' }).click();
  await expect(page.getByRole('heading', { name: 'Evidence and methodology' })).toBeVisible();
  await page.keyboard.press('Control+k');
  await page.getByRole('option', { name: 'Toggle light or dark theme' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
});

test('Bienestar elige el proveedor de IA y su clave desde la aplicación', async ({ page }) => {
  await login(page, BIENESTAR);
  await page.goto('/configuracion');
  await expect(page.getByRole('heading', { name: /Asistente de IA/ })).toBeVisible();
  await page.getByLabel('Proveedor').selectOption('custom');
  await page.getByLabel('Modelo').fill('mi-modelo');
  await page.getByLabel('URL base de la API').fill('http://127.0.0.1:1/v1');
  await page.getByLabel('Clave de API').fill('sk-prueba-1234');
  await page.getByRole('button', { name: 'Probar conexión' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'No se pudo conectar' })).toBeVisible();
  await page.screenshot({ path: process.env.IA_SHOT ?? 'test-results/ia.png' });
  await page.getByRole('button', { name: 'Guardar asistente' }).click();
  await expect(page.getByText('Hay una clave guardada (termina en 1234)')).toBeVisible();
  // vuelve a solo reglas para no alterar la demostración
  await page.getByLabel('Proveedor').selectOption('rules');
  await page.getByRole('button', { name: 'Guardar asistente' }).click();
  await page.reload();
  await expect(page.getByLabel('Proveedor')).toHaveValue('rules');
});

test('el estudiante pide la interpretación de sus resultados', async ({ page }) => {
  await login(page, student(1001));
  await page.goto('/mi');
  await expect(page.getByTestId('peaks')).toContainText('¿Qué había detrás de cada medición?');
  await page.getByRole('button', { name: 'Interpretar con IA' }).click();
  await expect(page.getByTestId('interp-summary')).toBeVisible();
  await expect(page.getByTestId('interp-level')).toContainText('Nivel orientativo de atención');
  await expect(page.getByText('No es un diagnóstico clínico')).toBeVisible();
  await page.screenshot({ path: process.env.IA_SHOT2 ?? 'test-results/interp-student.png', fullPage: false });
});

test('Bienestar interpreta el resumen, un reporte y si las recomendaciones ayudan', async ({ page }) => {
  await login(page, BIENESTAR);
  await page.goto('/');
  await page.getByRole('button', { name: 'Interpretar con IA' }).click();
  await expect(page.getByTestId('interp-summary')).toContainText('indicadores');
  await page.goto('/reportes?r=3');
  await page.getByRole('button', { name: 'Interpretar con IA' }).click();
  await expect(page.getByTestId('interp-summary')).toBeVisible();
  await page.goto('/recomendaciones');
  await expect(page.getByRole('heading', { name: '¿Ayudan las recomendaciones?' })).toBeVisible();
  await expect(page.getByTestId('helps-table')).toContainText('Aplicó');
  await page.getByRole('button', { name: 'Interpretar con IA' }).click();
  await expect(page.getByTestId('interp-summary')).toBeVisible();
  await page.screenshot({ path: process.env.IA_SHOT3 ?? 'test-results/interp-admin.png', fullPage: true });
});
