import { describe, expect, it } from 'vitest';
import { bedrockProvider, parseReply, payload } from '../src/ai/bedrock.js';
import { listModels } from '../src/ai/http.js';
import { callProvider, recommend } from '../src/ai/index.js';
import { adminRules, interpretAggregate, interpretStudent, studentPayload, studentRules } from '../src/ai/interpret.js';
import { compactReport } from '../src/lib/aggregates.js';
import { rulesProvider, triggered } from '../src/ai/rules.js';
import { PRESETS, decrypt, encrypt, settingsSchema } from '../src/ai/settings.js';
import type { AiCfg, AiInput } from '../src/ai/types.js';
import { allowed } from '../src/app.js';
import { signToken, verifyToken } from '../src/lib/auth.js';
import { canMove } from '../src/lib/bienestar.js';
import { inlineParams, withQueryOptions } from '../src/lib/db.js';
import { hidden } from '../src/lib/kanon.js';
import { KPIS, kpiQuery } from '../src/lib/kpi.js';
import { COUNT_MEASURES, MEASURES, validFor } from '../src/lib/model.js';
import { estado, round2, type Umbral } from '../src/lib/semaforo.js';
import { validateSelect } from '../src/lib/sqllab.js';
import { spearman } from '../src/lib/stats.js';
import { monday } from '../src/lib/student.js';

const mayor: Umbral = { sentido: 'MAYOR', umbral_bueno: 26, umbral_regular: 20 };
const menor: Umbral = { sentido: 'MENOR', umbral_bueno: 0.1, umbral_regular: 0.2 };

describe('semáforo', () => {
  it('sentido MAYOR: límites exactos', () => {
    expect([26, 25.99, 20, 19.99].map((v) => estado(v, mayor))).toEqual(['bueno', 'regular', 'regular', 'malo']);
    expect(estado(null, mayor)).toBeNull();
  });
  it('sentido MENOR (KPI-08): menos de 0.10 bueno, 0.10 a 0.20 regular, más de 0.20 malo', () => {
    expect([0.09, 0.1, 0.2, 0.21].map((v) => estado(v, menor))).toEqual(['bueno', 'regular', 'regular', 'malo']);
  });
  it('redondea a 2 decimales como DECIMAL(9,2)', () => {
    expect(round2(19.995)).toBe(20);
    expect(round2(-0.125)).toBe(-0.13);
    expect(estado(19.994, mayor)).toBe('malo');
  });
});

describe('KPI como cociente de dos medidas', () => {
  const esperado: [string, string, string][] = [
    ['KPI-01', 'PuntajeSWLS', 'NroEncuestas'], ['KPI-02', 'BalanceAfectivo', 'NroEncuestas'], ['KPI-03', 'PuntajeFlorecimiento', 'NroEncuestas'],
    ['KPI-04', 'BienestarSuficiente', 'NroEncuestas'], ['KPI-05', 'CambioSWLS', 'NroConVariacion'], ['KPI-06', 'HorasSemana', 'NroRegistrosSemana'],
    ['KPI-07', 'DiasActividadFisica', 'NroRegistrosSemana'], ['KPI-08', 'AlertaBienestar', 'NroEncuestas'],
    ['KPI-09', 'ValoracionInteraccion', 'NroInteracciones'],
  ];
  it('hay exactamente 9 KPI con sus fórmulas', () => expect(KPIS.map((k) => [k.id, k.num, k.den])).toEqual(esperado));
  it.each(KPIS)('$id: dos medidas del mismo hecho, con denominador de conteo', (d) => {
    expect(MEASURES[d.num]).toBe(d.fact);
    expect(MEASURES[d.den]).toBe(d.fact);
    expect(COUNT_MEASURES).toContain(d.den);
    const { sql } = kpiQuery(d, 'x', { periodo: '2026-II', ultima: 3, lang: 'es' }, null);
    expect(sql).toContain(`SUM(h.${d.num}) * 1.0 / NULLIF(SUM(h.${d.den}), 0)`);
    expect(sql).toContain("N'2026-II'");
    expect(sql).not.toContain('@periodo');
  });
  it('son 24 medidas', () => expect(Object.keys(MEASURES)).toHaveLength(24));
});

