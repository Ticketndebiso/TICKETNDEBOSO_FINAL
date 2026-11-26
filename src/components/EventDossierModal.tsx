// src/components/EventDossierModal.tsx — « Dossier de l'événement » (3.10.92).
// S'ouvre au clic sur un événement (en cours ou passé) pour l'administrateur, le Chef d'entreprise, l'Admin financier,
// le Responsable commercial et l'organisateur (ses propres événements). Toute l'administration de l'événement sur un
// seul écran : ventes par canal et par catégorie, entrées aux portiques, commissions, demandes de reversement avec
// leur circuit de validation, remboursements, espèces du guichet, clôture et historique.
// Les chiffres sont calculés par le serveur (GET /api/events/:id/dossier) : l'équipe n'a pas les billets en mémoire,
// et aucun nom d'acheteur ne lui est transmis (initiales seulement ; noms complets pour l'Admin financier).
import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Banknote, CalendarDays, CheckCircle2, Clock, Flag, History, Info, Landmark, Lock, MapPin, Percent, RefreshCw, ScanLine, Ticket, Undo2, User, Wallet, X } from 'lucide-react';
import { api, PAYOUT_STATUS_LABEL, TEAM_LABEL } from '../lib/api';
import type { EventDossier } from '../lib/api';

interface Props {
  eventId: string;
  money: (usd: number) => string;
  onClose: () => void;
}

type Section = 'resume' | 'ventes' | 'portiques' | 'commissions' | 'reversements' | 'remboursements' | 'historique';

