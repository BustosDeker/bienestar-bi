import { create } from 'zustand';
import { api, ApiError } from './api';

export type Rol = 'ESTUDIANTE' | 'BIENESTAR' | 'ADMIN';
export interface User { correo: string; rol: Rol; cod_estudiante: number | null }

interface AuthState { user: User | null; ready: boolean; setUser: (u: User | null) => void }
export const useAuth = create<AuthState>((set) => ({ user: null, ready: false, setUser: (user) => set({ user, ready: true }) }));

const STAFF = ['/', '/reportes', '/explorador', '/seguimientos', '/recomendaciones', '/drivers', '/etl', '/configuracion', '/sql', '/evidencia', '/ajustes'];
/** Páginas permitidas por rol (la API también lo impone). ADMIN es el modo docente: sin datos individuales. */
export const ACCESS: Record<Rol, string[]> = {
  BIENESTAR: STAFF,
  ADMIN: STAFF.filter((p) => p !== '/seguimientos'),
  ESTUDIANTE: ['/mi', '/mi/encuesta', '/mi/registro', '/mi/recomendaciones', '/mi/seguimiento', '/ajustes'],
};
export const homeOf = (r: Rol) => (r === 'ESTUDIANTE' ? '/mi' : '/');
export const canOpen = (r: Rol, path: string) => ACCESS[r].includes(path.replace(/(.)\/$/, '$1'));

export async function loadSession() {
  try { useAuth.getState().setUser(await api<User>('/api/auth/me')); } catch { useAuth.getState().setUser(null); }
}
export async function login(correo: string, rol: Rol): Promise<string | null> {
  try {
    useAuth.getState().setUser(await api<User>('/api/auth/login', { method: 'POST', body: { correo, rol } }));
    return null;
  } catch (e) {
    return e instanceof ApiError ? e.message : String(e);
  }
}
export async function logout() {
  try { await api('/api/auth/logout', { method: 'POST', body: {} }); } catch { /* sin conexión */ }
  useAuth.getState().setUser(null);
}
