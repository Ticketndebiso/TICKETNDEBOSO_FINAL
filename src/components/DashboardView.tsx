// Tableau de bord : chiffres clés, tendances, canaux, catégories, événements, alertes et activité.
// Graphiques en SVG natif (aucune bibliothèque) : légers, nets, lisibles sur téléphone.
import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, BadgeCheck, Banknote, CalendarDays, CheckCircle2, Coins, Globe, Inbox, Landmark, MessageSquare, Percent,
  ScanLine, ShieldAlert, Ticket, TrendingUp, UserCheck, Users, Wallet,
} from 'lucide-react';
import { api } from '../lib/api';
import type { AccessLogEntry, CurrencyCode, EventTicketPass, OrganizerPayout, StoreSettings, TicketingEvent } from '../types';
import type { OnlineOrder, OrderStats } from '../lib/api';
import { formatMoney } from '../utils/format';

// Palette de données (validée daltonisme / contraste) : une seule teinte par graphique, statuts réservés.
const C = {
  series: '#2a78d6', seriesSoft: '#cde2fb', seriesDark: '#1c5cab',
  grid: '#e1e0d9', axis: '#c3c2b7', muted: '#898781', ink: '#0b0b0b', ink2: '#52514e',
  good: '#0ca30c', warning: '#fab219', serious: '#ec835a', critical: '#d03b3b',
};

type Period = 7 | 30 | 90 | 365;
const DAY = 86_400_000;
const dayKey = (t: number) => new Date(t).toISOString().slice(0, 10);
const compact = (n: number) => (n >= 10_000 ? `${(n / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} k` : n.toLocaleString('fr-FR'));
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

interface Props {
  events: TicketingEvent[];
  passes: EventTicketPass[];
  logs: AccessLogEntry[];
  orders: OnlineOrder[];
  orderStats?: OrderStats;
  payouts: OrganizerPayout[];
  balances?: Record<string, number>;
  isAdmin: boolean;
  testMode?: boolean;
  displayCurrency: CurrencyCode;
  settings: StoreSettings;
  onOpen: (tab: 'events' | 'orders' | 'logs' | 'organizers' | 'admin' | 'scanner' | 'finance' | 'inv-revenue') => void;
  /** Prénom affiché dans l'en-tête. */
  userName?: string;
  /** Administrateur : ce qui attend une décision (organisateurs, coordonnées, messages). */
  todo?: { organizers: number; payouts: number; messages: number; total: number } | null;
  /** Administrateur : nombre d'organisateurs (validés / total). */
  organizersCount?: { approved: number; total: number };
  /** Administrateur : décision trimestrielle sur le paiement de publication à prendre. */
  publishFeeDue?: boolean;
  /** 3.10.93 : blocs de pilotage (objectifs, trésorerie, événements à surveiller) insérés sous les chiffres clés. */
  extra?: React.ReactNode;
}

