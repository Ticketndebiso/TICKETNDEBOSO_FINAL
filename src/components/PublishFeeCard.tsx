// src/components/PublishFeeCard.tsx — paiement de publication d'un événement d'hôte (3 $ par défaut), 3.10.92.
// L'Administrateur ou le Chef d'entreprise l'active ou le désactive, en début ou en fin de trimestre. Chaque décision est
// journalisée (qui, quand, trimestre, motif) ; l'application rappelle de décider dans les 15 premiers et 15 derniers jours.
import React, { useState } from 'react';
import { BellRing, CalendarClock, ToggleLeft, ToggleRight } from 'lucide-react';
import { ApiError, op, type PublishFeeStatus } from '../lib/api';

interface Props { status?: PublishFeeStatus; onChanged: () => void; onNotify: (type: 'success' | 'error', message: string) => void }

const usd = (n: number) => `${n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`;
const when = (iso: string) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
const ROLE: Record<string, string> = { admin: 'Administrateur', ceo: 'Chef d\'entreprise' };

export const PublishFeeCard: React.FC<Props> = ({ status, onChanged, onNotify }) => {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  if (!status) return null;
  const next = !status.enabled;
  const change = async (enabled = next) => {
    setBusy(true);
    try {
      await op('PUT', '/api/settings/publish-fee', { enabled, reason: reason.trim() || undefined });
      setReason('');
      onNotify('success', enabled === status.enabled ? `État maintenu pour ${status.quarter} : paiement de publication ${enabled ? 'activé' : 'désactivé'}.` : enabled ? `Paiement de publication activé (${usd(status.amountUSD)} à la première commande d'un événement).` : 'Paiement de publication désactivé : la publication est gratuite.');
      onChanged();
    } catch (e) { onNotify('error', e instanceof ApiError ? e.message : 'Changement impossible.'); } finally { setBusy(false); }
  };
  return (
    <section className={`rounded-xl border p-4 ${status.dueNow ? 'border-amber-400 bg-amber-50' : 'border-slate-200 bg-white'}`} aria-label="Paiement de publication d'un événement">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-black text-slate-950"><CalendarClock className="h-4 w-4" /> Paiement de publication d'un événement ({usd(status.amountUSD)})</h3>
          <p className="mt-1 text-xs text-slate-700">
            Frais uniques payés par l'hôte avec sa première commande d'invitations. État actuel :{' '}
            <strong className={status.enabled ? 'text-emerald-700' : 'text-slate-900'}>{status.enabled ? `ACTIVÉ (${usd(status.amountUSD)})` : 'DÉSACTIVÉ (publication gratuite)'}</strong>
            {' · '}{status.quarter}. L'Administrateur ou le Chef d'entreprise le décide <strong>au début ou à la fin de chaque trimestre</strong> (les 15 premiers et 15 derniers jours).
          </p>
          {status.dueNow && <p className="mt-2 flex items-center gap-1 text-xs font-black text-amber-900"><BellRing className="h-4 w-4" /> {status.windowKind === 'début' ? 'Début' : 'Fin'} de trimestre : rien n'a été décidé depuis l'ouverture de cette période. Confirmez l'état voulu pour {status.quarter}.</p>}
        </div>
        <div className="flex flex-wrap gap-2">
        {status.dueNow && <button type="button" disabled={busy} onClick={() => change(status.enabled)} className="inline-flex items-center gap-1 rounded-lg border border-amber-700 bg-white px-3 py-2 text-xs font-black text-amber-900 disabled:opacity-50">Maintenir l'état actuel</button>}
        <button type="button" disabled={busy} onClick={() => change()} className={`inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-black text-white disabled:opacity-50 ${next ? 'bg-emerald-700' : 'bg-slate-800'}`}>
          {next ? <ToggleRight className="h-4 w-4" /> : <ToggleLeft className="h-4 w-4" />} {next ? 'Activer le paiement' : 'Désactiver le paiement'}
        </button>
        </div>
      </div>
      <label className="mt-3 block text-[11px] font-bold text-slate-700">Motif (facultatif, gardé dans le journal d'audit)
        <input value={reason} maxLength={200} onChange={e => setReason(e.target.value)} placeholder="Ex. : promotion de fin d'année" className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs" />
      </label>
      <p className="mt-2 text-[11px] text-slate-500">Le montant se règle dans Administration → Tarifs. Une confirmation d'identité (mot de passe et code de double authentification) est demandée.</p>
      {status.history.length > 0 && (
        <details className="mt-2 text-xs text-slate-700">
          <summary className="cursor-pointer font-bold">Décisions précédentes ({status.history.length})</summary>
          <ul className="mt-1 space-y-0.5">
            {status.history.map((h, i) => (
              <li key={i}>{when(h.at)} — {h.confirmed ? `maintenu ${h.enabled ? 'activé' : 'désactivé'}` : h.enabled ? `activé (${usd(h.amountUSD)})` : 'désactivé'} par {h.by} ({ROLE[h.byRole] || h.byRole}) — {h.quarter}{h.outsideWindow ? ', hors période' : h.window ? `, ${h.window} de trimestre` : ''}{h.reason ? ` — ${h.reason}` : ''}</li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
};
