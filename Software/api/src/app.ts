import { callProvider } from './ai/index.js';
import { SAMPLE, activeCfg, publicSettings, resolve as resolveSettings, saveSettings, settingsSchema } from './ai/settings.js';
import { Hono, type Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { compress } from 'hono/compress';
import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';
import { z, ZodError } from 'zod';
import { config, hoy } from './config.js';
import { findUser, signToken, verifyToken, type Rol, type Session } from './lib/auth.js';
import * as bien from './lib/bienestar.js';
import { martPool, oltpPool, query } from './lib/db.js';
import { drivers } from './lib/drivers.js';
import { httpErr } from './lib/errors.js';
import { dimensionValues, explore, exploreSchema } from './lib/explore.js';
import { parseFilters } from './lib/filters.js';
import { allKpis, configKpi, kpiSql } from './lib/kpi.js';
import { COUNT_MEASURES, DIMENSIONS, HIERARCHIES, MEASURES, validFor, type DimName, type Fact } from './lib/model.js';
import { runReport } from './lib/reports.js';
import { examples, runSelect, sqlSchema } from './lib/sqllab.js';
import * as stu from './lib/student.js';

export const COOKIE = 'session';
type Env = { Variables: { session: Session } };

/* ---------------- Autorización por rol ---------------- */
const PUBLIC = new Set(['POST /api/auth/login', 'GET /api/health']);
const E: Rol[] = ['ESTUDIANTE'];
const B: Rol[] = ['BIENESTAR'];
const S: Rol[] = ['BIENESTAR', 'ADMIN'];          // ADMIN = modo docente: agregados, sin datos individuales ni cambios de reglas
const ALL: Rol[] = ['ESTUDIANTE', 'BIENESTAR', 'ADMIN'];
const PERMISSIONS: [string, Rol[]][] = [
  ['GET /api/auth/me', ALL], ['POST /api/auth/logout', ALL], ['GET /api/meta', ALL],
  ['GET /api/consentimiento', E], ['POST /api/consentimiento', E], ['GET /api/encuesta', E], ['POST /api/encuesta', E],
  ['POST /api/interaccion', E], ['POST /api/actividad', E], ['GET /api/semana', E], ['POST /api/semana/cerrar', E],
  ['GET /api/mis-resultados', E], ['POST /api/ai/recommend', E], ['POST /api/recomendaciones/generar', E], ['PATCH /api/recomendaciones', E],
  ['GET /api/recomendaciones', ALL],
  ['GET /api/kpis', S], ['GET /api/kpis/:id/sql', S], ['GET /api/reports/:n', S], ['POST /api/explore', S], ['GET /api/explore/values', S], ['GET /api/drivers', S],
  ['GET /api/seguimientos', B], ['PATCH /api/seguimientos/:id', B], ['POST /api/seguimientos/generar', B],
  ['GET /api/config/reglas', S], ['PUT /api/config/reglas', B], ['GET /api/config/kpi', S], ['PUT /api/config/kpi', B],
  ['GET /api/config/ia', S], ['PUT /api/config/ia', B], ['POST /api/config/ia/probar', B],
  ['POST /api/etl/run', S], ['GET /api/etl/runs', S], ['GET /api/dq', S], ['POST /api/sql', S], ['GET /api/sql/examples', S],
];
const RULES = PERMISSIONS.map(([k, roles]) => ({ re: new RegExp(`^${k.replace(/:\w+/g, '[^/]+')}$`), roles }));

export function allowed(rol: Rol, method: string, path: string): boolean {
  const key = `${method} ${path.replace(/\/$/, '')}`;
  return RULES.some((r) => r.re.test(key) && r.roles.includes(rol));
}

export function createApp() {
  const app = new Hono<Env>();

  app.use('*', compress());
  app.use('*', secureHeaders({ contentSecurityPolicy: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } }));
  app.use('/api/*', cors({ origin: config.corsOrigins, credentials: true, allowHeaders: ['content-type'], allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'OPTIONS'] }));

  // límite de tasa en memoria (ventana de 1 minuto)
  const hits = new Map<string, { n: number; reset: number }>();
  const limit = (key: string, max: number) => {
    const now = Date.now(), h = hits.get(key);
    if (!h || h.reset < now) { hits.set(key, { n: 1, reset: now + 60_000 }); return true; }
    return ++h.n <= max;
  };
  const ipOf = (c: Context) => c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ?? c.req.header('x-real-ip') ?? 'local';

  app.use('/api/*', async (c, next) => {
    if (!limit(`all|${ipOf(c)}`, config.rateLimitPerMin)) return c.json({ error: 'Demasiadas solicitudes' }, 429);
    c.header('Cache-Control', 'no-store');
    await next();
  });

  app.use('/api/*', async (c, next) => {
    const path = new URL(c.req.url).pathname.replace(/\/$/, '');
    if (c.req.method === 'OPTIONS' || PUBLIC.has(`${c.req.method} ${path}`)) return next();
    const session = verifyToken(getCookie(c, COOKIE));
    if (!session) return c.json({ error: 'Inicia sesión para continuar' }, 401);
    if (!allowed(session.rol, c.req.method, path)) return c.json({ error: 'No tienes permiso para esta acción' }, 403);
    c.set('session', session);
    await next();
  });

  app.onError((e: any, c) => {
    if (e instanceof ZodError) return c.json({ error: 'Parámetros inválidos', detalles: e.issues.map((i) => `${i.path.join('.')}: ${i.message}`) }, 400);
    if (e instanceof SyntaxError) return c.json({ error: 'Cuerpo JSON inválido' }, 400);
    if (e?.status && e.status < 500) return c.json({ error: e.message }, e.status);
    console.error('[api]', e?.code ?? '', e?.number ?? '', e?.message ?? e);   // no se registran cuerpos ni datos personales
    return c.json({ error: 'Error interno', detalle: process.env.NODE_ENV === 'production' ? undefined : e?.message }, 500);
  });

  const q = (c: Context) => c.req.query() as Record<string, string | undefined>;
  const body = async <T extends z.ZodTypeAny>(c: Context, schema: T): Promise<z.infer<T>> => schema.parse(await c.req.json());
  const lang = (c: Context) => (c.req.query('lang') === 'en' ? 'en' : 'es');
  /** El código del estudiante sale siempre de la sesión firmada. */
  const me = (c: Context<Env>) => {
    const cod = c.get('session').cod;
    if (!cod) throw httpErr(403, 'Esta cuenta no tiene un estudiante asociado');
    return cod;
  };
  const publicUser = (s: Omit<Session, 'exp'>) => ({ correo: s.sub, rol: s.rol, cod_estudiante: s.cod ?? null });

  app.get('/api/health', (c) => c.json({ ok: true }));

  /* ---- sesión ---- */
  const loginSchema = z.object({ correo: z.string().trim().email().max(120), rol: z.enum(['ESTUDIANTE', 'BIENESTAR', 'ADMIN']) });
  app.post('/api/auth/login', async (c) => {
    if (!config.auth.demo) return c.json({ error: 'El ingreso de demostración está desactivado en este entorno' }, 403);
    if (!limit(`login|${ipOf(c)}`, config.loginLimitPerMin)) return c.json({ error: 'Demasiados intentos. Espera un minuto.' }, 429);
    const b = await body(c, loginSchema);
    const s = await findUser(b.correo, b.rol);
    if (!s) return c.json({ error: 'No existe una cuenta activa con ese correo y rol' }, 401);
    setCookie(c, COOKIE, signToken(s), { httpOnly: true, sameSite: 'Strict', secure: config.auth.cookieSecure, path: '/', maxAge: config.auth.ttlSec });
    return c.json(publicUser(s));
  });
  app.post('/api/auth/logout', (c) => { deleteCookie(c, COOKIE, { path: '/' }); return c.json({ ok: true }); });
  app.get('/api/auth/me', (c) => c.json(publicUser(c.get('session'))));

  app.get('/api/meta', async (c) => {
    const [programas, periodos, olas, vinculos, modalidades, actividades, cfg] = await Promise.all([
      query<any>(martPool, 'SELECT Facultad, Escuela FROM DimProgramaAcademico ORDER BY Facultad DESC, id_escuela'),
      query<any>(oltpPool, 'SELECT codigo FROM PERIODO_ACADEMICO ORDER BY fecha_inicio DESC'),
      query<any>(oltpPool, `SELECT o.numero, periodo = p.codigo, inicio = CONVERT(VARCHAR(10), o.fecha_inicio, 23), fin = CONVERT(VARCHAR(10), o.fecha_fin, 23)
        FROM OLA_MEDICION o JOIN PERIODO_ACADEMICO p ON p.id_periodo = o.id_periodo ORDER BY o.fecha_inicio`),
      query<any>(oltpPool, 'SELECT id = id_vinculo, nombre FROM TIPO_VINCULO ORDER BY id_vinculo'),
      query<any>(oltpPool, 'SELECT id = id_modalidad, nombre FROM MODALIDAD ORDER BY id_modalidad'),
      query<any>(oltpPool, `SELECT id = a.id_actividad, a.nombre, tipo = t.nombre, intensidad = i.nombre FROM ACTIVIDAD a
        JOIN TIPO_ACTIVIDAD t ON t.id_tipo_act = a.id_tipo_act JOIN INTENSIDAD i ON i.id_intensidad = a.id_intensidad ORDER BY a.id_actividad`),
      configKpi(),
    ]);
    const facts = [...new Set(Object.values(MEASURES))] as Fact[];
    return c.json({
      hoy: hoy(), k: config.k, ia: (await activeCfg()).cfg.tipo === 'rules' ? 'rules' : (await activeCfg()).proveedor, periodos: periodos.map((p) => p.codigo), olas, programas, vinculos, modalidades, actividades,
      kpis: Object.values(cfg),
      medidas: Object.entries(MEASURES).map(([id, fact]) => ({ id, fact })),
      conteos: COUNT_MEASURES,
      dimensiones: (Object.keys(DIMENSIONS) as DimName[]).map((id) => ({ id, dimension: DIMENSIONS[id].dim, facts: facts.filter((f) => validFor(id, f)) })),
      jerarquias: HIERARCHIES,
    });
  });

  /* ---- Indicadores y análisis ---- */
  app.get('/api/kpis', async (c) => c.json(await allKpis(parseFilters(q(c)))));
  app.get('/api/kpis/:id/sql', async (c) => {
    const r = await kpiSql(c.req.param('id').toUpperCase(), parseFilters(q(c)));
    return r ? c.json(r) : c.json({ error: 'KPI inexistente' }, 404);
  });
  app.get('/api/reports/:n', async (c) => {
    const n = Number(c.req.param('n'));
    const r = Number.isInteger(n) ? await runReport(n, parseFilters(q(c))) : null;
    return r ? c.json(r) : c.json({ error: 'Reporte inexistente (1 a 8)' }, 404);
  });
  app.post('/api/explore', async (c) => c.json(await explore(await body(c, exploreSchema))));
  app.get('/api/explore/values', async (c) => c.json(await dimensionValues(c.req.query('dim') ?? '')));
  app.get('/api/drivers', async (c) => c.json(await drivers(parseFilters(q(c)))));

  /* ---- Perfil Estudiante: solo sus propios datos ---- */
  app.get('/api/consentimiento', async (c) => c.json(await stu.consentInfo(me(c), lang(c))));
  app.post('/api/consentimiento', async (c) => c.json(await stu.saveConsent(me(c), await body(c, stu.consentSchema)), 201));
  app.get('/api/encuesta', async (c) => c.json(await stu.surveyForm(me(c))));
  app.post('/api/encuesta', async (c) => c.json(await stu.submitSurvey(me(c), await body(c, stu.surveySchema), lang(c)), 201));
  app.post('/api/interaccion', async (c) => c.json(await stu.logInteraction(me(c), await body(c, stu.interactionSchema)), 201));
  app.post('/api/actividad', async (c) => c.json(await stu.logActivity(me(c), await body(c, stu.activitySchema)), 201));
  app.get('/api/semana', async (c) => c.json(await stu.weeks(me(c))));
  app.post('/api/semana/cerrar', async (c) => c.json(await stu.closeWeek(me(c), await body(c, stu.weekSchema), lang(c)), 201));
  app.get('/api/mis-resultados', async (c) => c.json(await stu.myResults(me(c))));
  app.post('/api/recomendaciones/generar', async (c) => c.json({ nuevas: await stu.generateRules(me(c), lang(c)) }));
  app.post('/api/ai/recommend', async (c) => {
    if (!limit(`ai|${me(c)}`, 6)) return c.json({ error: 'Demasiadas solicitudes de recomendaciones. Espera un minuto.' }, 429);
    return c.json(await stu.aiRecommend(me(c), lang(c)));
  });
  /* El estudiante ve las suyas; Bienestar y Docente solo ven el agregado */
  app.get('/api/recomendaciones', async (c) => c.get('session').rol === 'ESTUDIANTE'
    ? c.json({ propias: await stu.myRecommendations(me(c)) })
    : c.json(await bien.recommendationSummary(parseFilters(q(c)))));
  app.patch('/api/recomendaciones', async (c) => c.json(await stu.setRecState(me(c), await body(c, stu.recStateSchema))));

  /* ---- Perfil Bienestar ---- */
  app.get('/api/seguimientos', async (c) => c.json(await bien.followUps(bien.followFilterSchema.parse(Object.fromEntries(Object.entries(q(c)).filter(([, v]) => v))))));
  app.post('/api/seguimientos/generar', async (c) => c.json(await bien.generateFollowUps()));
  app.patch('/api/seguimientos/:id', async (c) => {
    const id = z.coerce.number().int().positive().parse(c.req.param('id'));
    return c.json(await bien.updateFollowUp(id, await body(c, bien.followPatchSchema)));
  });
  app.get('/api/config/reglas', async (c) => c.json(await bien.getRules()));
  app.put('/api/config/reglas', async (c) => c.json(await bien.putRules(await body(c, bien.rulesSchema))));
  app.get('/api/config/kpi', async (c) => c.json(Object.values(await configKpi())));
  app.put('/api/config/kpi', async (c) => c.json(await bien.putKpiConfig(await body(c, bien.kpiConfigSchema))));
  app.get('/api/config/ia', async (c) => c.json(await publicSettings()));
  app.put('/api/config/ia', async (c) => c.json(await saveSettings(await body(c, settingsSchema))));
  app.post('/api/config/ia/probar', async (c) => {
    if (!limit(`iatest|${c.get('session').sub}`, 6)) return c.json({ error: 'Demasiadas pruebas. Espera un minuto.' }, 429);
    const { cfg } = await resolveSettings(await body(c, settingsSchema));
    const t0 = Date.now();
    try {
      const recomendaciones = await callProvider(SAMPLE, cfg);
      return c.json({ ok: true, ms: Date.now() - t0, recomendaciones });
    } catch (e: any) {
      return c.json({ ok: false, ms: Date.now() - t0, error: String(e?.message ?? e).replace(cfg.apiKey || '\u0000', '***').slice(0, 200) });
    }
  });
  app.post('/api/etl/run', async (c) => c.json(await bien.runEtl()));
  app.get('/api/etl/runs', async (c) => c.json(await bien.etlRuns(Number(c.req.query('limit') ?? 40))));
  app.get('/api/dq', async (c) => c.json(await bien.dataQuality()));
  app.post('/api/sql', async (c) => c.json(await runSelect((await body(c, sqlSchema)).sql)));
  app.get('/api/sql/examples', async (c) => c.json(await examples()));

  app.notFound((c) => c.json({ error: 'No encontrado' }, 404));
  return app;
}
