import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { ArrowUpFromLine, GripVertical, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Chart, { axisStyle } from '../components/Chart';
import SqlButton from '../components/SqlButton';
import { EmptyState, ErrorState, Loading, PageHeader, Warning, useTitle } from '../components/ui';
import { api } from '../lib/api';
import { useGet, useMeta } from '../lib/hooks';
import { useUI } from '../lib/store';
import type { Meta } from '../lib/types';
import { fmt, SERIES } from '../lib/util';

interface View { measure: string; denominator: string | null; rows: string[]; cols: string[]; slicers: { dim: string; values: string[] }[] }
interface Result { dims: string[]; rows: { keys: (string | number | null)[]; valor: number | null; sup?: boolean; n: number }[]; warnings: string[]; sql: string }
type ChartKind = 'bar' | 'line' | 'heatmap' | 'table';

/** Denominador que corresponde a la fórmula del KPI o al conteo propio del hecho. */
const DEFAULT_DEN: Record<string, string> = {
  PuntajeSWLS: 'NroEncuestas', AfectoPositivo: 'NroEncuestas', AfectoNegativo: 'NroEncuestas', BalanceAfectivo: 'NroEncuestas', PuntajeFlorecimiento: 'NroEncuestas',
  BienestarSuficiente: 'NroEncuestas', AlertaBienestar: 'NroEncuestas', VariacionPuntajeSWLS: 'NroEncuestas',
  CambioSWLS: 'NroConVariacion', DominioSuficiente: 'NroEvaluaciones', HorasSignificativas: 'NroRegistrosSemana', ValoracionInteraccion: 'NroInteracciones', MinutosActividad: 'NroRegistrosSemana',
  HorasSemana: 'NroRegistrosSemana', DiasActividadFisica: 'NroRegistrosSemana', NroSeguimientosCerrados: 'NroSeguimientos', NroRecomendacionesAplicadas: 'NroRecomendaciones',
};

function useExplore(view: View, enabled = true) {
  const filters = useUI((s) => s.filters);
  const body = { ...view, filters };
  return useQuery({ queryKey: ['explore', body], queryFn: () => api<Result>('/api/explore', { method: 'POST', body }), enabled, placeholderData: (p) => p, retry: false });
}

/** Opción de gráfico: la primera dimensión es el eje y la de columnas, las series. */
function chartOption(r: Result, cols: string[], kind: ChartKind, label: (d: string, v: unknown) => string) {
  const colIdx = cols.length ? r.dims.length - 1 : -1;
  const x = (row: Result['rows'][number]) => row.keys.filter((_, i) => i !== colIdx).map((k, i) => label(r.dims[i]!, k)).join(' · ') || 'Total';
  const xs = [...new Set(r.rows.map(x))];
  const ss = colIdx >= 0 ? [...new Set(r.rows.map((row) => label(r.dims[colIdx]!, row.keys[colIdx])))] : ['Valor'];
  const at = (xv: string, sv: string) => r.rows.find((row) => x(row) === xv && (colIdx < 0 || label(r.dims[colIdx]!, row.keys[colIdx]) === sv))?.valor ?? null;
  const ax = axisStyle();
  const table = { columns: [r.dims.filter((_, i) => i !== colIdx).join(' · ') || 'Total', ...ss], rows: xs.map((xv) => [xv, ...ss.map((sv) => { const v = at(xv, sv); return v === null ? null : fmt(v); })]) };
  if (kind === 'heatmap') {
    const data = xs.flatMap((xv, i) => ss.map((sv, j) => [j, i, at(xv, sv)])).filter((d) => d[2] !== null);
    const nums = data.map((d) => d[2] as number);
    return {
      table, height: Math.max(260, xs.length * 28 + 90),
      option: { tooltip: { confine: true }, grid: { left: 8, right: 8, top: 8, bottom: 56, containLabel: true },
        xAxis: { type: 'category', data: ss, ...ax }, yAxis: { type: 'category', data: xs, inverse: true, ...ax },
        visualMap: { min: Math.min(...nums, 0), max: Math.max(...nums, 1), orient: 'horizontal', left: 'center', bottom: 0, inRange: { color: ['#ccfbf1', '#0F9D8A', '#115e59'] }, textStyle: { color: ax.axisLabel.color } },
        series: [{ type: 'heatmap', data, label: { show: data.length <= 80, formatter: (p: { value: number[] }) => fmt(p.value[2]) } }] },
    };
  }
  const long = xs.length > 8 || xs.some((v) => v.length > 18);
  return {
    table, height: kind === 'bar' && long ? Math.max(280, xs.length * (ss.length * 12 + 14)) : 320,
    option: {
      color: SERIES, tooltip: { trigger: 'axis', confine: true, valueFormatter: (v: number | null) => fmt(v) },
      legend: ss.length > 1 ? { bottom: 0, type: 'scroll', textStyle: { color: ax.axisLabel.color }, pageTextStyle: { color: ax.axisLabel.color } } : undefined,
      grid: { left: 8, right: 24, top: 16, bottom: ss.length > 1 ? 40 : 8, containLabel: true },
      ...(kind === 'bar' && long
        ? { yAxis: { type: 'category', data: xs, inverse: true, ...ax, axisLabel: { ...ax.axisLabel, width: 150, overflow: 'truncate' } }, xAxis: { type: 'value', ...ax } }
        : { xAxis: { type: 'category', data: xs, ...ax }, yAxis: { type: 'value', scale: kind === 'line', ...ax } }),
      series: ss.map((sv) => ({ name: sv, type: kind === 'line' ? 'line' : 'bar', data: xs.map((xv) => at(xv, sv)) })),
    },
  };
}

function Zone({ id, title, items, onDrop, onRemove, name }: { id: 'rows' | 'cols'; title: string; items: string[]; onDrop: (d: string, z: 'rows' | 'cols') => void; onRemove: (d: string) => void; name: (d: string) => string }) {
  const { t } = useTranslation();
  const [over, setOver] = useState(false);
  return (
    <div data-testid={`zone-${id}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const d = e.dataTransfer.getData('text/dim'); if (d) onDrop(d, id); }}
      className={clsx('min-h-[64px] rounded-card border border-dashed p-2', over ? 'border-accent-strong bg-accent/10' : 'border-line')}>
      <p className="label mb-1">{title}</p>
      <div className="flex flex-wrap gap-1">
        {items.length === 0 && <span className="text-label text-muted">{t('explorer.dropHere')}</span>}
        {items.map((d) => <button key={d} className="btn" onClick={() => onRemove(d)} aria-label={`${t('common.remove')} ${name(d)}`}>{name(d)} <X size={14} aria-hidden /></button>)}
      </div>
    </div>
  );
}

function Slicer({ onAdd, meta, allowed }: { onAdd: (dim: string, value: string) => void; meta: Meta; allowed: (d: string) => boolean }) {
  const { t } = useTranslation();
  const [dim, setDim] = useState('');
  const values = useGet<string[]>('values', `/api/explore/values?dim=${dim}`, Boolean(dim));
  return (
    <div className="flex flex-wrap gap-2">
      <select className="input !w-auto" aria-label={t('explorer.slicerDim')} value={dim} onChange={(e) => setDim(e.target.value)}>
        <option value="">{t('explorer.slicerDim')}</option>
        {meta.dimensiones.filter((d) => allowed(d.id)).map((d) => <option key={d.id} value={d.id}>{t(`dim.${d.id}`)}</option>)}
      </select>
      <select className="input !w-auto max-w-full" aria-label={t('explorer.slicerValue')} value="" disabled={!dim || !values.data} onChange={(e) => { if (e.target.value) onAdd(dim, e.target.value); }}>
        <option value="">{t('explorer.slicerValue')}</option>
        {values.data?.map((v) => <option key={v} value={v}>{v}</option>)}
      </select>
    </div>
  );
}

export default function Explorer() {
  const { t } = useTranslation();
  useTitle(t('nav.explorer'));
  const { data: meta, isLoading, error } = useMeta();
  const [view, setView] = useState<View>({ measure: 'PuntajeSWLS', denominator: 'NroEncuestas', rows: ['Facultad'], cols: ['OlaMedicion'], slicers: [] });
  const [history, setHistory] = useState<View[]>([]);
  const [kind, setKind] = useState<ChartKind>('bar');
  const [click, setClick] = useState<'drill' | 'cross'>('drill');
  const [cross, setCross] = useState<{ dim: string; value: string } | null>(null);
  const [linkDim, setLinkDim] = useState('RangoEdad');

  const factOf = (m: string | null) => meta?.medidas.find((x) => x.id === m)?.fact ?? '';
  const fact = factOf(view.measure);
  const valid = (d: string, f = fact) => meta?.dimensiones.find((x) => x.id === d)?.facts.includes(f) ?? false;
  const usable = [...view.rows, ...view.cols].every((d) => valid(d)) && view.slicers.every((s) => valid(s.dim));
  const q = useExplore(view, Boolean(meta) && usable);
  const linkValid = valid(linkDim) && linkDim !== cross?.dim;
  const linked = useExplore({ ...view, rows: [linkDim], cols: [], slicers: cross ? [...view.slicers.filter((s) => s.dim !== cross.dim), { dim: cross.dim, values: [cross.value] }] : view.slicers }, Boolean(cross) && linkValid);

  if (isLoading) return <Loading rows={5} />;
  if (error || !meta) return <ErrorState error={error} />;
  const name = (d: string) => t(`dim.${d}`);
  const valueLabel = (d: string, v: unknown) => (d === 'OlaMedicion' ? `${t('common.wave')} ${v ?? '—'}` : d === 'DominiosSuficientes' ? `${v} ${t('explorer.domains')}` : d === 'CicloEstudios' ? `${t('explorer.cycle')} ${v}` : String(v ?? '—'));
  const change = (next: View) => { setView(next); setCross(null); };
  const place = (d: string, z: 'rows' | 'cols') => {
    if (!valid(d)) return;
    const rows = view.rows.filter((x) => x !== d), cols = view.cols.filter((x) => x !== d);
    change({ ...view, rows: z === 'rows' ? [...rows, d].slice(-3) : rows, cols: z === 'cols' ? [d] : cols });
  };
  const setMeasure = (measure: string) => {
    const f = factOf(measure);
    const keep = (d: string) => valid(d, f);
    setHistory([]);
    change({ measure, denominator: DEFAULT_DEN[measure] ?? null, rows: view.rows.filter(keep), cols: view.cols.filter(keep), slicers: view.slicers.filter((s) => keep(s.dim)) });
  };
  /** Siguiente nivel de la jerarquía de una dimensión, válido para la medida. */
  const nextLevel = (d: string) => {
    for (const h of meta.jerarquias) {
      const i = h.levels.indexOf(d);
      if (i >= 0 && h.levels[i + 1] && valid(h.levels[i + 1]!) && !view.rows.includes(h.levels[i + 1]!) && !view.cols.includes(h.levels[i + 1]!)) return h.levels[i + 1]!;
    }
    return null;
  };
  const select = (keys: (string | number | null)[]) => {
    const i = view.rows.length - 1;
    const dim = view.rows[i];
    if (!dim) return;
    const value = String(keys[i]);
    if (click === 'cross') { setCross({ dim, value }); return; }
    const next = nextLevel(dim);
    if (!next) return;
    // fija los niveles anteriores como segmentadores y baja un nivel
    setHistory([...history, view]);
    change({ ...view, rows: [...view.rows.slice(0, i), next], slicers: [...view.slicers.filter((s) => s.dim !== dim), { dim, values: [value] }] });
  };
  const up = () => { const prev = history.at(-1); if (prev) { setHistory(history.slice(0, -1)); change(prev); } };

  const data = usable ? q.data : undefined;
  const shown = data ? chartOption(data, view.cols, kind === 'table' ? 'bar' : kind, valueLabel) : null;
  const onClick = (p: { name?: string; value?: number[]; dataIndex: number; componentType?: string }) => {
    if (!data || !shown) return;
    const colIdx = view.cols.length ? data.dims.length - 1 : -1;
    const xName = kind === 'heatmap' ? String(shown.table.rows[p.value![1]!]![0]) : p.name;
    const row = data.rows.find((r) => (r.keys.filter((_, i) => i !== colIdx).map((k, i) => valueLabel(data.dims[i]!, k)).join(' · ') || 'Total') === xName);
    if (row) select(row.keys);
  };
  const measureName = `Σ${view.measure}${view.denominator ? ` ÷ Σ${view.denominator}` : ''}`;
  const facts = [...new Set(meta.medidas.map((m) => m.fact))];
  return (
    <div className="space-y-4">
      <PageHeader title={t('explorer.title')} subtitle={t('explorer.subtitle')} />
      <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="card space-y-3 self-start">
          <label className="block"><span className="label mb-1 block">{t('explorer.measure')}</span>
            <select className="input" value={view.measure} onChange={(e) => setMeasure(e.target.value)} data-testid="measure">
              {facts.map((f) => <optgroup key={f} label={t(`fact.${f}`)}>{meta.medidas.filter((m) => m.fact === f).map((m) => <option key={m.id} value={m.id}>{m.id}</option>)}</optgroup>)}
            </select>
          </label>
          <label className="block"><span className="label mb-1 block">{t('explorer.denominator')}</span>
            <select className="input" value={view.denominator ?? ''} onChange={(e) => change({ ...view, denominator: e.target.value || null })}>
              <option value="">{t('explorer.sum')}</option>
              {meta.conteos.map((c) => <option key={c} value={c}>÷ {c}</option>)}
            </select>
          </label>
          <div>
            <p className="label mb-1">{t('explorer.dimensions')}</p>
            <div className="space-y-2">
              {[...new Set(meta.dimensiones.map((d) => d.dimension))].map((group) => (
                <div key={group}>
                  <p className="text-label font-medium">{group}</p>
                  <ul className="mt-1 space-y-1">
                    {meta.dimensiones.filter((d) => d.dimension === group).map((d) => {
                      const ok = d.facts.includes(fact);
                      return (
                        <li key={d.id} draggable={ok} onDragStart={(e) => e.dataTransfer.setData('text/dim', d.id)}
                          className={clsx('flex items-center gap-1 rounded-ctl border border-line pl-1', ok ? 'cursor-grab' : 'opacity-60')} title={ok ? undefined : t('explorer.invalid', { measure: view.measure })}>
                          <GripVertical size={14} className="shrink-0 text-muted" aria-hidden />
                          <span className="flex-1 truncate text-label">{name(d.id)}{!ok && <span className="sr-only"> {t('explorer.invalid', { measure: view.measure })}</span>}</span>
                          <button className="btn btn-ghost !px-2 text-label" disabled={!ok} onClick={() => place(d.id, 'rows')} aria-label={`${name(d.id)} → ${t('explorer.rows')}`}><Plus size={12} aria-hidden />{t('explorer.rowShort')}</button>
                          <button className="btn btn-ghost !px-2 text-label" disabled={!ok} onClick={() => place(d.id, 'cols')} aria-label={`${name(d.id)} → ${t('explorer.cols')}`}><Plus size={12} aria-hidden />{t('explorer.colShort')}</button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </aside>

        <div className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <Zone id="rows" title={t('explorer.rows')} items={view.rows} onDrop={place} name={name} onRemove={(d) => change({ ...view, rows: view.rows.filter((x) => x !== d) })} />
            <Zone id="cols" title={t('explorer.cols')} items={view.cols} onDrop={place} name={name} onRemove={(d) => change({ ...view, cols: view.cols.filter((x) => x !== d) })} />
          </div>
          <div className="card space-y-2">
            <p className="label">{t('explorer.slicers')}</p>
            <Slicer meta={meta} allowed={(d) => valid(d)} onAdd={(dim, value) => change({ ...view, slicers: [...view.slicers.filter((s) => s.dim !== dim), { dim, values: [...(view.slicers.find((s) => s.dim === dim)?.values.filter((v) => v !== value) ?? []), value] }] })} />
            {view.slicers.length > 0 && <div className="flex flex-wrap gap-1">{view.slicers.map((s) => <button key={s.dim} className="btn" onClick={() => change({ ...view, slicers: view.slicers.filter((x) => x.dim !== s.dim) })} aria-label={`${t('common.remove')} ${name(s.dim)}`}>{name(s.dim)}: {s.values.join(', ')} <X size={14} aria-hidden /></button>)}</div>}
          </div>
          <section className="card space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-section break-all">{measureName}</h2>
              <div className="flex flex-wrap gap-2">
                <div role="radiogroup" aria-label={t('explorer.chart')} className="flex gap-1">
                  {(['bar', 'line', 'heatmap', 'table'] as ChartKind[]).map((c) => <button key={c} role="radio" aria-checked={kind === c} className={clsx('btn', kind === c && 'btn-primary')} onClick={() => setKind(c)}>{t(`explorer.kind.${c}`)}</button>)}
                </div>
                {data && <SqlButton title={view.measure} sql={[data.sql]} />}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-label">
              <span className="text-muted">{t('explorer.onClick')}</span>
              {(['drill', 'cross'] as const).map((m) => <button key={m} className={clsx('btn', click === m && 'btn-primary')} aria-pressed={click === m} onClick={() => { setClick(m); setCross(null); }}>{t(`explorer.click.${m}`)}</button>)}
              <button className="btn" onClick={up} disabled={!history.length}><ArrowUpFromLine size={14} aria-hidden /> {t('explorer.drillUp')}</button>
            </div>
            {data?.warnings.map((w) => <Warning key={w}>{w}</Warning>)}
            {!usable && <Warning>{t('explorer.invalid', { measure: view.measure })}</Warning>}
            {usable && q.isLoading && <Loading rows={5} />}
            {q.error ? <ErrorState error={q.error} /> : null}
            {data && !data.rows.length && <EmptyState title={t('common.noData')} />}
            {data && shown && data.rows.length > 0 && (
              <>
                {kind !== 'table' && <Chart option={shown.option} height={shown.height} label={measureName} table={shown.table} onClick={onClick} />}
                <div className={clsx('max-h-96 overflow-auto rounded-card border border-line', kind !== 'table' && 'hidden')}>
                  <table className="w-full tnum">
                    <caption className="sr-only">{measureName}</caption>
                    <thead className="sticky top-0 bg-bg"><tr>{view.rows.concat(view.cols).map((d) => <th key={d} scope="col" className="px-3 py-2 text-left text-label text-muted">{name(d)}</th>)}<th scope="col" className="px-3 py-2 text-right text-label text-muted">{t('explorer.value')}</th></tr></thead>
                    <tbody>{data.rows.map((r, i) => (
                      <tr key={i} className="border-t border-line">
                        {r.keys.map((k, j) => <td key={j} className="px-3 py-1">{j === view.rows.length - 1 ? <button className="btn btn-ghost !px-1 text-left" onClick={() => select(r.keys)}>{valueLabel(data.dims[j]!, k)}</button> : valueLabel(data.dims[j]!, k)}</td>)}
                        <td className="px-3 py-1 text-right">{r.sup ? <span title={t('privacy.suppressed')}>k</span> : fmt(r.valor)}</td>
                      </tr>))}</tbody>
                  </table>
                </div>
                {data.rows.some((r) => r.sup) && <p className="text-label text-muted">{t('reports.kNote')}</p>}
              </>
            )}
          </section>
          {cross && (
            <section className="card space-y-2" aria-live="polite">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-section">{t('explorer.linked')}: {name(cross.dim)} = {valueLabel(cross.dim, cross.value)}</h2>
                <div className="flex gap-2">
                  <select className="input !w-auto" aria-label={t('explorer.linkedBy')} value={linkDim} onChange={(e) => setLinkDim(e.target.value)}>
                    {meta.dimensiones.filter((d) => d.facts.includes(fact)).map((d) => <option key={d.id} value={d.id}>{name(d.id)}</option>)}
                  </select>
                  <button className="btn" onClick={() => setCross(null)} aria-label={t('common.close')}><X size={14} aria-hidden /></button>
                </div>
              </div>
              {linked.data && linkValid ? (() => { const s = chartOption(linked.data, [], 'bar', valueLabel); return <Chart option={s.option} height={s.height} label={t('explorer.linked')} table={s.table} />; })() : <p className="text-muted">{t('explorer.pickOther')}</p>}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
