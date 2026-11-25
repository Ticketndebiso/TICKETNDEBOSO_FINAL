// src/components/DuesSection.tsx — « Ce que Ticket Nde Biso doit » (2.7.0) : par événement, la part nette des
// billets vendus en ligne et au guichet de l'administration, ce qui est déjà validé au portique, reversé, en
// cours de validation, et le reste dû. Affiché sur le tableau de bord des organisateurs et partenaires, et dans
// l'onglet Finance de l'équipe (Chef d'entreprise, Responsable commercial, Admin financier) et de l'administrateur.
// 2.8.0 : clôture de chaque événement (fin signalée par l'auteur, puis déclarée close par l'administrateur), seule
// condition pour demander un reversement ; l'Admin financier peut lancer la demande pour l'organisateur.
import React, { useMemo, useState } from 'react';
import { Banknote, CheckCircle2, Clock, Flag, Info, Landmark, Lock, ScanLine, Send, Wallet } from 'lucide-react';
import type { Dues, DuesRow } from '../lib/api';

interface Props {
  dues: Dues;
  money: (usd: number) => string;
  /** organizer : ses événements, bouton de demande ; team : tous les organisateurs ; finance : + dépôts d'espèces. */
  mode: 'organizer' | 'team' | 'finance' | 'admin';
  financeEmail?: string;
  busy?: boolean;
  /** Organisateur (sa demande) ou Admin financier (demande lancée pour l'organisateur). */
  onRequest?: (eventId: string, amountUSD: number) => Promise<unknown> | void;
  /** Auteur de l'événement : signale la fin. */
  onSignalEnd?: (eventId: string) => Promise<unknown> | void;
  /** Administrateur : déclare l'événement clos. */
  onClose?: (eventId: string) => Promise<unknown> | void;
  onDeposit?: (eventId: string, amountUSD: number, reference: string) => Promise<unknown> | void;
  /** 3.10.92 : ouvre le dossier complet de l'événement (ventes, portiques, commissions, reversements, clôture). */
  onOpenEvent?: (eventId: string) => void;
}

// Couleurs de statut (lisibles, distinctes en daltonisme) : reversé, en validation, reste dû.
const COL = { paid: '#0c8a4e', progress: '#e2a400', remaining: '#2a78d6', track: '#eef1f5' };

const Tile: React.FC<{ icon: React.ReactNode; label: string; value: string; sub?: string; color: string }> = ({ icon, label, value, sub, color }) => (
  <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
    <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500"><span style={{ color }}>{icon}</span> {label}</p>
    <p className="mt-1 truncate font-mono text-lg font-black sm:text-xl" style={{ color }}>{value}</p>
    {sub && <p className="text-[11px] leading-snug text-slate-500">{sub}</p>}
  </div>
);

/** Barre empilée : reversé / en validation / reste dû, sur la part nette totale de l'événement. */
const StackBar: React.FC<{ r: DuesRow; money: (n: number) => string }> = ({ r, money }) => {
  const total = Math.max(r.netUSD, r.paidOutUSD + r.inProgressUSD, 0.01);
  const seg = (v: number) => `${Math.max(0, (v / total) * 100)}%`;
  return (
    <div className="space-y-1">
      <div className="flex h-3 w-full overflow-hidden rounded-full" style={{ background: COL.track }} role="img"
        aria-label={`${money(r.paidOutUSD)} reversés, ${money(r.inProgressUSD)} en validation, ${money(Math.max(0, r.remainingUSD))} restants`}>
        <span style={{ width: seg(r.paidOutUSD), background: COL.paid }} />
        <span style={{ width: seg(r.inProgressUSD), background: COL.progress }} />
        <span style={{ width: seg(Math.max(0, r.remainingUSD)), background: COL.remaining }} />
      </div>
      {r.validated.tickets > 0 && (
        <div className="h-1 w-full overflow-hidden rounded-full" style={{ background: COL.track }} title="Part validée au portique">
          <span className="block h-full" style={{ width: seg(r.validated.netUSD), background: '#64748b' }} />
        </div>
      )}
    </div>
  );
};

const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '');

