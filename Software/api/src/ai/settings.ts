/** Configuración del asistente de IA guardada en la base (CONFIG_IA). La clave se cifra con AES-256-GCM derivada de AUTH_SECRET. */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { config } from '../config.js';
import { oltpPool, query } from '../lib/db.js';
import type { AiCfg, AiInput, AiTipo } from './types.js';

export interface Preset { id: string; nombre: string; tipo: AiTipo; modelo: string; baseUrl: string; gratis: boolean; clave: boolean; nota: string }

/** Los modelos cambian con el tiempo: el nombre es editable en la pantalla. */
export const PRESETS: Preset[] = [
  { id: 'rules', nombre: 'Solo reglas (sin IA)', tipo: 'rules', modelo: '', baseUrl: '', gratis: true, clave: false, nota: 'Reglas del sistema; no sale ningún dato.' },
  { id: 'gemini', nombre: 'Google Gemini', tipo: 'gemini', modelo: 'gemini-2.5-flash', baseUrl: '', gratis: true, clave: true, nota: 'Capa gratuita con límites. Clave en aistudio.google.com/apikey' },
  { id: 'groq', nombre: 'Groq', tipo: 'openai', modelo: 'llama-3.3-70b-versatile', baseUrl: 'https://api.groq.com/openai/v1', gratis: true, clave: true, nota: 'Capa gratuita con límites. Clave en console.groq.com/keys' },
  { id: 'openrouter', nombre: 'OpenRouter', tipo: 'openai', modelo: 'meta-llama/llama-3.3-70b-instruct:free', baseUrl: 'https://openrouter.ai/api/v1', gratis: true, clave: true, nota: 'Modelos gratuitos (sufijo :free) y de pago con una sola clave.' },
  { id: 'ollama', nombre: 'Ollama (local)', tipo: 'openai', modelo: 'llama3.1', baseUrl: 'http://localhost:11434/v1', gratis: true, clave: false, nota: 'Corre en tu equipo; no requiere clave ni envía datos fuera.' },
  { id: 'openai', nombre: 'OpenAI', tipo: 'openai', modelo: 'gpt-4o-mini', baseUrl: 'https://api.openai.com/v1', gratis: false, clave: true, nota: 'De pago por uso.' },
  { id: 'anthropic', nombre: 'Anthropic (Claude)', tipo: 'anthropic', modelo: 'claude-haiku-5-5', baseUrl: '', gratis: false, clave: true, nota: 'De pago por uso.' },
  { id: 'mistral', nombre: 'Mistral', tipo: 'openai', modelo: 'mistral-small-latest', baseUrl: 'https://api.mistral.ai/v1', gratis: false, clave: true, nota: 'De pago por uso (con capa de prueba).' },
  { id: 'deepseek', nombre: 'DeepSeek', tipo: 'openai', modelo: 'deepseek-chat', baseUrl: 'https://api.deepseek.com/v1', gratis: false, clave: true, nota: 'De pago por uso.' },
  { id: 'bedrock', nombre: 'Amazon Bedrock', tipo: 'bedrock', modelo: '', baseUrl: 'us-east-1', gratis: false, clave: false, nota: 'Usa las credenciales de AWS del servidor; en "URL / región" va la región.' },
  { id: 'custom', nombre: 'Otro (compatible con OpenAI)', tipo: 'openai', modelo: '', baseUrl: '', gratis: false, clave: true, nota: 'Cualquier servicio con /chat/completions: Together, Azure, LM Studio, vLLM…' },
];

export const settingsSchema = z.object({
  proveedor: z.string().refine((v) => PRESETS.some((p) => p.id === v), 'Proveedor desconocido'),
  modelo: z.string().trim().max(100).default(''),
  baseUrl: z.string().trim().max(200).default(''),
  apiKey: z.string().max(500).optional(),         // ausente = conservar la guardada
  borrarClave: z.boolean().optional(),
});
export type SettingsInput = z.infer<typeof settingsSchema>;

const key = () => createHash('sha256').update(`ia|${config.auth.secret}`).digest();
export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), ct].map((b) => b.toString('base64')).join('.');
}
export function decrypt(blob: string): string {
  try {
    const [iv, tag, ct] = blob.split('.').map((x) => Buffer.from(x, 'base64'));
    const d = createDecipheriv('aes-256-gcm', key(), iv!);
    d.setAuthTag(tag!);
    return Buffer.concat([d.update(ct!), d.final()]).toString('utf8');
  } catch { return ''; }
}

