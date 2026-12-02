import { bedrockProvider } from './bedrock.js';
import { anthropicProvider, geminiProvider, openaiProvider } from './http.js';
import { apoyoText, rulesProvider } from './rules.js';
import { activeCfg } from './settings.js';
import type { AiCfg, AiInput, AiTipo, Recomendacion, RecommendationProvider } from './types.js';

export interface AiOutput { provider: string; origen: 'REGLA' | 'IA'; fallback: boolean; recomendaciones: Recomendacion[] }

export const PROVIDERS: Record<Exclude<AiTipo, 'rules'>, RecommendationProvider> = {
  gemini: geminiProvider, anthropic: anthropicProvider, openai: openaiProvider, bedrock: bedrockProvider,
};

/** Llama al proveedor y garantiza la recomendación de apoyo cuando hay alerta. Lanza si el proveedor falla. */
export async function callProvider(input: AiInput, cfg: AiCfg): Promise<Recomendacion[]> {
  if (cfg.tipo === 'rules') return rulesProvider.recommend(input, cfg);
  const recs = await PROVIDERS[cfg.tipo].recommend(input, cfg);
  if (input.alerta && !recs.some((r) => r.categoria === 'APOYO')) recs.unshift({ categoria: 'APOYO', indicador: 'KPI-08', texto: apoyoText(input.lang) });
  return recs.slice(0, 5);
}

/** Usa el proveedor configurado en la aplicación y recurre a las reglas si falla. El origen guardado refleja quién redactó. */
export async function recommend(input: AiInput, active?: { proveedor: string; cfg: AiCfg }): Promise<AiOutput> {
  const { proveedor, cfg } = active ?? await activeCfg();
  if (cfg.tipo !== 'rules') {
    try {
      return { provider: proveedor, origen: 'IA', fallback: false, recomendaciones: await callProvider(input, cfg) };
    } catch {
      return { provider: 'rules', origen: 'REGLA', fallback: true, recomendaciones: await rulesProvider.recommend(input, cfg) };
    }
  }
  return { provider: 'rules', origen: 'REGLA', fallback: false, recomendaciones: await rulesProvider.recommend(input, cfg) };
}
