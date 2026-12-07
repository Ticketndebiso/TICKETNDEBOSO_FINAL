// src/components/ReportsView.tsx — « Rapports et impressions » (2.9.3) : bons de reversement et rapports
// imprimables ou enregistrables en PDF, en dollars, en francs congolais ou les deux. Chacun ne voit que ses
// données (mêmes droits qu'à l'écran) : l'organisateur ses événements, l'équipe sans billets ni acheteurs.
import React, { useMemo, useState } from 'react';
import { ExportCenter } from './ExportCenter';
import { BarChart3, DoorOpen, FileText, Landmark, Printer, Receipt, ScrollText, Ticket, Wallet } from 'lucide-react';
import { PAYOUT_STATUS_LABEL, type ServerState, type ServerUser } from '../lib/api';
import type { AccessLogEntry, OrganizerPayout } from '../types';
import type { PrintCtx } from '../utils/print';
import { printGateAssignment, printAccessLogReport, printAnalyticsReport, printDuesReport, printEventReport, printPayoutVoucher, printPayoutVouchers, printPayoutsReport, printTreasuryReport } from '../utils/reports';

interface Props {
  state: ServerState;
  user: ServerUser;
  roleLabel: string;
  /** Devise d'affichage choisie dans l'en-tête (proposée par défaut). */
  currency: 'USD' | 'CDF';
}

const card = 'space-y-3 rounded-2xl border-2 border-sky-200 bg-white p-4 shadow-xs min-w-0';
const btn = 'inline-flex items-center gap-1.5 rounded-lg border-2 border-slate-800 bg-slate-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-700 disabled:opacity-40';
const field = 'rounded-lg border-2 border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900';
// Date du jour à Kinshasa (pas en UTC : le 1er du mois à 00 h serait encore le mois précédent en UTC).
const iso = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Africa/Kinshasa' });
const btn2 = 'inline-flex items-center gap-1.5 rounded-lg border-2 border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-40';