describe('matriz medidas × dimensiones (Tabla 19)', () => {
  it('las dimensiones comunes valen para todos los hechos y las propias solo para el suyo', () => {
    expect(validFor('Escuela', 'recomendacion')).toBe(true);
    expect(validFor('TipoVinculo', 'interaccion')).toBe(true);
    expect(validFor('TipoVinculo', 'habito')).toBe(false);
    expect(validFor('DominiosSuficientes', 'bienestar')).toBe(true);
    expect(validFor('Actividad', 'bienestar')).toBe(false);
    expect(validFor('Dominio', 'dominio')).toBe(true);
    expect(validFor('Dominio', 'bienestar')).toBe(false);
    expect(validFor('CategoriaCambio', 'bienestar')).toBe(true);
  });
});

describe('utilidades', () => {
  it('k-anonimato: oculta de 1 a k-1; 0 es sin datos', () => expect([0, 1, 4, 5].map((n) => hidden(n, 5))).toEqual([false, true, true, false]));
  it('sustituye parámetros sin confundir prefijos y escapa comillas', () => {
    expect(inlineParams('x = @s1 AND y = @s10', { s1: "O'Hara", s10: 7 })).toBe("x = N'O''Hara' AND y = 7");
  });
  it('lunes de la semana', () => expect(['2026-12-07', '2026-12-13', '2026-12-06'].map(monday)).toEqual(['2026-12-07', '2026-12-07', '2026-11-30']));
  it('Spearman de una relación monótona es 1', () => expect(spearman([1, 2, 3, 4], [2, 4, 9, 20])).toBeCloseTo(1));
  it('flujo de seguimiento: solo avanza', () => {
    expect(canMove('ABIERTO', 'EN_CONTACTO')).toBe(true);
    expect(canMove('ABIERTO', 'CERRADO')).toBe(true);
    expect(canMove('DERIVADO', 'EN_CONTACTO')).toBe(false);
    expect(canMove('CERRADO', 'ABIERTO')).toBe(false);
  });
});

describe('laboratorio SQL', () => {
  it('acepta SELECT y WITH sobre objetos permitidos', () => {
    expect(() => validateSelect('SELECT TOP 5 * FROM Hecho_Bienestar;')).not.toThrow();
    expect(() => validateSelect('WITH a AS (SELECT n = 1 FROM dbo.CONFIG_KPI), b AS (SELECT n FROM a) SELECT * FROM b -- delete\n')).not.toThrow();
    expect(() => validateSelect("SELECT 'drop table; --' AS texto FROM DimTiempo")).not.toThrow();
  });
  it.each([
    'DELETE FROM CONFIG_KPI', 'UPDATE CONFIG_KPI SET umbral_bueno = 1', 'SELECT 1; SELECT 2', 'SELECT * INTO x FROM DimTiempo',
    'SELECT * FROM BienestarOLTP.dbo.ESTUDIANTE', 'SELECT * FROM sys.tables', 'SELECT * FROM v_hechoBienestar', 'EXEC usp_ETL_Completo',
    "SELECT 1 /* ' */ ; DROP TABLE DimTiempo --'", "WAITFOR DELAY '00:01'", 'SELECT * FROM [AUDITORIA_ETL]',
  ])('rechaza: %s', (s) => expect(() => validateSelect(s)).toThrow());
});

const NONE: AiCfg = { tipo: 'rules', modelo: '', baseUrl: '', apiKey: '' };
const input: AiInput = {
  lang: 'es', alerta: true, seguimientoAbierto: true, dominiosSuficientes: 1, umbrales: { horas: 5, valoracion: 3, dias: 1, balance: 0 },
  indicadores: [
    { codigo: 'KPI-02', nombre: 'Balance', valor: -2, estado: 'malo', variacion: -1 },
    { codigo: 'KPI-06', nombre: 'Horas', valor: 3, estado: 'malo', variacion: null },
    { codigo: 'VALORACION', nombre: 'Valoración', valor: 4, estado: null, variacion: null },
    { codigo: 'KPI-07', nombre: 'Días', valor: 0.5, estado: 'malo', variacion: null },
  ],
};

