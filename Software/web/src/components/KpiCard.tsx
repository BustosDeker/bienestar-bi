import { animate, motion, useReducedMotion } from 'framer-motion';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useQS } from '../lib/hooks';
import type { Kpi } from '../lib/types';
import { ESTADO_CLASS, fmt, fmtSigned } from '../lib/util';
import SqlButton from './SqlButton';
import { EstadoBadge } from './ui';

export function AnimatedNumber({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();
  const prev = useRef(value);
  useEffect(() => {
    const from = prev.current;
    prev.current = value;
    const done = () => { if (ref.current) ref.current.textContent = fmt(value); };
    if (reduce || from === value) { done(); return; }
    const c = animate(from, value, { duration: 0.6, ease: 'easeOut', onUpdate: (v) => { if (ref.current) ref.current.textContent = fmt(v); } });
    return () => { c.stop(); done(); };
  }, [value, reduce]);
  return <span ref={ref} data-testid="kpi-value" className="text-kpi tnum">{fmt(value)}</span>;
}

/** Meta "bueno" del semáforo; en el KPI-08 menor es mejor. */
export const goal = (u: Kpi['umbral']) => (u.sentido === 'MENOR' ? `< ${fmt(u.umbral_bueno)}` : `≥ ${fmt(u.umbral_bueno)}`);

export default function KpiCard({ kpi, index, periodo }: { kpi: Kpi; index: number; periodo: string }) {
  const { t } = useTranslation();
  const qs = useQS();
  const reduce = useReducedMotion();
  const v = kpi.variacion;
  const VarIcon = v === null || v === 0 ? Minus : v > 0 ? ArrowUpRight : ArrowDownRight;
  const better = v === null || v === 0 ? null : (v > 0) === (kpi.umbral.sentido === 'MAYOR');
  const color = kpi.estado ? ESTADO_CLASS[kpi.estado].color : 'var(--muted)';
  const points = kpi.serie.filter((p) => p.valor !== null);
  return (
    <motion.article data-kpi={kpi.id} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.03, duration: 0.25 }}
      className="card flex flex-col gap-1.5" style={{ borderTopColor: color, borderTopWidth: 2 }} aria-labelledby={`k-${kpi.id}`}>
      <header className="flex items-start justify-between gap-2">
        <h3 id={`k-${kpi.id}`} className="text-label font-medium text-muted">{kpi.id} · {t(`kpi.name.${kpi.id}`)}</h3>
        <EstadoBadge estado={kpi.estado} className="shrink-0" />
      </header>
      {kpi.suppressed ? <p className="py-6 text-muted">{t('privacy.suppressed')}</p> : kpi.valor === null ? <p className="py-6 text-muted">{t('common.noData')}</p> : (
        <>
          <div className="flex items-baseline gap-2"><AnimatedNumber value={kpi.valor} /><span className="text-label text-muted">{t(`kpi.unit.${kpi.id}`)}</span></div>
          <p className="text-label text-muted">{kpi.medicion ? `${t('common.wave')} ${kpi.medicion}` : `${t('common.term')} ${periodo}`} · {t('kpi.goal')} {goal(kpi.umbral)}</p>
          <p className="flex items-start gap-1 text-label text-muted tnum">
            <VarIcon size={14} aria-hidden className={`mt-px shrink-0 ${better === null ? '' : better ? 'text-good-t' : 'text-bad-t'}`} />
            {v === null ? t('kpi.noPrev') : <span>{fmtSigned(v)} {t('kpi.vsWaves', { last: kpi.variacionDe![0], prev: kpi.variacionDe![1] })}{better === null ? '' : ` · ${better ? t('kpi.better') : t('kpi.worse')}`}</span>}
          </p>
          {points.length > 1 && <Sparkline values={points.map((p) => p.valor!)} color={color} label={t('kpi.sparkLabel', { id: kpi.id })} />}
          {kpi.id === 'KPI-10' && <p className="text-label text-muted">{t('kpi.note10')}</p>}
        </>
      )}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-2 border-t border-line pt-1">
        <span className="min-w-0 text-[11px] leading-4 text-muted [overflow-wrap:anywhere]"><span className="inline-block">Σ{kpi.num}</span> <span className="inline-block">÷ Σ{kpi.den}</span></span>
        <SqlButton compact title={kpi.id} path={`/api/kpis/${kpi.id}/sql?${qs}`} />
      </div>
    </motion.article>
  );
}

/** Minigráfico en SVG: ligero (sin librería) y con los colores del tema. */
function Sparkline({ values, color, label }: { values: number[]; color: string; label: string }) {
  const min = Math.min(...values), span = Math.max(...values) - min || 1;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * 196 + 2).toFixed(1)},${(36 - ((v - min) / span) * 32).toFixed(1)}`).join(' ');
  return (
    <svg viewBox="0 0 200 40" preserveAspectRatio="none" className="h-10 w-full" role="img" aria-label={`${label}: ${fmt(values[0])} → ${fmt(values.at(-1))}`}>
      <polygon points={`2,40 ${pts} 198,40`} fill={color} opacity="0.08" />
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
