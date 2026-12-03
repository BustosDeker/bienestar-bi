/** Interpretación del diagnóstico con IA: explica en palabras lo que ya calcularon el SQL y las reglas. No calcula, no diagnostica clínicamente ni afirma causalidad. */
import { z } from 'zod';
import { PROVIDERS } from './index.js';
import { activeCfg } from './settings.js';
import type { AiCfg, AiInput, Lang } from './types.js';

export type Nivel = 'BAJO' | 'MEDIO' | 'ALTO';
export interface StudentInterp { resumen: string; hallazgos: string[]; nivel: Nivel; razones: string[] }
export interface AdminInterp { resumen: string; hallazgos: string[]; atencion: string[] }
export type InterpOut<T> = T & { provider: string; origen: 'REGLA' | 'IA'; fallback: boolean; aviso: string };
export type AggregateKind = 'kpis' | 'reporte';

const AVISO: Record<Lang, Record<'student' | 'admin', string>> = {
  es: {
    student: 'Es una orientación descriptiva a partir de tus indicadores. No es un diagnóstico clínico ni una predicción.',
    admin: 'Lectura descriptiva de datos agregados (k-anonimato). Las relaciones son asociaciones, no causas.',
  },
  en: {
    student: 'A descriptive guide based on your indicators. It is not a clinical diagnosis or a prediction.',
    admin: 'A descriptive reading of aggregated data (k-anonymity). Relationships are associations, not causes.',
  },
};

const text = (max: number) => z.string().min(3).max(max);
const studentSchema = z.object({ resumen: text(700), hallazgos: z.array(text(350)).min(1).max(5), nivel: z.enum(['BAJO', 'MEDIO', 'ALTO']), razones: z.array(text(250)).max(4) });
const adminSchema = z.object({ resumen: text(700), hallazgos: z.array(text(400)).min(1).max(6), atencion: z.array(text(300)).max(4) });

export const STUDENT_SYSTEM = `Eres un asistente de bienestar estudiantil. Recibes los indicadores de UN estudiante (valor, semáforo bueno/regular/malo y variación respecto a la medición anterior), sin datos que lo identifiquen. Interpreta en lenguaje sencillo y empático qué dicen en conjunto: qué va bien, qué requiere atención y cómo se acompañan los hábitos (KPI-06 horas de interacción significativa, KPI-07 días de actividad física) con el bienestar (KPI-01 satisfacción con la vida, KPI-02 balance afectivo, KPI-03 florecimiento). Es una orientación descriptiva, NO un diagnóstico clínico: no uses términos clínicos, no predigas, no afirmes causalidad y usa solo las cifras recibidas. "nivel" es el nivel orientativo de atención (BAJO, MEDIO o ALTO) y "razones" explica por qué. Si "alerta" es verdadero el nivel es ALTO y sugieres acudir a bienestar universitario. Escribe en el idioma indicado en "idioma". Responde SOLO con JSON: {"resumen":"...","hallazgos":["..."],"nivel":"BAJO|MEDIO|ALTO","razones":["..."]}.`;

export const ADMIN_SYSTEM = `Eres un analista de bienestar universitario. Recibes datos AGREGADOS de bienestar subjetivo (indicadores o tablas de un reporte, con anonimato k=5: los valores null estaban suprimidos), ya calculados con SQL. Redacta una interpretación para el equipo de Bienestar: "resumen" (2 o 3 frases), "hallazgos" (de 2 a 5, cada uno apoyado en cifras recibidas) y "atencion" (de 0 a 3 puntos que merecen revisión). No inventes cifras ni causas; las relaciones son asociaciones descriptivas, nunca causalidad; no identifiques personas ni predigas. Escribe en el idioma indicado en "idioma". Responde SOLO con JSON: {"resumen":"...","hallazgos":["..."],"atencion":["..."]}.`;

/** Carga enviada al modelo para un estudiante: solo estado de indicadores, campo por campo. */
export const studentPayload = (i: AiInput) => ({
  idioma: i.lang,
  indicadores: i.indicadores.map((x) => ({ codigo: x.codigo, nombre: x.nombre, valor: x.valor, semaforo: x.estado, variacion: x.variacion })),
  dominiosSuficientes: i.dominiosSuficientes,
  alerta: i.alerta,
  seguimientoAbierto: i.seguimientoAbierto,
});

