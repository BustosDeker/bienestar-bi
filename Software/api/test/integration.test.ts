/** Integración API + SQL Server sobre la BD de prueba (npm run db:test). Si no está disponible, se omiten. */
import sql from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { config } from '../src/config.js';
import { estado } from '../src/lib/semaforo.js';

const app = createApp();
let sa: sql.ConnectionPool | null = null;
const cookies: Record<string, string> = {};
const send = async (who: string | null, method: string, path: string, body?: unknown) => {
  const r = await app.request(path, { method, headers: { 'content-type': 'application/json', cookie: who ? cookies[who]! : '' }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, body: (await r.json()) as any, headers: r.headers };
};
const login = async (who: string, correo: string, rol: string) => {
  const r = await send(null, 'POST', '/api/auth/login', { correo, rol });
  cookies[who] = (r.headers.get('set-cookie') ?? '').split(';')[0]!;
};
const db = async (q: string) => (await sa!.request().query(q)).recordset as any[];
const bare = (s: string) => s.replace(/^USE .*\nGO\n/, '').replace(/;$/, '');

try {
  sa = await new sql.ConnectionPool({
    server: config.db.host, port: config.db.port, user: 'sa', password: process.env.DB_SA_PASSWORD ?? 'Bienestar#2026',
    database: 'BienestarOLTP', options: { encrypt: false, trustServerCertificate: true }, connectionTimeout: 4000,
  }).connect();
} catch { sa = null; }
if (!sa) console.warn('Integración omitida: no hay BD de prueba en el puerto', config.db.port);

describe.skipIf(!sa)('API con base de datos', () => {
  beforeAll(async () => {
    await login('b', 'bienestar@demo.edu', 'BIENESTAR');
    for (const c of [1001, 1002, 1359, 1360]) await login(`e${c}`, `estudiante${c}@demo.edu`, 'ESTUDIANTE');
  });

  describe('sesión y autorización', () => {
    it('el rol debe coincidir con el de USUARIO y sin sesión no hay datos', async () => {
      expect((await send(null, 'POST', '/api/auth/login', { correo: 'estudiante1001@demo.edu', rol: 'BIENESTAR' })).status).toBe(401);
      expect((await send(null, 'GET', '/api/kpis')).status).toBe(401);
    });
    it('cada perfil entra solo a lo suyo', async () => {
      for (const p of ['/api/kpis', '/api/reports/1', '/api/seguimientos', '/api/drivers']) expect((await send('e1001', 'GET', p)).status).toBe(403);
      expect((await send('b', 'GET', '/api/mis-resultados')).status).toBe(403);
    });
    it('el código sale de la sesión: un cod_estudiante enviado se ignora', async () => {
      const mine = await send('e1001', 'GET', '/api/mis-resultados?cod_estudiante=1002');
      const [x] = await db('SELECT COUNT(*) AS n FROM ENCUESTA_BIENESTAR WHERE cod_estudiante = 1001');
      expect(mine.body.encuestas).toHaveLength(x.n);
    });
    it('nadie puede marcar la recomendación de otro estudiante', async () => {
      const [r] = await db('SELECT TOP 1 id_recomendacion AS id, estado FROM RECOMENDACION WHERE cod_estudiante = 1002');
      expect((await send('e1001', 'PATCH', '/api/recomendaciones', { id_recomendacion: r.id, estado: 'APLICADA' })).status).toBe(404);
      const [after] = await db(`SELECT estado FROM RECOMENDACION WHERE id_recomendacion = ${r.id}`);
      expect(after.estado).toBe(r.estado);
    });
  });

  describe('consentimiento, encuesta, suficiencia, alerta y variación', () => {
    let items: any[] = [];
    const answers = (swls: number, spaneP: number, spaneN: number, flor: number) => items.map((i) => ({
      id_item: i.id_item, valor: i.codigo === 'SWLS' ? swls : i.codigo === 'FLOR' ? flor : i.subescala === 'P' ? spaneP : spaneN,
    }));
    it('sin consentimiento no se puede participar', async () => {
      items = (await send('e1360', 'GET', '/api/encuesta')).body.items;
      expect(items).toHaveLength(25);
      expect((await send('e1360', 'GET', '/api/consentimiento')).body.registro).toBeNull();
      expect((await send('e1360', 'POST', '/api/encuesta', { respuestas: answers(2, 2, 4, 3) })).status).toBe(403);
      expect((await send('e1360', 'POST', '/api/consentimiento', { acepta_seguimiento: true })).status).toBe(201);
    });
    it('exige las 25 respuestas dentro de su escala', async () => {
      expect((await send('e1360', 'POST', '/api/encuesta', { respuestas: answers(2, 2, 4, 3).slice(1) })).status).toBe(400);
      expect((await send('e1360', 'POST', '/api/encuesta', { respuestas: answers(2, 7, 4, 3) })).status).toBe(422); // SPANE llega hasta 5
      const dup = answers(2, 2, 4, 3); dup[1] = dup[0]!;
      expect((await send('e1360', 'POST', '/api/encuesta', { respuestas: dup })).status).toBe(422);
    });
    it('calcula puntajes, suficiencia, variación con LAG y un seguimiento por regla cumplida', async () => {
      // medición 2 previa con SWLS 25 (insertada directamente) y medición 3 baja registrada por la API
      await db(`INSERT INTO ENCUESTA_BIENESTAR (cod_estudiante, id_ola, fecha_aplicacion) VALUES (1360, 2, '2026-10-10');
        DECLARE @e INT = SCOPE_IDENTITY();
        INSERT INTO RESPUESTA (id_encuesta, id_item, valor) SELECT @e, i.id_item, IIF(i.id_instrumento = 2, IIF(i.subescala = 'P', 4, 2), 5) FROM ITEM i;`);
      expect((await send('e1360', 'POST', '/api/encuesta', { respuestas: answers(2, 2, 4, 3) })).status).toBe(201);
      expect((await send('e1360', 'POST', '/api/encuesta', { respuestas: answers(2, 2, 4, 3) })).status).toBe(409);
      const r = (await send('e1360', 'GET', '/api/mis-resultados')).body;
      expect(r.encuestas[0]).toMatchObject({ PuntajeSWLS: 25, AfectoPositivo: 24, AfectoNegativo: 12, BalanceAfectivo: 12, PuntajeFlorecimiento: 40, DominiosSuficientes: 3, BienestarSuficiente: 1, AlertaBienestar: 0, VariacionPuntajeSWLS: null });
      expect(r.encuestas[1]).toMatchObject({ PuntajeSWLS: 10, AfectoPositivo: 12, AfectoNegativo: 24, BalanceAfectivo: -12, PuntajeFlorecimiento: 24, DominiosSuficientes: 0, BienestarSuficiente: 0, AlertaBienestar: 1, VariacionPuntajeSWLS: -15 });
      expect(r.seguimientos.map((s: any) => s.motivo).sort()).toEqual(['ALR_CAIDA', 'ALR_DOMINIOS', 'ALR_SWLS_BAJO']);
      const recs = (await send('e1360', 'GET', '/api/recomendaciones')).body.propias;
      expect(recs.map((x: any) => x.categoria)).toEqual(expect.arrayContaining(['APOYO', 'AUTOCUIDADO']));
    });
    it('sin autorización de seguimiento no se abre ningún seguimiento', async () => {
      await send('e1359', 'POST', '/api/consentimiento', { acepta_seguimiento: false });
      expect((await send('e1359', 'POST', '/api/encuesta', { respuestas: answers(1, 1, 5, 1) })).status).toBe(201);
      await send('b', 'POST', '/api/seguimientos/generar');
      const [x] = await db('SELECT COUNT(*) AS n FROM SEGUIMIENTO WHERE cod_estudiante = 1359');
      expect(x.n).toBe(0);
    });
    it('retirar el consentimiento oculta al estudiante y bloquea cambios', async () => {
      const mine = (await send('b', 'GET', '/api/seguimientos')).body.seguimientos.find((s: any) => s.cod_estudiante === 1360);
      expect(mine).toBeTruthy();
      await send('e1360', 'POST', '/api/consentimiento', { acepta_seguimiento: false });
      const after = (await send('b', 'GET', '/api/seguimientos')).body.seguimientos;
      expect(after.some((s: any) => s.cod_estudiante === 1360)).toBe(false);
      expect((await send('b', 'PATCH', `/api/seguimientos/${mine.id_seguimiento}`, { estado: 'EN_CONTACTO' })).status).toBe(404);
      await send('e1360', 'POST', '/api/consentimiento', { acepta_seguimiento: true });
    });
    it('el flujo del seguimiento avanza, fija la fecha de cierre y no retrocede', async () => {
      const { seguimientos, responsables } = (await send('b', 'GET', '/api/seguimientos?estado=ABIERTO')).body;
      const id = seguimientos[0].id_seguimiento;
      expect((await send('b', 'PATCH', `/api/seguimientos/${id}`, { estado: 'EN_CONTACTO', id_responsable: responsables[0].id_usuario, observacion: 'Contacto' })).status).toBe(200);
      expect((await send('b', 'PATCH', `/api/seguimientos/${id}`, { estado: 'ABIERTO' })).status).toBe(422);
      expect((await send('b', 'PATCH', `/api/seguimientos/${id}`, { estado: 'CERRADO' })).body.fecha_cierre).toBe('2026-12-07');
    });
  });

  describe('registros y cierre semanal', () => {
    const inter = { id_vinculo: 1, id_modalidad: 1, fecha: '2026-12-02', duracion_horas: 2, valoracion: 5 };
    it('registra, cierra una sola vez y bloquea la semana cerrada', async () => {
      expect((await send('e1001', 'POST', '/api/interaccion', inter)).status).toBe(201);
      expect((await send('e1001', 'POST', '/api/actividad', { id_actividad: 1, fecha: '2026-12-03', duracion_min: 30 })).status).toBe(201);
      expect((await send('e1001', 'POST', '/api/semana/cerrar', { semana_inicio: '2026-12-07' })).status).toBe(422); // no ha terminado
      expect((await send('e1001', 'POST', '/api/semana/cerrar', { semana_inicio: '2026-12-01' })).status).toBe(422); // no es lunes
      expect((await send('e1001', 'POST', '/api/semana/cerrar', { semana_inicio: '2026-11-30' })).status).toBe(201);
      expect((await send('e1001', 'POST', '/api/semana/cerrar', { semana_inicio: '2026-11-30' })).status).toBe(409);
      expect((await send('e1001', 'POST', '/api/interaccion', inter)).status).toBe(409);
    });
    it('una semana sin registros se puede cerrar y cuenta como cero', async () => {
      expect((await send('e1360', 'POST', '/api/semana/cerrar', { semana_inicio: '2026-11-30' })).status).toBe(201);
      const r = (await send('e1360', 'GET', '/api/mis-resultados')).body;
      expect(r.semanas.at(-1)).toMatchObject({ semana: '2026-11-30', HorasSemana: 0, DiasActividadFisica: 0 });
    });
    it('valida fechas y duraciones', async () => {
      expect((await send('e1002', 'POST', '/api/interaccion', { ...inter, fecha: '2026-12-09' })).status).toBe(422);
      expect((await send('e1002', 'POST', '/api/interaccion', { ...inter, duracion_horas: 25 })).status).toBe(400);
      expect((await send('e1002', 'POST', '/api/actividad', { id_actividad: 1, fecha: '2026-12-02', duracion_min: 601 })).status).toBe(400);
    });
    it('cambio neto, trayectoria y dominios: Primera medición, Deterioro y suficiencia por dominio', async () => {
      await send('b', 'POST', '/api/etl/run');
      const hb = (await sa!.request().query(`SELECT t.CategoriaCambio, h.CambioSWLS, h.NroConVariacion FROM Mart_Bienestar.dbo.Hecho_Bienestar h
        JOIN Mart_Bienestar.dbo.DimEstudiante e ON e.KeyEstudiante = h.KeyEstudiante JOIN Mart_Bienestar.dbo.DimTrayectoria t ON t.KeyTrayectoria = h.KeyTrayectoria
        WHERE e.cod_estudiante = 1360 ORDER BY h.id_encuesta`)).recordset;
      expect(hb.map((x: any) => [x.CategoriaCambio, x.CambioSWLS, x.NroConVariacion])).toEqual([['Primera medición', 0, 0], ['Deterioro', -1, 1]]);
      const dm = (await sa!.request().query(`SELECT h.id_encuesta, d.Dominio, h.DominioSuficiente FROM Mart_Bienestar.dbo.Hecho_Dominio h
        JOIN Mart_Bienestar.dbo.DimEstudiante e ON e.KeyEstudiante = h.KeyEstudiante JOIN Mart_Bienestar.dbo.DimDominio d ON d.KeyDominio = h.KeyDominio
        WHERE e.cod_estudiante = 1360 ORDER BY h.id_encuesta, d.Dominio`)).recordset;
      expect(dm.map((x: any) => `${x.Dominio}:${x.DominioSuficiente}`)).toEqual(['Afecto:1', 'Florecimiento:1', 'Satisfacción:1', 'Afecto:0', 'Florecimiento:0', 'Satisfacción:0']);
      const [t] = (await sa!.request().query(`SELECT (SELECT COUNT(*) FROM Mart_Bienestar.dbo.Hecho_Dominio) AS dominio, (SELECT COUNT(*) FROM Mart_Bienestar.dbo.Hecho_Bienestar) AS bienestar`)).recordset;
      expect(t.dominio).toBe(3 * t.bienestar);
    });
    it('la IA guarda recomendaciones y el estudiante las aplica', async () => {
      const a = await send('e1001', 'POST', '/api/ai/recommend');
      expect(a.status).toBe(200);
      expect(a.body.recomendaciones.length).toBeGreaterThanOrEqual(3);
      const mine = (await send('e1001', 'GET', '/api/recomendaciones')).body.propias;
      const id = mine.find((x: any) => x.estado === 'NUEVA').id_recomendacion;
      expect((await send('e1001', 'PATCH', '/api/recomendaciones', { id_recomendacion: id, estado: 'APLICADA' })).status).toBe(200);
    });
  });

  describe('ETL y consistencia de los KPI', () => {
    beforeAll(async () => { expect((await send('b', 'POST', '/api/etl/run')).body.ok).toBe(true); });
    const martCount = async () => (await sa!.request().query(`SELECT d = (SELECT COUNT(*) FROM Mart_Bienestar.dbo.DimEstudiante) + (SELECT COUNT(*) FROM Mart_Bienestar.dbo.DimTiempo),
      h = (SELECT COUNT(*) FROM Mart_Bienestar.dbo.Hecho_Bienestar) + (SELECT COUNT(*) FROM Mart_Bienestar.dbo.Hecho_Interaccion) + (SELECT COUNT(*) FROM Mart_Bienestar.dbo.Hecho_Actividad)
        + (SELECT COUNT(*) FROM Mart_Bienestar.dbo.Hecho_HabitoSemanal) + (SELECT COUNT(*) FROM Mart_Bienestar.dbo.Hecho_Seguimiento) + (SELECT COUNT(*) FROM Mart_Bienestar.dbo.Hecho_Recomendacion)`)).recordset[0];
    it('el ETL es idempotente (no duplica dimensiones ni hechos) y queda auditado', async () => {
      const before = await martCount();
      const second = (await send('b', 'POST', '/api/etl/run')).body;
      expect(second.pasos.map((p: any) => [p.paso, p.estado])).toEqual([['Dimensiones', 'OK'], ['Hechos', 'OK']]);
      expect(await martCount()).toEqual(before);
    });
    it('las vistas en vivo de la aplicación coinciden con los hechos cargados por el ETL', async () => {
      const [r] = (await sa!.request().query(`SELECT
        a = (SELECT SUM(PuntajeSWLS * 1000 + BalanceAfectivo * 10 + PuntajeFlorecimiento + AlertaBienestar + BienestarSuficiente) FROM Mart_Bienestar.dbo.Hecho_Bienestar),
        b = (SELECT SUM(PuntajeSWLS * 1000 + BalanceAfectivo * 10 + PuntajeFlorecimiento + AlertaBienestar + BienestarSuficiente) FROM Mart_Bienestar.dbo.v_hechoBienestar),
        c = (SELECT SUM(HorasSemana * 100 + DiasActividadFisica) FROM Mart_Bienestar.dbo.Hecho_HabitoSemanal),
        d = (SELECT SUM(HorasSemana * 100 + DiasActividadFisica) FROM Mart_Bienestar.dbo.v_hechoHabitoSemanal)`)).recordset;
      expect(r.a).toBe(r.b);
      expect(r.c).toBe(r.d);
    });
    it.each(['', 'escuela=Ing.%20Civil', 'facultad=Ciencias%20Sociales'])('cada KPI vale lo mismo en resumen, reportes y consulta SQL [%s]', async (qs) => {
      const k = Object.fromEntries((await send('b', 'GET', `/api/kpis?${qs}`)).body.kpis.map((x: any) => [x.id, x.valor]));
      const [r1, r2, r3, r4, r5, r6, r7, r8] = await Promise.all([1, 2, 3, 4, 5, 6, 7, 8].map(async (n) => (await send('b', 'GET', `/api/reports/${n}?${qs}`)).body));
      const totals = (r: any, b = 0) => r.blocks[b].rows.filter((x: any) => x.type === 'total');
      const last = (r: any, b: number, col: string) => totals(r, b).at(-1).cells[col].v;
      expect(['PuntajeSWLS', 'BalanceAfectivo', 'PuntajeFlorecimiento', 'BienestarSuficiente', 'CambioSWLS', 'AlertaBienestar'].map((m) => last(r6, 0, m)))
        .toEqual([k['KPI-01'], k['KPI-02'], k['KPI-03'], k['KPI-04'], k['KPI-05'], k['KPI-08']]);
      expect([last(r1, 0, 'total'), last(r1, 1, 'total'), last(r2, 0, '3'), last(r2, 1, '3'), last(r2, 2, '3')]).toEqual([k['KPI-01'], k['KPI-01'], k['KPI-01'], k['KPI-08'], k['KPI-05']]);
      // reportes 3, 4 y 5 coinciden entre sí
      expect([last(r3, 0, 'total'), totals(r5)[0].cells.total.v, totals(r5)[1].cells.total.v]).toEqual([k['KPI-06'], k['KPI-06'], k['KPI-07']]);
      const val = (await send('b', 'POST', '/api/explore', { measure: 'ValoracionInteraccion', denominator: 'NroInteracciones', filters: Object.fromEntries(new URLSearchParams(qs)) })).body.rows[0].valor;
      expect(last(r3, 1, 'total')).toBe(val);
      expect(k['KPI-09']).toBe(val);   // KPI-09 (calidad de las interacciones) = valoración media del Reporte 3
      expect(last(r4, 0, 'total')).toBe(last(r4, 1, 'total'));
      const suf = r7.blocks[0].rows.find((x: any) => x.type === 'subtotal').cells['3'].v;
      expect(Math.round((suf / last(r7, 0, '3')) * 100) / 100).toBe(k['KPI-04']);
      // suficiencia por dominio: ninguna celda fuera de 0 a 1 y el bloque C reproduce el B para toda la institución
      const dom = r7.blocks[1].rows.find((x: any) => x.label === 'Satisfacción').cells['3'].v;
      expect(dom).toBeGreaterThanOrEqual(0); expect(dom).toBeLessThanOrEqual(1);
      expect(totals(r8, 1).at(-1).cells['3'].v).toBe(k['KPI-05']);
      for (const id of Object.keys(k)) {
        const q = (await send('b', 'GET', `/api/kpis/${id}/sql?${qs}`)).body.sql;
        const lab = (await send('b', 'POST', '/api/sql', { sql: bare(q) })).body;
        expect(lab.rows[0][lab.columns.indexOf('Valor')], id).toBe(k[id]);
      }
    });
    it('el semáforo de SQL y el de la API coinciden', async () => {
      const cfg = (await send('b', 'GET', '/api/config/kpi')).body;
      for (const c of cfg) for (const v of [c.umbral_bueno, c.umbral_regular, c.umbral_bueno - 0.01, c.umbral_regular + 0.01, c.umbral_regular - 0.01]) {
        const r = await sa!.request().input('k', c.kpi).input('v', sql.Decimal(9, 2), v).query('SELECT Mart_Bienestar.dbo.fn_Semaforo(@k, @v) AS e');
        expect(estado(v, c), `${c.kpi} ${v}`).toBe(r.recordset[0].e.toLowerCase());
      }
    });
    it('las consultas SQL de los 8 reportes se ejecutan en el laboratorio', async () => {
      for (let n = 1; n <= 8; n++) {
        for (const q of (await send('b', 'GET', `/api/reports/${n}`)).body.sql) {
          const r = await send('b', 'POST', '/api/sql', { sql: bare(q) });
          expect(r.status, `reporte ${n}: ${r.body.error}`).toBe(200);
        }
      }
    });
    it('el laboratorio no expone códigos de estudiante ni el OLTP', async () => {
      for (const s of ['SELECT cod_estudiante FROM DimEstudiante', 'SELECT * FROM DimEstudiante', 'SELECT * FROM BienestarOLTP.dbo.USUARIO']) {
        expect((await send('b', 'POST', '/api/sql', { sql: s })).status).toBe(422);
      }
    });
    it('el explorador coincide con los KPI y rechaza cruces inválidos', async () => {
      const k = (await send('b', 'GET', '/api/kpis')).body.kpis;
      for (const measure of ['HorasSemana', 'HorasSignificativas']) {
        const e = (await send('b', 'POST', '/api/explore', { measure, denominator: 'NroRegistrosSemana' })).body;
        expect(e.rows[0].valor).toBe(k[5].valor);
      }
      expect((await send('b', 'POST', '/api/explore', { measure: 'HorasSemana', rows: ['TipoVinculo'] })).status).toBe(422);
    });
    it('k-anonimato: ningún grupo de menos de 5 estudiantes muestra su valor', async () => {
      const e = (await send('b', 'POST', '/api/explore', { measure: 'PuntajeSWLS', denominator: 'NroEncuestas', rows: ['Escuela', 'CicloEstudios', 'RangoIngreso'] })).body;
      const small = e.rows.filter((r: any) => r.n < 5);
      expect(small.length).toBeGreaterThan(0);
      expect(small.every((r: any) => r.valor === null && r.sup)).toBe(true);
    });
    it('drivers: matriz de correlaciones y rankings', async () => {
      const d = (await send('b', 'GET', '/api/drivers')).body;
      expect(d.matrix).toHaveLength(5);
      expect(d.vinculos).toHaveLength(4);
      expect(d.actividades).toHaveLength(5);
    });
    it('drivers: el SWLS promedio por semáforo de cada hábito sale de los tramos de su KPI y respeta k', async () => {
      const d = (await send('b', 'GET', '/api/drivers')).body;
      expect(d.habitos.map((h: any) => h.kpi)).toEqual(['KPI-06', 'KPI-07', 'KPI-09']);
      for (const h of d.habitos) {
        expect(h.rho).toBeGreaterThanOrEqual(-1); expect(h.rho).toBeLessThanOrEqual(1);
        expect(h.tramos.length).toBeGreaterThan(0);
        for (const t of h.tramos) { expect(['Malo', 'Regular', 'Bueno']).toContain(t.tramo); expect(t.n).toBeGreaterThanOrEqual(5); expect(t.swls).toBeGreaterThanOrEqual(5); expect(t.swls).toBeLessThanOrEqual(35); }
      }
      expect(d.sql).toHaveLength(4);
      expect((await send('b', 'GET', '/api/drivers?escuela=Ing.%20Civil')).body.habitos.every((h: any) => h.tramos.every((t: any) => t.n >= 5))).toBe(true);
    });
    it('mis resultados: cada medición trae los hábitos de las 4 semanas previas y KPI-09 con semáforo', async () => {
      const r = (await send('e1001', 'GET', '/api/mis-resultados')).body;
      expect(r.picos).toHaveLength(r.encuestas.length);
      expect(r.picos.map((p: any) => p.swls)).toEqual(r.encuestas.map((e: any) => e.PuntajeSWLS));
      expect(r.indicadores.find((i: any) => i.codigo === 'KPI-09')).toMatchObject({ nombre: 'Calidad de las interacciones' });
    });
    it('calidad de datos: reglas estructurales sin fallas', async () => {
      const q = (await send('b', 'GET', '/api/dq')).body;
      for (const id of ['DQ-01', 'DQ-02', 'DQ-03', 'DQ-04', 'DQ-06', 'DQ-07']) expect(q.find((x: any) => x.id === id).fallas, id).toBe(0);
    });
    it('cambiar umbrales cambia el semáforo y cambiar reglas recalcula las alertas con el ETL', async () => {
      const kpi = async (i: number) => (await send('b', 'GET', '/api/kpis')).body.kpis[i];
      const th = (b: number, r: number) => send('b', 'PUT', '/api/config/kpi', { kpi: [{ kpi: 'KPI-01', umbral_bueno: b, umbral_regular: r }] });
      expect((await th(10, 20)).status).toBe(422);
      await th(22, 20);
      expect((await kpi(0)).estado).toBe('bueno');
      await th(26, 20);
      const rule = (valor: number) => send('b', 'PUT', '/api/config/reglas', { reglas: [{ codigo: 'ALR_SWLS_BAJO', valor }] });
      const before = (await kpi(7)).valor;
      expect((await rule(25)).status).toBe(200);
      await send('b', 'POST', '/api/etl/run');
      expect((await kpi(7)).valor).toBeGreaterThan(before);
      await rule(20);
      await send('b', 'POST', '/api/etl/run');
      expect((await kpi(7)).valor).toBe(before);
    });
  });
});

describe.skipIf(!sa)('asistente de IA configurable desde la aplicación', () => {
  beforeAll(async () => {
    await login('b', 'bienestar@demo.edu', 'BIENESTAR');
    await login('e1001', 'estudiante1001@demo.edu', 'ESTUDIANTE');
  });
  const restore = () => send('b', 'PUT', '/api/config/ia', { proveedor: 'rules' });

  it('solo Bienestar la ve y la cambia; el estudiante no', async () => {
    expect((await send('e1001', 'GET', '/api/config/ia')).status).toBe(403);
    expect((await send('e1001', 'PUT', '/api/config/ia', { proveedor: 'rules' })).status).toBe(403);
    expect((await send('b', 'PUT', '/api/config/ia', { proveedor: 'inexistente' })).status).toBe(400);
    expect((await send('b', 'PUT', '/api/config/ia', { proveedor: 'custom', modelo: 'm', baseUrl: 'ftp://x' })).status).toBe(422);
  });

  it('guarda la clave cifrada, no la devuelve y la conserva al cambiar solo el modelo', async () => {
    try {
      const r = await send('b', 'PUT', '/api/config/ia', { proveedor: 'groq', modelo: 'llama-3.3-70b-versatile', apiKey: 'gsk_SECRETA_1234567890' });
      expect(r.status).toBe(200);
      expect(r.body.actual).toMatchObject({ proveedor: 'groq', tieneClave: true, claveFin: '7890' });
      expect(JSON.stringify(r.body)).not.toContain('SECRETA');
      const [row] = await db('SELECT api_key_enc FROM BienestarOLTP.dbo.CONFIG_IA');
      expect(row.api_key_enc).not.toContain('SECRETA');
      const r2 = await send('b', 'PUT', '/api/config/ia', { proveedor: 'groq', modelo: 'otro-modelo' });
      expect(r2.body.actual).toMatchObject({ modelo: 'otro-modelo', tieneClave: true, claveFin: '7890' });
      expect((await send('e1001', 'GET', '/api/meta')).body.ia).toBe('groq');
    } finally { await restore(); }
    const g = await send('b', 'GET', '/api/config/ia');
    expect(g.body.actual).toMatchObject({ proveedor: 'rules', tieneClave: false });
  });

  it('probar conexión informa el fallo sin exponer la clave, y con "rules" el estudiante recibe reglas', async () => {
    const t = await send('b', 'POST', '/api/config/ia/probar', { proveedor: 'custom', modelo: 'm', baseUrl: 'http://127.0.0.1:1/v1', apiKey: 'gsk_NOSEFILTRA' });
    expect(t.status).toBe(200);
    expect(t.body.ok).toBe(false);
    expect(JSON.stringify(t.body)).not.toContain('NOSEFILTRA');
    expect((await send('e1001', 'POST', '/api/config/ia/probar', { proveedor: 'rules' })).status).toBe(403);
    expect((await send('e1001', 'GET', '/api/meta')).body.ia).toBe('rules');
  });
});

describe.skipIf(!sa)('interpretación del diagnóstico con IA', () => {
  beforeAll(async () => {
    await login('b', 'bienestar@demo.edu', 'BIENESTAR');
    await login('e1001', 'estudiante1001@demo.edu', 'ESTUDIANTE');
    await login('e1360', 'estudiante1360@demo.edu', 'ESTUDIANTE');
  });

  it('el estudiante recibe su interpretación (requiere consentimiento) y solo él puede pedirla', async () => {
    const r = await send('e1001', 'POST', '/api/ai/interpretar');
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ origen: 'REGLA', provider: 'rules', fallback: false });
    expect(['BAJO', 'MEDIO', 'ALTO']).toContain(r.body.nivel);
    expect(r.body.hallazgos.length).toBeGreaterThan(0);
    expect(r.body.aviso).toMatch(/diagnóstico/);
    expect((await send('b', 'POST', '/api/ai/interpretar')).status).toBe(403);
  });

  it('la demostración muestra que quienes aplican las recomendaciones mejoran más (efecto simulado en los datos)', async () => {
    const r8 = (await send('b', 'GET', '/api/reports/8')).body;
    const b = r8.blocks[1];
    const last = b.columns.at(-1).key;   // la última columna es el total de las mediciones
    const total = (label: string): number => b.rows.find((x: any) => x.type === 'data' && x.label === label).cells[last].v;
    const aplico = total('Aplicó'), no = total('No aplicó');
    expect(aplico).toBeGreaterThan(0.2);
    expect(aplico - no).toBeGreaterThan(0.15);
    // y coincide con una consulta independiente sobre el mart
    const [d] = await db(`USE Mart_Bienestar;
      SELECT neto = CAST(SUM(b.CambioSWLS) * 1.0 / SUM(b.NroConVariacion) AS DECIMAL(9,2))
      FROM Hecho_Bienestar b JOIN DimTrayectoria t ON t.KeyTrayectoria = b.KeyTrayectoria WHERE t.UsoRecomendaciones = N'Aplicó'`);
    expect(aplico).toBeCloseTo(Number(d.neto), 2);
  });

  it('Bienestar interpreta KPI y reportes (también el bloque B del Reporte 8); el estudiante no', async () => {
    {
      const k = await send('b', 'POST', '/api/ai/interpretar/agregado', { tipo: 'kpis' });
      expect(k.status).toBe(200);
      expect(k.body).toMatchObject({ origen: 'REGLA' });
      expect(k.body.resumen).toMatch(/indicadores/);
    }
    for (const n of [1, 3, 8]) expect((await send('b', 'POST', '/api/ai/interpretar/agregado', { tipo: 'reporte', n })).status).toBe(200);
    const r8 = await send('b', 'POST', '/api/ai/interpretar/agregado', { tipo: 'reporte', n: 8, bloque: 1 });
    expect(r8.status).toBe(200);
    expect(r8.body.resumen).toMatch(/cambio neto|datos visibles/);
    expect(r8.body.atencion.join(' ')).toMatch(/asociación|^$/);
    expect((await send('b', 'POST', '/api/ai/interpretar/agregado', { tipo: 'reporte', n: 99 })).status).toBe(400);
    expect((await send('b', 'POST', '/api/ai/interpretar/agregado', { tipo: 'otro' })).status).toBe(400);
    expect((await send('e1001', 'POST', '/api/ai/interpretar/agregado', { tipo: 'kpis' })).status).toBe(403);
  });

});

afterAll(async () => { await sa?.close(); });