interface Row { proveedor: string; tipo: AiTipo; modelo: string; base_url: string; api_key_enc: string | null }
let cache: { at: number; row: Row | null } | null = null;

async function load(): Promise<Row | null> {
  if (cache && Date.now() - cache.at < 15_000) return cache.row;
  let row: Row | null = null;
  try { row = (await query<Row>(oltpPool, 'SELECT proveedor, tipo, modelo, base_url, api_key_enc FROM CONFIG_IA WHERE id = 1'))[0] ?? null; } catch { row = null; }
  cache = { at: Date.now(), row };
  return row;
}

const RULES_CFG: AiCfg = { tipo: 'rules', modelo: '', baseUrl: '', apiKey: '' };

/** Configuración activa: la guardada en la base; si no existe (base antigua), solo reglas. */
export async function activeCfg(): Promise<{ proveedor: string; cfg: AiCfg }> {
  const r = await load();
  if (!r) return { proveedor: 'rules', cfg: RULES_CFG };
  return { proveedor: r.proveedor, cfg: { tipo: r.tipo, modelo: r.modelo, baseUrl: r.base_url, apiKey: r.api_key_enc ? decrypt(r.api_key_enc) : '' } };
}

export async function publicSettings() {
  const r = await load();
  const k = r?.api_key_enc ? decrypt(r.api_key_enc) : '';
  return {
    presets: PRESETS,
    actual: { proveedor: r?.proveedor ?? 'rules', modelo: r?.modelo ?? '', baseUrl: r?.base_url ?? '', tieneClave: !!k, claveFin: k ? k.slice(-4) : '' },
  };
}

const bad = (m: string) => Object.assign(new Error(m), { status: 422 });

/** Une lo enviado por la pantalla con la clave guardada (la clave completa nunca se devuelve). */
export async function resolve(b: SettingsInput): Promise<{ proveedor: string; cfg: AiCfg }> {
  const preset = PRESETS.find((p) => p.id === b.proveedor)!;
  const r = await load();
  const stored = r?.proveedor === b.proveedor && r.api_key_enc && !b.borrarClave ? decrypt(r.api_key_enc) : '';
  const apiKey = b.apiKey?.trim() ? b.apiKey.trim() : stored;
  const baseUrl = b.baseUrl || preset.baseUrl;
  const modelo = b.modelo || preset.modelo;
  if (preset.tipo !== 'rules') {
    if (!modelo) throw bad('Indica el nombre del modelo');
    if (preset.tipo !== 'bedrock' && baseUrl && !/^https?:\/\/\S+$/i.test(baseUrl)) throw bad('La URL base debe empezar con http:// o https://');
    if (preset.tipo === 'openai' && !baseUrl) throw bad('Indica la URL base del servicio');
  }
  return { proveedor: b.proveedor, cfg: { tipo: preset.tipo, modelo, baseUrl, apiKey: preset.tipo === 'rules' ? '' : apiKey } };
}

export async function saveSettings(b: SettingsInput) {
  const { proveedor, cfg } = await resolve(b);
  await query(oltpPool,
    'UPDATE CONFIG_IA SET proveedor = @p, tipo = @t, modelo = @m, base_url = @u, api_key_enc = @k, actualizado = SYSDATETIME() WHERE id = 1',
    { p: proveedor, t: cfg.tipo, m: cfg.modelo, u: cfg.baseUrl, k: cfg.apiKey ? encrypt(cfg.apiKey) : null });
  cache = null;
  return publicSettings();
}

/** Entrada de ejemplo sin identificadores, para probar la conexión desde la pantalla. */
export const SAMPLE: AiInput = {
  lang: 'es', dominiosSuficientes: 1, alerta: true, seguimientoAbierto: false,
  umbrales: { horas: 5, valoracion: 3, dias: 1, balance: 0 },
  indicadores: [
    { codigo: 'KPI-01', nombre: 'Nivel de satisfacción con la vida', valor: 18, estado: 'malo', variacion: -3 },
    { codigo: 'KPI-02', nombre: 'Balance afectivo', valor: -2, estado: 'malo', variacion: -1 },
    { codigo: 'KPI-06', nombre: 'Horas semanales de interacción significativa', valor: 3, estado: 'malo', variacion: null },
    { codigo: 'KPI-07', nombre: 'Días semanales de actividad física', valor: 1, estado: 'regular', variacion: null },
  ],
};
