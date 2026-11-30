// src/components/InvitationRevenueView.tsx — « Revenus invitations » (3.0.0), pour le Chef d'entreprise et l'administrateur.
// Combien rapportent les invitations payantes des hôtes : total, par événement associé et par créateur (nom, téléphone,
// avec ou sans compte, KYC), par jour. Les paiements simulés (mode test) sont comptés à part. Lecture seule + export CSV.
import React, { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Download, Users, Wallet } from 'lucide-react';
import { api, ApiError, type InvitationsTabStatus, type PublishFeeStatus } from '../lib/api';
import { PublishFeeCard } from './PublishFeeCard';
import { InvitationsTabCard } from './InvitationsTabCard';

interface Props { onNotify: (type: 'success' | 'error', message: string) => void; publishFee?: PublishFeeStatus; invitationsTab?: InvitationsTabStatus; role?: 'admin' | 'ceo'; onChanged?: () => void }
interface EventRow { id: string; code: string; title: string; category: string; eventDate: string; status: string; creatorName: string; creatorPhone: string; creatorGuest: boolean; orders: number; invitations: number; revenueUSD: number; confirmed: number; declined: number; pending: number; present: number }
interface CreatorRow { id: string; name: string; phone: string; guest: boolean; kyc: string; events: number; orders: number; invitations: number; revenueUSD: number; firstAt: string; lastAt: string }
interface Revenue {
  priceUSD: number; generatedAt: string;
  totals: { revenueUSD: number; testRevenueUSD: number; paidOrders: number; invitations: number; pendingUSD: number; refundDueUSD: number; failedOrders: number; events: number; creators: number; guestCreators: number; accountCreators: number };
  events: EventRow[]; creators: CreatorRow[]; days: Array<{ day: string; revenueUSD: number; invitations: number }>;
}

const usd = (n: number) => `${n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`;
const STATUS: Record<string, string> = { upcoming: 'À venir', live: 'En cours', completed: 'Terminé', cancelled: 'Annulé', deleted: 'Supprimé' };
const KYC: Record<string, string> = { none: 'Sans KYC', pending: 'KYC en attente', verified: 'KYC vérifié', approved: 'KYC vérifié', rejected: 'KYC refusé', expired: 'KYC expiré' };
const field = 'rounded border border-slate-300 px-2 py-1 text-xs';
const day = (iso: string) => String(iso).slice(0, 10).split('-').reverse().join('/');

