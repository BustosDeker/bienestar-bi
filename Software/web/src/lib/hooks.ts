import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from '../components/ui';
import { api, ApiError } from './api';
import { useUI } from './store';
import type { KpiResponse, Meta, Results } from './types';

export const useMeta = () => useQuery({ queryKey: ['meta'], queryFn: () => api<Meta>('/api/meta'), staleTime: 60_000 });

/** Parámetros de los filtros globales + idioma. */
export function useQS() {
  const f = useUI((s) => s.filters);
  const lang = useUI((s) => s.lang);
  const p = new URLSearchParams({ lang });
  for (const [k, v] of Object.entries(f)) if (v) p.set(k, String(v));
  return p.toString();
}
export function useKpis() {
  const qs = useQS();
  return useQuery({ queryKey: ['kpis', qs], queryFn: () => api<KpiResponse>(`/api/kpis?${qs}`) });
}
export function useGet<T = any>(key: string, path: string, enabled = true) {
  return useQuery({ queryKey: [key, path], queryFn: () => api<T>(path), enabled });
}
export const useResults = () => useGet<Results>('mis-resultados', '/api/mis-resultados');

/** Escritura contra la API: muestra el resultado y refresca las consultas. */
export function useSend<B = unknown, R = any>(method: 'POST' | 'PUT' | 'PATCH', path: string | ((b: B) => string), ok?: string | ((r: R) => string)) {
  const qc = useQueryClient();
  const { t } = useTranslation();
  const lang = useUI((s) => s.lang);
  return useMutation({
    mutationFn: (body: B) => {
      const url = typeof path === 'function' ? path(body) : path;
      return api<R>(`${url}${url.includes('?') ? '&' : '?'}lang=${lang}`, { method, body });
    },
    onSuccess: (r) => { if (ok) toast.ok(typeof ok === 'function' ? ok(r) : ok); return qc.invalidateQueries(); },
    onError: (e) => { toast.error(e instanceof ApiError && e.status === 0 ? t('error.offline') : (e as Error).message); },
  });
}