export const DashboardView: React.FC<Props> = ({ events, passes, logs, orders, orderStats, payouts, balances, isAdmin, displayCurrency, settings, onOpen, userName, todo, organizersCount, publishFeeDue, extra }) => {
  // Visiteurs du site (administrateur) : aujourd'hui, semaine, mois.
  const [visits, setVisits] = useState<{ today: number; week: number; month: number } | null>(null);
  useEffect(() => {
    if (!isAdmin) return;
    let on = true;
    api<{ stats: { today: number; week: number; month: number } }>('GET', '/api/visits').then(r => { if (on) setVisits(r.stats); }).catch(() => {});
    return () => { on = false; };
  }, [isAdmin]);
  const [period, setPeriod] = useState<Period>(30);
  const [eventId, setEventId] = useState<string>('all');
  const money = (usd: number) => formatMoney(usd, displayCurrency, settings.rates);

  const d = useMemo(() => {
    const now = Date.now();
    const from = now - period * DAY;
    const inEvent = (id?: string) => eventId === 'all' || id === eventId;
    const evs = events.filter(e => inEvent(e.id));
    const sold = passes.filter(p => inEvent(p.eventId) && p.status !== 'cancelled' && !p.testPayment);
    const soldInPeriod = sold.filter(p => Date.parse(p.purchasedAt) >= from);
    const prevFrom = from - period * DAY;
    const soldPrev = sold.filter(p => { const t = Date.parse(p.purchasedAt); return t >= prevFrom && t < from; });
    const revenue = soldInPeriod.reduce((s, p) => s + (p.pricePaidUSD || 0), 0);
    const revenuePrev = soldPrev.reduce((s, p) => s + (p.pricePaidUSD || 0), 0);
    const commission = soldInPeriod.reduce((s, p) => s + (p.platformFeeUSD || 0), 0);
    const capacity = evs.reduce((s, e) => s + e.tiers.reduce((a, t) => a + t.capacity, 0), 0);
    const soldAll = evs.reduce((s, e) => s + e.tiers.reduce((a, t) => a + t.sold, 0), 0);
    const used = sold.filter(p => p.status === 'used').length;
    const evLogs = logs.filter(l => inEvent(l.eventId));
    const denied = evLogs.filter(l => l.result !== 'granted' && Date.parse(l.timestamp) >= from).length;

    // Ventes par jour (recettes et nombre de billets)
    const days: Array<{ key: string; label: string; usd: number; n: number }> = [];
    for (let i = period - 1; i >= 0; i--) {
      const t = now - i * DAY;
      days.push({ key: dayKey(t), label: new Date(t).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }), usd: 0, n: 0 });
    }
    const byDay = new Map(days.map(x => [x.key, x]));
    for (const p of soldInPeriod) { const b = byDay.get(dayKey(Date.parse(p.purchasedAt))); if (b) { b.usd += p.pricePaidUSD || 0; b.n++; } }

    // Entrées par heure : sur les 24 dernières heures d'activité au portique
    const granted = evLogs.filter(l => l.result === 'granted');
    const lastScan = granted.reduce((m, l) => Math.max(m, Date.parse(l.timestamp)), 0);
    const hoursEnd = lastScan ? Math.ceil(lastScan / 3_600_000) * 3_600_000 : Math.ceil(now / 3_600_000) * 3_600_000;
    const hours = Array.from({ length: 24 }, (_, i) => {
      const t = hoursEnd - (24 - i) * 3_600_000;
      return { t, label: `${String(new Date(t).getHours()).padStart(2, '0')} h`, n: 0 };
    });
    for (const l of granted) { const t = Date.parse(l.timestamp); const i = Math.floor((t - (hoursEnd - 24 * 3_600_000)) / 3_600_000); if (i >= 0 && i < 24) hours[i].n++; }

    // Canaux de paiement et catégories
    const rails = new Map<string, { n: number; usd: number }>();
    for (const p of soldInPeriod) {
      const k = p.isBatchTicket ? 'Plages (revendeurs)' : p.onlineSale ? `En ligne · ${p.paymentRail}` : `Guichet · ${p.paymentRail}`;
      const r = rails.get(k) || { n: 0, usd: 0 }; r.n++; r.usd += p.pricePaidUSD || 0; rails.set(k, r);
    }
    const channels = [...rails].map(([label, v]) => ({ label, ...v })).sort((a, b) => b.n - a.n).slice(0, 6);
    const tiers = ['Standard', 'VIP', 'VVIP'].map(name => {
      const cap = evs.reduce((s, e) => s + (e.tiers.find(t => t.name === name)?.capacity || 0), 0);
      const s = evs.reduce((a, e) => a + (e.tiers.find(t => t.name === name)?.sold || 0), 0);
      return { name, cap, sold: s };
    }).filter(t => t.cap > 0);

    // Événements (à venir d'abord)
    const evRows = evs.map(e => {
      const cap = e.tiers.reduce((a, t) => a + t.capacity, 0);
      const s = e.tiers.reduce((a, t) => a + t.sold, 0);
      const ps = sold.filter(p => p.eventId === e.id);
      return {
        e, cap, sold: s, revenue: ps.reduce((a, p) => a + (p.pricePaidUSD || 0), 0),
        entered: ps.filter(p => p.status === 'used').length, upcoming: e.status !== 'completed' && Date.parse(e.eventDate) > now - 6 * 3_600_000,
      };
    }).sort((a, b) => (a.upcoming === b.upcoming ? Date.parse(a.e.eventDate) - Date.parse(b.e.eventDate) : a.upcoming ? -1 : 1));

    const scopedOrders = orders.filter(o => inEvent(o.eventId));
    const onlinePaid = scopedOrders.filter(o => o.status === 'paid' && Date.parse(o.paidAt || o.createdAt) >= from);
    return {
      revenue, revenuePrev, commission, ticketsInPeriod: soldInPeriod.length, ticketsPrev: soldPrev.length,
      capacity, soldAll, used, soldCount: sold.length, denied, days, hours, lastScan, channels, tiers, evRows,
      onlineRevenue: onlinePaid.filter(o => !o.testMode).reduce((s, o) => s + o.totalUSD, 0), onlineCount: onlinePaid.length,
      refund: scopedOrders.filter(o => o.status === 'refund_required'),
      pendingOrders: scopedOrders.filter(o => o.status === 'pending').length,
      recentLogs: evLogs.slice(0, 8),
      recentOrders: scopedOrders.slice(0, 6),
    };
  }, [events, passes, logs, orders, period, eventId]);

  const pendingPayouts = payouts.filter(p => p.status === 'pending' || p.status === 'ceo_approved' || p.status === 'commercial_approved' || p.status === 'admin_approved');
  const awaitingAdmin = payouts.filter(p => p.status === 'commercial_approved');
  const toClose = events.filter(e => e.endSignaled && !e.closed);
  const alerts: Array<{ level: 'critical' | 'serious' | 'warning'; text: string; action?: () => void; actionLabel?: string; forAdmin?: boolean }> = [];
  if (d.refund.length) alerts.push({ level: 'critical', text: `${d.refund.length} paiement(s) en ligne reçu(s) sans place disponible : à rembourser.`, action: () => onOpen('orders'), actionLabel: 'Voir' });
  if (isAdmin && awaitingAdmin.length) alerts.push({ level: 'critical', text: `${awaitingAdmin.length} reversement(s) attendent votre validation finale.`, action: () => onOpen('finance'), actionLabel: 'Valider', forAdmin: true });
  if (isAdmin && toClose.length) alerts.push({ level: 'serious', text: `${toClose.length} événement(s) dont l'organisateur a signalé la fin : à déclarer clos (${toClose.slice(0, 2).map(e => e.title).join(', ')}${toClose.length > 2 ? '…' : ''}).`, action: () => onOpen('finance'), actionLabel: 'Clôturer', forAdmin: true });
  if (isAdmin && pendingPayouts.length > awaitingAdmin.length) alerts.push({ level: 'warning', text: `${pendingPayouts.length - awaitingAdmin.length} demande(s) de reversement en cours (Chef d'entreprise → Responsable commercial → administrateur → Admin financier).`, action: () => onOpen('finance'), actionLabel: 'Suivre' });
  for (const r of d.evRows.filter(x => x.upcoming && Date.parse(x.e.eventDate) - Date.now() < 3 * DAY && x.cap > 0 && x.sold / x.cap < 0.25).slice(0, 2)) {
    alerts.push({ level: 'warning', text: `« ${r.e.title} » a lieu dans moins de 3 jours et n'est rempli qu'à ${pct(r.sold, r.cap)} %.`, action: () => onOpen('events'), actionLabel: 'Promouvoir' });
  }

  const delta = (cur: number, prev: number) => {
    if (!prev) return cur ? { text: 'nouveau', up: true } : null;
    const v = Math.round(((cur - prev) / prev) * 100);
    return { text: `${v > 0 ? '+' : ''}${v} %`, up: v >= 0 };
  };
  const revDelta = delta(d.revenue, d.revenuePrev);
  const tixDelta = delta(d.ticketsInPeriod, d.ticketsPrev);
  const periodLabel = { 7: '7 derniers jours', 30: '30 derniers jours', 90: '90 derniers jours', 365: '12 derniers mois' }[period];
  const card = 'rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-[0_1px_2px_rgba(11,11,11,0.04)]';

  const firstName = (userName || '').trim().split(/\s+/)[0];
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Bonjour' : hour < 18 ? 'Bon après-midi' : 'Bonsoir';
  const today = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const reversable = Object.entries(balances || {}).filter(([k]) => eventId === 'all' || k === eventId).reduce((s, [, v]) => s + Math.max(0, v), 0);
  const topEvents = [...d.evRows].filter(r => r.revenue > 0 || r.sold > 0).sort((a, b) => b.revenue - a.revenue).slice(0, 5);
  const upcoming = d.evRows.filter(r => r.upcoming);
  const todoItems = isAdmin && todo ? [
    { n: todo.organizers, label: 'organisateur(s) à valider', icon: <UserCheck className="h-5 w-5" />, go: () => onOpen('admin') },
    { n: todo.payouts, label: 'coordonnée(s) de transfert à vérifier', icon: <Landmark className="h-5 w-5" />, go: () => onOpen('admin') },
    { n: pendingPayouts.length, label: 'reversement(s) en validation', icon: <Banknote className="h-5 w-5" />, go: () => onOpen('finance') },
    { n: todo.messages, label: 'message(s) de contact', icon: <MessageSquare className="h-5 w-5" />, go: () => onOpen('admin') },
    { n: d.refund.length, label: 'paiement(s) à rembourser', icon: <ShieldAlert className="h-5 w-5" />, go: () => onOpen('orders') },
    { n: toClose.length, label: 'événement(s) à déclarer clos', icon: <CalendarDays className="h-5 w-5" />, go: () => onOpen('finance') },
    { n: publishFeeDue ? 1 : 0, label: 'décision trimestrielle : paiement de publication', icon: <Coins className="h-5 w-5" />, go: () => onOpen('inv-revenue') },
  ].filter(x => x.n > 0) : [];

  return (
    <div className="space-y-5" data-testid="dashboard">
      {/* En-tête : accueil, date, filtres */}
      <header className="overflow-hidden rounded-3xl border border-slate-800 bg-slate-950 text-white shadow-lg">
        <div className="flex flex-wrap items-end justify-between gap-4 p-5 sm:p-6">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-sky-300">
              <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" /></span>
              Tableau de bord · en direct
            </p>
            <h1 className="mt-1.5 text-2xl font-black tracking-tight sm:text-3xl">{hello}{firstName ? `, ${firstName}` : ''}</h1>
            <p className="mt-0.5 text-sm capitalize text-slate-300">{today}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="Événement" value={eventId} onChange={e => setEventId(e.target.value)} className="max-w-[16rem] rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white [&>option]:text-slate-900">
              <option value="all">Tous les événements</option>
              {events.map(e => <option key={e.id} value={e.id}>{e.title}</option>)}
            </select>
            <div role="group" aria-label="Période" className="flex rounded-xl border border-white/20 bg-white/10 p-0.5">
              {([7, 30, 90, 365] as Period[]).map(p => (
                <button key={p} type="button" aria-pressed={period === p} onClick={() => setPeriod(p)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-bold ${period === p ? 'bg-white text-slate-950' : 'text-slate-200 hover:bg-white/10'}`}>
                  {p === 365 ? '12 mois' : `${p} j`}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 border-t border-white/10 text-xs sm:grid-cols-4">
          <HeaderStat icon={<CalendarDays className="h-4 w-4" />} label="Événements à venir" value={compact(upcoming.length)} />
          <HeaderStat icon={<Ticket className="h-4 w-4" />} label="Billets émis (total)" value={compact(d.soldCount)} />
          {isAdmin && organizersCount
            ? <HeaderStat icon={<Users className="h-4 w-4" />} label="Organisateurs validés" value={`${organizersCount.approved} / ${organizersCount.total}`} />
            : <HeaderStat icon={<ScanLine className="h-4 w-4" />} label="Entrées enregistrées" value={compact(d.used)} />}
          {isAdmin && visits
            ? <HeaderStat icon={<Globe className="h-4 w-4" />} label="Visiteurs aujourd'hui" value={compact(visits.today)} />
            : <HeaderStat icon={<Wallet className="h-4 w-4" />} label="Reversable" value={money(reversable)} />}
        </div>
      </header>

      {/* Administrateur : ce qui attend une décision */}
      {isAdmin && (todoItems.length ? (
        <section aria-label="À traiter" className="rounded-2xl border border-amber-300 bg-amber-50/70 p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-black text-amber-950"><Inbox className="h-4 w-4" /> À traiter</h2>
            <button type="button" onClick={() => onOpen('admin')} className="inline-flex items-center gap-1 text-xs font-bold text-amber-900 underline">Administration <ArrowRight className="h-3.5 w-3.5" /></button>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(210px,1fr))] gap-2">
            {todoItems.map(t => (
              <button key={t.label} type="button" onClick={t.go} className="group flex items-center gap-3 rounded-xl border border-amber-200 bg-white px-3 py-2.5 text-left transition hover:border-amber-400 hover:shadow-sm">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-900">{t.icon}</span>
                <span className="min-w-0"><span className="block text-xl font-black leading-none text-slate-950">{t.n}</span><span className="block text-[11px] leading-tight text-slate-600">{t.label}</span></span>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <p className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm font-semibold text-emerald-900"><CheckCircle2 className="h-4 w-4" /> Rien n'attend de décision : organisateurs, coordonnées, reversements et messages sont à jour.</p>
      ))}

      {alerts.filter(a => a.level !== 'warning' && (!isAdmin || a.forAdmin)).length > 0 && (
        <ul className="space-y-2" aria-label="Alertes importantes">
          {alerts.filter(a => a.level !== 'warning' && (!isAdmin || a.forAdmin)).map((a, i) => (
            <li key={i} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
              <StatusIcon level={a.level} /><span className="flex-1 text-slate-800">{a.text}</span>
              {a.action && <button type="button" onClick={a.action} className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-bold text-slate-800 hover:bg-slate-50">{a.actionLabel}</button>}
            </li>
          ))}
        </ul>
      )}
      {alerts.filter(a => a.level === 'warning').length > 0 && (
        <ul className="space-y-2" aria-label="Alertes">
          {alerts.filter(a => a.level === 'warning').map((a, i) => (
            <li key={i} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
              <StatusIcon level={a.level} />
              <span className="flex-1 text-slate-800">{a.text}</span>
              {a.action && <button type="button" onClick={a.action} className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-bold text-slate-800 hover:bg-slate-50">{a.actionLabel}</button>}
            </li>
          ))}
        </ul>
      )}

      {/* Chiffres clés */}
      <div className="tnb-tiles grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
        <KpiCard icon={<TrendingUp className="h-5 w-5" />} tone="sky" label={`Recettes · ${periodLabel}`} value={money(d.revenue)} testId="kpi-revenue" delta={revDelta}
          foot={<Sparkline values={d.days.map(x => x.usd)} />} />
        {isAdmin
          ? <KpiCard icon={<Coins className="h-5 w-5" />} tone="rose" label="Commission de la plateforme" value={money(d.commission)} sub={d.revenue ? `${pct(d.commission, d.revenue)} % des recettes de la période` : 'sur la période'} />
          : <KpiCard icon={<Coins className="h-5 w-5" />} tone="rose" label="Net pour vous (après commission)" value={money(d.revenue - d.commission)} sub={`commission ${money(d.commission)}`} />}
        <KpiCard icon={<Ticket className="h-5 w-5" />} tone="violet" label="Billets vendus" value={compact(d.ticketsInPeriod)} delta={tixDelta} sub={`${compact(d.soldAll)} au total`}
          foot={<Sparkline values={d.days.map(x => x.n)} color="#6250d6" />} />
        <KpiCard icon={<Percent className="h-5 w-5" />} tone="emerald" label="Remplissage" value={`${pct(d.soldAll, d.capacity)} %`} sub={`${compact(d.soldAll)} / ${compact(d.capacity)} places`}
          aside={<Ring value={d.capacity ? d.soldAll / d.capacity : 0} />} />
      </div>
      <div className="tnb-tiles grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
        <KpiCard small icon={<ScanLine className="h-4 w-4" />} tone="slate" label="Entrées au portique" value={`${pct(d.used, d.soldCount)} %`} sub={`${compact(d.used)} entrée(s) · ${d.denied} refus sur la période`} aside={<Ring small value={d.soldCount ? d.used / d.soldCount : 0} />} />
        <KpiCard small icon={<Globe className="h-4 w-4" />} tone="slate" label="Ventes en ligne" value={money(d.onlineRevenue)} sub={`${d.onlineCount} payée(s) · ${d.pendingOrders} en attente · ${orderStats?.failed ?? 0} échouée(s)`} onClick={() => onOpen('orders')} />
        <KpiCard small icon={<Wallet className="h-4 w-4" />} tone="slate" label="Reversable aux organisateurs" value={money(reversable)} sub={`${pendingPayouts.length} demande(s) en attente`} onClick={() => onOpen(isAdmin ? 'finance' : 'organizers')} />
        {isAdmin && visits
          ? <KpiCard small icon={<Users className="h-4 w-4" />} tone="slate" label="Visiteurs du site" value={compact(visits.today)} sub={`aujourd'hui · ${compact(visits.week)} cette semaine · ${compact(visits.month)} ce mois-ci`} />
          : <KpiCard small icon={<BadgeCheck className="h-4 w-4" />} tone="slate" label="Commandes en ligne (total)" value={compact(orderStats?.paid ?? 0)} sub={`${orderStats?.tickets ?? 0} billet(s) émis en ligne`} onClick={() => onOpen('orders')} />}
      </div>

      {extra}

      {/* Tendances */}
      <div className="grid gap-3 [&>*]:min-w-0 lg:grid-cols-[1.6fr_1fr]">
        <section className={card} aria-label="Recettes par jour">
          <ChartHeader title="Recettes par jour" sub={`${periodLabel} · survolez une colonne pour le détail`} right={<span className="text-sm font-black tabular-nums text-slate-950">{money(d.revenue)}</span>} />
          <ColumnChart
            data={(period > 90 ? weekly(d.days) : d.days).map(x => ({ label: x.label, value: x.usd, detail: `${money(x.usd)} · ${x.n} billet(s)` }))}
            format={v => money(v)}
          />
        </section>
        <div className="grid content-start gap-3">
        <section className={card} aria-label="Meilleurs événements">
          <ChartHeader title="Meilleurs événements" sub="Classés par recettes" right={<button type="button" onClick={() => onOpen('events')} className="text-xs font-bold text-sky-800 underline">Gérer</button>} />
          {topEvents.length ? (
            <ol className="space-y-3">
              {topEvents.map((r, i) => (
                <li key={r.e.id} className="flex items-center gap-3">
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-black ${i === 0 ? 'bg-amber-400 text-amber-950' : 'bg-slate-100 text-slate-600'}`}>{i + 1}</span>
                  <Thumb e={r.e} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2"><p className="truncate text-xs font-bold text-slate-900">{r.e.title}</p><p className="shrink-0 text-xs font-black tabular-nums text-slate-950">{money(r.revenue)}</p></div>
                    <Meter value={r.cap ? r.sold / r.cap : 0} />
                    <p className="mt-0.5 text-[10.5px] tabular-nums text-slate-500">{compact(r.sold)} / {compact(r.cap)} places · {pct(r.sold, r.cap)} %</p>
                  </div>
                </li>
              ))}
            </ol>
          ) : <Empty text="Pas encore de vente." />}
        </section>
        <section className={card} aria-label="Remplissage par catégorie">
          <ChartHeader title="Remplissage par catégorie" sub="Places vendues / jauge" />
          {d.tiers.length ? (
            <ul className="space-y-3">
              {d.tiers.map(t => (
                <li key={t.name}>
                  <div className="mb-1 flex justify-between text-xs"><span className="font-bold text-slate-800">{t.name}</span><span className="tabular-nums text-slate-600">{compact(t.sold)} / {compact(t.cap)} · {pct(t.sold, t.cap)} %</span></div>
                  <Meter value={t.cap ? t.sold / t.cap : 0} />
                </li>
              ))}
            </ul>
          ) : <Empty text="Aucune catégorie ouverte." />}
        </section>
        </div>
      </div>

      <div className="grid gap-3 [&>*]:min-w-0 lg:grid-cols-2">
        <section className={card} aria-label="Entrées par heure">
          <ChartHeader title="Entrées par heure" sub={d.lastScan ? `24 h jusqu'au dernier scan (${new Date(d.lastScan).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })})` : 'Aucune entrée enregistrée pour le moment'} />
          <ColumnChart data={d.hours.map(h => ({ label: h.label, value: h.n, detail: `${h.n} entrée(s) entre ${h.label} et ${String((new Date(h.t).getHours() + 1) % 24).padStart(2, '0')} h` }))} format={v => compact(v)} />
        </section>
        <section className={card} aria-label="Ventes par canal">
          <ChartHeader title="Ventes par canal" sub={`Billets vendus · ${periodLabel}`} />
          {d.channels.length ? <BarList rows={d.channels.map(c => ({ label: c.label, value: c.n, right: `${compact(c.n)} · ${money(c.usd)}` }))} /> : <Empty text="Aucune vente sur la période." />}
        </section>
      </div>

      {/* Événements */}
      <section className={card} aria-label="Événements">
        <ChartHeader title="Événements" sub="À venir d'abord" right={<button type="button" onClick={() => onOpen('events')} className="text-xs font-bold text-sky-800 underline">Gérer</button>} />
        {d.evRows.length ? (
          <div className="-mx-4 overflow-x-auto sm:-mx-5">
            <table className="w-full min-w-[720px] text-xs">
              <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
                <tr><th className="py-2 pl-4 pr-3 font-semibold sm:pl-5">Événement</th><th className="pr-3 font-semibold">Date</th><th className="w-48 pr-3 font-semibold">Remplissage</th><th className="pr-3 text-right font-semibold">Recettes</th><th className="pr-3 text-right font-semibold">Entrées</th><th className="pr-4 font-semibold sm:pr-5">Statut</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {d.evRows.slice(0, 12).map(r => (
                  <tr key={r.e.id} className={`hover:bg-slate-50/80 ${r.upcoming ? '' : 'text-slate-400'}`}>
                    <td className="py-2.5 pl-4 pr-3 sm:pl-5"><div className="flex items-center gap-2.5"><Thumb e={r.e} /><div className="min-w-0"><p className="truncate font-bold text-slate-900">{r.e.title}</p><p className="truncate text-slate-500">{r.e.venue}{r.e.city ? `, ${r.e.city}` : ''}</p></div></div></td>
                    <td className="whitespace-nowrap pr-3 tabular-nums">{new Date(r.e.eventDate).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
                    <td className="pr-3"><Meter value={r.cap ? r.sold / r.cap : 0} /><span className="tabular-nums text-slate-600">{compact(r.sold)} / {compact(r.cap)} · {pct(r.sold, r.cap)} %</span></td>
                    <td className="pr-3 text-right font-bold tabular-nums text-slate-900">{money(r.revenue)}</td>
                    <td className="pr-3 text-right tabular-nums">{compact(r.entered)}<span className="text-slate-400"> ({pct(r.entered, r.sold)} %)</span></td>
                    <td className="pr-4 sm:pr-5"><StatusPill r={r} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty text="Aucun événement. Créez le premier dans « Événements & Vente »." />}
      </section>

      {/* Activité récente */}
      <div className="grid gap-3 [&>*]:min-w-0 lg:grid-cols-2">
        <section className={card} aria-label="Derniers scans">
          <ChartHeader title="Derniers passages au portique" right={<button type="button" onClick={() => onOpen('logs')} className="text-xs font-bold text-sky-800 underline">Journal</button>} />
          {d.recentLogs.length ? (
            <ul className="divide-y divide-slate-100 text-xs">
              {d.recentLogs.map(l => (
                <li key={l.id} className="flex items-center gap-2.5 py-2">
                  <StatusIcon level={l.result === 'granted' ? 'good' : l.result === 'duplicate_denied' ? 'serious' : 'critical'} />
                  <span className="min-w-0 flex-1 truncate"><span className="font-semibold text-slate-900">{l.holderName}</span> <span className="text-slate-500">· {l.gate} · {l.result === 'granted' ? 'entrée' : l.result === 'duplicate_denied' ? 'déjà entré' : 'refusé'}</span></span>
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 tabular-nums text-slate-600">{new Date(l.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
                </li>
              ))}
            </ul>
          ) : <Empty text="Aucun scan pour le moment." />}
        </section>
        <section className={card} aria-label="Dernières commandes en ligne">
          <ChartHeader title="Dernières commandes en ligne" right={<button type="button" onClick={() => onOpen('orders')} className="text-xs font-bold text-sky-800 underline">Tout voir</button>} />
          {d.recentOrders.length ? (
            <ul className="divide-y divide-slate-100 text-xs">
              {d.recentOrders.map(o => (
                <li key={o.id} className="flex items-center gap-2.5 py-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sky-50 text-[10px] font-black text-sky-800">{initials(o.userName)}</span>
                  <span className="min-w-0 flex-1 truncate"><span className="font-semibold text-slate-900">{o.userName}</span> <span className="text-slate-500">· {o.quantity} × {o.tierName} · {o.eventTitle}</span></span>
                  <OrderPill status={o.status} />
                  <span className="w-20 text-right font-bold tabular-nums text-slate-900">{money(o.totalUSD)}</span>
                </li>
              ))}
            </ul>
          ) : <Empty text="Aucune commande en ligne pour le moment." />}
        </section>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Petits composants
// ---------------------------------------------------------------------------
function weekly(days: Array<{ key: string; label: string; usd: number; n: number }>) {
  const out: typeof days = [];
  for (let i = 0; i < days.length; i += 7) {
    const chunk = days.slice(i, i + 7);
    out.push({ key: chunk[0].key, label: `sem. ${chunk[0].label}`, usd: chunk.reduce((s, x) => s + x.usd, 0), n: chunk.reduce((s, x) => s + x.n, 0) });
  }
  return out;
}

const ChartHeader: React.FC<{ title: string; sub?: string; right?: React.ReactNode }> = ({ title, sub, right }) => (
  <div className="mb-3 flex items-start justify-between gap-3"><div className="min-w-0"><h2 className="text-sm font-black text-slate-950">{title}</h2>{sub && <p className="text-[11px] text-slate-500">{sub}</p>}</div>{right && <div className="shrink-0">{right}</div>}</div>
);

const initials = (name?: string) => (name || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]?.toUpperCase() || '').join('') || '?';

const HeaderStat: React.FC<{ icon: React.ReactNode; label: string; value: string }> = ({ icon, label, value }) => (
  <div className="flex items-center gap-2.5 border-white/10 px-4 py-3 sm:px-5 [&:not(:last-child)]:border-r max-sm:[&:nth-child(2)]:border-r-0 max-sm:[&:nth-child(-n+2)]:border-b">
    <span className="text-sky-300">{icon}</span>
    <span className="min-w-0"><span className="block truncate text-slate-400">{label}</span><span className="block text-base font-black tabular-nums text-white">{value}</span></span>
  </div>
);

const TONES: Record<string, string> = {
  sky: 'bg-sky-50 text-sky-700', rose: 'bg-rose-50 text-rose-700', violet: 'bg-violet-50 text-violet-700',
  emerald: 'bg-emerald-50 text-emerald-700', slate: 'bg-slate-100 text-slate-700',
};
const KpiCard: React.FC<{ icon: React.ReactNode; tone: keyof typeof TONES; label: string; value: string; sub?: string; delta?: { text: string; up: boolean } | null; foot?: React.ReactNode; aside?: React.ReactNode; onClick?: () => void; small?: boolean; testId?: string }> = ({ icon, tone, label, value, sub, delta, foot, aside, onClick, small, testId }) => {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag type={onClick ? 'button' : undefined} onClick={onClick} className={`flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white text-left shadow-[0_1px_2px_rgba(11,11,11,0.04)] ${small ? 'p-4' : 'p-5'} ${onClick ? 'transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:gap-2">
            <span className={`flex shrink-0 items-center justify-center rounded-xl ${small ? 'h-8 w-8' : 'h-10 w-10'} ${TONES[tone]}`}>{icon}</span>
            <p className="text-xs font-semibold text-slate-500">{label}</p>
          </div>
          <p className={`mt-2 font-black tracking-tight tabular-nums text-slate-950 ${small ? 'text-xl' : 'text-3xl'}`} data-testid={testId}>{value}</p>
        </div>
        {aside && <div className="hidden shrink-0 sm:block">{aside}</div>}
      </div>
      {delta && <p className="mt-1 text-xs"><Delta {...delta} /> <span className="text-slate-500">vs période précédente</span></p>}
      {sub && <p className="mt-1 text-[11px] text-slate-500">{sub}</p>}
      {foot && <div className="mt-auto pt-1">{foot}</div>}
    </Tag>
  );
};

/** Anneau de progression (remplissage, taux d'entrée). */
const Ring: React.FC<{ value: number; small?: boolean }> = ({ value, small }) => {
  const v = Math.max(0, Math.min(1, value)), size = small ? 44 : 60, sw = small ? 5 : 7, r = (size - sw) / 2, c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="shrink-0 -rotate-90" role="img" aria-label={`${Math.round(v * 100)} %`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={C.seriesSoft} strokeWidth={sw} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={v >= 0.95 ? C.seriesDark : C.series} strokeWidth={sw} strokeLinecap="round" strokeDasharray={`${c * v} ${c}`} />
    </svg>
  );
};

/** Vignette : photo de l'événement, ou ses initiales. */
const Thumb: React.FC<{ e: TicketingEvent }> = ({ e }) => (
  e.imageId
    ? <img src={`/api/public/media/${e.imageId}`} alt="" loading="lazy" className="h-9 w-14 shrink-0 rounded-lg object-cover" />
    : <span className="flex h-9 w-14 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-rose-700 to-sky-700 text-[10px] font-black text-white">{initials(e.title)}</span>
);

const StatusPill: React.FC<{ r: { e: TicketingEvent; upcoming: boolean; cap: number; sold: number } }> = ({ r }) => {
  const [label, cls] = !r.upcoming || r.e.status === 'completed' ? ['Terminé', 'bg-slate-100 text-slate-500']
    : r.cap > 0 && r.sold >= r.cap ? ['Complet', 'bg-violet-50 text-violet-800']
    : (r.e as TicketingEvent & { approval?: string }).approval === 'pending' ? ['En attente', 'bg-amber-50 text-amber-800']
    : r.e.onlineSale === false ? ['Guichet seul', 'bg-sky-50 text-sky-800']
    : ['En vente', 'bg-emerald-50 text-emerald-800'];
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-bold ${cls}`}>{label}</span>;
};

const OrderPill: React.FC<{ status: string }> = ({ status }) => {
  const [label, cls] = status === 'paid' ? ['Payée', 'bg-emerald-50 text-emerald-800'] : status === 'pending' ? ['En attente', 'bg-amber-50 text-amber-800']
    : status === 'refund_required' ? ['À rembourser', 'bg-rose-50 text-rose-800'] : status === 'refunded' ? ['Remboursée', 'bg-sky-50 text-sky-800']
    : status === 'expired' ? ['Expirée', 'bg-slate-100 text-slate-500'] : ['Échouée', 'bg-slate-100 text-slate-500'];
  return <span className={`hidden whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-bold sm:inline-flex ${cls}`}>{label}</span>;
};
const Empty: React.FC<{ text: string }> = ({ text }) => <p className="py-6 text-center text-xs text-slate-500">{text}</p>;

const Delta: React.FC<{ text: string; up: boolean }> = ({ text, up }) => (
  <span className="inline-flex items-center gap-0.5 font-bold" style={{ color: up ? '#006300' : C.critical }}>
    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden><path d={up ? 'M5 1 9 7H1z' : 'M5 9 1 3h8z'} fill="currentColor" /></svg>{text}
  </span>
);

const StatusIcon: React.FC<{ level: 'good' | 'warning' | 'serious' | 'critical' }> = ({ level }) => {
  const label = { good: 'OK', warning: 'Attention', serious: 'Important', critical: 'Urgent' }[level];
  return (
    <span title={label} aria-label={label} className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-black text-white" style={{ background: C[level] }}>
      {level === 'good' ? '✓' : '!'}
    </span>
  );
};

const Meter: React.FC<{ value: number }> = ({ value }) => {
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="h-2 w-full overflow-hidden rounded-full" style={{ background: C.seriesSoft }} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)}>
      <div className="h-full rounded-full" style={{ width: `${v * 100}%`, background: v >= 0.95 ? C.seriesDark : C.series }} />
    </div>
  );
};


/** Courbe miniature (tendance) dans la tuile principale. */
const Sparkline: React.FC<{ values: number[]; color?: string }> = ({ values, color = C.series }) => {
  const w = 240, h = 36;
  const max = Math.max(...values, 1);
  if (values.length < 2) return null;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 3 - (v / max) * (h - 6)]);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="mt-3 h-9 w-full" preserveAspectRatio="none" aria-hidden>
      <path d={`${line} L${w},${h} L0,${h} Z`} fill={color} opacity="0.1" />
      <path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
};

/** Histogramme à une série : colonnes fines arrondies, grille discrète, info-bulle au survol. */
const ColumnChart: React.FC<{ data: Array<{ label: string; value: number; detail: string }>; format: (v: number) => string }> = ({ data, format }) => {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640, H = 220, padL = 52, padR = 8, padT = 10, padB = 26;
  const { max, step } = niceScale(Math.max(...data.map(x => x.value), 0));
  const iw = W - padL - padR, ih = H - padT - padB;
  const slot = iw / Math.max(1, data.length);
  const bw = Math.min(24, Math.max(3, slot - 2));
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  const every = Math.ceil(data.length / (typeof window !== 'undefined' && window.innerWidth < 640 ? 5 : 8));
  const total = data.reduce((s, x) => s + x.value, 0);
  // Moyenne des colonnes non nulles : repère en pointillés pour lire d'un coup d'œil les jours forts.
  const nonZero = data.filter(x => x.value > 0);
  const avg = nonZero.length > 1 ? nonZero.reduce((s, x) => s + x.value, 0) / nonZero.length : 0;
  const avgY = max ? padT + ih - (avg / max) * ih : 0;
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Total ${format(total)}`} onMouseLeave={() => setHover(null)}>
        {ticks.map((t, i) => {
          const y = padT + ih - (t / max) * ih;
          return (
            <g key={i}>
              <line x1={padL} x2={W - padR} y1={y} y2={y} stroke={i === 0 ? C.axis : C.grid} strokeWidth="1" />
              <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="10" fill={C.muted} style={{ fontVariantNumeric: 'tabular-nums' }}>{shortNum(t)}</text>
            </g>
          );
        })}
        {avg > 0 && (
          <g aria-hidden>
            <line x1={padL} x2={W - padR} y1={avgY} y2={avgY} stroke={C.seriesDark} strokeDasharray="4 4" strokeWidth="1" opacity="0.55" />
            <text x={W - padR} y={avgY - 4} textAnchor="end" fontSize="10" fill={C.seriesDark}>moyenne {format(avg)}</text>
          </g>
        )}
        {data.map((x, i) => {
          const cx = padL + slot * i + slot / 2;
          const bh = max ? (x.value / max) * ih : 0;
          const y = padT + ih - bh;
          return (
            <g key={i} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onClick={() => setHover(h => (h === i ? null : i))} tabIndex={0} aria-label={`${x.label} : ${x.detail}`} style={{ cursor: 'pointer' }}>
              <rect x={padL + slot * i} y={padT} width={slot} height={ih} fill="transparent" />
              {bh > 0 && <path d={roundedTop(cx - bw / 2, y, bw, bh, Math.min(4, bw / 2))} fill={hover === i ? C.seriesDark : hover === null ? C.series : C.seriesSoft} />}
              {i % every === 0 && <text x={cx} y={H - 8} textAnchor="middle" fontSize="10" fill={C.muted}>{x.label}</text>}
            </g>
          );
        })}
      </svg>
      {hover !== null && data[hover] && (
        <div className="pointer-events-none absolute top-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs shadow-lg" style={{ left: `clamp(0px, calc(${((padL + slot * hover + slot / 2) / W) * 100}% - 70px), calc(100% - 150px))` }}>
          <p className="font-bold text-slate-900">{data[hover].label}</p>
          <p className="text-slate-600">{data[hover].detail}</p>
        </div>
      )}
      {total === 0 && <p className="absolute inset-0 flex items-center justify-center text-xs text-slate-400">Pas encore de données sur la période</p>}
    </div>
  );
};

/** Barres horizontales (catégories sans ordre) : une seule couleur, valeur au bout. */
const BarList: React.FC<{ rows: Array<{ label: string; value: number; right: string }> }> = ({ rows }) => {
  const max = Math.max(...rows.map(r => r.value), 1);
  return (
    <ul className="space-y-2.5">
      {rows.map(r => (
        <li key={r.label} title={`${r.label} : ${r.right}`}>
          <div className="mb-1 flex justify-between gap-2 text-xs"><span className="truncate font-semibold text-slate-800">{r.label}</span><span className="shrink-0 tabular-nums text-slate-600">{r.right}</span></div>
          <div className="h-3 w-full rounded-r" style={{ background: '#f0efec' }}>
            <div className="h-3 rounded-r" style={{ width: `${(r.value / max) * 100}%`, background: C.series }} />
          </div>
        </li>
      ))}
    </ul>
  );
};

/** Échelle « ronde » : 3 à 5 graduations entières (1, 2, 5, 10, 20, 50…). */
function niceScale(v: number) {
  if (v <= 0) return { max: 4, step: 1 };
  const raw = v / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  const n = raw / p;
  const step = Math.max(1, (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p);
  return { max: Math.ceil(v / step) * step, step };
}
function shortNum(v: number) {
  if (v >= 1_000_000) return `${(v / 1_000_000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} M`;
  if (v >= 1000) return `${(v / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} k`;
  return Math.round(v).toLocaleString('fr-FR');
}
function roundedTop(x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, h);
  return `M${x},${y + h} L${x},${y + rr} Q${x},${y} ${x + rr},${y} L${x + w - rr},${y} Q${x + w},${y} ${x + w},${y + rr} L${x + w},${y + h} Z`;
}
