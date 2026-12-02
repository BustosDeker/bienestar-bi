/** Proveedor por reglas (por defecto: costo cero, sin internet). Las condiciones son las de la Tabla 25 del informe. */
import type { AiInput, Categoria, Lang, Recomendacion, RecommendationProvider } from './types.js';

type Text = Record<Lang, string>;
const T: Record<Categoria, { accion: Text; mantener: Text }> = {
  INTERACCION: {
    accion: { es: 'Contacta esta semana a una persona cercana o participa en una actividad grupal.', en: 'Reach out to someone close or join a group activity this week.' },
    mantener: { es: 'Mantén los espacios de conversación que valoras y protégelos en las semanas de más carga académica.', en: 'Keep the conversations you value and protect them during busy weeks.' },
  },
  ACTIVIDAD: {
    accion: { es: 'Empieza con una caminata corta, de al menos 10 minutos, o una actividad de intensidad leve.', en: 'Start with a short walk of at least 10 minutes or a light-intensity activity.' },
    mantener: { es: 'Sostén tu actividad física semanal; variar la actividad ayuda a mantener la constancia.', en: 'Keep up your weekly physical activity; variety helps consistency.' },
  },
  AUTOCUIDADO: {
    accion: { es: 'Reserva pausas breves para respirar con calma o estirarte durante el día.', en: 'Set aside short breaks to breathe calmly or stretch during the day.' },
    mantener: { es: 'Conserva tus pausas de descanso; unos minutos de respiración o estiramiento ayudan a sostenerlas.', en: 'Keep your rest breaks; a few minutes of breathing or stretching help sustain them.' },
  },
  APOYO: {
    accion: { es: 'Puedes acudir a la oficina de bienestar universitario para conversar sobre cómo te sientes. No es un diagnóstico, es una forma de recibir acompañamiento.', en: 'You can visit the university wellbeing office to talk about how you feel. This is not a diagnosis, just a way to get support.' },
    mantener: { es: 'Recuerda que la oficina de bienestar universitario está disponible cuando la necesites.', en: 'Remember the university wellbeing office is available whenever you need it.' },
  },
};

const val = (i: AiInput, codigo: string) => i.indicadores.find((x) => x.codigo === codigo)?.valor ?? null;

/** Recomendaciones cuyas condiciones se cumplen (las que el sistema genera solo). */
export function triggered(i: AiInput): Recomendacion[] {
  const out: Recomendacion[] = [];
  const add = (categoria: Categoria, indicador: string) => out.push({ categoria, indicador, texto: T[categoria].accion[i.lang] });
  const horas = val(i, 'KPI-06'), valoracion = val(i, 'VALORACION'), dias = val(i, 'KPI-07'), balance = val(i, 'KPI-02');
  if (i.seguimientoAbierto) add('APOYO', 'KPI-08');
  if (horas !== null && horas < i.umbrales.horas) add('INTERACCION', 'KPI-06');
  else if (valoracion !== null && valoracion < i.umbrales.valoracion) add('INTERACCION', 'VALORACION');
  if (dias !== null && dias < i.umbrales.dias) add('ACTIVIDAD', 'KPI-07');
  if (balance !== null && balance < i.umbrales.balance) add('AUTOCUIDADO', 'KPI-02');
  return out;
}

export const rulesProvider: RecommendationProvider = {
  name: 'rules',
  async recommend(i: AiInput): Promise<Recomendacion[]> {
    const out = triggered(i);
    if (i.alerta && !out.some((r) => r.categoria === 'APOYO')) out.unshift({ categoria: 'APOYO', indicador: 'KPI-08', texto: T.APOYO.accion[i.lang] });
    // completa hasta 3 con sugerencias de mantenimiento ligadas a un indicador
    for (const [categoria, indicador] of [['INTERACCION', 'KPI-06'], ['ACTIVIDAD', 'KPI-07'], ['AUTOCUIDADO', 'KPI-02']] as const) {
      if (out.length >= 3) break;
      if (!out.some((r) => r.categoria === categoria)) out.push({ categoria, indicador, texto: T[categoria].mantener[i.lang] });
    }
    return out.slice(0, 5);
  },
};

export const apoyoText = (lang: Lang) => T.APOYO.accion[lang];