/** État de clôture de l'événement : en cours → fin signalée → clos (reversements possibles). */
const Closure: React.FC<{ r: DuesRow; forOrganizer: boolean }> = ({ r, forOrganizer }) => {
  if (r.closedAt) return <p className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-900"><Lock className="h-3.5 w-3.5 shrink-0" /> Clos le {day(r.closedAt)} par {r.closedBy} : reversement possible.</p>;
  if (r.endSignaledAt) return <p className="flex items-center gap-1.5 rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-semibold text-sky-900"><Flag className="h-3.5 w-3.5 shrink-0" /> Fin signalée le {day(r.endSignaledAt)} par {r.endSignaledBy} : en attente de clôture par l'administrateur.</p>;
  const past = Date.parse(r.eventDate) <= Date.now();
  return <p className="flex items-center gap-1.5 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700"><Clock className="h-3.5 w-3.5 shrink-0" /> {past ? (r.needsAuthorSignal ? (forOrganizer ? 'Événement passé : signalez sa fin pour demander votre reversement.' : 'Événement passé : fin pas encore signalée par l\'organisateur.') : 'Événement passé : à déclarer clos par l\'administrateur.') : 'Événement à venir : reversement possible après sa clôture.'}</p>;
};

export const DuesSection: React.FC<Props> = ({ dues, money, mode, financeEmail, busy, onRequest, onDeposit, onSignalEnd, onClose, onOpenEvent }) => {
  const [ask, setAsk] = useState<{ eventId: string; amount: string } | null>(null);
  const [dep, setDep] = useState<{ eventId: string; amount: string; reference: string } | null>(null);
  const [filter, setFilter] = useState('');
  const t = dues.totals;
  const rows = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return q ? dues.events.filter(r => `${r.code} ${r.title} ${r.organizerName}`.toLowerCase().includes(q)) : dues.events;
  }, [dues.events, filter]);
  const forOrganizer = mode === 'organizer';

  return (
    <section aria-labelledby="dues-title" className="space-y-4 rounded-2xl border border-slate-200 bg-white/90 p-4 shadow-[0_1px_2px_rgba(11,11,11,0.04)] sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="dues-title" className="flex items-center gap-2 text-base font-black text-slate-950"><Wallet className="h-5 w-5 text-sky-700" /> {forOrganizer ? 'Ce que Ticket Nde Biso vous doit' : 'Sommes dues aux organisateurs et partenaires'}</h2>
          <p className="text-xs text-slate-600">Par événement : part nette des billets vendus en ligne et au guichet de l'administration (commission déduite), part déjà validée au portique, reversements payés et en cours.</p>
        </div>
        {!forOrganizer && dues.events.length > 4 && (
          <input aria-label="Filtrer les événements" placeholder="Filtrer (événement, organisateur)" value={filter} onChange={e => setFilter(e.target.value)} className="w-full rounded-xl border-2 border-slate-200 px-3 py-1.5 text-xs sm:w-64" />
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Tile icon={<Banknote className="h-4 w-4" />} label="Part nette" value={money(t.netUSD)} sub="en ligne + guichet administration" color="#0f172a" />
        <Tile icon={<ScanLine className="h-4 w-4" />} label="Validée au portique" value={money(t.validatedNetUSD)} sub="billets entrés à l'événement" color="#475569" />
        <Tile icon={<CheckCircle2 className="h-4 w-4" />} label="Reversé" value={money(t.paidOutUSD)} sub={`${money(t.inProgressUSD)} en cours de validation`} color={COL.paid} />
        <Tile icon={<Clock className="h-4 w-4" />} label="Reste dû" value={money(Math.max(0, t.remainingUSD))} sub={!forOrganizer && t.cashNotDepositedUSD > 0 ? `dont espèces à déposer : ${money(t.cashNotDepositedUSD)}` : 'reversable après la clôture de chaque événement'} color={COL.remaining} />
      </div>

      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600" aria-hidden>
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: COL.paid }} /> Reversé</span>
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: COL.progress }} /> En validation</span>
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: COL.remaining }} /> Reste dû</span>
        <span className="flex items-center gap-1"><span className="h-1 w-3 rounded-sm bg-slate-500" /> Validé au portique</span>
      </div>

      {rows.length === 0 ? (
        <p className="rounded-xl border-2 border-dashed border-slate-200 p-5 text-center text-xs text-slate-500">{forOrganizer ? 'Aucune somme due pour le moment : elle apparaît dès qu\'un billet est payé en ligne ou vendu au guichet de l\'administration.' : 'Aucune somme due pour le moment.'}</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {rows.map(r => {
            const canAsk = (forOrganizer || mode === 'finance') && onRequest && r.remainingUSD > 0 && r.payoutOpen;
            const past = Date.parse(r.eventDate) <= Date.now();
            const canSignal = forOrganizer && onSignalEnd && r.needsAuthorSignal && !r.endSignaledAt && past;
            const canClose = mode === 'admin' && onClose && !r.closedAt && past && (r.endSignaledAt || !r.needsAuthorSignal);
            return (
              <li key={r.eventId} className="min-w-0 space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/50 p-3 sm:p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    {onOpenEvent
                      ? <button type="button" onClick={() => onOpenEvent(r.eventId)} aria-label={`Ouvrir le dossier de l'événement ${r.title}`} className="block max-w-full truncate text-left text-sm font-black text-slate-950 underline decoration-sky-400 decoration-2 underline-offset-2 hover:text-sky-800">{r.title}</button>
                      : <p className="truncate text-sm font-black text-slate-950">{r.title}</p>}
                    <p className="truncate text-[11px] text-slate-500">{r.code} · {new Date(r.eventDate).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })}{forOrganizer ? '' : ` · ${r.organizerName}`} · commission {r.commissionRatePercent} %</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-mono text-base font-black" style={{ color: COL.remaining }}>{money(Math.max(0, r.remainingUSD))}</p>
                    <p className="text-[10px] text-slate-500">reste dû</p>
                  </div>
                </div>
                <StackBar r={r} money={money} />
                <Closure r={r} forOrganizer={forOrganizer} />
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] sm:grid-cols-3">
                  <div><dt className="text-slate-500">En ligne</dt><dd className="font-semibold text-slate-800">{r.online.tickets} billet(s) · {money(r.online.netUSD)}</dd></div>
                  <div><dt className="text-slate-500">Guichet admin</dt><dd className="font-semibold text-slate-800">{r.adminCash.tickets} billet(s) · {money(r.adminCash.netUSD)}</dd></div>
                  <div><dt className="text-slate-500">Au portique</dt><dd className="font-semibold text-slate-800">{r.validated.tickets} entré(s) · {money(r.validated.netUSD)}</dd></div>
                  <div><dt className="text-slate-500">Reversé</dt><dd className="font-semibold" style={{ color: COL.paid }}>{money(r.paidOutUSD)}</dd></div>
                  <div><dt className="text-slate-500">En validation</dt><dd className="font-semibold text-amber-700">{money(r.inProgressUSD)}{r.inProgress ? ` (${r.inProgress})` : ''}</dd></div>
                  {r.organizerSales.tickets > 0 && <div><dt className="text-slate-500">Vos ventes en espèces</dt><dd className="font-semibold text-slate-600">{r.organizerSales.tickets} · {money(r.organizerSales.grossUSD)} (non dû)</dd></div>}
                </dl>
                {!forOrganizer && r.cashNotDepositedUSD > 0 && (
                  <p className="flex items-start gap-1.5 rounded-lg bg-amber-50 px-2 py-1.5 text-[11px] font-semibold text-amber-900"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {money(r.cashNotDepositedUSD)} d'espèces du guichet administration pas encore versés sur le compte d'encaissement Mobile Money : contrôlez avant de payer.</p>
                )}
                {canAsk && (ask?.eventId === r.eventId ? (
                  <form className="space-y-2 rounded-xl border border-sky-200 bg-white p-2.5" onSubmit={async e => {
                    e.preventDefault();
                    const n = Number(ask.amount.replace(',', '.'));
                    if (!(n > 0)) return;
                    await onRequest!(r.eventId, n);
                    setAsk(null);
                  }}>
                    <div className="flex flex-wrap gap-2">
                      <input aria-label="Montant demandé" inputMode="decimal" required autoFocus value={ask.amount} onChange={e => setAsk({ ...ask, amount: e.target.value })} className="min-w-0 flex-1 rounded-lg border-2 border-slate-300 px-2 py-1.5 font-mono text-sm" />
                      <button disabled={busy} className="inline-flex items-center gap-1 rounded-lg border-2 border-rose-700 bg-rose-700 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"><Send className="h-3.5 w-3.5" /> Envoyer</button>
                      <button type="button" onClick={() => setAsk(null)} className="rounded-lg border-2 border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700">Annuler</button>
                    </div>
                    <p className="text-[11px] text-amber-900">{forOrganizer
                      ? <>Une fois envoyée, la demande n'est plus modifiable : correction par e-mail au service financier{financeEmail ? ` (${financeEmail})` : ''}. Circuit : Chef d'entreprise, Responsable commercial, administrateur, puis transfert par l'Admin financier.</>
                      : <>Demande lancée pour {r.organizerName}, vers ses coordonnées vérifiées ; il en est prévenu par e-mail. Un autre Admin financier effectuera le transfert.</>}</p>
                  </form>
                ) : (
                  <button type="button" onClick={() => setAsk({ eventId: r.eventId, amount: String(Math.max(0, r.remainingUSD)) })} className="inline-flex items-center gap-1.5 rounded-lg border-2 border-slate-800 bg-slate-800 px-3 py-1.5 text-xs font-bold text-white"><Banknote className="h-3.5 w-3.5" /> {forOrganizer ? 'Demander un reversement' : 'Lancer un reversement'}</button>
                ))}
                {canSignal && (
                  <button type="button" disabled={busy} onClick={() => { if (window.confirm(`Confirmez-vous que « ${r.title} » est terminé ? L'administrateur sera prévenu pour le déclarer clos.`)) onSignalEnd!(r.eventId); }} className="inline-flex items-center gap-1.5 rounded-lg border-2 border-sky-700 bg-white px-3 py-1.5 text-xs font-bold text-sky-800"><Flag className="h-3.5 w-3.5" /> Signaler la fin de l'événement</button>
                )}
                {canClose && (
                  <button type="button" disabled={busy} onClick={() => { if (window.confirm(`Déclarer « ${r.title} » clos ? La vente et le portique seront fermés ; les reversements deviendront possibles.`)) onClose!(r.eventId); }} className="inline-flex items-center gap-1.5 rounded-lg border-2 border-emerald-700 bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white"><Lock className="h-3.5 w-3.5" /> Déclarer l'événement clos</button>
                )}
                {mode === 'finance' && onDeposit && r.cashNotDepositedUSD > 0 && (dep?.eventId === r.eventId ? (
                  <form className="flex flex-wrap gap-2 rounded-xl border border-emerald-200 bg-white p-2.5" onSubmit={async e => {
                    e.preventDefault();
                    await onDeposit(r.eventId, Number(dep.amount.replace(',', '.')), dep.reference);
                    setDep(null);
                  }}>
                    <input aria-label="Montant déposé" inputMode="decimal" required value={dep.amount} onChange={e => setDep({ ...dep, amount: e.target.value })} className="w-28 rounded-lg border-2 border-slate-300 px-2 py-1.5 font-mono text-xs" />
                    <input aria-label="Référence du bordereau" required placeholder="Réf. du bordereau" value={dep.reference} onChange={e => setDep({ ...dep, reference: e.target.value })} className="min-w-0 flex-1 rounded-lg border-2 border-slate-300 px-2 py-1.5 text-xs" />
                    <button disabled={busy} className="rounded-lg border-2 border-emerald-700 bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white">Enregistrer</button>
                  </form>
                ) : (
                  <button type="button" onClick={() => setDep({ eventId: r.eventId, amount: String(r.cashNotDepositedUSD), reference: '' })} className="inline-flex items-center gap-1.5 rounded-lg border-2 border-emerald-700 px-3 py-1.5 text-xs font-bold text-emerald-800"><Landmark className="h-3.5 w-3.5" /> Espèces versées (Mobile Money)</button>
                ))}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
