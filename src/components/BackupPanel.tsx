// Administration → Sauvegardes : sauvegardes automatiques (planifiées) et manuelles, téléchargement,
// restauration (avec sauvegarde de sécurité de l'état actuel), import d'un fichier, réglages.
import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Download, RotateCcw, Save, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { api, ApiError, ensureConfirmed } from '../lib/api';

export interface BackupItem {
  name: string; size: number; createdAt: string; kind: 'auto' | 'manuel' | 'avant-restauration';
  by: string | null; note: string; storage: string | null; sha256: string | null;
  counts: { events: number; passes: number; logs: number; users: number; orders: number; payouts: number } | null;
  /** Pièces justificatives (fichiers chiffrés) copiées avec la sauvegarde. */
  pieces?: { count: number; missing: number; bytes: number } | null;
}
export interface BackupStatus {
  enabled: boolean; intervalHours: number; keep: number; dir: string; mirrorDir: string | null;
  count: number; totalBytes: number; freeBytes: number | null; lastAt: string | null; lastAutoAt: string | null;
  nextAt: string | null; lastError: { at: string; message: string } | null; storage: string; encrypted?: boolean;
}

const KIND: Record<BackupItem['kind'], { label: string; cls: string }> = {
  auto: { label: 'Automatique', cls: 'border-sky-300 bg-sky-50 text-sky-900' },
  manuel: { label: 'Manuelle', cls: 'border-slate-300 bg-slate-100 text-slate-800' },
  'avant-restauration': { label: 'Sécurité (avant restauration)', cls: 'border-amber-300 bg-amber-50 text-amber-900' },
};
const INTERVALS = [1, 3, 6, 12, 24, 48, 168];
const box = 'rounded-2xl border-2 border-sky-200 bg-white p-5 shadow-xs space-y-4';
const input = 'rounded-lg border-2 border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-800 focus:outline-none';
const btn = 'inline-flex items-center gap-1.5 rounded-lg border-2 px-3 py-1.5 text-xs font-bold transition-colors disabled:opacity-50';

const size = (b: number) => (b >= 1e9 ? `${(b / 1e9).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Go` : b >= 1e6 ? `${(b / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo` : `${Math.max(1, Math.round(b / 1e3))} Ko`);
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
const every = (h: number) => (h === 1 ? 'toutes les heures' : h === 24 ? 'tous les jours' : h === 168 ? 'toutes les semaines' : h % 24 === 0 ? `tous les ${h / 24} jours` : `toutes les ${h} h`);