export const InvitationRevenueView: React.FC<Props> = ({ onNotify, publishFee, invitationsTab, role = 'admin', onChanged }) => {
  const [range, setRange] = useState({ from: '', to: '' });
  const [data, setData] = useState<Revenue | null>(null);
  const [view, setView] = useState<'events' | 'creators'>('events');
  const [busy, setBusy] = useState(false);

  const query = useCallback(() => {
    const p = new URLSearchParams();
    if (range.from) p.set('from', range.from);
    if (range.to) p.set('to', range.to);
    const s = p.toString();
    return s ? `?${s}` : '';
  }, [range]);

  const load = useCallback(async () => {
    setBusy(true);
    try { setData(await api<Revenue>('GET', `/api/invitations/revenue${query()}`)); }
    catch (e) { onNotify('error', e instanceof ApiError ? e.message : 'Revenus des invitations indisponibles.'); }
    finally { setBusy(false); }
  }, [query, onNotify]);
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const t = data?.totals;
  const maxDay = Math.max(0.01, ...(data?.days || []).map(d => d.revenueUSD));
  return (
    <div className="space-y-4">
      <header>
        <h2 className="flex items-center gap-2 text-lg font-black text-slate-900"><Wallet className="h-5 w-5" /> Revenus des invitations</h2>
        <p className="text-xs text-slate-600">Invitations numériques payantes des hôtes ({data ? usd(data.priceUSD) : '0,60 $'} par invitation, payées avant émission) : ce qu'elles rapportent, les événements associés et leurs créateurs.</p>
      </header>

      <InvitationsTabCard status={invitationsTab} role={role} onNotify={onNotify} onChanged={() => { onChanged?.(); load(); }} />

      <PublishFeeCard status={publishFee} onNotify={onNotify} onChanged={() => { onChanged?.(); load(); }} />

      <form className="flex flex-wrap items-end gap-2" onSubmit={e => { e.preventDefault(); load(); }}>
        <label className="text-[11px] font-bold text-slate-700">Du<input type="date" className={`${field} ml-1`} value={range.from} onChange={e => setRange({ ...range, from: e.target.value })} /></label>
        <label className="text-[11px] font-bold text-slate-700">Au<input type="date" className={`${field} ml-1`} value={range.to} onChange={e => setRange({ ...range, to: e.target.value })} /></label>
        <button type="submit" disabled={busy} className="rounded bg-slate-900 px-3 py-1 text-xs font-bold text-white disabled:opacity-50">Afficher</button>
        <a href={`/api/invitations/revenue.csv${query()}`} className="inline-flex items-center gap-1 rounded border border-slate-300 px-3 py-1 text-xs font-bold text-slate-800"><Download className="h-3.5 w-3.5" /> Export CSV</a>
      </form>

      {t && (
        <>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            <Kpi label="Revenu des invitations" value={usd(t.revenueUSD)} sub={`${t.paidOrders} commande(s) payée(s)`} strong />
            <Kpi label="Invitations vendues" value={t.invitations.toLocaleString('fr-FR')} sub={`${t.events} événement(s)`} />
            <Kpi label="Créateurs" value={String(t.creators)} sub={`${t.guestCreators} sans compte · ${t.accountCreators} avec compte`} />
            <Kpi label="En attente de paiement" value={usd(t.pendingUSD)} sub={t.refundDueUSD > 0 ? `À rembourser : ${usd(t.refundDueUSD)}` : `${t.failedOrders} échec(s)`} warn={t.refundDueUSD > 0} />
          </div>
          {t.testRevenueUSD > 0 && <p role="status" className="rounded border border-amber-300 bg-amber-50 p-2 text-[11px] font-semibold text-amber-900">Paiements simulés (mode test) : {usd(t.testRevenueUSD)}, non comptés dans le revenu ci-dessus.</p>}

          {data!.days.length > 0 && (
            <section aria-label="Revenu par jour" className="rounded-lg border border-slate-200 bg-white p-3">
              <h3 className="mb-2 flex items-center gap-1 text-xs font-black text-slate-800"><CalendarDays className="h-3.5 w-3.5" /> Revenu par jour</h3>
              <ul className="space-y-1">
                {data!.days.slice(-14).map(d => (
                  <li key={d.day} className="flex items-center gap-2 text-[11px]">
                    <span className="w-20 shrink-0 text-slate-600">{day(d.day)}</span>
                    <span className="h-3 rounded bg-emerald-500" style={{ width: `${Math.max(2, (d.revenueUSD / maxDay) * 100)}%`, maxWidth: '70%' }} aria-hidden />
                    <span className="font-bold text-slate-900">{usd(d.revenueUSD)}</span><span className="text-slate-500">({d.invitations})</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div role="tablist" className="flex gap-2">
            {([['events', 'Par événement', CalendarDays], ['creators', 'Par créateur', Users]] as const).map(([k, label, Icon]) => (
              <button key={k} role="tab" aria-selected={view === k} onClick={() => setView(k)} className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold ${view === k ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-700'}`}><Icon className="h-3.5 w-3.5" /> {label}</button>
            ))}
          </div>

          {view === 'events' ? (
            <div className="scroll-x rounded-lg border border-slate-200 bg-white">
              <table className="w-full min-w-[820px] text-left text-[11px]">
                <thead className="bg-slate-50 text-slate-600"><tr>
                  <th className="p-2">Événement</th><th className="p-2">Date</th><th className="p-2">Créateur</th><th className="p-2 text-right">Invitations</th><th className="p-2 text-right">Revenu</th><th className="p-2 text-right">Confirmées</th><th className="p-2 text-right">Déclinées</th><th className="p-2 text-right">Présentes</th>
                </tr></thead>
                <tbody>
                  {data!.events.map(e => (
                    <tr key={e.id} className="border-t border-slate-100">
                      <td className="p-2"><b className="text-slate-900">{e.title}</b><br /><span className="text-slate-500">{e.code} · {e.category} · {STATUS[e.status] || e.status}</span></td>
                      <td className="p-2">{day(e.eventDate)}</td>
                      <td className="p-2">{e.creatorName}<br /><span className="text-slate-500">{e.creatorPhone}{e.creatorGuest ? ' · sans compte' : ''}</span></td>
                      <td className="p-2 text-right">{e.invitations}</td>
                      <td className="p-2 text-right font-black text-slate-900">{usd(e.revenueUSD)}</td>
                      <td className="p-2 text-right">{e.confirmed}</td><td className="p-2 text-right">{e.declined}</td><td className="p-2 text-right">{e.present}</td>
                    </tr>
                  ))}
                  {!data!.events.length && <tr><td colSpan={8} className="p-4 text-center text-slate-500">Aucune invitation payée sur cette période.</td></tr>}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="scroll-x rounded-lg border border-slate-200 bg-white">
              <table className="w-full min-w-[760px] text-left text-[11px]">
                <thead className="bg-slate-50 text-slate-600"><tr>
                  <th className="p-2">Créateur</th><th className="p-2">Téléphone</th><th className="p-2">Statut</th><th className="p-2 text-right">Événements</th><th className="p-2 text-right">Invitations</th><th className="p-2 text-right">Revenu</th><th className="p-2">Dernier achat</th>
                </tr></thead>
                <tbody>
                  {data!.creators.map(c => (
                    <tr key={c.id} className="border-t border-slate-100">
                      <td className="p-2 font-bold text-slate-900">{c.name}</td><td className="p-2">{c.phone}</td>
                      <td className="p-2">{c.guest ? 'Sans compte' : 'Avec compte'} · {KYC[c.kyc] || c.kyc}</td>
                      <td className="p-2 text-right">{c.events}</td><td className="p-2 text-right">{c.invitations}</td>
                      <td className="p-2 text-right font-black text-slate-900">{usd(c.revenueUSD)}</td><td className="p-2">{day(c.lastAt)}</td>
                    </tr>
                  ))}
                  {!data!.creators.length && <tr><td colSpan={7} className="p-4 text-center text-slate-500">Aucun créateur sur cette période.</td></tr>}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-[10px] text-slate-500">Les noms et téléphones des créateurs sont des données personnelles : cette consultation est enregistrée au journal d'audit.</p>
        </>
      )}
      {!data && busy && <p className="text-xs text-slate-500">Chargement…</p>}
    </div>
  );
};

const Kpi: React.FC<{ label: string; value: string; sub?: string; strong?: boolean; warn?: boolean }> = ({ label, value, sub, strong, warn }) => (
  <div className={`rounded-lg border p-3 ${strong ? 'border-emerald-300 bg-emerald-50' : warn ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-white'}`}>
    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-600">{label}</p>
    <p className="text-xl font-black text-slate-900">{value}</p>
    {sub && <p className="text-[10px] text-slate-600">{sub}</p>}
  </div>
);
