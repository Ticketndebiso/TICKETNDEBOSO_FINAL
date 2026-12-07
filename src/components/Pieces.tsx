// src/components/Pieces.tsx — pièces justificatives des établissements (organisateurs et partenaires), 3.10.93.
// Les fichiers sont chiffrés par le serveur : seuls l'administrateur et l'équipe de validation peuvent les ouvrir.
// Le titulaire du compte ne voit que la liste (nom, type, état), jamais le contenu.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Download, FileText, Image as ImageIcon, Loader2, Lock, Paperclip, Trash2, Upload, XCircle } from 'lucide-react';
import { api, ApiError, op, type ServerState, type ServerUser } from '../lib/api';

export const PIECE_KINDS: Record<string, string> = {
  registre: 'Registre de commerce (RCCM)',
  idnat: 'Identification nationale (Id. Nat.)',
  nif: 'Numéro d\'impôt (NIF)',
  statuts: 'Statuts de l\'établissement',
  attestation: 'Agrément, autorisation ou attestation',
  identite: 'Pièce d\'identité du représentant',
  autre: 'Autre document',
};
export const MAX_PIECE_MB = 5;
const ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xlsx,application/pdf,image/jpeg,image/png,image/webp';
const EXT = /\.(pdf|jpe?g|png|webp|docx?|xlsx)$/i;

export interface PieceInfo { id: string; kind: string; kindLabel: string; name: string; mime: string; size: number; createdAt: string; uploadedBy?: string; review: { status: 'pending' | 'ok' | 'refused'; by?: string; at?: string; note?: string } }
export interface PieceDraft { key: string; kind: string; file: File }

