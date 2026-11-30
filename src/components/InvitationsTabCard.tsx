// src/components/InvitationsTabCard.tsx — interrupteur de l'onglet « Invitations » du SITE PUBLIC (3.10.93).
// Seuls l'Administrateur et le Chef d'entreprise le voient. Désactivé : l'onglet disparaît du site et plus aucun nouvel hôte, événement
// d'hôte ni commande n'est accepté (les invitations déjà envoyées restent valables au portique). L'onglet « Invitations offertes » des
// organisateurs n'est pas concerné.
//   - Désactivé par le Chef d'entreprise : lui seul peut le réactiver.
//   - Désactivé par l'Administrateur : il peut demander la réactivation ; elle ne prend effet qu'une fois validée par le Chef d'entreprise.
import React, { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, Hourglass, XCircle } from 'lucide-react';
import { ApiError, op, type InvitationsTabStatus } from '../lib/api';

type Action = 'disable' | 'enable' | 'approve' | 'reject' | 'withdraw';
interface Props { status?: InvitationsTabStatus; role: 'admin' | 'ceo'; onChanged: () => void; onNotify: (type: 'success' | 'error', message: string) => void }

const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '');
const WHO: Record<string, string> = { admin: 'l\'Administrateur', ceo: 'le Chef d\'entreprise' };
const ROLE: Record<string, string> = { admin: 'Administrateur', ceo: 'Chef d\'entreprise' };
const DONE: Record<Action, string> = {
  disable: 'Onglet Invitations du site désactivé : il n\'est plus visible des visiteurs.',
  enable: 'Demande de réactivation envoyée : elle attend la validation du Chef d\'entreprise.',
  approve: 'Réactivation validée : l\'onglet Invitations du site est de nouveau visible.',
  reject: 'Demande refusée : l\'onglet reste désactivé.',
  withdraw: 'Demande retirée.',
};

export const InvitationsTabCard: React.FC<Props> = ({ status, role, onChanged, onNotify }) => {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  if (!status) return null;
  const on = status.enabled;
  const run = async (action: Action) => {
    setBusy(true);
    try {
      const r = await op<InvitationsTabStatus>('PUT', '/api/settings/invitations-tab', { action, reason: reason.trim() || undefined });
      setReason('');
      onNotify('success', action === 'enable' && role === 'ceo' && r.enabled ? 'Onglet Invitations du site réactivé.' : DONE[action]);
      onChanged();
    } catch (e) { onNotify('error', e instanceof ApiError ? e.message : 'Changement impossible.'); } finally { setBusy(false); }
  };
  const btn = 'inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-black disabled:opacity-50';
  const waitingForCeo = !on && !!status.pending;
  const cardTone = status.canApprove ? 'border-amber-400 bg-amber-50' : on ? 'border-slate-200 bg-white' : 'border-slate-300 bg-slate-50';
  return (
    <section className={`rounded-xl border p-4 ${cardTone}`} aria-label="Onglet Invitations du site public : activer ou désactiver">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 max-w-3xl">
          <h3 className="flex items-center gap-2 text-sm font-black text-slate-950">{on ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />} Onglet « Invitations » du site public</h3>
          <p className="mt-1 text-xs text-slate-700">
            État actuel : <strong className={on ? 'text-emerald-700' : 'text-rose-700'}>{on ? 'ACTIF (visible des visiteurs du site)' : 'DÉSACTIVÉ (masqué, aucune nouvelle commande possible)'}</strong>.
            {' '}Seuls l'Administrateur et le Chef d'entreprise peuvent le changer. Les invitations déjà envoyées restent valables à l'entrée ; l'onglet « Invitations offertes » des organisateurs n'est pas touché.
          </p>
          {!on && (
            <p className="mt-2 text-xs text-slate-800">
              Désactivé par <strong>{status.offByName || (status.offBy ? ROLE[status.offBy] : '—')}</strong> ({status.offBy ? ROLE[status.offBy] : '—'}) le {when(status.offAt)}{status.offReason ? ` — « ${status.offReason} »` : ''}.{' '}
              {status.offBy === 'ceo' ? 'Seul le Chef d\'entreprise peut le réactiver.' : 'L\'Administrateur peut demander la réactivation ; le Chef d\'entreprise la valide.'}
            </p>
          )}
          {waitingForCeo && status.pending && (
            <p className="mt-2 flex items-start gap-1 text-xs font-bold text-amber-900"><Hourglass className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Réactivation demandée par {status.pending.by} le {when(status.pending.at)}{status.pending.reason ? ` — « ${status.pending.reason} »` : ''}. {role === 'ceo' ? 'À valider par vous.' : 'En attente de la validation du Chef d\'entreprise.'}</span></p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {status.canDisable && <button type="button" disabled={busy} onClick={() => run('disable')} className={`${btn} bg-slate-800 text-white`}><EyeOff className="h-4 w-4" /> Désactiver l'onglet</button>}
          {status.canEnable && <button type="button" disabled={busy} onClick={() => run('enable')} className={`${btn} bg-emerald-700 text-white`}><Eye className="h-4 w-4" /> {role === 'ceo' ? 'Réactiver l\'onglet' : 'Demander la réactivation'}</button>}
          {status.canApprove && <button type="button" disabled={busy} onClick={() => run('approve')} className={`${btn} bg-emerald-700 text-white`}><CheckCircle2 className="h-4 w-4" /> Valider la réactivation</button>}
          {status.canApprove && <button type="button" disabled={busy} onClick={() => run('reject')} className={`${btn} border border-rose-400 bg-white text-rose-800`}><XCircle className="h-4 w-4" /> Refuser</button>}
          {status.canWithdraw && <button type="button" disabled={busy} onClick={() => run('withdraw')} className={`${btn} border border-slate-400 bg-white text-slate-800`}>Retirer ma demande</button>}
        </div>
      </div>
      {(status.canDisable || status.canEnable || status.canApprove || status.canWithdraw) && (
        <label className="mt-3 block text-[11px] font-bold text-slate-700">Motif (facultatif, gardé dans le journal d'audit)
          <input value={reason} maxLength={200} onChange={e => setReason(e.target.value)} placeholder="Ex. : vérification en cours avant le prochain événement" className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs" />
        </label>
      )}
      <p className="mt-2 text-[11px] text-slate-500">Une confirmation d'identité (mot de passe et code de double authentification) est demandée à chaque changement.</p>
      {!!status.history?.length && (
        <details className="mt-2 text-xs text-slate-700">
          <summary className="cursor-pointer font-bold">Décisions précédentes ({status.history.length})</summary>
          <ul className="mt-1 space-y-0.5">
            {status.history.map((h, i) => <li key={i}>{when(h.at)} — {h.action} par {h.by} ({ROLE[h.byRole] || WHO[h.byRole] || h.byRole}){h.reason ? ` — « ${h.reason} »` : ''}</li>)}
          </ul>
        </details>
      )}
    </section>
  );
};
