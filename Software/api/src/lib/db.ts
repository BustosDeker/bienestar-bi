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
      pool: { max: 8, min: 0, idleTimeoutMillis: 30000 },
    }).connect().catch((e) => { pending = null; throw e; });
    return pending;
  };
}

export const martPool = mk(config.db.api, config.db.martName);
export const oltpPool = mk(config.db.api, config.db.oltpName);
export const etlPool = mk(config.db.etl, config.db.martName, 180000);
export const labPool = mk(config.db.lab, config.db.martName, 8000);

export async function query<T = any>(getPool: PoolGetter, text: string, params: Params = {}): Promise<T[]> {
  const req = (await getPool()).request();
  for (const [k, v] of Object.entries(params)) req.input(k, v);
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