const box = 'rounded-xl border-2 border-slate-200 bg-white p-3';
const btn = 'inline-flex items-center gap-1 rounded-lg border-2 px-2.5 py-1 text-xs font-bold disabled:opacity-50';
const sel = 'rounded-lg border-2 border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900';
const size = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} Mo` : `${Math.max(1, Math.round(n / 1024))} Ko`);
const fmt = (iso?: string) => (iso ? new Date(iso).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }) : '');
const STATE: Record<string, [string, string]> = { pending: ['À examiner', 'border-amber-300 bg-amber-50 text-amber-900'], ok: ['Conforme', 'border-emerald-400 bg-emerald-50 text-emerald-900'], refused: ['Refusée', 'border-rose-400 bg-rose-50 text-rose-900'] };

const toBase64 = (file: File) => new Promise<string>((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).split(',')[1] || '');
  r.onerror = () => reject(new Error('Lecture du fichier impossible.'));
  r.readAsDataURL(file);
});
/** Contrôle côté écran (le serveur refait tous les contrôles) : format et poids. */
export function pieceProblem(file: File): string | null {
  if (!EXT.test(file.name)) return `« ${file.name} » : format non accepté (PDF, JPG, PNG, WebP, Word ou Excel).`;
  if (file.size > MAX_PIECE_MB * 1048576) return `« ${file.name} » : ${MAX_PIECE_MB} Mo au plus.`;
  if (file.size < 12) return `« ${file.name} » : fichier vide.`;
  return null;
}
/** Envoie les pièces choisies à l'ouverture d'un compte ; rend les messages d'échec (le compte, lui, est créé). */
export async function uploadDrafts(userId: string, drafts: PieceDraft[]): Promise<string[]> {
  const failures: string[] = [];
  for (const d of drafts) {
    try { await api('POST', `/api/pieces/for/${userId}`, { kind: d.kind, name: d.file.name, data: await toBase64(d.file) }); }
    catch (e) { failures.push(`${d.file.name} : ${e instanceof ApiError ? e.message : 'envoi impossible'}`); }
  }
  return failures;
}

/** Choix des pièces dans le formulaire d'ouverture de compte (envoyées après la création du compte). */
export const PiecePicker: React.FC<{ value: PieceDraft[]; onChange: (v: PieceDraft[]) => void; onProblem?: (m: string) => void }> = ({ value, onChange, onProblem }) => {
  const [kind, setKind] = useState('registre');
  const fileRef = useRef<HTMLInputElement>(null);
  const add = (files: FileList | null) => {
    const next = [...value];
    for (const file of Array.from(files || [])) {
      const p = pieceProblem(file);
      if (p) { onProblem?.(p); continue; }
      next.push({ key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, kind, file });
    }
    onChange(next);
    if (fileRef.current) fileRef.current.value = '';
  };
  return (
    <div className="space-y-2 rounded-xl border-2 border-sky-200 bg-white p-3 text-xs">
      <p className="flex items-center gap-1.5 font-black text-slate-900"><Lock className="h-3.5 w-3.5 text-emerald-700" /> Joindre les documents de l'établissement</p>
      <p className="text-slate-600">PDF, JPG, PNG, WebP, Word ou Excel, {MAX_PIECE_MB} Mo au plus chacun. Ils sont <strong>chiffrés</strong> dès l'envoi : seule l'équipe de validation peut les ouvrir.</p>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Type de document" value={kind} onChange={e => setKind(e.target.value)} className={sel}>{Object.entries(PIECE_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <label className={`${btn} cursor-pointer border-slate-800 bg-slate-800 text-white`}>
          <Paperclip className="h-3.5 w-3.5" /> Choisir un fichier
          <input ref={fileRef} type="file" accept={ACCEPT} multiple className="sr-only" onChange={e => add(e.target.files)} />
        </label>
      </div>
      {value.length > 0 && (
        <ul className="space-y-1">
          {value.map(d => (
            <li key={d.key} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2 py-1">
              <span className="min-w-0 truncate"><strong>{PIECE_KINDS[d.kind]}</strong> — {d.file.name} ({size(d.file.size)})</span>
              <button type="button" aria-label={`Retirer ${d.file.name}`} onClick={() => onChange(value.filter(x => x.key !== d.key))} className="text-rose-700"><XCircle className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

/** Pièces d'un compte : l'équipe de validation les ouvre et les juge ; le titulaire voit la liste et peut en ajouter. */
export const OrgPieces: React.FC<{ userId: string; viewer: ServerUser; onChanged?: () => void; onNotify?: (type: 'success' | 'error', m: string) => void }> = ({ userId, viewer, onChanged, onNotify }) => {
  const reviewer = viewer.role === 'admin' || ['ceo', 'commercial', 'finance'].includes(viewer.role);
  const [pieces, setPieces] = useState<PieceInfo[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<Record<string, string>>({});
  const [kind, setKind] = useState('registre');
  const [preview, setPreview] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const load = useCallback(async () => {
    try { setPieces((await api<{ pieces: PieceInfo[] }>('GET', `/api/pieces/for/${userId}`)).pieces); }
    catch (e) { onNotify?.('error', e instanceof ApiError ? e.message : 'Pièces illisibles.'); setPieces([]); }
  }, [userId, onNotify]);
  useEffect(() => { void load(); }, [load]);
  const act = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    try { await fn(); await load(); onChanged?.(); onNotify?.('success', ok); }
    catch (e) { onNotify?.('error', e instanceof ApiError ? e.message : 'Action impossible.'); }
    finally { setBusy(null); }
  };
  const upload = async (files: FileList | null) => {
    for (const file of Array.from(files || [])) {
      const p = pieceProblem(file);
      if (p) { onNotify?.('error', p); continue; }
      await act('up', async () => { await api('POST', `/api/pieces/for/${userId}`, { kind, name: file.name, data: await toBase64(file) }); }, `« ${file.name} » envoyé et chiffré.`);
    }
    if (fileRef.current) fileRef.current.value = '';
  };
  if (pieces === null) return <p className="text-xs text-slate-500"><Loader2 className="mr-1 inline h-3.5 w-3.5 animate-spin" /> Chargement des pièces…</p>;
  return (
    <div className="space-y-2">
      {!pieces.length && <p className="text-xs text-slate-500">Aucune pièce jointe.</p>}
      <ul className="space-y-2">
        {pieces.map(p => {
          const [label, cls] = STATE[p.review.status];
          const isImg = p.mime.startsWith('image/');
          return (
            <li key={p.id} className={box}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 text-xs">
                  <p className="flex items-center gap-1.5 font-black text-slate-950">{isImg ? <ImageIcon className="h-4 w-4 text-sky-700" /> : <FileText className="h-4 w-4 text-sky-700" />} {PIECE_KINDS[p.kind] || p.kind}</p>
                  <p className="truncate text-slate-600">{p.name} · {size(p.size)} · déposé {fmt(p.createdAt)}{p.uploadedBy ? ` par ${p.uploadedBy}` : ''}</p>
                  {p.review.by && <p className="text-slate-500">Examiné par {p.review.by} le {fmt(p.review.at)}{p.review.note ? ` — ${p.review.note}` : ''}</p>}
                </div>
                <span className={`rounded-full border px-2 py-0.5 text-[11px] font-black ${cls}`}>{label}</span>
              </div>
              {reviewer && (
                <div className="mt-2 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {isImg
                      ? <button type="button" className={`${btn} border-slate-800 text-slate-900`} onClick={() => setPreview(preview === p.id ? null : p.id)}>{preview === p.id ? 'Masquer l\'aperçu' : 'Aperçu'}</button>
                      : null}
                    <a className={`${btn} border-slate-800 bg-slate-800 text-white`} href={`/api/pieces/${p.id}/file`} download={p.name}><Download className="h-3.5 w-3.5" /> Télécharger</a>
                    <input aria-label="Motif ou remarque" placeholder="Remarque (obligatoire pour refuser)" value={note[p.id] || ''} onChange={e => setNote({ ...note, [p.id]: e.target.value })} className={`${sel} min-w-[12rem] flex-1`} />
                    <button type="button" disabled={!!busy} className={`${btn} border-emerald-600 bg-emerald-600 text-white`} onClick={() => act(p.id, () => op('POST', `/api/pieces/${p.id}/review`, { status: 'ok', note: note[p.id] }), 'Pièce jugée conforme.')}><CheckCircle2 className="h-3.5 w-3.5" /> Conforme</button>
                    <button type="button" disabled={!!busy} className={`${btn} border-rose-600 text-rose-800`} onClick={() => act(p.id, () => op('POST', `/api/pieces/${p.id}/review`, { status: 'refused', note: note[p.id] }), 'Pièce refusée.')}><XCircle className="h-3.5 w-3.5" /> Refuser</button>
                    {viewer.role === 'admin' && <button type="button" disabled={!!busy} aria-label="Supprimer la pièce" className={`${btn} border-slate-300 text-slate-700`} onClick={() => { if (window.confirm(`Supprimer définitivement « ${p.name} » ?`)) void act(p.id, () => op('DELETE', `/api/pieces/${p.id}`), 'Pièce supprimée.'); }}><Trash2 className="h-3.5 w-3.5" /></button>}
                  </div>
                  {preview === p.id && isImg && <img src={`/api/pieces/${p.id}/file`} alt={`Aperçu de ${p.name}`} className="max-h-96 max-w-full rounded-lg border-2 border-slate-200" />}
                </div>
              )}
              {!reviewer && p.review.status !== 'ok' && (
                <div className="mt-2"><button type="button" disabled={!!busy} className={`${btn} border-slate-300 text-slate-700`} onClick={() => act(p.id, () => op('DELETE', `/api/pieces/${p.id}`), 'Pièce retirée.')}><Trash2 className="h-3.5 w-3.5" /> Retirer</button></div>
              )}
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2 text-xs">
        <select aria-label="Type de document à ajouter" value={kind} onChange={e => setKind(e.target.value)} className={sel}>{Object.entries(PIECE_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <label className={`${btn} cursor-pointer border-slate-800 bg-white text-slate-900`}>
          {busy === 'up' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />} Ajouter un document
          <input ref={fileRef} type="file" accept={ACCEPT} multiple className="sr-only" disabled={!!busy} onChange={e => void upload(e.target.files)} />
        </label>
        <span className="flex items-center gap-1 text-slate-500"><Lock className="h-3 w-3" /> Chiffré · PDF, JPG, PNG, WebP, Word, Excel · {MAX_PIECE_MB} Mo</span>
      </div>
      {!reviewer && <p className="text-[11px] text-slate-500">Vos documents sont chiffrés : seule l'équipe de validation peut les ouvrir. Vous ne pouvez retirer que ceux qui n'ont pas encore été jugés conformes.</p>}
    </div>
  );
};

/** Onglet « Dossiers établissements » : tous les comptes organisateurs/partenaires, état des pièces, examen. Administrateur et équipe de validation. */
export const DossiersView: React.FC<{ state: ServerState; user: ServerUser; onChanged: () => void; onNotify: (t: 'success' | 'error', m: string) => void }> = ({ state, user, onChanged, onNotify }) => {
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sum = state.piecesSummary || {};
  const orgs = state.users.filter(u => u.role === 'organizer');
  const sorted = [...orgs].sort((a, b) => (sum[b.id]?.pending || 0) - (sum[a.id]?.pending || 0) || String(a.organizationName || a.name).localeCompare(String(b.organizationName || b.name)));
  const required = state.settings.orgDocsRequired === true;
  const toggle = async () => {
    setBusy(true);
    try { await api('PUT', '/api/settings', { orgDocsRequired: !required }); onChanged(); onNotify('success', !required ? 'Pièces obligatoires avant validation.' : 'Pièces facultatives avant validation.'); }
    catch (e) { onNotify('error', e instanceof ApiError ? e.message : 'Réglage impossible.'); }
    finally { setBusy(false); }
  };
  return (
    <section className="space-y-3 rounded-2xl border-2 border-sky-200 bg-white p-4 shadow-xs" aria-labelledby="dossiers-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="dossiers-title" className="flex items-center gap-2 text-base font-black text-slate-950"><Lock className="h-4 w-4 text-emerald-700" /> Dossiers des établissements</h2>
          <p className="text-xs text-slate-600">Documents des organisateurs et partenaires (RCCM, Id. Nat., NIF, statuts, pièce d'identité…). Chiffrés ; visibles par l'équipe de validation seulement ; chaque consultation est tracée dans le journal d'audit.</p>
        </div>
        {user.role === 'admin' && (
          <label className="flex items-center gap-2 rounded-xl border-2 border-amber-200 bg-amber-50/60 px-3 py-2 text-xs font-bold text-slate-800">
            <input type="checkbox" checked={required} disabled={busy} onChange={() => void toggle()} /> Pièces obligatoires pour valider un compte
          </label>
        )}
      </div>
      {required && <p className="text-xs text-amber-900">Un compte ne peut être validé que si une pièce de l'établissement ET la pièce d'identité du représentant sont jugées conformes.</p>}
      {!sorted.length && <p className="text-sm text-slate-500">Aucun organisateur ni partenaire pour le moment.</p>}
      <ul className="space-y-2">
        {sorted.map(o => {
          const s = sum[o.id];
          return (
            <li key={o.id} className="rounded-xl border-2 border-slate-200">
              <button type="button" onClick={() => setOpen(open === o.id ? null : o.id)} aria-expanded={open === o.id} className="flex w-full flex-wrap items-center justify-between gap-2 p-3 text-left">
                <span className="min-w-0 text-sm"><strong className="text-slate-950">{o.organizationName || o.name}</strong> <span className="text-xs text-slate-500">· {o.accountKind === 'partner' ? 'Partenaire' : 'Organisateur'} · {o.organizerStatus === 'pending' ? 'En attente de validation' : o.organizerStatus === 'suspended' ? 'Suspendu' : 'Validé'}</span></span>
                <span className="flex flex-wrap gap-1.5 text-[11px] font-black">
                  <span className="rounded-full border border-slate-300 px-2 py-0.5">{s?.n || 0} pièce(s)</span>
                  {s?.pending ? <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-amber-900">{s.pending} à examiner</span> : null}
                  {s?.ok ? <span className="rounded-full border border-emerald-400 bg-emerald-50 px-2 py-0.5 text-emerald-900">{s.ok} conforme(s)</span> : null}
                  {s?.refused ? <span className="rounded-full border border-rose-400 bg-rose-50 px-2 py-0.5 text-rose-900">{s.refused} refusée(s)</span> : null}
                </span>
              </button>
              {open === o.id && <div className="border-t border-slate-200 p-3"><OrgPieces userId={o.id} viewer={user} onChanged={onChanged} onNotify={onNotify} /></div>}
            </li>
          );
        })}
      </ul>
    </section>
  );
};