describe('recomendaciones', () => {
  it('reglas de la Tabla 25: apoyo, interacción, actividad y autocuidado', () => {
    expect(triggered(input).map((r) => r.categoria)).toEqual(['APOYO', 'INTERACCION', 'ACTIVIDAD', 'AUTOCUIDADO']);
  });
  it('sin condiciones no genera automáticas, pero el proveedor entrega al menos 3', async () => {
    const ok: AiInput = { ...input, alerta: false, seguimientoAbierto: false, indicadores: input.indicadores.map((i) => ({ ...i, valor: 10 })) };
    expect(triggered(ok)).toEqual([]);
    expect(await rulesProvider.recommend(ok, NONE)).toHaveLength(3);
  });
  it('la carga para la IA solo contiene el estado de los indicadores', () => {
    const p = payload({ ...input, ...({ cod_estudiante: 1001, correo: 'a@b.c' } as object) });
    expect(Object.keys(p).sort()).toEqual(['alerta', 'dominiosSuficientes', 'idioma', 'indicadores']);
    expect(JSON.stringify(p)).not.toMatch(/cod_estudiante|correo|1001/);
  });
  it('valida la respuesta del modelo', () => {
    expect(parseReply('texto [{"categoria":"APOYO","indicador":"KPI-08","texto":"Acude a bienestar."}]')).toHaveLength(1);
    expect(() => parseReply('[{"categoria":"OTRA","indicador":"x","texto":"abcdef"}]')).toThrow();
  });
  it('si el proveedor falla se usan las reglas y el origen queda como REGLA', async () => {
    const bedrock: AiCfg = { tipo: 'bedrock', modelo: '', baseUrl: 'us-east-1', apiKey: '' };
    await expect(bedrockProvider.recommend(input, bedrock)).rejects.toThrow();
    expect(await recommend(input, { proveedor: 'bedrock', cfg: bedrock })).toMatchObject({ provider: 'rules', origen: 'REGLA', fallback: true });
    for (const proveedor of ['gemini', 'anthropic', 'groq']) {
      const tipo = proveedor === 'groq' ? 'openai' : proveedor as AiCfg['tipo'];
      expect(await recommend(input, { proveedor, cfg: { tipo, modelo: 'm', baseUrl: 'https://x.test/v1', apiKey: '' } })).toMatchObject({ provider: 'rules', fallback: true });
    }
  });
  it('listar modelos: cada protocolo usa su URL y su cabecera; un 404 muestra el mensaje del proveedor y no se reintenta', async () => {
    const seen: { url: string; headers: Record<string, string> }[] = [];
    let calls = 0;
    const real = globalThis.fetch;
    globalThis.fetch = (async (u: string, init: RequestInit) => {
      calls++;
      const url = String(u);
      seen.push({ url, headers: (init?.headers ?? {}) as Record<string, string> });
      if (url.includes('retirado')) return new Response(JSON.stringify({ error: { message: 'The model `x` has been decommissioned' } }), { status: 404 });
      if (url.includes('googleapis')) return new Response(JSON.stringify({ models: [{ name: 'models/gemini-a', supportedGenerationMethods: ['generateContent'] }, { name: 'models/embed', supportedGenerationMethods: ['embedContent'] }] }));
      if (url.includes('anthropic')) return new Response(JSON.stringify({ data: [{ id: 'claude-x' }] }));
      return new Response(JSON.stringify({ data: [{ id: 'm1' }, { id: 'm2' }] }));
    }) as typeof fetch;
    try {
      expect(await listModels({ tipo: 'gemini', modelo: '', baseUrl: '', apiKey: 'k1' })).toEqual(['gemini-a']);
      expect(await listModels({ tipo: 'anthropic', modelo: '', baseUrl: '', apiKey: 'k2' })).toEqual(['claude-x']);
      expect(await listModels({ tipo: 'openai', modelo: '', baseUrl: 'https://api.groq.com/openai/v1/', apiKey: 'k3' })).toEqual(['m1', 'm2']);
      expect(seen.map((x) => x.url)).toEqual(['https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', 'https://api.anthropic.com/v1/models?limit=100', 'https://api.groq.com/openai/v1/models']);
      expect(seen[0]!.headers['x-goog-api-key']).toBe('k1');
      expect(seen[2]!.headers.authorization).toBe('Bearer k3');
      await expect(listModels({ tipo: 'gemini', modelo: '', baseUrl: '', apiKey: '' })).rejects.toThrow('clave');
      calls = 0;
      await expect(callProvider(input, { tipo: 'openai', modelo: 'x', baseUrl: 'https://retirado.test/v1', apiKey: 'k' })).rejects.toThrow('HTTP 404: The model `x` has been decommissioned');
      expect(calls).toBe(1);   // un 4xx no se reintenta
    } finally { globalThis.fetch = real; }
  });
  it('Gemini, Anthropic y compatibles con OpenAI: usan su protocolo y quedan como IA (fetch simulado)', async () => {
    const txt = JSON.stringify([{ categoria: 'ACTIVIDAD', indicador: 'KPI-07', texto: 'Camina 20 minutos al día.' }]);
    const seen: { url: string; headers: Record<string, string> }[] = [];
    const real = globalThis.fetch;
    globalThis.fetch = (async (u: string, init: RequestInit) => {
      seen.push({ url: String(u), headers: init.headers as Record<string, string> });
      const url = String(u);
      return new Response(JSON.stringify(url.includes('anthropic') ? { content: [{ text: txt }] }
        : url.includes('googleapis') ? { candidates: [{ content: { parts: [{ text: txt }] } }] } : { choices: [{ message: { content: txt } }] }));
    }) as typeof fetch;
    try {
      const g = await recommend(input, { proveedor: 'gemini', cfg: { tipo: 'gemini', modelo: 'gemini-2.5-flash', baseUrl: '', apiKey: 'k1' } });
      const a = await recommend(input, { proveedor: 'anthropic', cfg: { tipo: 'anthropic', modelo: 'claude-haiku-5-5', baseUrl: '', apiKey: 'k2' } });
      const o = await recommend(input, { proveedor: 'groq', cfg: { tipo: 'openai', modelo: 'llama', baseUrl: 'https://api.groq.com/openai/v1/', apiKey: 'k3' } });
      for (const r of [g, a, o]) expect(r).toMatchObject({ origen: 'IA', fallback: false });
      expect(g.recomendaciones[0]).toMatchObject({ categoria: 'APOYO' });   // hay alerta: se añade la recomendación de apoyo
      expect(seen.map((x) => x.url)).toEqual([
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
        'https://api.anthropic.com/v1/messages', 'https://api.groq.com/openai/v1/chat/completions']);
      expect(seen[0]!.headers['x-goog-api-key']).toBe('k1');
      expect(seen[1]!.headers['x-api-key']).toBe('k2');
      expect(seen[2]!.headers.authorization).toBe('Bearer k3');
      await expect(callProvider(input, { tipo: 'openai', modelo: 'llama3.1', baseUrl: 'http://localhost:11434/v1', apiKey: '' })).resolves.toHaveLength(2);   // Ollama: sin clave
    } finally { globalThis.fetch = real; }
  });
  it('la clave se guarda cifrada y el esquema valida el proveedor', () => {
    const blob = encrypt('sk-secreta-1234');
    expect(blob).not.toContain('secreta');
    expect(decrypt(blob)).toBe('sk-secreta-1234');
    expect(decrypt(blob.slice(0, -3) + 'AAA')).toBe('');
    expect(settingsSchema.safeParse({ proveedor: 'inexistente' }).success).toBe(false);
    expect(settingsSchema.safeParse({ proveedor: 'groq' }).success).toBe(true);
    expect(PRESETS.filter((p) => p.gratis).length).toBeGreaterThanOrEqual(4);
  });
});

