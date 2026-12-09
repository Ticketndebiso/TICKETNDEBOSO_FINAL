// src/utils/todo.ts — ce qui attend une décision de la personne connectée (3.10.93).
// Alimente les pastilles de la navigation groupée et les blocs « À décider » des tableaux de bord.
import { PAYOUT_STEPS, type ServerState, type ServerUser } from '../lib/api';

export interface Todo {
  /** Reversements dont c'est le tour de cette personne (circuit de validation). */
  payoutsMine: number;
  /** Reversements en cours de validation, toutes étapes confondues. */
  payoutsOpen: number;
  /** Admin financier : coordonnées de transfert à vérifier. */
  toVerify: number;
  /** Membres de l'équipe à confirmer (hors administrateur). */
  members: number;
  /** Remboursements clients à effectuer (Admin financier, administrateur). */
  refunds: number;
  /** Chef d'entreprise : demande de réactivation de l'onglet Invitations du site à valider. */
  invitationsRequest: number;
  /** Administrateur ou Chef d'entreprise : décision trimestrielle sur le paiement de publication. */
  publishFee: number;
  /** Administrateur : événements dont la fin a été signalée et qui restent à déclarer clos. */
  toClose: number;
  /** Chef d'entreprise et administrateur : événements à venir très en retard sur leur remplissage. */
  atRisk: number;
  /** Administrateur et équipe de validation : pièces justificatives d'établissements à examiner. */
  pieces: number;
}

export function todoOf(state: ServerState, user: ServerUser): Todo {
  const role = user.role;
  const payouts = state.payouts || [];
  const stepRole = (status: string) => PAYOUT_STEPS.find(s => s.status === status)?.role;
  const isTeam = role === 'ceo' || role === 'commercial' || role === 'finance';
  const payoutsMine = (isTeam || role === 'admin') ? payouts.filter(p => stepRole(p.status) === role).length : 0;
  const payoutsOpen = payouts.filter(p => !!stepRole(p.status)).length;
  const toVerify = role === 'finance' ? (state.users || []).filter(u => u.role === 'organizer' && u.payoutInfo && !u.payoutInfo.verifiedAt).length : 0;
  const members = (isTeam && state.team)
    ? (['ceo', 'commercial', 'finance'] as const).reduce((s, r) => s + (state.team![r] || []).filter(m => m.pending).length, 0)
    : 0;
  const refunds = (role === 'finance' || role === 'admin') ? (state.refunds || []).filter(r => r.status === 'refund_required').length : 0;
  const invitationsRequest = role === 'ceo' && state.settings.invitationsTab?.canApprove && state.settings.invitationsTab?.pending ? 1 : 0;
  const publishFee = (role === 'admin' || role === 'ceo') && state.settings.publishFee?.dueNow ? 1 : 0;
  const toClose = role === 'admin' ? (state.events || []).filter(e => e.endSignaled && !e.closed).length : 0;
  const atRisk = (role === 'ceo' || role === 'admin') ? (state.analytics?.events || []).filter(e => e.risk === 'high').length : 0;
  const pieces = (role === 'admin' || isTeam) ? Object.values(state.piecesSummary || {}).reduce((s, x) => s + (x.pending || 0), 0) : 0;
  return { payoutsMine, payoutsOpen, toVerify, members, refunds, invitationsRequest, publishFee, toClose, atRisk, pieces };
}

/** Pastille de chaque onglet (nombre d'éléments en attente), pour la navigation groupée. */
export function tabBadges(state: ServerState, user: ServerUser, adminTodo: number): Record<string, number> {
  const t = todoOf(state, user);
  const b: Record<string, number> = {};
  if (user.role === 'admin') {
    b.admin = adminTodo;
    b.finance = t.payoutsMine + t.refunds;
    b.dashboard = adminTodo + t.payoutsMine + t.toClose;
    b['inv-revenue'] = t.publishFee;
    b.dossiers = t.pieces;
  } else if (user.role === 'support') {
    b['support-chat'] = state.chatUnread || 0;
  } else if (user.role === 'ceo') {
    b.finance = t.payoutsMine + t.members;
    b['inv-revenue'] = t.invitationsRequest + t.publishFee;
    b['ceo-home'] = t.payoutsMine + t.members + t.invitationsRequest + t.publishFee;
    b.dossiers = t.pieces;
  } else if (user.role === 'commercial') {
    b.finance = t.payoutsMine + t.members;
    b.dossiers = t.pieces;
  } else if (user.role === 'finance') {
    b.finance = t.payoutsMine + t.toVerify + t.members + t.refunds;
    b.dossiers = t.pieces;
  }
  for (const k of Object.keys(b)) if (!b[k]) delete b[k];
  return b;
}
