// Ventes en ligne vues par l'administrateur ou l'organisateur : commandes des clients et leur paiement.
import React, { useMemo, useState } from 'react';
import type { OnlineOrder, OrderStats, OrderStatus } from '../lib/api';
import type { TicketingEvent } from '../types';
import { formatDateTime } from '../utils/format';

export const ORDER_STATUS: Record<OrderStatus, [string, string]> = {
  pending: ['En attente de paiement', 'border-amber-300 bg-amber-50 text-amber-900'],
  paid: ['Payée', 'border-emerald-300 bg-emerald-50 text-emerald-900'],
  failed: ['Échouée', 'border-rose-300 bg-rose-50 text-rose-900'],
  expired: ['Expirée', 'border-slate-300 bg-slate-100 text-slate-700'],
  refund_required: ['À rembourser', 'border-rose-500 bg-rose-100 text-rose-950'],
  refunded: ['Remboursée', 'border-sky-300 bg-sky-50 text-sky-900'],
};

/** Libellé et couleur d'un statut ; un statut inconnu (version future du serveur) ne casse pas l'affichage. */
export const orderStatusOf = (s: string): [string, string] => (ORDER_STATUS as Record<string, [string, string]>)[s] || [s, 'border-slate-300 bg-slate-100 text-slate-700'];

export const formatAmount = (amount: number, currency: 'USD' | 'CDF') =>
  currency === 'CDF' ? `${Math.round(amount).toLocaleString('fr-FR')} FC` : `${amount.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`;

interface Props {
  orders: OnlineOrder[];
  /** Totaux calculés par le serveur sur TOUTES les commandes (la liste peut être tronquée). */
  stats?: OrderStats;
  events: TicketingEvent[];
  /** Interroge à nouveau la passerelle pour une commande (paiement tardif, retour perdu). */
  onCheck?: (orderId: string) => void;
}