async function askJson<T>(cfg: AiCfg, system: string, user: unknown, schema: z.ZodType<T>): Promise<T> {
  if (cfg.tipo === 'rules') throw new Error('sin proveedor');
  const raw = await PROVIDERS[cfg.tipo].complete!(system, JSON.stringify(user), cfg);
  const m = raw.match(/\{[\s\S]*\}/);
  return schema.parse(JSON.parse(m ? m[0] : raw));
}

/* ------------------------------------------------------------------ respaldo por reglas (sin IA) */
const ESTADO: Record<Lang, Record<string, string>> = {
  es: { bueno: 'en verde', regular: 'en amarillo', malo: 'en rojo' },
  en: { bueno: 'green', regular: 'yellow', malo: 'red' },
};
const sign = (v: number) => (v > 0 ? `+${v}` : String(v));
const L = (lang: Lang, es: string, en: string) => (lang === 'en' ? en : es);

export function studentRules(i: AiInput): StudentInterp {
  const lang = i.lang;
  const withValue = i.indicadores.filter((x) => x.valor !== null && x.estado !== null);
  if (!withValue.length) {
    return { resumen: L(lang, 'Todavía no hay suficientes datos para interpretar tus indicadores.', 'There is not enough data yet to interpret your indicators.'), hallazgos: [L(lang, 'Completa la encuesta y cierra tus semanas de hábitos para ver tu lectura.', 'Complete the survey and close your habit weeks to see your reading.')], nivel: 'BAJO', razones: [] };
  }
  const n = (e: string) => withValue.filter((x) => x.estado === e).length;
  const verde = n('bueno'), amarillo = n('regular'), rojo = n('malo');
  const hallazgos = withValue.map((x) => {
    const v = x.variacion !== null && x.variacion !== 0 ? L(lang, ` (${sign(x.variacion)} frente a la medición anterior)`, ` (${sign(x.variacion)} vs the previous measurement)`) : '';
    return `${x.nombre}: ${x.valor} — ${ESTADO[lang][x.estado!]}${v}.`;
  });
  const get = (c: string) => withValue.find((x) => x.codigo === c)?.estado;
  const bienestarBajo = ['KPI-01', 'KPI-02', 'KPI-03'].some((c) => get(c) === 'malo' || get(c) === 'regular');
  if (bienestarBajo && (get('KPI-06') === 'malo' || get('KPI-06') === 'regular')) {
    hallazgos.push(L(lang, 'Tus horas de interacción significativa están por debajo de lo ideal y tu bienestar también tiene margen de mejora: suelen ir juntos, aunque es una asociación y no una causa.', 'Your hours of meaningful interaction are below ideal and your wellbeing also has room to improve: they often go together, though this is an association, not a cause.'));
  }
  if (bienestarBajo && (get('KPI-07') === 'malo' || get('KPI-07') === 'regular')) {
    hallazgos.push(L(lang, 'Tus días de actividad física también están por debajo de lo ideal; moverte un poco más suele acompañar un mejor ánimo.', 'Your days of physical activity are also below ideal; moving a bit more often goes with a better mood.'));
  }
  const razones: string[] = [];
  if (i.alerta) razones.push(L(lang, 'Tu última encuesta cumple una condición de alerta.', 'Your latest survey meets an alert condition.'));
  if (i.seguimientoAbierto) razones.push(L(lang, 'Tienes un seguimiento abierto con bienestar universitario.', 'You have an open follow-up with the wellbeing office.'));
  if (rojo) razones.push(L(lang, `${rojo} indicador(es) en rojo.`, `${rojo} indicator(s) in red.`));
  if (amarillo) razones.push(L(lang, `${amarillo} indicador(es) en amarillo.`, `${amarillo} indicator(s) in yellow.`));
  const nivel: Nivel = i.alerta || rojo >= 2 ? 'ALTO' : rojo === 1 || amarillo >= 2 ? 'MEDIO' : 'BAJO';
  const apoyo = nivel === 'ALTO' ? L(lang, ' Te sugerimos conversar con la oficina de bienestar universitario.', ' We suggest talking to the university wellbeing office.') : '';
  return {
    resumen: L(lang, `De ${withValue.length} indicadores, ${verde} están en verde, ${amarillo} en amarillo y ${rojo} en rojo.${apoyo}`, `Of ${withValue.length} indicators, ${verde} are green, ${amarillo} yellow and ${rojo} red.${apoyo}`),
    hallazgos: hallazgos.slice(0, 5), nivel, razones: razones.slice(0, 4),
  };
}

