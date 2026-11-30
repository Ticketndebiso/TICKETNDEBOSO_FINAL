// src/components/CeoDashboard.tsx — tableau de bord d'accueil du Chef d'entreprise (3.10.93).
// En un coup d'œil : ce qui attend sa décision, les objectifs, les ventes, les événements à surveiller et la
// trésorerie. Tout est agrégé (aucune donnée d'acheteur) ; chaque bloc renvoie vers l'onglet de détail.
import React from 'react';
import { ArrowRight, Banknote, CalendarDays, CheckCircle2, Coins, Gift, Inbox, Target, Ticket, TrendingUp, UserCheck, Wallet } from 'lucide-react';
import type { ServerState, ServerUser } from '../lib/api';
import { todoOf } from '../utils/todo';
import { AtRiskPanel, MonthsPanel, ObjectivesPanel, TreasuryPanel, type DirectionTarget } from './DirectionPanels';

interface Props {
  state: ServerState;
  user: ServerUser;
  money: (usd: number) => string;
  onOpen: (tab: DirectionTarget | 'reports') => void;
}

const int = (n: number) => Math.round(n).toLocaleString('fr-FR');

const Stat: React.FC<{ icon: React.ReactNode; label: string; value: string }> = ({ icon, label, value }) => (
  <div className="flex items-center gap-2.5 border-white/10 px-4 py-3 [&:not(:first-child)]:border-l">
    <span className="text-sky-300">{icon}</span>
    <div className="min-w-0"><p className="truncate text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">{label}</p><p className="truncate font-mono text-sm font-black tabular-nums text-white">{value}</p></div>
  </div>
);

export const CeoDashboard: React.FC<Props> = ({ state, user, money, onOpen }) => {
  const a = state.analytics;
  const todo = todoOf(state, user);
  const now = Date.now();
  const upcoming = state.events.filter(e => !e.cancelled && !e.closed && e.status !== 'completed' && Date.parse(e.eventDate) > now - 6 * 3_600_000).length;
  const firstName = (user.name || '').trim().split(/\s+/)[0];
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Bonjour' : hour < 18 ? 'Bon après-midi' : 'Bonsoir';
  const today = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const month = a?.periods.month;

  const items = [
    { n: todo.payoutsMine, label: 'reversement(s) attendent votre confirmation', icon: <Banknote className="h-5 w-5" />, go: () => onOpen('finance') },
    { n: todo.members, label: 'membre(s) de l\'équipe à confirmer', icon: <UserCheck className="h-5 w-5" />, go: () => onOpen('finance') },
    { n: todo.invitationsRequest, label: 'demande de réactivation de l\'onglet Invitations', icon: <Gift className="h-5 w-5" />, go: () => onOpen('inv-revenue') },
    { n: todo.publishFee, label: 'décision trimestrielle : paiement de publication', icon: <Coins className="h-5 w-5" />, go: () => onOpen('inv-revenue') },
    { n: todo.atRisk, label: 'événement(s) à venir à risque de salle vide', icon: <CalendarDays className="h-5 w-5" />, go: () => onOpen('analytics') },
  ].filter(x => x.n > 0);

  return (
    <div className="space-y-5" data-testid="ceo-dashboard">
      <header className="overflow-hidden rounded-3xl border border-slate-800 bg-slate-950 text-white shadow-lg">
        <div className="p-5 sm:p-6">
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-sky-300">
            <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" /></span>
            Chef d'entreprise · vue d'ensemble
          </p>
          <h1 className="mt-1.5 text-2xl font-black tracking-tight sm:text-3xl">{hello}{firstName ? `, ${firstName}` : ''}</h1>
          <p className="mt-0.5 text-sm capitalize text-slate-300">{today}</p>
        </div>
        <div className="grid grid-cols-2 border-t border-white/10 sm:grid-cols-4 [&>*:nth-child(3)]:border-l-0 sm:[&>*:nth-child(3)]:border-l">
          <Stat icon={<TrendingUp className="h-4 w-4" />} label="Ventes du mois" value={month ? money(month.actual.grossUSD) : '—'} />
          <Stat icon={<Coins className="h-4 w-4" />} label="Commissions du mois" value={month ? money(month.actual.commissionUSD) : '—'} />
          <Stat icon={<Ticket className="h-4 w-4" />} label="Billets du mois" value={month ? int(month.actual.tickets) : '—'} />
          <Stat icon={<Wallet className="h-4 w-4" />} label="Dû aux organisateurs" value={state.treasury ? money(state.treasury.owedToOrganizersUSD || 0) : '—'} />
        </div>
      </header>

      {items.length ? (
        <section aria-label="À décider" className="rounded-2xl border border-amber-300 bg-amber-50/70 p-4">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-black text-amber-950"><Inbox className="h-4 w-4" /> À décider maintenant</h2>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(230px,1fr))] gap-2">
            {items.map(t => (
              <button key={t.label} type="button" onClick={t.go} className="flex items-center gap-3 rounded-xl border border-amber-200 bg-white px-3 py-2.5 text-left transition hover:border-amber-400 hover:shadow-sm">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-900">{t.icon}</span>
                <span className="min-w-0 flex-1"><span className="block text-xl font-black leading-none text-slate-950">{t.n}</span><span className="block text-[11px] leading-tight text-slate-600">{t.label}</span></span>
                <ArrowRight className="h-4 w-4 shrink-0 text-amber-700" />
              </button>
            ))}
          </div>
        </section>
      ) : (
        <p className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm font-semibold text-emerald-900"><CheckCircle2 className="h-4 w-4" /> Rien n'attend votre décision pour le moment.</p>
      )}

      {a ? (
        <>
          <ObjectivesPanel analytics={a} money={money} onOpen={onOpen} canEdit />
          <div className="grid gap-3 [&>*]:min-w-0 lg:grid-cols-2">
            <MonthsPanel analytics={a} money={money} onOpen={onOpen} />
            <AtRiskPanel analytics={a} money={money} onOpen={onOpen} />
          </div>
        </>
      ) : (
        <p className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600"><Target className="h-4 w-4" /> L'analyse n'est pas encore disponible : elle apparaît dès la première vente.</p>
      )}

      <div className="grid gap-3 [&>*]:min-w-0 lg:grid-cols-[1.2fr_1fr]">
        <TreasuryPanel state={state} money={money} onOpen={onOpen} />
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5" aria-label="Raccourcis">
          <h2 className="mb-3 text-sm font-black text-slate-950">Raccourcis</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {([
              ['finance', 'Valider les reversements'], ['analytics', 'Fixer les objectifs'], ['team-events', 'Événements en cours et passés'], ['inv-revenue', 'Onglet Invitations du site'], ['reports', 'Rapports et impressions'],
            ] as const).map(([id, label]) => (
              <button key={id} type="button" onClick={() => onOpen(id)} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2 text-left text-xs font-bold text-slate-800 hover:border-slate-400 hover:bg-slate-50">
                {label}<ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