describe('sesión y permisos', () => {
  it('rechaza tokens alterados o vencidos', () => {
    const t = signToken({ uid: 1, sub: 'a@demo.edu', rol: 'ESTUDIANTE', cod: 1001 });
    expect(verifyToken(t)?.cod).toBe(1001);
    expect(verifyToken(t.slice(0, -4) + 'AAAA')).toBeNull();
    expect(verifyToken(signToken({ uid: 1, sub: 'a@demo.edu', rol: 'BIENESTAR' }, -10))).toBeNull();
  });
  it('matriz de permisos', () => {
    expect(allowed('ESTUDIANTE', 'GET', '/api/kpis')).toBe(false);
    expect(allowed('ESTUDIANTE', 'POST', '/api/sql')).toBe(false);
    expect(allowed('ESTUDIANTE', 'PATCH', '/api/seguimientos/3')).toBe(false);
    expect(allowed('BIENESTAR', 'PATCH', '/api/seguimientos/3')).toBe(true);
    expect(allowed('BIENESTAR', 'GET', '/api/mis-resultados')).toBe(false);
    expect(allowed('BIENESTAR', 'PATCH', '/api/recomendaciones')).toBe(false);
    expect(allowed('BIENESTAR', 'POST', '/api/sql')).toBe(true);
    expect(allowed('ESTUDIANTE', 'PUT', '/api/config/ia')).toBe(false);
    expect(allowed('ESTUDIANTE', 'POST', '/api/ai/interpretar/agregado')).toBe(false);
    expect(allowed('ADMIN' as never, 'GET', '/api/kpis')).toBe(false);   // ya no existe el rol Docente
    expect(allowed('BIENESTAR', 'DELETE', '/api/kpis')).toBe(false);
  });
});

