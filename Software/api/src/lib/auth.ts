/** Sesión: JWT HS256 en cookie httpOnly. El ingreso de demostración usa correo + rol (USUARIO no guarda contraseñas). */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { config } from '../config.js';
import { oltpPool, query } from './db.js';

export type Rol = 'ESTUDIANTE' | 'BIENESTAR' | 'ADMIN';
export const ROLES: Rol[] = ['ESTUDIANTE', 'BIENESTAR', 'ADMIN'];
export interface Session {
  uid: number;           // USUARIO.id_usuario
  sub: string;           // correo
  rol: Rol;
  cod?: number;          // solo estudiantes
  exp: number;           // epoch en segundos
}

const b64u = (s: string) => Buffer.from(s).toString('base64url');
const hmac = (data: string) => createHmac('sha256', config.auth.secret).update(data).digest();

export function signToken(s: Omit<Session, 'exp'>, ttlSec = config.auth.ttlSec): string {
  const data = `${b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))}.${b64u(JSON.stringify({ ...s, exp: Math.floor(Date.now() / 1000) + ttlSec }))}`;
  return `${data}.${hmac(data).toString('base64url')}`;
}

export function verifyToken(token: string | undefined): Session | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const expected = hmac(`${parts[0]}.${parts[1]}`);
  const given = Buffer.from(parts[2]!, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const s = JSON.parse(Buffer.from(parts[1]!, 'base64url').toString()) as Session;
    if (!s.exp || s.exp < Math.floor(Date.now() / 1000) || !ROLES.includes(s.rol)) return null;
    return s;
  } catch { return null; }
}

export async function findUser(correo: string, rol: Rol): Promise<Omit<Session, 'exp'> | null> {
  const [u] = await query<{ id_usuario: number; correo: string; rol: Rol; cod_estudiante: number | null }>(oltpPool,
    'SELECT id_usuario, correo, rol, cod_estudiante FROM USUARIO WHERE correo = @c AND rol = @r AND activo = 1', { c: correo, r: rol });
  return u ? { uid: u.id_usuario, sub: u.correo, rol: u.rol, cod: u.cod_estudiante ?? undefined } : null;
}
