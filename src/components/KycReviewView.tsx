// Validation des dossiers d'identité (KYC) des hôtes d'invitations numériques (2.13.0). Réservé à l'administrateur.
// Les images (recto, verso, selfie) sont chargées à la demande : chaque consultation est tracée dans le journal d'audit.
// Valider exige d'attester trois contrôles ; refuser exige un motif (motifs types proposés). Une identité validée peut être retirée.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '../lib/api';

type Status = 'pending' | 'approved' | 'rejected' | 'expired';
interface Item {
  userId: string; name: string; phone?: string; email?: string; status: Status; fullName: string; birthDate?: string; idType: string; idNumber: string; idExpiry?: string; address: string;
  submittedAt: string; decidedAt?: string; decidedBy?: string; reason?: string; attempts: number; googleAccount: boolean; phoneVerified: boolean;
  docs: { front: boolean; back: boolean; selfie: boolean };
  flags: { duplicate: boolean; nameMismatch: boolean; age: number | null; expired: boolean; waitingDays: number };
}
interface Props { onNotify: (type: 'success' | 'error', message: string) => void }
const when = (iso?: string) => (iso ? new Date(iso).toLocaleString('fr-FR', { timeZone: 'Africa/Kinshasa' }) : '');
const REASONS = ['Photo de la pièce illisible ou coupée', 'Selfie flou ou visage non visible', 'Le nom ne correspond pas à la pièce', 'Pièce périmée ou non officielle', 'Informations incohérentes (date de naissance, numéro)', 'Soupçon de pièce falsifiée'];
const STATUS_LABEL: Record<Status, [string, string]> = { pending: ['À traiter', 'bg-amber-100 text-amber-900'], approved: ['Validé', 'bg-emerald-100 text-emerald-900'], rejected: ['Refusé', 'bg-rose-100 text-rose-800'], expired: ['Pièce périmée', 'bg-slate-200 text-slate-800'] };
const FILTERS: Array<['pending' | 'approved' | 'rejected' | 'expired' | 'all', string]> = [['pending', 'À traiter'], ['approved', 'Validés'], ['rejected', 'Refusés'], ['expired', 'Périmés'], ['all', 'Tous']];
const CHECKS: Array<['identity' | 'photo' | 'selfie', string]> = [['identity', 'Le nom, la date de naissance et le numéro saisis correspondent à la pièce'], ['photo', 'La pièce est lisible, en cours de validité et ne semble pas falsifiée'], ['selfie', 'Le selfie correspond à la photo de la pièce']];