describe('interpretación del diagnóstico con IA', () => {
  const ok: AiInput = { ...input, alerta: false, seguimientoAbierto: false, indicadores: [
    { codigo: 'KPI-01', nombre: 'Satisfacción', valor: 28, estado: 'bueno', variacion: 2 },
    { codigo: 'KPI-02', nombre: 'Balance', valor: 8, estado: 'bueno', variacion: null },
    { codigo: 'KPI-06', nombre: 'Horas', valor: 12, estado: 'bueno', variacion: null }] };

  it('sin IA el respaldo por reglas da el nivel orientativo según semáforos y alerta', () => {
    expect(studentRules(ok).nivel).toBe('BAJO');
    expect(studentRules(input).nivel).toBe('ALTO');
    const medio = studentRules({ ...ok, indicadores: [{ ...ok.indicadores[0]!, estado: 'malo' }, ok.indicadores[1]!] });
    expect(medio.nivel).toBe('MEDIO');
    expect(studentRules({ ...input, lang: 'en' }).resumen).toMatch(/red/);
    expect(studentRules({ ...ok, indicadores: [] }).hallazgos).toHaveLength(1);
  });
  it('relaciona hábitos con bienestar sin afirmar causalidad', () => {
    const r = studentRules({ ...ok, indicadores: [{ ...ok.indicadores[0]!, estado: 'regular' }, { codigo: 'KPI-06', nombre: 'Horas', valor: 2, estado: 'malo', variacion: null }] });
    expect(r.hallazgos.join(' ')).toMatch(/asociación/);
  });
  it('a la IA solo llega el estado de los indicadores', () => {
    const p = studentPayload({ ...input, ...({ cod_estudiante: 1001, correo: 'a@b.c' } as object) });
    expect(Object.keys(p).sort()).toEqual(['alerta', 'dominiosSuficientes', 'idioma', 'indicadores', 'seguimientoAbierto']);
    expect(JSON.stringify(p)).not.toMatch(/cod_estudiante|correo|1001/);
  });
  it('con proveedor responde como IA, fuerza nivel ALTO si hay alerta y cae a reglas si la respuesta es inválida', async () => {
    const real = globalThis.fetch;
    const cfg: AiCfg = { tipo: 'openai', modelo: 'm', baseUrl: 'https://x.test/v1', apiKey: 'k' };
    const reply = (content: string) => (async () => new Response(JSON.stringify({ choices: [{ message: { content } }] }))) as unknown as typeof fetch;
    try {
      globalThis.fetch = reply(JSON.stringify({ resumen: 'Tu bienestar tiene margen de mejora.', hallazgos: ['Tu balance afectivo está bajo.'], nivel: 'BAJO', razones: [] }));
      const a = await interpretStudent(input, { proveedor: 'groq', cfg });
      expect(a).toMatchObject({ origen: 'IA', provider: 'groq', fallback: false, nivel: 'ALTO' });
      expect(a.aviso).toMatch(/no es un diagnóstico/i);
      globalThis.fetch = reply('esto no es json');
      expect(await interpretStudent(ok, { proveedor: 'groq', cfg })).toMatchObject({ origen: 'REGLA', fallback: true, nivel: 'BAJO' });
      globalThis.fetch = reply(JSON.stringify({ resumen: 'Lectura del periodo.', hallazgos: ['El KPI-01 está en verde.'], atencion: [] }));
      expect(await interpretAggregate('kpis', { periodo: '2026-II', kpis: [] }, 'es', { proveedor: 'groq', cfg })).toMatchObject({ origen: 'IA', hallazgos: ['El KPI-01 está en verde.'] });
    } finally { globalThis.fetch = real; }
  });
  it('lectura por reglas de los KPI, del impacto y de un reporte', () => {
    const kpis = adminRules('kpis', { periodo: '2026-II', kpis: [
      { codigo: 'KPI-01', nombre: 'Satisfacción', valor: 27, semaforo: 'bueno', variacion: 1 },
      { codigo: 'KPI-08', nombre: 'Alerta', valor: 0.3, semaforo: 'malo', variacion: -0.05 },
      { codigo: 'KPI-05', nombre: 'Cambio', valor: null, semaforo: null, variacion: null }] }, 'es');
    expect(kpis.resumen).toMatch(/1 indicadores están en verde/);
    expect(kpis.atencion.join(' ')).toMatch(/Alerta está en rojo/);
    expect(kpis.atencion.join(' ')).toMatch(/anonimato/);
    const bloqueB = { titulo: 'CAMBIO DEL SWLS SEGÚN EL USO DE RECOMENDACIONES', columnas: ['1', '2'], filas: [
      { fila: 'Aplicó', tipo: 'data', celdas: { '1': { v: 0.05 }, '2': { v: 0.08 } } }, { fila: 'No aplicó', tipo: 'data', celdas: { '1': { v: 0.02 }, '2': { v: 0.03 } } }] };
    const imp = adminRules('reporte', { titulo: 'R8', periodo: '2026-II', bloques: [bloqueB] }, 'es');
    expect(imp.resumen).toMatch(/mayor entre quienes aplicaron/);
    expect(imp.resumen).toMatch(/\+0\.08/);
    expect(imp.atencion[0]).toMatch(/asociación/);
    expect(adminRules('reporte', { titulo: 'R8', periodo: 'x', bloques: [{ ...bloqueB, filas: [{ fila: 'Aplicó', tipo: 'data', celdas: { '1': { v: null }, '2': { v: null } } }, bloqueB.filas[1]] }] }, 'en').resumen).toMatch(/Not enough visible data/);
    const rep = adminRules('reporte', { titulo: 'R3', periodo: '2026-II', bloques: [{ titulo: 'B1', filas: [
      { fila: 'Escuela A', tipo: 'data', celdas: { KPI: { v: 1, e: 'malo' } } }, { fila: 'Escuela B', tipo: 'data', celdas: { KPI: { v: null } } }] }] }, 'es');
    expect(rep.atencion.join(' ')).toMatch(/En rojo: B1: Escuela A/);
    expect(rep.atencion.join(' ')).toMatch(/suprimidas/);
  });
  it('el reporte se reduce a títulos, columnas y celdas, y las suprimidas viajan como null', () => {
    const c = compactReport({ n: 1, title: 'R', periodo: '2026-II', medicion: 1, note: '', measures: [], sql: [], blocks: [{ title: 'B', subtitle: '', colGroup: '', rowHeader: '', columns: [{ key: 'a', label: 'A' }],
      rows: [{ type: 'data', label: 'x', cells: { a: { v: 5, sup: true } } }, { type: 'data', label: 'y', cells: { a: { v: 7, e: 'bueno' } } }] }] });
    expect(c.bloques[0]!.filas[0]!.celdas.A).toEqual({ v: null });
    expect(c.bloques[0]!.filas[1]!.celdas.A).toEqual({ v: 7, e: 'bueno' });
  });
});

