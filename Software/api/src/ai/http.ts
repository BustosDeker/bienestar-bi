/** Proveedores por HTTP sin SDK: Google Gemini, Anthropic y cualquier API compatible con OpenAI. Solo envían el estado de los indicadores. */
import { config } from '../config.js';
import { SYSTEM, parseReply, payload } from './bedrock.js';
import type { AiCfg, AiInput, Recomendacion, RecommendationProvider } from './types.js';

async function post(url: string, headers: Record<string, string>, body: unknown): Promise<any> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= config.ai.retries; attempt++) {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), config.ai.timeoutMs);
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: ac.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      lastErr = e;
    } finally {
      clearTimeout(t);
    }
  }
  throw lastErr;
}

const user = (i: AiInput) => JSON.stringify(payload(i));

export const geminiProvider: RecommendationProvider = {
  name: 'gemini',
  async recommend(input: AiInput, cfg: AiCfg): Promise<Recomendacion[]> {
    if (!cfg.apiKey) throw new Error('Falta la clave de API');
    const base = cfg.baseUrl || 'https://generativelanguage.googleapis.com/v1beta';
    const r = await post(`${base}/models/${cfg.modelo}:generateContent`, { 'x-goog-api-key': cfg.apiKey }, {
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: 'user', parts: [{ text: user(input) }] }],
      generationConfig: { temperature: 0.3, maxOutputTokens: 1500, responseMimeType: 'application/json' },
    });
    return parseReply(r.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? '');
  },
};

export const anthropicProvider: RecommendationProvider = {
  name: 'anthropic',
  async recommend(input: AiInput, cfg: AiCfg): Promise<Recomendacion[]> {
    if (!cfg.apiKey) throw new Error('Falta la clave de API');
    const base = cfg.baseUrl || 'https://api.anthropic.com/v1';
    const r = await post(`${base}/messages`, { 'x-api-key': cfg.apiKey, 'anthropic-version': '2023-06-01' }, {
      model: cfg.modelo, max_tokens: 900, temperature: 0.3, system: SYSTEM,
      messages: [{ role: 'user', content: user(input) }],
    });
    return parseReply(r.content?.map((c: { text?: string }) => c.text ?? '').join('') ?? '');
  },
};

export const openaiProvider: RecommendationProvider = {
  name: 'openai',
  async recommend(input: AiInput, cfg: AiCfg): Promise<Recomendacion[]> {
    if (!cfg.baseUrl) throw new Error('Falta la URL base');
    const r = await post(`${cfg.baseUrl.replace(/\/$/, '')}/chat/completions`, cfg.apiKey ? { authorization: `Bearer ${cfg.apiKey}` } : {}, {
      model: cfg.modelo, temperature: 0.3, max_tokens: 900,
      messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user(input) }],
    });
    return parseReply(r.choices?.[0]?.message?.content ?? '');
  },
};