export const ReportsView: React.FC<Props> = ({ state, user, roleLabel, currency }) => {
  const today = new Date();
  const [cur, setCur] = useState<PrintCtx['currency']>(currency === 'CDF' ? 'BOTH' : 'USD');
  const [from, setFrom] = useState(`${iso(today).slice(0, 8)}01`);
  const [to, setTo] = useState(iso(today));
  const [status, setStatus] = useState<'all' | 'open' | 'completed' | 'rejected'>('all');
  const [eventId, setEventId] = useState('');
  const [payoutId, setPayoutId] = useState('');
  const [anomalies, setAnomalies] = useState(false);

  const ctx: PrintCtx = {
    brand: state.settings.brandName || 'Ticket Nde Biso', logoText: state.settings.logoText, logoUrl: state.settings.logoUrl, organizationName: state.settings.organizationName,
    cdfRate: Number(state.settings.rates?.CDF) || 0, currency: cur, printedBy: user.name, printedRole: roleLabel,
  };
  const start = Date.parse(`${from}T00:00:00+01:00`), end = Date.parse(`${to}T23:59:59+01:00`);
  const period = `du ${new Date(start).toLocaleDateString('fr-FR')} au ${new Date(end).toLocaleDateString('fr-FR')}`;
  const inPeriod = (d?: string) => { const t = Date.parse(d || ''); return t >= start && t <= end; };
  const codeOf = (id: string) => state.events.find(e => e.id === id)?.code || '';
  const events = useMemo(() => [...state.events].sort((a, b) => Date.parse(b.eventDate) - Date.parse(a.eventDate)), [state.events]);
  const payouts = state.payouts as OrganizerPayout[];
  const periodPayouts = payouts.filter(p => inPeriod(p.requestedAt) && (!eventId || p.eventId === eventId)
    && (status === 'all' || (status === 'open' ? !['completed', 'rejected'].includes(p.status) : p.status === status)));
  const logs = (state.logs as AccessLogEntry[]).filter(l => inPeriod(l.timestamp) && (!eventId || l.eventId === eventId));
  const ev = state.events.find(e => e.id === eventId);
  const sortedPayouts = [...payouts].sort((a, b) => Date.parse(b.requestedAt) - Date.parse(a.requestedAt));
  const selectedPayout = payouts.find(p => p.id === payoutId) || sortedPayouts[0];
  const isTeamOrAdmin = ['admin', 'ceo', 'commercial', 'finance'].includes(user.role);
  const hasLogs = ['admin', 'organizer'].includes(user.role);

  return (
    <div className="space-y-5">
      <section className={card}>
        <h1 className="flex items-center gap-2 text-lg font-black text-slate-950"><Printer className="h-5 w-5 text-rose-700" /> Rapports et exports</h1>
        <p className="text-xs text-slate-600">Chaque document s'ouvre dans une nouvelle fenêtre prête à imprimer. Pour un PDF : Imprimer → « Enregistrer au format PDF ». Seules les données que vous voyez à l'écran y figurent.</p>
        <div className="flex flex-wrap items-end gap-3 text-xs">
          <label className="grid gap-1 font-bold text-slate-700">Du<input type="date" value={from} max={to} onChange={e => setFrom(e.target.value)} className={field} /></label>
          <label className="grid gap-1 font-bold text-slate-700">Au<input type="date" value={to} min={from} onChange={e => setTo(e.target.value)} className={field} /></label>
          <label className="grid gap-1 font-bold text-slate-700">Événement
            <select value={eventId} onChange={e => setEventId(e.target.value)} className={`${field} w-full max-w-[260px]`}>
              <option value="">Tous les événements</option>
              {events.map(e => <option key={e.id} value={e.id}>{e.code} — {e.title}</option>)}
            </select>
          </label>
          <label className="grid gap-1 font-bold text-slate-700">Montants
            <select value={cur} onChange={e => setCur(e.target.value as PrintCtx['currency'])} className={field}>
              <option value="USD">Dollars ($)</option>
              <option value="CDF" disabled={!ctx.cdfRate}>Francs congolais (FC)</option>
              <option value="BOTH" disabled={!ctx.cdfRate}>Dollars et équivalent en FC</option>
            </select>
          </label>
          {!ctx.cdfRate && <p className="text-[11px] text-amber-800">Taux du franc congolais non renseigné (Administration → Paramètres).</p>}
        </div>
      </section>

      <ExportCenter from={from} to={to} eventId={eventId} periodLabel={period} eventLabel={ev ? `${ev.code} — ${ev.title}` : undefined} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className={card}>
          <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><Receipt className="h-4 w-4 text-rose-700" /> Bon de reversement</h2>
          <p className="text-xs text-slate-600">Bon officiel d'une demande : montant en chiffres et en lettres, compte de destination, les quatre validations, cachet du statut (« ne pas payer » tant que la validation finale manque) et cases de signature.</p>
          {sortedPayouts.length ? (
            <div className="flex flex-wrap items-center gap-2">
              <select aria-label="Demande de reversement" value={selectedPayout?.id || ''} onChange={e => setPayoutId(e.target.value)} className={`${field} w-full min-w-0 max-w-full flex-1 truncate`}>
                {sortedPayouts.map(p => <option key={p.id} value={p.id}>{p.reference || p.id} — {p.organizerName} — {p.amountUSD.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $ — {PAYOUT_STATUS_LABEL[p.status] || p.status}</option>)}
              </select>
              <button type="button" className={btn} disabled={!selectedPayout} onClick={() => selectedPayout && printPayoutVoucher(selectedPayout, ctx, codeOf(selectedPayout.eventId))}><Printer className="h-3.5 w-3.5" /> Imprimer le bon</button>
            </div>
          ) : <p className="text-xs text-slate-500">Aucune demande de reversement.</p>}
          <button type="button" className={btn2} disabled={!periodPayouts.length} onClick={() => printPayoutVouchers(periodPayouts, ctx, codeOf)}>
            <Printer className="h-3.5 w-3.5" /> Tous les bons de la période ({periodPayouts.length})
          </button>
        </section>

        <section className={card}>
          <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><FileText className="h-4 w-4 text-sky-700" /> État des reversements</h2>
          <p className="text-xs text-slate-600">Liste des demandes de la période, avec les totaux payés, en validation et refusés.</p>
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="Statut" value={status} onChange={e => setStatus(e.target.value as typeof status)} className={field}>
              <option value="all">Tous les statuts</option><option value="open">En validation</option><option value="completed">Payés</option><option value="rejected">Refusés</option>
            </select>
            <button type="button" className={btn} onClick={() => printPayoutsReport(periodPayouts, ctx, `${period}${ev ? ` — ${ev.code} ${ev.title}` : ''}`, codeOf)}><Printer className="h-3.5 w-3.5" /> Imprimer ({periodPayouts.length})</button>
          </div>
        </section>

        {state.dues && (
          <section className={card}>
            <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><Wallet className="h-4 w-4 text-emerald-700" /> Sommes dues par événement</h2>
            <p className="text-xs text-slate-600">Part de l'organisateur, déjà reversé, en validation, reste dû et état de clôture{user.role === 'organizer' ? ' (vos événements)' : ''}.</p>
            <button type="button" className={btn} onClick={() => printDuesReport(state.dues!, ctx, eventId ? state.dues!.events.filter(r => r.eventId === eventId) : state.dues!.events)}><Printer className="h-3.5 w-3.5" /> Imprimer</button>
          </section>
        )}

        {isTeamOrAdmin && state.treasury && (
          <section className={card}>
            <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><Landmark className="h-4 w-4 text-sky-700" /> Trésorerie et virements</h2>
            <p className="text-xs text-slate-600">Encaissements en ligne et au guichet, commissions, sommes dues, virements des commissions et dépôts des espèces de la période.</p>
            <button type="button" className={btn} onClick={() => printTreasuryReport(state.treasury!, (state.transfers || []).filter(v => inPeriod(v.at)), ctx, period)}><Printer className="h-3.5 w-3.5" /> Imprimer</button>
          </section>
        )}

        <section className={card}>
          <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><Ticket className="h-4 w-4 text-rose-700" /> Bilan d'un événement</h2>
          <p className="text-xs text-slate-600">Ventes par catégorie et par canal, remplissage, commission, {hasLogs ? 'entrées par portique, refus, anomalies hors ligne, ' : ''}sommes dues et reversements.</p>
          {ev ? (
            <button type="button" className={btn} onClick={() => printEventReport(ev, { passes: state.passes, logs: state.logs as AccessLogEntry[], due: state.dues?.events.find(r => r.eventId === ev.id), payouts }, ctx)}><Printer className="h-3.5 w-3.5" /> Bilan de {ev.code}</button>
          ) : <p className="text-xs font-semibold text-amber-800">Choisissez un événement en haut de la page.</p>}
        </section>

        {hasLogs && ev?.offlineScan?.gates?.length ? (
          <section className={card}>
            <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><DoorOpen className="h-4 w-4 text-amber-700" /> Répartition des portiques</h2>
            <p className="text-xs text-slate-600">Contrôle hors ligne autorisé pour {ev.code} : portique de chaque lot (plages des revendeurs, commandes en ligne, ventes au guichet), à remettre aux agents et aux revendeurs.</p>
            <button type="button" className={btn} onClick={() => printGateAssignment(ev, state.passes, state.batches, ctx)}><Printer className="h-3.5 w-3.5" /> Imprimer la répartition</button>
          </section>
        ) : null}

        {hasLogs && (
          <section className={card}>
            <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><ScrollText className="h-4 w-4 text-slate-700" /> Journal des accès</h2>
            <p className="text-xs text-slate-600">Scans de la période{ev ? ` pour ${ev.code}` : ''} : heure, portique, agent, résultat ; scans hors ligne signalés.</p>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700"><input type="checkbox" checked={anomalies} onChange={e => setAnomalies(e.target.checked)} /> Seulement les refus et anomalies</label>
            <button type="button" className={btn} onClick={() => printAccessLogReport(logs, ctx, `${period}${ev ? ` — ${ev.code} ${ev.title}` : ''}`, anomalies)}><Printer className="h-3.5 w-3.5" /> Imprimer ({logs.length} scans)</button>
            {state.logs.length >= 3000 && <p className="text-[11px] text-slate-500">Les 3 000 scans les plus récents sont disponibles ici.</p>}
          </section>
        )}

        {state.analytics && (
          <section className={card}>
            <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><BarChart3 className="h-4 w-4 text-sky-700" /> Analyse et objectifs</h2>
            <p className="text-xs text-slate-600">Objectifs du mois, du trimestre et de l'année, réalisé et prévision, ventes mensuelles et remplissage prévu des événements à venir.</p>
            <button type="button" className={btn} onClick={() => printAnalyticsReport(state.analytics!, ctx)}><Printer className="h-3.5 w-3.5" /> Imprimer</button>
          </section>
        )}
      </div>
    </div>
  );
};