const dt = (iso?: string | null) => (iso ? new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
const dayOnly = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' }) : '—');
const tm = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const nf = (n: number) => n.toLocaleString('fr-FR');
const ROLE_FR: Record<string, string> = { ...TEAM_LABEL, admin: 'Administrateur', organizer: 'Organisateur', agent: 'Agent de portique', finance: 'Admin financier' };

const Tile: React.FC<{ icon: React.ReactNode; label: string; value: string; sub?: string; tone?: string }> = ({ icon, label, value, sub, tone = 'text-slate-900' }) => (
  <div className="rounded-2xl border border-slate-200 bg-white p-3">
    <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">{icon}{label}</p>
    <p className={`mt-1 font-mono text-lg font-black ${tone}`}>{value}</p>
    {sub && <p className="text-[11px] text-slate-500">{sub}</p>}
  </div>
);

const Bar: React.FC<{ pct: number; label: string; color?: string }> = ({ pct, label, color = 'bg-sky-600' }) => (
  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200" role="img" aria-label={`${label} ${Math.round(pct)} %`}>
    <span className={`block h-full rounded-full ${color}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
  </div>
);

const Empty: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="rounded-xl border-2 border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">{children}</p>
);

const ALERT_CLS = { danger: 'border-rose-300 bg-rose-50 text-rose-900', warn: 'border-amber-300 bg-amber-50 text-amber-900', info: 'border-sky-300 bg-sky-50 text-sky-900' } as const;

function stageOf(d: EventDossier): { label: string; cls: string } {
  const e = d.event;
  if (e.cancelled) return { label: 'Annulé', cls: 'border-rose-400 bg-rose-50 text-rose-900' };
  if (e.closed) return { label: 'Clos', cls: 'border-emerald-300 bg-emerald-50 text-emerald-900' };
  if (e.endSignaled) return { label: 'Fin signalée, clôture à faire', cls: 'border-sky-300 bg-sky-50 text-sky-900' };
  if (e.isPast) return { label: 'Passé, fin à signaler', cls: 'border-amber-300 bg-amber-50 text-amber-900' };
  return { label: 'En cours / à venir', cls: 'border-slate-300 bg-white text-slate-700' };
}

export const EventDossierModal: React.FC<Props> = ({ eventId, money, onClose }) => {
  const [d, setD] = useState<EventDossier | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [section, setSection] = useState<Section>('resume');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const r = await api<{ result: EventDossier }>('GET', `/api/events/${encodeURIComponent(eventId)}/dossier`);
      setD(r.result);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Dossier indisponible.');
    } finally { setLoading(false); }
  }, [eventId]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const onKey = (k: KeyboardEvent) => { if (k.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const sections: Array<{ id: Section; label: string; badge?: number }> = d ? [
    { id: 'resume', label: 'Résumé' },
    { id: 'ventes', label: 'Ventes' },
    { id: 'portiques', label: 'Portiques' },
    { id: 'commissions', label: 'Commissions' },
    { id: 'reversements', label: 'Reversements', badge: d.payouts.filter(p => ['pending', 'ceo_approved', 'commercial_approved', 'admin_approved'].includes(p.status)).length },
    { id: 'remboursements', label: 'Remboursements et espèces', badge: d.refunds.toDo + (d.cash.notDepositedUSD > 0 ? 1 : 0) },
    { id: 'historique', label: 'Historique' },
  ] : [];

  const st = d ? stageOf(d) : null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/60 p-2 sm:p-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={d ? `Dossier de l'événement ${d.event.title}` : 'Dossier de l\'événement'} className="relative w-full max-w-4xl space-y-4 rounded-2xl bg-slate-50 p-3 shadow-xl sm:p-5" onClick={x => x.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Dossier de l'événement{d ? ` · ${d.event.code}` : ''}</p>
            <h2 className="text-lg font-black text-slate-950 sm:text-xl">{d?.event.title || 'Chargement…'}</h2>
            {d && st && (
              <>
                <span className={`mt-1 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${st.cls}`}>
                  {d.event.closed || d.event.cancelled ? <Lock className="h-3 w-3" /> : d.event.endSignaled ? <Flag className="h-3 w-3" /> : <Clock className="h-3 w-3" />} {st.label}
                </span>
                <div className="mt-2 space-y-0.5 text-xs text-slate-700">
                  <p className="flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5 text-rose-700" /> <span className="capitalize">{dayOnly(d.event.eventDate)}</span> · de {tm(d.event.eventDate)} à {tm(d.event.endsAt)}{d.event.endTimeMissing ? ' (heure de fin non saisie : début + 6 h)' : ''}</p>
                  <p className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5 text-rose-700" /> {d.event.venue}{d.event.city ? `, ${d.event.city}` : ''}</p>
                  <p className="flex items-center gap-1.5"><User className="h-3.5 w-3.5 text-rose-700" /> {d.event.organizerName}{d.event.organizerPhone ? ` · ${d.event.organizerPhone}` : ''}</p>
                </div>
              </>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button type="button" onClick={() => void load()} disabled={loading} aria-label="Actualiser le dossier" className="rounded-xl border-2 border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></button>
            <button type="button" autoFocus onClick={onClose} aria-label="Fermer le dossier" className="rounded-xl border-2 border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100"><X className="h-4 w-4" /></button>
          </div>
        </div>

        {error && <p role="alert" className="rounded-xl border-2 border-rose-300 bg-rose-50 p-3 text-xs font-semibold text-rose-900">{error}</p>}
        {!d && loading && <p className="p-6 text-center text-xs text-slate-500">Chargement du dossier…</p>}

        {d && (
          <>
            {d.alerts.length > 0 && (
              <ul className="space-y-1.5" aria-label="Points d'attention">
                {d.alerts.map((a, i) => (
                  <li key={i} className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${ALERT_CLS[a.level]}`}>
                    {a.level === 'info' ? <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />} {a.text}
                  </li>
                ))}
              </ul>
            )}

            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Rubriques du dossier">
              {sections.map(s => (
                <button key={s.id} type="button" role="tab" aria-selected={section === s.id} onClick={() => setSection(s.id)}
                  className={`rounded-xl border-2 px-3 py-1.5 text-xs font-bold ${section === s.id ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'}`}>
                  {s.label}{s.badge ? <span className="ml-1.5 rounded-full bg-rose-600 px-1.5 text-[10px] text-white">{s.badge}</span> : null}
                </button>
              ))}
            </div>

            {section === 'resume' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                  <Tile icon={<Ticket className="h-3.5 w-3.5" />} label="Billets vendus" value={`${nf(d.sales.total.tickets)}`} sub={`${d.sales.fillPercent} % de ${nf(d.sales.capacity)} places`} />
                  <Tile icon={<Banknote className="h-3.5 w-3.5" />} label="Ventes" value={money(d.sales.total.grossUSD)} sub="tous canaux" />
                  <Tile icon={<ScanLine className="h-3.5 w-3.5" />} label="Entrées validées" value={`${nf(d.entries.checkedIn)} / ${nf(d.entries.eligible)}`} sub={`${d.entries.rate} % des billets`} tone="text-emerald-800" />
                  <Tile icon={<Percent className="h-3.5 w-3.5" />} label="Commissions" value={money(d.commission.collectedByPlatformUSD)} sub={`taux ${d.commission.ratePercent} %`} />
                </div>
                <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                  <Tile icon={<Wallet className="h-3.5 w-3.5" />} label="Net organisateur" value={money(d.balances.netUSD)} sub="en ligne + guichet administration" />
                  <Tile icon={<CheckCircle2 className="h-3.5 w-3.5" />} label="Déjà reversé" value={money(d.balances.paidOutUSD)} tone="text-emerald-800" />
                  <Tile icon={<Clock className="h-3.5 w-3.5" />} label="En validation" value={money(d.balances.inProgressUSD)} tone="text-amber-800" />
                  <Tile icon={<Landmark className="h-3.5 w-3.5" />} label="Reste dû" value={money(Math.max(0, d.balances.remainingUSD))} tone="text-sky-800" />
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-3 text-xs text-slate-700">
                  <p className="mb-1 font-bold text-slate-900">Remplissage</p>
                  <Bar pct={d.sales.fillPercent} label="Remplissage" />
                  <p className="mt-2 font-bold text-slate-900">Entrées aux portiques</p>
                  <Bar pct={d.entries.rate} label="Entrées" color="bg-emerald-600" />
                  <ul className="mt-3 space-y-1 text-[11px] text-slate-600">
                    <li>Vente en ligne : {d.event.onlineSale ? 'ouverte' : 'fermée'}{d.event.plan ? ` · formule ${d.event.plan}` : ''}{d.event.admission ? ` · accès ${d.event.admission === 'free' ? 'gratuit' : 'payant'}` : ''}</li>
                    <li>{d.balances.payoutOpen ? 'Reversement ouvert : l\'événement est clos.' : d.balances.closureProblem}</li>
                    {d.event.autoCloseOff && !d.event.closed && !d.event.cancelled && <li>Clôture automatique suspendue par l'administrateur.</li>}
                    {d.event.autoCloseAt && <li>Clôture automatique prévue le {dt(d.event.autoCloseAt)}{d.event.autoCloseOff ? ' (suspendue)' : ''}</li>}
                    {d.event.endSignaled && <li>Fin signalée par {d.event.endSignaled.by} le {dt(d.event.endSignaled.at)}</li>}
                    {d.event.closed && <li>Clos par {d.event.closed.by} le {dt(d.event.closed.at)}</li>}
                    {d.event.cancelled && <li className="font-semibold text-rose-800">Annulé le {dt(d.event.cancelled.at)} : {d.event.cancelled.reason}</li>}
                    {d.event.archived && <li>Événement archivé : billets et scans détaillés dans les archives.</li>}
                  </ul>
                </div>
              </div>
            )}

            {section === 'ventes' && (
              <div className="space-y-3">
                <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                  <table className="w-full text-xs">
                    <caption className="px-3 pt-3 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">Ventes par canal</caption>
                    <thead><tr className="text-left text-[10px] uppercase text-slate-500"><th className="px-3 py-2">Canal</th><th className="px-3 py-2 text-right">Billets</th><th className="px-3 py-2 text-right">Encaissé</th><th className="px-3 py-2 text-right">Commission</th><th className="px-3 py-2 text-right">Net organisateur</th></tr></thead>
                    <tbody>
                      {([['En ligne (argent encaissé par la plateforme)', d.sales.channels.online], ['Guichet de l\'administration (espèces)', d.sales.channels.guichetAdmin], ['Guichet de l\'organisateur (argent chez l\'organisateur)', d.sales.channels.organizer]] as const).map(([l, c]) => (
                        <tr key={l} className="border-t border-slate-200"><td className="px-3 py-2 font-semibold text-slate-800">{l}</td><td className="px-3 py-2 text-right font-mono">{nf(c.tickets)}</td><td className="px-3 py-2 text-right font-mono">{money(c.grossUSD)}</td><td className="px-3 py-2 text-right font-mono">{money(c.commissionUSD)}</td><td className="px-3 py-2 text-right font-mono">{money(c.netUSD)}</td></tr>
                      ))}
                      <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold"><td className="px-3 py-2">Total</td><td className="px-3 py-2 text-right font-mono">{nf(d.sales.total.tickets)}</td><td className="px-3 py-2 text-right font-mono">{money(d.sales.total.grossUSD)}</td><td className="px-3 py-2 text-right font-mono">{money(d.sales.channels.online.commissionUSD + d.sales.channels.guichetAdmin.commissionUSD + d.sales.channels.organizer.commissionUSD)}</td><td className="px-3 py-2 text-right font-mono">{money(d.commission.organizerNetUSD)}</td></tr>
                    </tbody>
                  </table>
                </div>
                <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                  <table className="w-full text-xs">
                    <caption className="px-3 pt-3 text-left text-[11px] font-bold uppercase tracking-wide text-slate-500">Par catégorie de billet</caption>
                    <thead><tr className="text-left text-[10px] uppercase text-slate-500"><th className="px-3 py-2">Catégorie</th><th className="px-3 py-2 text-right">Tarif</th><th className="px-3 py-2 text-right">Places</th><th className="px-3 py-2 text-right">Vendus</th><th className="px-3 py-2 text-right">Émis</th><th className="px-3 py-2 text-right">Invitations</th><th className="px-3 py-2 text-right">Plages</th><th className="px-3 py-2 text-right">Entrés</th><th className="px-3 py-2 text-right">Encaissé</th></tr></thead>
                    <tbody>{d.sales.tiers.map(t => (
                      <tr key={t.name} className="border-t border-slate-200"><td className="px-3 py-2 font-bold text-slate-800">{t.name}</td><td className="px-3 py-2 text-right font-mono">{money(t.priceUSD)}</td><td className="px-3 py-2 text-right font-mono">{nf(t.capacity)}</td><td className="px-3 py-2 text-right font-mono">{nf(t.sold)}</td><td className="px-3 py-2 text-right font-mono">{nf(t.issued)}</td><td className="px-3 py-2 text-right font-mono">{nf(t.invitations)}</td><td className="px-3 py-2 text-right font-mono">{nf(t.batch)}</td><td className="px-3 py-2 text-right font-mono">{nf(t.checkedIn)}</td><td className="px-3 py-2 text-right font-mono">{money(t.grossUSD)}</td></tr>
                    ))}</tbody>
                  </table>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-3 text-xs text-slate-700">
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">Paiements en ligne</p>
                  <p>{nf(d.sales.orders.paid)} commande(s) payée(s) pour {money(d.sales.orders.paidUSD)} · {nf(d.sales.orders.pending)} en attente · {nf(d.sales.orders.failed)} échouée(s) ou expirée(s) · {nf(d.sales.orders.refundRequired)} à rembourser · {nf(d.sales.orders.refunded)} remboursée(s)</p>
                  {Object.keys(d.sales.orders.byMethod).length > 0 && (
                    <ul className="mt-2 grid gap-1 sm:grid-cols-2">{Object.entries(d.sales.orders.byMethod).map(([m, v]) => (
                      <li key={m} className="rounded-lg bg-slate-50 px-2 py-1"><span className="font-bold">{m}</span> : {nf(v.orders)} commande(s), {nf(v.tickets)} billet(s), {money(v.totalUSD)}</li>
                    ))}</ul>
                  )}
                  {d.sales.testTickets > 0 && <p className="mt-2 text-[11px] text-slate-500">{d.sales.testTickets} billet(s) de test exclu(s) des chiffres.</p>}
                </div>
              </div>
            )}

            {section === 'portiques' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                  <Tile icon={<ScanLine className="h-3.5 w-3.5" />} label="Entrées acceptées" value={nf(d.entries.scans.granted)} tone="text-emerald-800" sub={`sur ${nf(d.entries.eligible)} billets (${d.entries.rate} %)`} />
                  <Tile icon={<AlertTriangle className="h-3.5 w-3.5" />} label="Doublons refusés" value={nf(d.entries.scans.duplicates)} tone="text-amber-800" />
                  <Tile icon={<Lock className="h-3.5 w-3.5" />} label="Liste noire / inconnus" value={`${nf(d.entries.scans.blacklisted)} / ${nf(d.entries.scans.unknown)}`} tone="text-rose-800" />
                  <Tile icon={<History className="h-3.5 w-3.5" />} label="Saisies manuelles / hors ligne" value={`${nf(d.entries.scans.manual)} / ${nf(d.entries.scans.offlineSynced)}`} />
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-3 text-xs text-slate-700">
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">Par portique</p>
                  {d.entries.scans.byGate.length === 0 ? <Empty>Aucun scan enregistré pour cet événement.</Empty> : (
                    <ul className="space-y-2">{d.entries.scans.byGate.map(g => {
                      const max = Math.max(1, ...d.entries.scans.byGate.map(x => x.granted));
                      return (
                        <li key={g.gate}>
                          <div className="flex items-baseline justify-between"><span className="font-bold text-slate-900">{g.gate}</span><span className="font-mono">{nf(g.granted)} entrées · {nf(g.refused)} refus · {g.agents} agent(s)</span></div>
                          <Bar pct={g.granted / max * 100} label={g.gate} color="bg-emerald-600" />
                        </li>
                      );
                    })}</ul>
                  )}
                  {d.entries.plannedGates.length > 0 && <p className="mt-2 text-[11px] text-slate-500">Portiques prévus : {d.entries.plannedGates.join(' · ')}</p>}
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-3 text-xs text-slate-700">
                  <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">Affluence</p>
                  {d.entries.scans.firstEntryAt ? (
                    <>
                      <p>Première entrée : {dt(d.entries.scans.firstEntryAt)} · dernière : {dt(d.entries.scans.lastEntryAt)}{d.entries.scans.peakHour ? ` · pic : ${nf(d.entries.scans.peakHour.granted)} entrées dans l'heure de ${new Date(d.entries.scans.peakHour.hour).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : ''}</p>
                      <ul className="mt-2 flex h-24 items-end gap-1" aria-label="Entrées par heure">{(() => {
                        const max = Math.max(1, ...d.entries.scans.byHour.map(h => h.granted));
                        return d.entries.scans.byHour.slice(-24).map(h => (
                          <li key={h.hour} title={`${new Date(h.hour).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} : ${h.granted}`} className="flex flex-1 flex-col items-center justify-end">
                            <span className="w-full rounded-t bg-emerald-600" style={{ height: `${Math.max(4, h.granted / max * 80)}px` }} />
                            <span className="mt-0.5 text-[9px] text-slate-500">{new Date(h.hour).getHours()}h</span>
                          </li>
                        ));
                      })()}</ul>
                    </>
                  ) : <Empty>Aucune entrée enregistrée.</Empty>}
                </div>
                <p className="text-[11px] text-slate-500">Invitations : {nf(d.entries.invitations.checkedIn)} / {nf(d.entries.invitations.issued)} entrées · Plages de billets : {nf(d.entries.batches.checkedIn)} / {nf(d.entries.batches.issued)} entrées · Billets annulés : {nf(d.entries.cancelledTickets)}</p>
              </div>
            )}

            {section === 'commissions' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                  <Tile icon={<Percent className="h-3.5 w-3.5" />} label="Taux de l'événement" value={`${d.commission.ratePercent} %`} />
                  <Tile icon={<Banknote className="h-3.5 w-3.5" />} label="Commission en ligne" value={money(d.commission.onlineUSD)} />
                  <Tile icon={<Banknote className="h-3.5 w-3.5" />} label="Commission guichet admin." value={money(d.commission.guichetAdminUSD)} />
                  <Tile icon={<Landmark className="h-3.5 w-3.5" />} label="Encaissée par la plateforme" value={money(d.commission.collectedByPlatformUSD)} tone="text-sky-800" />
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-3 text-xs text-slate-700">
                  <p>Commission sur les ventes de l'organisateur (argent resté chez lui) : <span className="font-mono font-bold">{money(d.commission.organizerUSD)}</span> — non prélevée par la plateforme.</p>
                  <p className="mt-1">Net revenant à l'organisateur sur tous les canaux : <span className="font-mono font-bold">{money(d.commission.organizerNetUSD)}</span></p>
                  <p className="mt-2 rounded-lg bg-slate-50 p-2 text-[11px] text-slate-600">{d.commission.note}</p>
                </div>
              </div>
            )}

            {section === 'reversements' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                  <Tile icon={<Wallet className="h-3.5 w-3.5" />} label="Net dû" value={money(d.balances.netUSD)} />
                  <Tile icon={<CheckCircle2 className="h-3.5 w-3.5" />} label="Reversé" value={money(d.balances.paidOutUSD)} tone="text-emerald-800" />
                  <Tile icon={<Clock className="h-3.5 w-3.5" />} label="En validation" value={money(d.balances.inProgressUSD)} tone="text-amber-800" />
                  <Tile icon={<Landmark className="h-3.5 w-3.5" />} label="Reversable maintenant" value={money(d.balances.reversibleUSD)} tone="text-sky-800" sub={d.balances.payoutOpen ? undefined : 'après la clôture'} />
                </div>
                {!d.balances.payoutOpen && d.balances.closureProblem && <p className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-900"><Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {d.balances.closureProblem}</p>}
                {d.balances.beforeEventLimitPercent !== null && <p className="text-[11px] text-slate-500">Avant l'événement, les reversements sont limités à {d.balances.beforeEventLimitPercent} % du solde (contrat, article 7.3).</p>}
                {d.payouts.length === 0 ? <Empty>Aucune demande de reversement pour cet événement.</Empty> : (
                  <ul className="space-y-2">{d.payouts.map(p => (
                    <li key={p.id} className="rounded-2xl border border-slate-200 bg-white p-3 text-xs">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="font-bold text-slate-900">{p.reference || p.id} · <span className="font-mono">{money(p.amountUSD)}</span></p>
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${p.status === 'completed' ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : p.status === 'rejected' ? 'border-rose-300 bg-rose-50 text-rose-900' : 'border-amber-300 bg-amber-50 text-amber-900'}`}>{PAYOUT_STATUS_LABEL[p.status] || p.statusLabel}</span>
                      </div>
                      <p className="mt-1 text-slate-600">Demandée le {dt(p.requestedAt)} par {p.requestedBy}{p.initiatedBy === 'finance' ? ' (lancée par l\'Admin financier)' : ''} · {p.paymentRail || '—'} → <span className="font-mono">{p.destinationAccount || '—'}</span></p>
                      <ol className="mt-2 space-y-1 border-l-2 border-slate-200 pl-3">
                        {p.approvals.map((a, i) => (
                          <li key={i} className={a.decision === 'rejected' ? 'text-rose-800' : 'text-slate-700'}>
                            <span className="font-semibold">{a.decision === 'rejected' ? 'Refusé' : a.decision === 'completed' ? 'Transfert effectué' : 'Confirmé'}</span> — {ROLE_FR[a.role] || a.role} ({a.by}) le {dt(a.at)}{a.reason ? ` : ${a.reason}` : ''}
                          </li>
                        ))}
                        {p.nextStep && <li className="font-semibold text-amber-800">À faire : {p.nextStep}</li>}
                        {p.status === 'completed' && <li className="text-emerald-800">Payé le {dt(p.completedAt)}{p.transferReference ? ` · réf. ${p.transferReference}` : ''}</li>}
                      </ol>
                    </li>
                  ))}</ul>
                )}
              </div>
            )}

            {section === 'remboursements' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                  <Tile icon={<Undo2 className="h-3.5 w-3.5" />} label="À rembourser" value={nf(d.refunds.toDo)} sub={money(d.refunds.toDoUSD)} tone={d.refunds.toDo ? 'text-rose-800' : undefined} />
                  <Tile icon={<CheckCircle2 className="h-3.5 w-3.5" />} label="Remboursés" value={nf(d.refunds.done)} sub={money(d.refunds.doneUSD)} tone="text-emerald-800" />
                  <Tile icon={<Banknote className="h-3.5 w-3.5" />} label="Espèces du guichet" value={money(d.cash.collectedUSD)} />
                  <Tile icon={<Landmark className="h-3.5 w-3.5" />} label="Pas encore versées" value={money(d.cash.notDepositedUSD)} tone={d.cash.notDepositedUSD > 0 ? 'text-amber-800' : undefined} />
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-3 text-xs">
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">Remboursements (événement annulé)</p>
                  {d.refunds.items.length === 0 ? <Empty>Aucun remboursement pour cet événement.</Empty> : (
                    <ul className="divide-y divide-slate-100">{d.refunds.items.map(r => (
                      <li key={`${r.kind}-${r.reference}`} className="flex flex-wrap items-baseline justify-between gap-2 py-1.5">
                        <span><span className="font-mono font-bold">{r.reference}</span> · {r.userName || '—'} · {r.method || '—'}</span>
                        <span className="font-mono">{money(r.totalUSD)} · <span className={r.status === 'refunded' ? 'text-emerald-800' : 'text-rose-800'}>{r.status === 'refunded' ? `remboursé ${r.refundReference ? `(${r.refundReference})` : ''}` : 'à rembourser'}</span></span>
                      </li>
                    ))}</ul>
                  )}
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-3 text-xs">
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">Versements des espèces du guichet</p>
                  {d.cash.deposits.length === 0 ? <Empty>Aucun versement d'espèces enregistré.</Empty> : (
                    <ul className="divide-y divide-slate-100">{d.cash.deposits.map((x, i) => (
                      <li key={i} className="flex flex-wrap items-baseline justify-between gap-2 py-1.5"><span>{dt(x.at)} · {x.by} · réf. <span className="font-mono">{x.reference}</span></span><span className="font-mono font-bold">{money(x.amountUSD)}</span></li>
                    ))}</ul>
                  )}
                </div>
              </div>
            )}

            {section === 'historique' && (
              <div className="space-y-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-3 text-xs">
                  <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">Chronologie de l'événement</p>
                  <ol className="space-y-1.5 border-l-2 border-slate-200 pl-3">{d.timeline.map((t, i) => (
                    <li key={i}><span className="font-mono text-[11px] text-slate-500">{dt(t.at)}</span> — {t.label}{t.by ? ` (${t.by})` : ''}</li>
                  ))}</ol>
                </div>
                {d.journal && (
                  <div className="rounded-2xl border border-slate-200 bg-white p-3 text-xs">
                    <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">Journal d'audit de l'événement (60 dernières lignes)</p>
                    {d.journal.length === 0 ? <Empty>Aucune trace dans le journal d'audit.</Empty> : (
                      <ul className="divide-y divide-slate-100">{d.journal.map((j, i) => (
                        <li key={i} className="py-1.5"><span className="font-mono text-[11px] text-slate-500">{dt(j.at)}</span> · <span className="font-bold">{j.action}</span> · {j.by}{j.role ? ` (${ROLE_FR[j.role] || j.role})` : ''}<br /><span className="text-slate-600">{j.details}</span></li>
                      ))}</ul>
                    )}
                  </div>
                )}
              </div>
            )}

            <p className="text-[10px] text-slate-400">Dossier calculé le {dt(d.generatedAt)}. Les noms d'acheteurs ne sont visibles que de l'Admin financier (remboursements) ; ni QR code ni numéro de billet n'apparaît ici.</p>
          </>
        )}
      </div>
    </div>
  );
};
