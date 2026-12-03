export type Categoria = 'INTERACCION' | 'ACTIVIDAD' | 'AUTOCUIDADO' | 'APOYO';
export type Lang = 'es' | 'en';

export interface Indicador {
  codigo: string;
  nombre: string;
  valor: number | null;
  estado: 'bueno' | 'regular' | 'malo' | null;
  variacion: number | null;
}

/** Lo ÚNICO que recibe un proveedor de recomendaciones: estado de indicadores. Nunca códigos, nombres ni correos. */
export interface AiInput {
  lang: Lang;
  indicadores: Indicador[];
  dominiosSuficientes: number | null;
  alerta: boolean;
  seguimientoAbierto: boolean;
  /** Condiciones de la Tabla 25 del informe (umbrales de CONFIG_KPI y REGLA_BIENESTAR). */
  umbrales: { horas: number; valoracion: number; dias: number; balance: number };
}

export interface Recomendacion { categoria: Categoria; indicador: string; texto: string }

/** Protocolo de comunicación: openai cubre OpenAI, Groq, OpenRouter, Mistral, DeepSeek, Ollama y cualquier API compatible. */
export type AiTipo = 'rules' | 'gemini' | 'anthropic' | 'openai' | 'bedrock';
export interface AiCfg { tipo: AiTipo; modelo: string; baseUrl: string; apiKey: string }

export interface RecommendationProvider {
  name: AiTipo;
  recommend(input: AiInput, cfg: AiCfg): Promise<Recomendacion[]>;
  /** Completa un texto (sistema + usuario → respuesta); lo usan también las interpretaciones. Las reglas no lo tienen. */
  complete?(system: string, user: string, cfg: AiCfg): Promise<string>;
}