describe('opciones de consulta para RDS pequeño (tope de memoria y cruces por bucle)', () => {
  const O = 'MAX_GRANT_PERCENT = 5, LOOP JOIN';
  const opt = (o: string) => `\nOPTION (${o})`;
  it('se añaden a un SELECT o WITH simple, también si empieza con comentario o termina en punto y coma', () => {
    expect(withQueryOptions('SELECT 1', O)).toBe('SELECT 1' + opt(O));
    expect(withQueryOptions('-- KPI-01\nSELECT a FROM t WHERE x = @p;', O)).toBe('-- KPI-01\nSELECT a FROM t WHERE x = @p' + opt(O));
    expect(withQueryOptions('WITH c AS (SELECT 1 x) SELECT * FROM c ORDER BY x', O)).toBe('WITH c AS (SELECT 1 x) SELECT * FROM c ORDER BY x' + opt(O));
  });
  it('no tocan otras sentencias, las que ya traen OPTION ni cuando están desactivadas', () => {
    expect(withQueryOptions('EXEC dbo.usp_ETL_Completo', O)).toBe('EXEC dbo.usp_ETL_Completo');
    expect(withQueryOptions('UPDATE t SET a = 1', O)).toBe('UPDATE t SET a = 1');
    expect(withQueryOptions('SELECT 1; SELECT 2', O)).toBe('SELECT 1; SELECT 2');
    expect(withQueryOptions('SELECT 1 OPTION (MAXDOP 1)', O)).toBe('SELECT 1 OPTION (MAXDOP 1)');
    expect(withQueryOptions('SELECT 1', '')).toBe('SELECT 1');
  });
});
