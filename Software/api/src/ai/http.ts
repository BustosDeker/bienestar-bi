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
      if (!res.ok) {
        // el mensaje del proveedor (p. ej. «model not found») ayuda a corregir el modelo o la clave; no incluye la clave
        const raw = await res.text().catch(() => '');
        let detail = '';
        try { const j = JSON.parse(raw); detail = String(j?.error?.message ?? j?.message ?? ''); } catch { detail = raw; }
        const err = Object.assign(new Error(`HTTP ${res.status}${detail ? `: ${detail.replace(/\s+/g, ' ').slice(0, 220)}` : ''}`), { fatal: res.status >= 400 && res.status < 500 && res.status !== 429 });
        throw err;
      }
      return await res.json();
    } catch (e) {
      lastErr = e;
      if ((e as { fatal?: boolean }).fatal) break;   // un 4xx (clave, modelo, URL) no mejora al reintentar
    } finally {
      clearTimeout(t);
    }
  }
  throw lastErr;
}

const MAX = 1500;

/** Modelos que el proveedor ofrece con esa clave (para que el usuario elija sin adivinar el nombre). */
export async function listModels(cfg: AiCfg): Promise<string[]> {
  const get = async (url: string, headers: Record<string, string>) => {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), config.ai.timeoutMs);
    try {
      const res = await fetch(url, { headers, signal: ac.signal });
      if (!res.ok) {
        const raw = await res.text().catch(() => '');
        let detail = raw;
        try { const j = JSON.parse(raw); detail = String(j?.error?.message ?? j?.message ?? raw); } catch { /* texto plano */ }
        throw new Error(`HTTP ${res.status}${detail ? `: ${detail.replace(/\s+/g, ' ').slice(0, 200)}` : ''}`);
      }
      return await res.json();
    } finally { clearTimeout(t); }
  };
  if (cfg.tipo === 'gemini') {
    if (!cfg.apiKey) throw new Error('Falta la clave de API');
    const r = await get(`${cfg.baseUrl || 'https://generativelanguage.googleapis.com/v1beta'}/models?pageSize=200`, { 'x-goog-api-key': cfg.apiKey });
    return (r.models ?? []).filter((m: any) => (m.supportedGenerationMethods ?? []).includes('generateContent')).map((m: any) => String(m.name).replace(/^models\//, ''));
  }
  if (cfg.tipo === 'anthropic') {
    if (!cfg.apiKey) throw new Error('Falta la clave de API');
    const r = await get(`${cfg.baseUrl || 'https://api.anthropic.com/v1'}/models?limit=100`, { 'x-api-key': cfg.apiKey, 'anthropic-version': '2023-06-01' });
    return (r.data ?? []).map((m: any) => String(m.id));
  }
  if (cfg.tipo === 'openai') {
    if (!cfg.baseUrl) throw new Error('Falta la URL base');
    const r = await get(`${cfg.baseUrl.replace(/\/$/, '')}/models`, cfg.apiKey ? { authorization: `Bearer ${cfg.apiKey}` } : {});
    return (r.data ?? []).map((m: any) => String(m.id));
  }
  return [];
}

/** Cada proveedor sabe completar un texto (sistema + usuario → texto); las recomendaciones y las interpretaciones lo reutilizan. */
export const geminiProvider: RecommendationProvider = {
  name: 'gemini',
  async complete(system: string, user: string, cfg: AiCfg) {
    if (!cfg.apiKey) throw new Error('Falta la clave de API');
    const base = cfg.baseUrl || 'https://generativelanguage.googleapis.com/v1beta';
    const r = await post(`${base}/models/${cfg.modelo}:generateContent`, { 'x-goog-api-key': cfg.apiKey }, {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: { temperature: 0.3, maxOutputTokens: MAX, responseMimeType: 'application/json' },
    });
    return r.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? '';
  },
  async recommend(input: AiInput, cfg: AiCfg): Promise<Recomendacion[]> {
    return parseReply(await this.complete!(SYSTEM, JSON.stringify(payload(input)), cfg));
  },
};

export const anthropicProvider: RecommendationProvider = {
  name: 'anthropic',
  async complete(system: string, user: string, cfg: AiCfg) {
    if (!cfg.apiKey) throw new Error('Falta la clave de API');
    const base = cfg.baseUrl || 'https://api.anthropic.com/v1';
    const r = await post(`${base}/messages`, { 'x-api-key': cfg.apiKey, 'anthropic-version': '2023-06-01' }, {
      model: cfg.modelo, max_tokens: MAX, temperature: 0.3, system, messages: [{ role: 'user', content: user }],
    });
    return r.content?.map((c: { text?: string }) => c.text ?? '').join('') ?? '';
  },
  async recommend(input: AiInput, cfg: AiCfg): Promise<Recomendacion[]> {
    return parseReply(await this.complete!(SYSTEM, JSON.stringify(payload(input)), cfg));
  },
};

export const openaiProvider: RecommendationProvider = {
  name: 'openai',
  async complete(system: string, user: string, cfg: AiCfg) {
    if (!cfg.baseUrl) throw new Error('Falta la URL base');
    const r = await post(`${cfg.baseUrl.replace(/\/$/, '')}/chat/completions`, cfg.apiKey ? { authorization: `Bearer ${cfg.apiKey}` } : {}, {
      model: cfg.modelo, temperature: 0.3, max_tokens: MAX,
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    });
    return r.choices?.[0]?.message?.content ?? '';
  },
  async recommend(input: AiInput, cfg: AiCfg): Promise<Recomendacion[]> {
    return parseReply(await this.complete!(SYSTEM, JSON.stringify(payload(input)), cfg));
  },
};
