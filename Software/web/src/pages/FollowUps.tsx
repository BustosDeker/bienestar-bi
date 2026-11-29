import { PlayCircle, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, ErrorState, Field, Loading, Modal, PageHeader, useTitle } from '../components/ui';
import { useGet, useMeta, useSend } from '../lib/hooks';
import { fmtDate } from '../lib/util';

export const ESTADOS = ['ABIERTO', 'EN_CONTACTO', 'DERIVADO', 'CERRADO'] as const;
interface Row {
  id_seguimiento: number; cod_estudiante: number; escuela: string; estado: (typeof ESTADOS)[number]; fecha_apertura: string; fecha_cierre: string | null;
  observacion: string | null; id_responsable: number | null; responsable: string | null; motivo: string; medicionOrigen: number; ultimaMedicion: number; ultimoSWLS: number; ultimosDominios: number;
}
interface Data { seguimientos: Row[]; responsables: { id_usuario: number; correo: string }[] }

function Editor({ row, responsables, hoy, onClose }: { row: Row; responsables: Data['responsables']; hoy: string; onClose: () => void }) {
  const { t } = useTranslation();
  const [estado, setEstado] = useState(row.estado);
  const [obs, setObs] = useState(row.observacion ?? '');
  const [resp, setResp] = useState(row.id_responsable ?? 0);
  const [cierre, setCierre] = useState(row.fecha_cierre ?? hoy);
  const save = useSend<object>('PATCH', `/api/seguimientos/${row.id_seguimiento}`, t('follow.saved'));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    save.mutate({ estado, observacion: obs || null, id_responsable: resp || null, ...(estado === 'CERRADO' ? { fecha_cierre: cierre } : {}) }, { onSuccess: onClose });
  };
  return (
    <Modal open onOpenChange={(o) => !o && onClose()} title={`${t('follow.edit')} · ${t('common.student')} ${row.cod_estudiante}`} description={`${t(`rule.${row.motivo}`)} · ${t('follow.opened')} ${fmtDate(row.fecha_apertura)}`}>
      <form className="space-y-3" onSubmit={submit}>
        <Field label={t('follow.state')}>
          <select className="input touch" value={estado} onChange={(e) => setEstado(e.target.value as Row['estado'])} data-testid="follow-state">
            {ESTADOS.slice(ESTADOS.indexOf(row.estado)).map((s) => <option key={s} value={s}>{t(`followState.${s}`)}</option>)}
          </select>
        </Field>
        <Field label={t('follow.owner')}>
          <select className="input touch" value={resp} onChange={(e) => setResp(Number(e.target.value))}>
            <option value={0}>{t('follow.noOwner')}</option>
            {responsables.map((r) => <option key={r.id_usuario} value={r.id_usuario}>{r.correo}</option>)}
          </select>
        </Field>
        {estado === 'CERRADO' && <Field label={t('follow.closeDate')}><input type="date" className="input touch" min={row.fecha_apertura} max={hoy} value={cierre} onChange={(e) => setCierre(e.target.value)} required /></Field>}
        <Field label={t('follow.note')} hint={t('follow.noteHint')}><textarea className="input min-h-[96px] py-2" maxLength={500} value={obs} onChange={(e) => setObs(e.target.value)} /></Field>
        <div className="flex justify-end gap-2"><button type="button" className="btn touch" onClick={onClose}>{t('common.cancel')}</button><button className="btn btn-primary touch" disabled={save.isPending}>{t('common.save')}</button></div>
      </form>
    </Modal>
  );
}

export default function FollowUps() {
  const { t } = useTranslation();
  useTitle(t('nav.followups'));
  const { data: meta } = useMeta();
  const [estado, setEstado] = useState('');
  const [escuela, setEscuela] = useState('');
  const [open, setOpen] = useState<Row | null>(null);
  const [shown, setShown] = useState(25);
  const q = useGet<Data>('seguimientos', `/api/seguimientos?${new URLSearchParams({ estado, escuela })}`);
  const gen = useSend<object, { generados: number }>('POST', '/api/seguimientos/generar', (r) => t('follow.generated', { count: r.generados }));
  const rows = q.data?.seguimientos ?? [];
  return (
    <div className="space-y-4">
      <PageHeader title={t('follow.title')} subtitle={t('follow.subtitle')}
        actions={<button className="btn btn-primary" onClick={() => gen.mutate({})} disabled={gen.isPending}><PlayCircle size={16} aria-hidden /> {t('follow.generate')}</button>} />
      <p className="flex items-start gap-2 text-label text-muted"><ShieldCheck size={16} className="shrink-0" aria-hidden /> {t('follow.privacy')}</p>
      <div className="flex flex-wrap gap-2">
        <select className="input !w-auto" aria-label={t('follow.state')} value={estado} onChange={(e) => { setEstado(e.target.value); setShown(25); }}>
          <option value="">{t('follow.allStates')}</option>{ESTADOS.map((s) => <option key={s} value={s}>{t(`followState.${s}`)}</option>)}
        </select>
        <select className="input !w-auto" aria-label={t('filters.school')} value={escuela} onChange={(e) => { setEscuela(e.target.value); setShown(25); }}>
          <option value="">{t('filters.school')}</option>{meta?.programas.map((p) => <option key={p.Escuela} value={p.Escuela}>{p.Escuela}</option>)}
        </select>
        <span className="self-center text-label text-muted" aria-live="polite">{t('follow.count', { count: rows.length })}</span>
      </div>
      {q.isLoading && <Loading rows={6} />}
      {q.error ? <ErrorState error={q.error} retry={() => q.refetch()} /> : null}
      {q.data && !rows.length && <EmptyState title={t('follow.empty')} />}
      <ul className="space-y-2">
        {rows.slice(0, shown).map((r) => (
          <li key={r.id_seguimiento} data-testid="follow-row" className="card grid items-center gap-2 md:grid-cols-[1.2fr_1.6fr_1fr_1.2fr_auto]">
            <div><p className="font-medium tnum">{t('common.student')} {r.cod_estudiante}</p><p className="text-label text-muted">{r.escuela}</p></div>
            <div><p>{t(`rule.${r.motivo}`)}</p><p className="text-label text-muted">{t('follow.fromWave', { n: r.medicionOrigen })} · {t('follow.opened')} {fmtDate(r.fecha_apertura)}</p></div>
            <div><span className="rounded-full border border-line px-2 py-0.5 text-label font-medium" data-testid="follow-badge">{t(`followState.${r.estado}`)}</span>{r.fecha_cierre && <p className="mt-1 text-label text-muted">{fmtDate(r.fecha_cierre)}</p>}</div>
            <div className="text-label text-muted"><p>{t('follow.last', { n: r.ultimaMedicion, swls: r.ultimoSWLS, dom: r.ultimosDominios })}</p><p className="truncate">{r.responsable ?? t('follow.noOwner')}</p></div>
            <button className="btn touch" onClick={() => setOpen(r)}>{r.estado === 'CERRADO' ? t('follow.view') : t('follow.manage')}</button>
          </li>
        ))}
      </ul>
      {rows.length > shown && <button className="btn touch w-full" onClick={() => setShown(shown + 25)}>{t('common.more')}</button>}
      {open && q.data && meta && <Editor row={open} responsables={q.data.responsables} hoy={meta.hoy} onClose={() => setOpen(null)} />}
    </div>
  );
}