interface KpiLite { codigo: string; nombre: string; valor: number | null; semaforo: string | null; variacion: number | null }
const worse = (e: string | null) => (e === 'malo' ? 0 : e === 'regular' ? 1 : e === 'bueno' ? 2 : 3);

export function adminRules(kind: AggregateKind, data: any, lang: Lang): AdminInterp {
  if (kind === 'kpis') {
    const ks: KpiLite[] = data.kpis;
    const vis = ks.filter((k) => k.valor !== null && k.semaforo);
    if (!vis.length) return { resumen: L(lang, 'No hay datos visibles para este filtro (anonimato k).', 'No visible data for this filter (k-anonymity).'), hallazgos: [L(lang, 'Amplía el filtro para ver los indicadores.', 'Widen the filter to see the indicators.')], atencion: [] };
    const c = (e: string) => vis.filter((k) => k.semaforo === e).length;
    const sorted = [...vis].sort((a, b) => worse(a.semaforo) - worse(b.semaforo));
    const mover = vis.filter((k) => k.variacion !== null && k.variacion !== 0).sort((a, b) => Math.abs(b.variacion!) - Math.abs(a.variacion!))[0];
    const hallazgos = [
      L(lang, `Mejor posicionado: ${sorted.at(-1)!.nombre} (${sorted.at(-1)!.valor}).`, `Best placed: ${sorted.at(-1)!.nombre} (${sorted.at(-1)!.valor}).`),
      L(lang, `Más débil: ${sorted[0]!.nombre} (${sorted[0]!.valor}, ${ESTADO.es[sorted[0]!.semaforo!]}).`, `Weakest: ${sorted[0]!.nombre} (${sorted[0]!.valor}, ${ESTADO.en[sorted[0]!.semaforo!]}).`),
    ];
    if (mover) hallazgos.push(L(lang, `Mayor variación frente a la medición anterior: ${mover.nombre} (${sign(mover.variacion!)}).`, `Largest change vs the previous measurement: ${mover.nombre} (${sign(mover.variacion!)}).`));
    const atencion = vis.filter((k) => k.semaforo === 'malo').slice(0, 3).map((k) => L(lang, `${k.nombre} está en rojo (${k.valor}).`, `${k.nombre} is red (${k.valor}).`));
    const hidden = ks.length - vis.length;
    if (hidden) atencion.push(L(lang, `${hidden} indicador(es) no se muestran por anonimato (k).`, `${hidden} indicator(s) hidden by k-anonymity.`));
    return {
      resumen: L(lang, `En el periodo ${data.periodo}, ${c('bueno')} indicadores están en verde, ${c('regular')} en amarillo y ${c('malo')} en rojo.`, `In ${data.periodo}, ${c('bueno')} indicators are green, ${c('regular')} yellow and ${c('malo')} red.`),
      hallazgos, atencion: atencion.slice(0, 4),
    };
  }
  // Reporte 8, bloque B: cambio neto (KPI-05) de quienes aplicaron recomendaciones vs. quienes no
  const bB = (data.bloques ?? []).find((b: any) => /CAMBIO DEL SWLS|SWLS CHANGE/.test(b.titulo));
  if (bB) {
    const filas = bB.filas.filter((f: any) => f.tipo === 'data').slice(0, 3);          // Aplicó, No aplicó, Sin recomendaciones (cambio neto)
    const cols: string[] = bB.columnas;
    for (let i = cols.length - 1; i >= 0; i--) {
      const a = filas[0]?.celdas[cols[i]!]?.v, b = filas[1]?.celdas[cols[i]!]?.v;
      if (typeof a === 'number' && typeof b === 'number') {
        const d = Math.round((a - b) * 100) / 100;
        const en = /^(total|todos|all)$/i.test(cols[i]!) ? L(lang, 'En el total', 'Overall') : (lang === 'en' ? `In ${cols[i]}` : `En ${cols[i]}`);
        return {
          resumen: L(lang, `${en}, el cambio neto del SWLS es ${d >= 0 ? 'mayor' : 'menor'} entre quienes aplicaron recomendaciones (${sign(a)}) que entre quienes no (${sign(b)}).`, `${en}, the net SWLS change is ${d >= 0 ? 'higher' : 'lower'} among those who applied recommendations (${sign(a)}) than among those who did not (${sign(b)}).`),
          hallazgos: [L(lang, `Diferencia entre ambos grupos: ${sign(d)} de cambio neto.`, `Difference between the groups: ${sign(d)} net change.`)],
          atencion: [L(lang, 'Es una asociación: quienes aplican recomendaciones pueden diferir en motivación u otros factores. No prueba que la recomendación cause la mejora.', 'This is an association: students who apply recommendations may differ in motivation or other factors. It does not prove the recommendation causes the improvement.')],
        };
      }
    }
    return {
      resumen: L(lang, 'No hay datos visibles suficientes para comparar a quienes aplicaron recomendaciones con quienes no.', 'Not enough visible data to compare those who applied recommendations with those who did not.'),
      hallazgos: [L(lang, 'Los grupos pueden estar suprimidos por anonimato (k) o no tener medición previa.', 'Groups may be suppressed by k-anonymity or lack a previous wave.')], atencion: [],
    };
  }
  // reporte
  let rojo = 0, amarillo = 0, verde = 0, suprimidas = 0;
  const filasRojas: string[] = [];
  for (const b of data.bloques ?? []) {
    for (const f of b.filas) {
      let r = false;
      for (const [col, cell] of Object.entries<any>(f.celdas)) {
        if (cell.v === null) suprimidas++;
        else if (cell.e === 'malo') { rojo++; r = true; }
        else if (cell.e === 'regular') amarillo++;
        else if (cell.e === 'bueno') verde++;
        void col;
      }
      if (r && f.tipo === 'data' && filasRojas.length < 3) filasRojas.push(`${b.titulo}: ${f.fila}`);
    }
  }
  return {
    resumen: L(lang, `${data.titulo} (${data.periodo}): ${verde} celdas en verde, ${amarillo} en amarillo y ${rojo} en rojo.`, `${data.titulo} (${data.periodo}): ${verde} green cells, ${amarillo} yellow and ${rojo} red.`),
    hallazgos: [L(lang, `El reporte tiene ${(data.bloques ?? []).length} bloque(s) con semáforo según los umbrales configurados.`, `The report has ${(data.bloques ?? []).length} block(s) with traffic lights from the configured thresholds.`)],
    atencion: [
      ...filasRojas.map((x) => L(lang, `En rojo: ${x}.`, `Red: ${x}.`)),
      ...(suprimidas ? [L(lang, `${suprimidas} celda(s) suprimidas por anonimato (k).`, `${suprimidas} cell(s) suppressed by k-anonymity.`)] : []),
    ].slice(0, 4),
  };
}