export const OnlineOrdersView: React.FC<Props> = ({ orders, stats: serverStats, events, onCheck }) => {
  const [status, setStatus] = useState<'all' | OrderStatus>('all');
  const [eventId, setEventId] = useState('all');
  const [query, setQuery] = useState('');

  const stats = useMemo(() => {
    const paid = orders.filter(o => o.status === 'paid');
    return {
      paid: serverStats?.paid ?? paid.length,
      tickets: serverStats?.tickets ?? paid.reduce((n, o) => n + o.quantity, 0),
      totalUSD: serverStats?.totalUSD ?? paid.filter(o => !o.testMode).reduce((n, o) => n + o.totalUSD, 0),
      pending: serverStats?.pending ?? orders.filter(o => o.status === 'pending').length,
      failed: serverStats?.failed ?? orders.filter(o => o.status === 'failed' || o.status === 'expired').length,
      refund: orders.filter(o => o.status === 'refund_required'),
    };
  }, [orders, serverStats]);

  const q = query.trim().toLowerCase();
  const shown = orders
    .filter(o => status === 'all' || o.status === status)
    .filter(o => eventId === 'all' || o.eventId === eventId)
    .filter(o => !q || `${o.reference} ${o.userName} ${o.userPhone} ${o.payPhone || ''} ${o.holderNames.join(' ')}`.toLowerCase().includes(q))
    .slice(0, 300);

  const card = 'rounded-2xl border-2 border-sky-200 bg-white p-4 shadow-sm';
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className={card}><p className="text-[11px] font-bold uppercase text-slate-500">Commandes payées</p><p className="text-2xl font-black text-emerald-800">{stats.paid}</p><p className="text-xs text-slate-500">{stats.tickets} billet(s)</p></div>
        <div className={card}><p className="text-[11px] font-bold uppercase text-slate-500">Encaissé en ligne</p><p className="text-2xl font-black text-slate-900">{stats.totalUSD.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} $</p><p className="text-xs text-slate-500">hors paiements de test</p></div>
        <div className={card}><p className="text-[11px] font-bold uppercase text-slate-500">En attente</p><p className="text-2xl font-black text-amber-800">{stats.pending}</p><p className="text-xs text-slate-500">places réservées 15 à 20 min</p></div>
        <div className={card}><p className="text-[11px] font-bold uppercase text-slate-500">Échouées / expirées</p><p className="text-2xl font-black text-slate-700">{stats.failed}</p><p className="text-xs text-slate-500">aucun billet émis</p></div>
      </div>

      {stats.refund.length > 0 && (
        <div role="alert" className="rounded-2xl border-2 border-rose-500 bg-rose-50 p-4 text-sm text-rose-950">
          <p className="font-black">{stats.refund.length} paiement(s) reçu(s) sans place disponible : à rembourser au client.</p>
          <ul className="mt-1 list-disc pl-5 text-xs">
            {stats.refund.map(o => <li key={o.id}>{o.reference} — {o.userName} ({o.payPhone ? `+${o.payPhone}` : o.userPhone}) — {formatAmount(o.amount, o.currency)}</li>)}
          </ul>
        </div>
      )}

      <div className={`${card} space-y-3`}>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select aria-label="Filtrer par statut" value={status} onChange={e => setStatus(e.target.value as typeof status)} className="rounded-lg border-2 border-slate-300 px-2 py-1.5 font-semibold">
            <option value="all">Tous les statuts</option>
            {(Object.keys(ORDER_STATUS) as OrderStatus[]).map(s => <option key={s} value={s}>{ORDER_STATUS[s][0]}</option>)}
          </select>
          <select aria-label="Filtrer par événement" value={eventId} onChange={e => setEventId(e.target.value)} className="rounded-lg border-2 border-slate-300 px-2 py-1.5 font-semibold max-w-xs">
            <option value="all">Tous les événements</option>
            {events.map(e => <option key={e.id} value={e.id}>{e.title}</option>)}
          </select>
          <input aria-label="Rechercher une commande" placeholder="Référence, nom, téléphone…" value={query} onChange={e => setQuery(e.target.value)} className="rounded-lg border-2 border-slate-300 px-2 py-1.5 w-60" />
          <span className="ml-auto text-slate-500">{shown.length} commande(s)</span>
        </div>
        {shown.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">Aucune commande en ligne{orders.length ? ' pour ces filtres' : ' pour le moment'}.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-left text-slate-500 border-b border-slate-200">
                <tr><th className="py-2">Référence</th><th>Date</th><th>Client</th><th>Événement</th><th>Billets</th><th className="text-right">Montant</th><th className="pl-4">Paiement</th><th>Statut</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shown.map(o => (
                  <tr key={o.id} className="align-top">
                    <td className="py-2 font-mono font-bold">{o.reference}{o.testMode && <span className="ml-1 rounded bg-amber-200 px-1 text-[10px] text-amber-900">TEST</span>}</td>
                    <td className="whitespace-nowrap">{formatDateTime(o.createdAt)}</td>
                    <td><span className="font-semibold text-slate-900">{o.userName}</span><br /><span className="font-mono text-slate-500">{o.userPhone}</span></td>
                    <td>{o.eventTitle}</td>
                    <td>{o.quantity} × {o.tierName}{o.discountLabel ? <><br /><span className="text-slate-500">{o.discountLabel}</span></> : null}</td>
                    <td className="text-right font-mono font-bold whitespace-nowrap">{formatAmount(o.amount, o.currency)}</td>
                    <td className="whitespace-nowrap pl-4">{o.provider === 'gratuit' ? 'Gratuit' : o.method === 'card' ? 'Carte bancaire' : `Mobile Money${o.payPhone ? ` +${o.payPhone}` : ''}`}</td>
                    <td>
                      <span className={`inline-block rounded-md border px-1.5 py-0.5 font-bold ${orderStatusOf(o.status)[1]}`}>{orderStatusOf(o.status)[0]}</span>
                      {o.failureReason && o.status !== 'paid' && <p className="mt-0.5 max-w-[14rem] text-[11px] text-slate-500">{o.failureReason}</p>}
                      {o.gatewayUncertain && o.status !== 'paid' && <p className="mt-0.5 max-w-[14rem] text-[11px] font-semibold text-amber-800">Réponse de la passerelle non reçue : vérifiez dans l'espace marchand ({o.reference}).</p>}
                      {onCheck && (o.status === 'pending' || o.status === 'expired') && o.provider !== 'simulation' && o.provider !== 'gratuit' && (
                        <button type="button" onClick={() => onCheck(o.id)} className="mt-1 block rounded-md border border-slate-400 px-1.5 py-0.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100">Vérifier le paiement</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
