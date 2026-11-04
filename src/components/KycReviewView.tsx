// Validation des dossiers d'identité (KYC) des hôtes d'invitations numériques (2.13.0). Réservé à l'administrateur.
// La pièce est chargée à la demande (chaque consultation est tracée dans le journal d'audit).
import React, { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../lib/api';

interface Item { userId: string; name: string; phone?: string; email?: string; status: 'pending' | 'approved' | 'rejected'; fullName: string; idType: string; idNumber: string; address: string; phone2?: string; submittedAt: string; decidedAt?: string; decidedBy?: string; reason?: string }
interface Props { onNotify: (type: 'success' | 'error', message: string) => void }
const when = (iso?: string) => (iso ? new Date(iso).toLocaleString('fr-FR', { timeZone: 'Africa/Kinshasa' }) : '');

export const KycReviewView: React.FC<Props> = ({ onNotify }) => {
  const [items, setItems] = useState<Item[] | null>(null);
  const [img, setImg] = useState<Record<string, string>>({});
  const [reason, setReason] = useState<Record<string, string>>({});
  const load = useCallback(() => api<{ items: Item[] }>('GET', '/api/admin/kyc').then(r => setItems(r.items)).catch(e => onNotify('error', e.message)), [onNotify]);
  useEffect(() => { load(); }, [load]);
  const show = async (id: string) => {
    try {
      const r = await fetch(`/api/admin/kyc/${id}/document`, { credentials: 'same-origin' });
      if (!r.ok) throw new Error('Pièce introuvable.');
      const url = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: r.headers.get('content-type') || 'image/jpeg' }));
      setImg(m => ({ ...m, [id]: url }));
    } catch (e: any) { onNotify('error', e.message); }
  };
  const decide = async (id: string, decision: 'approved' | 'rejected') => {
    try { await api('POST', `/api/admin/kyc/${id}/decision`, { decision, reason: reason[id] || undefined }); onNotify('success', decision === 'approved' ? 'Identité validée.' : 'Dossier refusé.'); load(); }
    catch (e) { onNotify('error', e instanceof ApiError ? e.message : 'Erreur.'); }
  };
  if (!items) return <p className="p-4 text-sm text-slate-600">Chargement…</p>;
  return (
    <div className="space-y-3">
      <h2 className="text-lg font-black text-slate-950">Vérification d'identité (KYC) des hôtes</h2>
      <p className="text-xs text-slate-600">Comparez le nom, le numéro et la photo de la pièce avant de valider. Tant que le dossier n'est pas validé, l'hôte ne peut ni créer d'événement ni commander d'invitations.</p>
      {!items.length && <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">Aucun dossier.</p>}
      {items.map(k => (
        <section key={k.userId} className="rounded-2xl border-2 border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><p className="text-sm font-black text-slate-950">{k.fullName} <span className="text-xs font-semibold text-slate-500">(compte : {k.name})</span></p>
              <p className="text-xs text-slate-700">{k.idType} n° <strong>{k.idNumber}</strong> · {k.address}</p>
              <p className="text-xs text-slate-500">Envoyé le {when(k.submittedAt)}{k.decidedAt ? ` · traité le ${when(k.decidedAt)} par ${k.decidedBy}` : ''}{k.reason ? ` · ${k.reason}` : ''}</p></div>
            <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${k.status === 'pending' ? 'bg-amber-100 text-amber-900' : k.status === 'approved' ? 'bg-emerald-100 text-emerald-900' : 'bg-rose-100 text-rose-800'}`}>{k.status === 'pending' ? 'À traiter' : k.status === 'approved' ? 'Validé' : 'Refusé'}</span>
          </div>
          <div className="mt-2">{img[k.userId] ? <img src={img[k.userId]} alt={`Pièce de ${k.fullName}`} className="max-h-72 rounded-xl border" /> : <button type="button" className="rounded-xl border-2 border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700" onClick={() => show(k.userId)}>Voir la pièce (consultation tracée)</button>}</div>
          {k.status === 'pending' && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input aria-label="Motif du refus" placeholder="Motif (obligatoire pour refuser)" className="min-w-[14rem] flex-1 rounded-xl border-2 border-slate-300 px-3 py-2 text-xs" value={reason[k.userId] || ''} onChange={e => setReason({ ...reason, [k.userId]: e.target.value })} />
              <button type="button" className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-black text-white" onClick={() => decide(k.userId, 'approved')}>Valider l'identité</button>
              <button type="button" className="rounded-xl border-2 border-rose-400 px-4 py-2 text-xs font-bold text-rose-700" onClick={() => decide(k.userId, 'rejected')}>Refuser</button>
            </div>
          )}
        </section>
      ))}
    </div>
  );
};
