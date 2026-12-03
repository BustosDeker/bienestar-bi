import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Field, toast } from '../components/ui';
import { api } from '../lib/api';
import { useSend } from '../lib/hooks';

export interface Preset { id: string; nombre: string; tipo: string; modelo: string; baseUrl: string; gratis: boolean; clave: boolean; nota: string }
export interface AiSettingsData {
  presets: Preset[];
  actual: { proveedor: string; modelo: string; baseUrl: string; tieneClave: boolean; claveFin: string };
}
interface TestResult { ok: boolean; ms: number; error?: string; recomendaciones?: { categoria: string; indicador: string; texto: string }[] }

/** Proveedor, modelo y clave de la IA, elegidos desde la aplicación (se guardan en CONFIG_IA, la clave cifrada). */
export function AiSettings({ data, readOnly }: { data: AiSettingsData; readOnly: boolean }) {
  const { t } = useTranslation();
  const { presets, actual } = data;
  const [prov, setProv] = useState(actual.proveedor);
  const preset = presets.find((p) => p.id === prov) ?? presets[0]!;
  const [modelo, setModelo] = useState(actual.modelo || preset.modelo);
  const [baseUrl, setBaseUrl] = useState(actual.baseUrl || preset.baseUrl);
  const [apiKey, setApiKey] = useState('');
  const [borrar, setBorrar] = useState(false);
  const [test, setTest] = useState<TestResult | null>(null);
  const [testing, setTesting] = useState(false);
  const [models, setModels] = useState<{ ok: boolean; modelos: string[]; error?: string } | null>(null);
  const [listing, setListing] = useState(false);
  const save = useSend<object>('PUT', '/api/config/ia', t('config.saved'));
  const isRules = preset.tipo === 'rules';
  const stored = actual.proveedor === prov && actual.tieneClave && !borrar;

  const choose = (id: string) => {
    const p = presets.find((x) => x.id === id)!;
    setProv(id); setModelo(p.modelo); setBaseUrl(p.baseUrl); setApiKey(''); setBorrar(false); setTest(null); setModels(null);
  };
  const body = () => ({ proveedor: prov, modelo, baseUrl, apiKey: apiKey || undefined, borrarClave: borrar || undefined });
  const probar = async () => {
    setTesting(true); setTest(null);
    try { setTest(await api<TestResult>('/api/config/ia/probar', { method: 'POST', body: body() })); }
    catch (e) { toast.error((e as Error).message); }
    finally { setTesting(false); }
  };

  const listar = async () => {
    setListing(true); setModels(null);
    try { setModels(await api<{ ok: boolean; modelos: string[]; error?: string }>('/api/config/ia/modelos', { method: 'POST', body: body() })); }
    catch (e) { toast.error((e as Error).message); }
    finally { setListing(false); }
  };

  return (
    <form className="card space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate(body()); setApiKey(''); }}>
      <h2 className="text-section">{t('config.ai.title')} (CONFIG_IA)</h2>
      <p className="text-label text-muted">{t('config.ai.intro')}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('config.ai.provider')}>
          <select className="input touch" value={prov} disabled={readOnly} onChange={(e) => choose(e.target.value)}>
            <optgroup label={t('config.ai.free')}>{presets.filter((p) => p.gratis).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</optgroup>
            <optgroup label={t('config.ai.paid')}>{presets.filter((p) => !p.gratis).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</optgroup>
          </select>
        </Field>
        {!isRules && (
          <Field label={t('config.ai.model')}>
            <input className="input touch" value={modelo} disabled={readOnly} required list="ai-models" onChange={(e) => setModelo(e.target.value)} autoComplete="off" spellCheck={false} />
          </Field>
        )}
        {!isRules && (
          <Field label={preset.tipo === 'bedrock' ? t('config.ai.region') : t('config.ai.baseUrl')} hint={preset.tipo === 'gemini' || preset.tipo === 'anthropic' ? t('config.ai.baseOptional') : undefined}>
            <input className="input touch" value={baseUrl} disabled={readOnly} placeholder={preset.baseUrl} onChange={(e) => setBaseUrl(e.target.value)} autoComplete="off" spellCheck={false} />
          </Field>
        )}
        {!isRules && preset.tipo !== 'bedrock' && (
          <Field label={t('config.ai.key')} hint={stored ? t('config.ai.keyStored', { end: actual.claveFin }) : preset.clave ? t('config.ai.keyNeeded') : t('config.ai.keyOptional')}>
            <input className="input touch" type="password" value={apiKey} disabled={readOnly} onChange={(e) => setApiKey(e.target.value)} autoComplete="new-password" placeholder={stored ? '••••••••' : ''} />
          </Field>
        )}
      </div>
      <p className="text-label text-muted">{preset.nota}</p>
      {!isRules && <p className="text-label text-muted">{t('config.ai.privacy')}</p>}
      {stored && !readOnly && (
        <label className="flex items-center gap-2 text-label"><input type="checkbox" checked={borrar} onChange={(e) => setBorrar(e.target.checked)} /> {t('config.ai.deleteKey')}</label>
      )}
      {!readOnly && (
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary touch" disabled={save.isPending}>{t('config.ai.save')}</button>
          {!isRules && preset.tipo !== 'bedrock' && <button type="button" className="btn touch" disabled={listing} onClick={listar}>{listing ? t('config.ai.listing') : t('config.ai.models')}</button>}
          {!isRules && <button type="button" className="btn touch" disabled={testing} onClick={probar}>{testing ? t('config.ai.testing') : t('config.ai.test')}</button>}
        </div>
      )}
      {models && (
        <div role="status" className="rounded border border-line p-3 text-label" data-testid="ai-models">
          {models.ok ? (
            <>
              <p className="font-medium">{t('config.ai.modelsFound', { n: models.modelos.length })}</p>
              <datalist id="ai-models">{models.modelos.map((m) => <option key={m} value={m} />)}</datalist>
              <div className="mt-2 flex flex-wrap gap-1">{models.modelos.slice(0, 40).map((m) => <button type="button" key={m} className={`rounded-full border px-2 py-0.5 ${m === modelo ? 'border-accent bg-accent-soft' : 'border-line'}`} onClick={() => setModelo(m)}>{m}</button>)}</div>
            </>
          ) : <p className="font-medium text-bad-t">{t('config.ai.modelsFail', { error: models.error })}</p>}
        </div>
      )}
      {test && (
        <div role="status" className="rounded border border-line p-3 text-label">
          {test.ok ? (
            <>
              <p className="font-medium">{t('config.ai.testOk', { ms: test.ms })}</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">{test.recomendaciones?.map((r, i) => <li key={i}><b>{r.categoria}</b> ({r.indicador}) · {r.texto}</li>)}</ul>
            </>
          ) : <p className="font-medium text-bad-t">{t('config.ai.testFail', { error: test.error })}</p>}
        </div>
      )}
    </form>
  );
}