/** Lit un fichier de sauvegarde (.json ou .json.gz) dans le navigateur. */
export const BackupPanel: React.FC<{ onNotify: (type: 'success' | 'error', message: string) => void }> = ({ onNotify }) => {
  const [items, setItems] = useState<BackupItem[] | null>(null);
  const [status, setStatus] = useState<BackupStatus | null>(null);
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [cfg, setCfg] = useState({ enabled: true, intervalHours: 24, keep: 30 });
  const [confirm, setConfirm] = useState<{ name: string; label: string } | null>(null);
  const [typed, setTyped] = useState('');

  const load = useCallback(async () => {
    try {
      const r = await api<{ backups: BackupItem[]; status: BackupStatus }>('GET', '/api/backups');
      setItems(r.backups); setStatus(r.status);
      setCfg({ enabled: r.status.enabled, intervalHours: r.status.intervalHours, keep: r.status.keep });
      setUnavailable(null);
    } catch (e) { setUnavailable(e instanceof ApiError ? e.message : 'Serveur injoignable.'); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const act = async (key: string, fn: () => Promise<void>, success?: string) => {
    setBusy(key);
    try { await fn(); if (success) onNotify('success', success); }
    catch (e) { onNotify('error', e instanceof ApiError || e instanceof Error ? e.message : 'Erreur inattendue.'); }
    finally { setBusy(null); }
  };

  const createNow = () => act('create', async () => {
    await api('POST', '/api/backups', { note });
    setNote(''); await load();
  }, 'Sauvegarde créée.');
  const saveCfg = (e: React.FormEvent) => { e.preventDefault(); act('cfg', async () => { await api('PUT', '/api/settings', { backup: cfg }); await load(); }, 'Planification enregistrée.'); };
  const remove = (b: BackupItem) => {
    if (!window.confirm(`Supprimer définitivement la sauvegarde du ${when(b.createdAt)} ?`)) return;
    act(b.name, async () => { await api('DELETE', `/api/backups/${encodeURIComponent(b.name)}`); await load(); }, 'Sauvegarde supprimée.');
  };
  const restore = (name: string) => act(name, async () => {
    await api('POST', `/api/backups/${encodeURIComponent(name)}/restore`);
    window.location.assign('/pro');
  }, 'Sauvegarde restaurée : reconnectez-vous.');
  // Télécharger toutes les données : identité confirmée d'abord (mot de passe + code 2FA), puis téléchargement.
  const download = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    const href = e.currentTarget.getAttribute('href') || '';
    act('download', async () => { await ensureConfirmed(); window.location.assign(href); });
  };
  const importFile = (file: File) => act('import', async () => {
    if (!window.confirm(`Importer « ${file.name} » remplacera TOUTES les données actuelles (une sauvegarde de sécurité est faite avant). Continuer ?`)) return;
    await ensureConfirmed();
    // Fichier envoyé tel quel : le serveur le déchiffre (.enc), le décompresse (.gz) et le vérifie.
    let res: Response;
    try {
      res = await fetch('/api/restore/file', { method: 'POST', credentials: 'same-origin', headers: { 'X-Requested-With': 'kolapass', 'Content-Type': 'application/octet-stream' }, body: file });
    } catch { throw new Error('Serveur injoignable : vérifiez le réseau.'); }
    if (!res.ok) { const j = await res.json().catch(() => null); throw new ApiError(res.status, j?.error || `Erreur ${res.status}`, j); }
    window.location.assign('/pro');
  }, undefined);

  if (unavailable) {
    return (
      <section className={box}>
        <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><ShieldCheck className="h-4 w-4 text-sky-700" /> Sauvegardes</h2>
        <p className="text-xs text-rose-800">{unavailable}</p>
        <a href="/api/backup" onClick={download} className={`${btn} border-slate-800 bg-slate-800 text-white`}><Download className="h-3.5 w-3.5" /> Télécharger une copie complète</a>
      </section>
    );
  }

  const lastAge = status?.lastAt ? (Date.now() - Date.parse(status.lastAt)) / 3600_000 : Infinity;
  const late = !!status && status.enabled && lastAge > status.intervalHours * 2 + 1;
  const health = !status ? null : status.lastError ? 'critical' : !status.lastAt || late ? 'warning' : 'good';
  const lowDisk = status?.freeBytes != null && status.freeBytes < Math.max(500e6, (status.totalBytes / Math.max(1, status.count)) * 20);

  return (
    <section className={box} aria-labelledby="bk-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="bk-title" className="flex items-center gap-2 text-sm font-black text-slate-900"><ShieldCheck className="h-4 w-4 text-sky-700" /> Sauvegardes</h2>
          <p className="mt-0.5 text-xs text-slate-600">Copie complète de la base ({status?.storage === 'MySQL' ? 'MySQL' : 'fichier de données'}) : événements, billets, scans, comptes, commandes, reversements et réglages.</p>
          {status && <p className={`mt-1 text-xs font-bold ${status.encrypted ? 'text-emerald-800' : 'text-amber-800'}`}>{status.encrypted ? '🔒 Fichiers chiffrés (TNB_DATA_KEY) : illisibles sans la clé — gardez-en une copie à part.' : '⚠ Fichiers NON chiffrés : définissez TNB_DATA_KEY sur le serveur (docs/SECURITE-ET-VIE-PRIVEE.md).'}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input aria-label="Commentaire de la sauvegarde" placeholder="Commentaire (facultatif)" maxLength={200} value={note} onChange={e => setNote(e.target.value)} className={`${input} w-48`} />
          <button type="button" disabled={!!busy} onClick={createNow} className={`${btn} border-slate-800 bg-slate-800 text-white`}>
            <Save className="h-3.5 w-3.5" /> {busy === 'create' ? 'Sauvegarde…' : 'Sauvegarder maintenant'}
          </button>
        </div>
      </div>

      {/* État */}
      {status && (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 p-3">
            <p className="text-[11px] font-semibold text-slate-500">État</p>
            <p className="mt-1 flex items-center gap-1.5 text-sm font-black text-slate-900" data-testid="backup-health">
              {health === 'good' ? <CheckCircle2 className="h-4 w-4" style={{ color: '#0ca30c' }} /> : <AlertTriangle className="h-4 w-4" style={{ color: health === 'critical' ? '#d03b3b' : '#fab219' }} />}
              {health === 'good' ? 'À jour' : health === 'critical' ? 'Échec de la dernière sauvegarde' : !status.lastAt ? 'Aucune sauvegarde' : 'Sauvegarde en retard'}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">Dernière : {when(status.lastAt)}</p>
          </div>
          <div className="rounded-xl border border-slate-200 p-3">
            <p className="text-[11px] font-semibold text-slate-500">Planification</p>
            <p className="mt-1 flex items-center gap-1.5 text-sm font-black text-slate-900"><Clock className="h-4 w-4 text-slate-500" /> {status.enabled ? every(status.intervalHours) : 'Désactivée'}</p>
            <p className="mt-0.5 text-[11px] text-slate-500">{status.enabled ? `Prochaine : ${when(status.nextAt)}` : 'Seules les sauvegardes manuelles sont faites'}</p>
          </div>
          <div className="rounded-xl border border-slate-200 p-3">
            <p className="text-[11px] font-semibold text-slate-500">Conservées</p>
            <p className="mt-1 text-sm font-black text-slate-900">{status.count} · {size(status.totalBytes)}</p>
            <p className="mt-0.5 text-[11px] text-slate-500">{status.keep} automatiques gardées, les plus anciennes effacées</p>
          </div>
          <div className="rounded-xl border border-slate-200 p-3">
            <p className="text-[11px] font-semibold text-slate-500">Emplacement sur le serveur</p>
            <p className="mt-1 break-all font-mono text-[11px] font-bold text-slate-900">{status.dir}</p>
            <p className={`mt-0.5 text-[11px] ${lowDisk ? 'font-bold text-rose-800' : 'text-slate-500'}`}>
              {status.freeBytes != null ? `Espace libre : ${size(status.freeBytes)}${lowDisk ? ' — disque presque plein' : ''}` : ''}
              {status.mirrorDir ? ` · copie aussi dans ${status.mirrorDir}` : ''}
            </p>
          </div>
        </div>
      )}
      {status?.lastError && (
        <p role="alert" className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" style={{ color: '#d03b3b' }} /> Échec le {when(status.lastError.at)} : {status.lastError.message}. Vérifiez l'espace disque et les droits du dossier.
        </p>
      )}

      {/* Réglages */}
      <form onSubmit={saveCfg} className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
        <label className="flex items-center gap-2 font-bold text-slate-800">
          <input type="checkbox" checked={cfg.enabled} onChange={e => setCfg({ ...cfg, enabled: e.target.checked })} className="h-4 w-4 accent-slate-800" />
          Sauvegarde automatique
        </label>
        <label className="font-bold text-slate-700">Fréquence<br />
          <select value={cfg.intervalHours} disabled={!cfg.enabled} onChange={e => setCfg({ ...cfg, intervalHours: Number(e.target.value) })} className={input}>
            {INTERVALS.map(h => <option key={h} value={h}>{every(h)}</option>)}
          </select>
        </label>
        <label className="font-bold text-slate-700">Nombre gardé<br />
          <input type="number" min={1} max={365} value={cfg.keep} onChange={e => setCfg({ ...cfg, keep: Number(e.target.value) })} className={`${input} w-24`} />
        </label>
        <button disabled={!!busy} className={`${btn} border-slate-800 bg-white text-slate-900 hover:bg-slate-100`}>Enregistrer</button>
        <p className="w-full text-[11px] text-slate-500">Conseil : toutes les 6 h pendant les ventes, et téléchargez régulièrement une copie hors du serveur (ordinateur, clé USB, cloud).</p>
      </form>

      {/* Liste */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
              <th className="py-2 pr-2">Date</th><th className="py-2 pr-2">Type</th><th className="py-2 pr-2">Contenu</th>
              <th className="py-2 pr-2 text-right">Taille</th><th className="py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {items === null && <tr><td colSpan={5} className="py-6 text-center text-slate-400">Chargement…</td></tr>}
            {items?.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-slate-400">Aucune sauvegarde pour le moment : cliquez sur « Sauvegarder maintenant ».</td></tr>}
            {items?.map(b => (
              <tr key={b.name} className="border-b border-slate-100 align-top" data-testid="backup-row">
                <td className="py-2 pr-2">
                  <p className="font-bold text-slate-900">{when(b.createdAt)}</p>
                  <p className="text-[11px] text-slate-500">{b.by ? `par ${b.by}` : 'planifiée'}{b.note && b.kind !== 'auto' ? ` · ${b.note}` : ''}</p>
                </td>
                <td className="py-2 pr-2"><span className={`inline-block rounded-md border px-1.5 py-0.5 text-[11px] font-bold ${KIND[b.kind].cls}`}>{KIND[b.kind].label}</span></td>
                <td className="py-2 pr-2 text-slate-700">
                  {b.counts ? `${b.counts.events} évén. · ${b.counts.passes.toLocaleString('fr-FR')} billets · ${b.counts.logs.toLocaleString('fr-FR')} scans · ${b.counts.users} comptes · ${b.counts.orders} cmd.` : '—'}
                  {!!b.pieces?.count && <p className="text-[11px] text-slate-500">{b.pieces.count} pièce(s) justificative(s) · {size(b.pieces.bytes)}{b.pieces.missing ? ` · ${b.pieces.missing} fichier(s) introuvable(s)` : ''}</p>}
                  {b.sha256 && <p className="font-mono text-[10px] text-slate-400" title={`SHA-256 ${b.sha256}`}>empreinte {b.sha256.slice(0, 12)}…</p>}
                </td>
                <td className="py-2 pr-2 text-right tabular-nums text-slate-700">{size(b.size)}</td>
                <td className="py-2">
                  <div className="flex justify-end gap-1.5">
                    <a href={`/api/backups/${encodeURIComponent(b.name)}`} onClick={download} className={`${btn} border-slate-300 text-slate-800 hover:border-slate-800`} title="Télécharger (.json.gz)"><Download className="h-3.5 w-3.5" /> Télécharger</a>
                    {!!b.pieces?.count && <a href={`/api/backups/${encodeURIComponent(b.name)}/pieces`} onClick={download} className={`${btn} border-slate-300 text-slate-800 hover:border-slate-800`} title={`Copie hors du serveur des ${b.pieces.count} pièce(s) justificative(s) (fichiers déjà chiffrés)`}><Download className="h-3.5 w-3.5" /> Pièces ({b.pieces.count})</a>}
                    <button type="button" disabled={!!busy} onClick={() => { setTyped(''); setConfirm({ name: b.name, label: when(b.createdAt) }); }} className={`${btn} border-amber-400 text-amber-900 hover:bg-amber-50`}><RotateCcw className="h-3.5 w-3.5" /> Restaurer</button>
                    <button type="button" disabled={!!busy} onClick={() => remove(b)} aria-label={`Supprimer la sauvegarde du ${when(b.createdAt)}`} className={`${btn} border-slate-300 text-rose-800 hover:border-rose-600`}><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Import */}
      <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3 text-xs text-slate-600">
        <label className={`${btn} cursor-pointer border-rose-400 text-rose-800`}>
          <Upload className="h-3.5 w-3.5" /> {busy === 'import' ? 'Import…' : 'Importer un fichier de sauvegarde…'}
          <input type="file" accept=".json,.gz,.enc,application/json,application/gzip" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ''; }} />
        </label>
        <span>Fichier .json.gz téléchargé ici, ou .json d'une version précédente (autre serveur, migration).</span>
      </div>

      {/* Confirmation de restauration */}
      {confirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" onMouseDown={e => { if (e.target === e.currentTarget) setConfirm(null); }}>
          <form role="dialog" aria-modal="true" aria-label="Restaurer une sauvegarde" className="w-full max-w-md space-y-3 rounded-2xl border-2 border-amber-400 bg-white p-5 text-xs shadow-2xl"
            onSubmit={e => { e.preventDefault(); const n = confirm.name; setConfirm(null); restore(n); }}>
            <h3 className="flex items-center gap-2 text-base font-black text-slate-950"><AlertTriangle className="h-5 w-5" style={{ color: '#fab219' }} /> Restaurer la sauvegarde du {confirm.label} ?</h3>
            <ul className="list-disc space-y-1 pl-5 text-slate-700">
              <li>Toutes les données actuelles sont remplacées par celles de la sauvegarde.</li>
              <li>Les billets vendus et les scans faits <strong>après</strong> cette date disparaissent.</li>
              <li>Une sauvegarde de sécurité de l'état actuel est faite juste avant : vous pourrez revenir en arrière.</li>
              <li>Tout le monde est déconnecté (vous aussi).</li>
            </ul>
            <label className="block font-bold text-slate-800">Tapez <span className="font-mono">RESTAURER</span> pour confirmer
              <input autoFocus value={typed} onChange={e => setTyped(e.target.value)} className={`${input} mt-1 w-full`} />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirm(null)} className={`${btn} border-slate-300 text-slate-700`}>Annuler</button>
              <button disabled={typed.trim().toUpperCase() !== 'RESTAURER'} className={`${btn} border-amber-600 bg-amber-500 text-slate-950`}><RotateCcw className="h-3.5 w-3.5" /> Restaurer</button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};
