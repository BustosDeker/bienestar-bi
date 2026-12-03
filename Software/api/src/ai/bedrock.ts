/** Proveedor Amazon Bedrock (se elige en Configuración > Asistente de IA). Solo envía el estado de los indicadores. */
import { z } from 'zod';
import { config } from '../config.js';
import type { AiCfg, AiInput, Recomendacion, RecommendationProvider } from './types.js';

export const SYSTEM = `Eres un asistente de bienestar estudiantil. Recibes el estado de los indicadores de un estudiante (puntajes, semáforo y variación), sin datos que lo identifiquen. Redacta de 3 a 5 recomendaciones prácticas, breves y no clínicas, e indica de qué indicador proviene cada una. No diagnostiques ni predigas, no inventes cifras ni afirmes causalidad. Si "alerta" es verdadero, incluye una recomendación de categoría APOYO que sugiera acudir a bienestar universitario. Responde SOLO con un arreglo JSON: [{"categoria":"INTERACCION|ACTIVIDAD|AUTOCUIDADO|APOYO","indicador":"KPI-06","texto":"..."}].`;

const schema = z.array(z.object({
  categoria: z.enum(['INTERACCION', 'ACTIVIDAD', 'AUTOCUIDADO', 'APOYO']),
  indicador: z.string().max(20),
  texto: z.string().min(5).max(600),
})).min(1);

/** Carga enviada al modelo: construida campo por campo para que no pueda colarse ningún identificador. */
export const payload = (i: AiInput) => ({
  idioma: i.lang,
  indicadores: i.indicadores.map((x) => ({ codigo: x.codigo, nombre: x.nombre, valor: x.valor, estado: x.estado, variacion: x.variacion })),
  dominiosSuficientes: i.dominiosSuficientes,
  alerta: i.alerta,
});

export function parseReply(text: string): Recomendacion[] {
  const m = text.match(/\[[\s\S]*\]/);
  return schema.parse(JSON.parse(m ? m[0] : text)).slice(0, 5);
}

export const bedrockProvider: RecommendationProvider = {
  name: 'bedrock',
  async complete(system: string, user: string, cfg: AiCfg) {
    if (!cfg.modelo) throw new Error('Falta el ID del modelo de Bedrock');
    const { BedrockRuntimeClient, ConverseCommand } = await import('@aws-sdk/client-bedrock-runtime');
    const client = new BedrockRuntimeClient({ region: cfg.baseUrl || 'us-east-1' });
    let lastErr: unknown;
    for (let attempt = 0; attempt <= config.ai.retries; attempt++) {
      const ac = new AbortController();
      const t = setTimeout(() => ac.abort(), config.ai.timeoutMs);
      try {
        const res = await client.send(new ConverseCommand({
          modelId: cfg.modelo,
          system: [{ text: system }],
          messages: [{ role: 'user', content: [{ text: user }] }],
          inferenceConfig: { maxTokens: 1500, temperature: 0.3 },
        }), { abortSignal: ac.signal });
        return res.output?.message?.content?.[0]?.text ?? '';
      } catch (e) {
        lastErr = e;
      } finally {
        clearTimeout(t);
      }
    }
    throw lastErr;
  },
  async recommend(input: AiInput, cfg: AiCfg): Promise<Recomendacion[]> {
    return parseReply(await this.complete!(SYSTEM, JSON.stringify(payload(input)), cfg));
  },
};
