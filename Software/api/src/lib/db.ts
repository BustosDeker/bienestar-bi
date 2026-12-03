import sql from 'mssql';
import { config } from '../config.js';

export type Params = Record<string, string | number | null>;
export type PoolGetter = () => Promise<sql.ConnectionPool>;

function mk(user: { user: string; password: string }, database: string, requestTimeout = 30000): PoolGetter {
  let pending: Promise<sql.ConnectionPool> | null = null;
  return () => {
    pending ??= new sql.ConnectionPool({
      server: config.db.host, port: config.db.port, user: user.user, password: user.password, database, requestTimeout,
      options: { encrypt: config.db.encrypt, trustServerCertificate: config.db.trustCert },
      pool: { max: config.db.poolMax, min: 0, idleTimeoutMillis: 30000, acquireTimeoutMillis: 120000 },
    }).connect().catch((e) => { pending = null; throw e; });
    return pending;
  };
}

export const martPool = mk(config.db.api, config.db.martName);
export const oltpPool = mk(config.db.api, config.db.oltpName);
export const etlPool = mk(config.db.etl, config.db.martName, 180000);
export const labPool = mk(config.db.lab, config.db.martName, 8000);

/** Añade la cláusula OPTION configurada a un SELECT simple (una sola sentencia, sin OPTION propio). Otras sentencias quedan igual. */
export function withQueryOptions(text: string, options = config.db.queryOptions): string {
  if (!options.trim()) return text;
  const code = text.replace(/--[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '').trim().replace(/;\s*$/, '');
  if (!/^(select|with)\b/i.test(code) || code.includes(';') || /\boption\s*\(/i.test(code)) return text;
  return `${text.trim().replace(/;\s*$/, '')}\nOPTION (${options})`;
}

export async function query<T = any>(getPool: PoolGetter, text: string, params: Params = {}): Promise<T[]> {
  text = withQueryOptions(text);
  const req = (await getPool()).request();
  // El texto latino va como VARCHAR: con NVARCHAR, SQL Server convierte la columna (p. ej. PeriodoAcademico de vw_Calendario) y en
  // RDS (SQL Server 2019) el plan de los KPI semanales pasa de ~2 s a ~27 s. Si hay otros caracteres se mantiene NVARCHAR.
  for (const [k, v] of Object.entries(params)) {
    if (typeof v === 'string' && /^[\u0000-ÿ]*$/.test(v)) req.input(k, sql.VarChar, v); else req.input(k, v);
  }
  const r = await req.query(text);
  return (r.recordset ?? []) as unknown as T[];
}

/** Versión de la consulta con los parámetros sustituidos, ejecutable en SSMS (para "Ver consulta SQL"). */
export function inlineParams(text: string, params: Params): string {
  let out = text;
  for (const k of Object.keys(params).sort((a, b) => b.length - a.length)) {
    const v = params[k];
    const lit = v === null ? 'NULL' : typeof v === 'number' ? String(v) : `N'${v.replace(/'/g, "''")}'`;
    out = out.replace(new RegExp('@' + k + '(?![A-Za-z0-9_])', 'g'), () => lit);
  }
  return out.trim();
}

export const showSql = (text: string, params: Params) => `USE ${config.db.martName};\nGO\n${inlineParams(text, params)};`;
