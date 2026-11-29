import { config } from '../config.js';
import { bedrockProvider } from './bedrock.js';
import { apoyoText, rulesProvider } from './rules.js';
import type { AiInput, Recomendacion } from './types.js';

export interface AiOutput { provider: 'rules' | 'bedrock'; origen: 'REGLA' | 'IA'; fallback: boolean; recomendaciones: Recomendacion[] }

/** Usa el proveedor configurado y recurre a las reglas si falla. El origen guardado refleja quién redactó. */
export async function recommend(input: AiInput, provider = config.ai.provider): Promise<AiOutput> {
  if (provider === 'bedrock') {
    try {
      const recs = await bedrockProvider.recommend(input);
      if (input.alerta && !recs.some((r) => r.categoria === 'APOYO')) {
        recs.unshift({ categoria: 'APOYO', indicador: 'KPI-08', texto: apoyoText(input.lang) });
      }
      return { provider: 'bedrock', origen: 'IA', fallback: false, recomendaciones: recs.slice(0, 5) };
    } catch {
      return { provider: 'rules', origen: 'REGLA', fallback: true, recomendaciones: await rulesProvider.recommend(input) };
    }
  }
  return { provider: 'rules', origen: 'REGLA', fallback: false, recomendaciones: await rulesProvider.recommend(input) };
}