/* ------------------------------------------------------------------ ejecución con proveedor y respaldo */
type Active = { proveedor: string; cfg: AiCfg };

async function run<T>(lang: Lang, who: 'student' | 'admin', ask: (cfg: AiCfg) => Promise<T>, rules: () => T, active?: Active): Promise<InterpOut<T>> {
  const { proveedor, cfg } = active ?? await activeCfg();
  const aviso = AVISO[lang][who];
  if (cfg.tipo !== 'rules') {
    try {
      return { ...(await ask(cfg)), provider: proveedor, origen: 'IA', fallback: false, aviso };
    } catch { /* si el proveedor falla o responde mal, se usan las reglas */ }
    return { ...rules(), provider: 'rules', origen: 'REGLA', fallback: true, aviso };
  }
  return { ...rules(), provider: 'rules', origen: 'REGLA', fallback: false, aviso };
}

export async function interpretStudent(input: AiInput, active?: Active): Promise<InterpOut<StudentInterp>> {
  const out = await run(input.lang, 'student', async (cfg) => {
    const r = await askJson(cfg, STUDENT_SYSTEM, studentPayload(input), studentSchema);
    return input.alerta ? { ...r, nivel: 'ALTO' as const } : r;   // con alerta el nivel orientativo siempre es alto
  }, () => studentRules(input), active);
  return out;
}

export const interpretAggregate = (kind: AggregateKind, data: any, lang: Lang, active?: Active) =>
  run(lang, 'admin', (cfg) => askJson(cfg, ADMIN_SYSTEM, { idioma: lang, tipo: kind, datos: data }, adminSchema), () => adminRules(kind, data, lang), active);