export const KycReviewView: React.FC<Props> = ({ onNotify }) => {
  const [items, setItems] = useState<Item[] | null>(null);
  const [filter, setFilter] = useState<'pending' | 'approved' | 'rejected' | 'expired' | 'all'>('pending');
  const [search, setSearch] = useState('');
  const [img, setImg] = useState<Record<string, string>>({});
  const [reason, setReason] = useState<Record<string, string>>({});
  const [checks, setChecks] = useState<Record<string, Record<string, boolean>>>({});
  const load = useCallback(() => api<{ items: Item[] }>('GET', '/api/admin/kyc').then(r => setItems(r.items)).catch(e => onNotify('error', e.message)), [onNotify]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => () => { Object.values(img).forEach(u => URL.revokeObjectURL(u)); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const counts = useMemo(() => { const c: Record<string, number> = { all: items?.length || 0 }; for (const i of items || []) c[i.status] = (c[i.status] || 0) + 1; return c; }, [items]);
  const shown = useMemo(() => (items || []).filter(i => (filter === 'all' || i.status === filter) && (!search || `${i.fullName} ${i.name} ${i.phone || ''} ${i.idNumber}`.toLowerCase().includes(search.toLowerCase()))), [items, filter, search]);

  const show = async (id: string, which: 'front' | 'back' | 'selfie') => {
    try {
      const r = await fetch(`/api/admin/kyc/${id}/document?which=${which}`, { credentials: 'same-origin' });
      if (!r.ok) throw new Error('Image introuvable.');
      const url = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: r.headers.get('content-type') || 'image/jpeg' }));
      setImg(m => ({ ...m, [`${id}:${which}`]: url }));
    } catch (e: any) { onNotify('error', e.message); }
  };
  const act = async (id: string, kind: 'decision' | 'revoke', payload: Record<string, unknown>, ok: string) => {
    try { await api('POST', `/api/admin/kyc/${id}/${kind}`, payload); onNotify('success', ok); load(); }
    catch (e) { onNotify('error', e instanceof ApiError ? e.message : 'Erreur.'); }
  };
  if (!items) return <p className="p-4 text-sm text-slate-600">Chargement…</p>;
  const chip = (cls: string, text: string) => <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${cls}`}>{text}</span>;
  return (
    <div className="space-y-3">
      <h2 className="text-lg font-black text-slate-950">Vérification d'identité (KYC) des hôtes</h2>
      <p className="text-xs text-slate-600">Comparez le dossier avec les images. Tant qu'il n'est pas validé, l'hôte ne peut ni créer d'événement ni commander d'invitations. Le titulaire reçoit un SMS à chaque décision.</p>
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filtre des dossiers">
        {FILTERS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={filter === id} onClick={() => setFilter(id)} className={`rounded-xl border-2 px-3 py-1.5 text-xs font-bold ${filter === id ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>{label} ({counts[id] || 0})</button>)}
        <input aria-label="Rechercher" placeholder="Nom, téléphone, numéro de pièce" className="min-w-[14rem] flex-1 rounded-xl border-2 border-slate-300 px-3 py-1.5 text-xs" value={search} onChange={e => setSearch(e.target.value)} />
      </div>
      {!shown.length && <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">Aucun dossier dans cette liste.</p>}
      {shown.map(k => {
        const [lab, tone] = STATUS_LABEL[k.status];
        const ck = checks[k.userId] || {};
        const allChecked = CHECKS.every(([c]) => ck[c]);
        return (
          <section key={k.userId} className="rounded-2xl border-2 border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-sm font-black text-slate-950">{k.fullName} <span className="text-xs font-semibold text-slate-500">(compte : {k.name}{k.googleAccount ? ', Google' : ''})</span></p>
                <p className="text-xs text-slate-700">{k.idType} n° <strong>{k.idNumber}</strong>{k.idExpiry ? ` · valable jusqu'au ${new Date(k.idExpiry).toLocaleDateString('fr-FR')}` : ''} · né(e) le {k.birthDate ? new Date(k.birthDate).toLocaleDateString('fr-FR') : '?'}{k.flags.age !== null ? ` (${k.flags.age} ans)` : ''}</p>
                <p className="text-xs text-slate-700">{k.address} · {k.phone}{k.phoneVerified ? ' (vérifié)' : ''}</p>
                <p className="text-xs text-slate-500">Envoyé le {when(k.submittedAt)} · dossier n° {k.attempts}{k.decidedAt ? ` · traité le ${when(k.decidedAt)} par ${k.decidedBy}` : ''}{k.reason ? ` · ${k.reason}` : ''}</p>
              </div>
              {chip(tone, lab)}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Signaux de revue">
              {k.flags.nameMismatch && chip('bg-amber-100 text-amber-900', 'Nom du dossier différent du nom du compte')}
              {k.flags.duplicate && chip('bg-rose-100 text-rose-800', 'Pièce aussi utilisée par un autre compte')}
              {k.flags.expired && chip('bg-rose-100 text-rose-800', 'Pièce périmée')}
              {k.status === 'pending' && k.flags.waitingDays >= 2 && chip('bg-amber-100 text-amber-900', `En attente depuis ${k.flags.waitingDays} jours`)}
              {k.attempts >= 3 && chip('bg-amber-100 text-amber-900', `${k.attempts} dossiers envoyés`)}
              {!k.flags.nameMismatch && !k.flags.duplicate && !k.flags.expired && chip('bg-emerald-100 text-emerald-900', 'Aucun signal d\'alerte')}
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {([['front', 'Recto'], ['back', 'Verso'], ['selfie', 'Selfie']] as const).map(([w, label]) => {
                const key = `${k.userId}:${w}`;
                return (
                  <div key={w}>
                    <p className="mb-1 text-[11px] font-bold uppercase text-slate-500">{label}</p>
                    {!k.docs[w] ? <p className="text-xs text-slate-400">Non fourni</p>
                      : img[key] ? <img src={img[key]} alt={`${label} de ${k.fullName}`} className="max-h-64 w-full rounded-xl border object-contain" />
                      : <button type="button" className="rounded-xl border-2 border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700" onClick={() => show(k.userId, w)}>Voir (tracé)</button>}
                  </div>
                );
              })}
            </div>
            {k.status === 'pending' && (
              <div className="mt-3 space-y-2 rounded-xl bg-slate-50 p-3">
                <fieldset><legend className="mb-1 text-xs font-black text-slate-800">Pour valider, attestez :</legend>
                  {CHECKS.map(([c, text]) => <label key={c} className="flex items-start gap-2 py-0.5 text-xs text-slate-700"><input type="checkbox" className="mt-0.5" checked={!!ck[c]} onChange={e => setChecks({ ...checks, [k.userId]: { ...ck, [c]: e.target.checked } })} /> {text}</label>)}
                </fieldset>
                <div className="flex flex-wrap items-center gap-2">
                  <select aria-label="Motif type" className="rounded-xl border-2 border-slate-300 px-2 py-2 text-xs" value="" onChange={e => e.target.value && setReason({ ...reason, [k.userId]: e.target.value })}><option value="">Motif type…</option>{REASONS.map(r => <option key={r}>{r}</option>)}</select>
                  <input aria-label="Motif du refus" placeholder="Motif (obligatoire pour refuser)" className="min-w-[14rem] flex-1 rounded-xl border-2 border-slate-300 px-3 py-2 text-xs" value={reason[k.userId] || ''} onChange={e => setReason({ ...reason, [k.userId]: e.target.value })} />
                  <button type="button" disabled={!allChecked} className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-black text-white disabled:opacity-40" onClick={() => act(k.userId, 'decision', { decision: 'approved', checks: ck, reason: reason[k.userId] || undefined }, 'Identité validée, SMS envoyé.')}>Valider l'identité</button>
                  <button type="button" disabled={!(reason[k.userId] || '').trim()} className="rounded-xl border-2 border-rose-400 px-4 py-2 text-xs font-bold text-rose-700 disabled:opacity-40" onClick={() => act(k.userId, 'decision', { decision: 'rejected', reason: reason[k.userId] }, 'Dossier refusé, SMS envoyé.')}>Refuser</button>
                </div>
              </div>
            )}
            {k.status === 'approved' && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <input aria-label="Motif du retrait" placeholder="Motif du retrait de la validation" className="min-w-[14rem] flex-1 rounded-xl border-2 border-slate-300 px-3 py-2 text-xs" value={reason[k.userId] || ''} onChange={e => setReason({ ...reason, [k.userId]: e.target.value })} />
                <button type="button" disabled={!(reason[k.userId] || '').trim()} className="rounded-xl border-2 border-rose-400 px-4 py-2 text-xs font-bold text-rose-700 disabled:opacity-40" onClick={() => { if (confirm(`Retirer la validation de ${k.fullName} ? Il ne pourra plus créer d'événement ni commander ; ses invitations déjà envoyées restent valables.`)) act(k.userId, 'revoke', { reason: reason[k.userId] }, 'Validation retirée.'); }}>Retirer la validation</button>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
};
