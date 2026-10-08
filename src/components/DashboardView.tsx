// Tableau de bord : chiffres clés, tendances, canaux, catégories, événements, alertes et activité.
// Graphiques en SVG natif (aucune bibliothèque) : légers, nets, lisibles sur téléphone.
import React, { useMemo, useState } from 'react';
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
  onOpen: (tab: 'events' | 'orders' | 'logs' | 'organizers' | 'admin' | 'scanner') => void;
}

export const DashboardView: React.FC<Props> = ({ events, passes, logs, orders, orderStats, payouts, balances, isAdmin, displayCurrency, settings, onOpen }) => {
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

  const pendingPayouts = payouts.filter(p => p.status === 'pending');
  const alerts: Array<{ level: 'critical' | 'serious' | 'warning'; text: string; action?: () => void; actionLabel?: string }> = [];
  if (d.refund.length) alerts.push({ level: 'critical', text: `${d.refund.length} paiement(s) en ligne reçu(s) sans place disponible : à rembourser.`, action: () => onOpen('orders'), actionLabel: 'Voir' });
  if (isAdmin && pendingPayouts.length) alerts.push({ level: 'serious', text: `${pendingPayouts.length} demande(s) de reversement en attente de validation.`, action: () => onOpen('admin'), actionLabel: 'Traiter' });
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

  return (
    <div className="space-y-5" data-testid="dashboard">
      {/* Filtres : une seule rangée au-dessus des graphiques */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black tracking-tight text-slate-950">Tableau de bord</h1>
          <p className="text-xs text-slate-500">{eventId === 'all' ? 'Tous les événements' : events.find(e => e.id === eventId)?.title} · {periodLabel} · mis à jour en direct</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Événement" value={eventId} onChange={e => setEventId(e.target.value)} className="max-w-[16rem] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800">
            <option value="all">Tous les événements</option>
            {events.map(e => <option key={e.id} value={e.id}>{e.title}</option>)}
          </select>
          <div role="group" aria-label="Période" className="flex rounded-xl border border-slate-300 bg-white p-0.5">
            {([7, 30, 90, 365] as Period[]).map(p => (
              <button key={p} type="button" aria-pressed={period === p} onClick={() => setPeriod(p)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-bold ${period === p ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
                {p === 365 ? '12 mois' : `${p} j`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {alerts.length > 0 && (
        <ul className="space-y-2" aria-label="Alertes">
          {alerts.map((a, i) => (
            <li key={i} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
              <StatusIcon level={a.level} />
              <span className="flex-1 text-slate-800">{a.text}</span>
              {a.action && <button type="button" onClick={a.action} className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-bold text-slate-800 hover:bg-slate-50">{a.actionLabel}</button>}
            </li>
          ))}
        </ul>
      )}

      {/* Chiffres clés : un chiffre phare + tuiles */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className={`${card} col-span-2 flex flex-col justify-between lg:col-span-1`}>
          <p className="text-xs font-semibold text-slate-500">Recettes · {periodLabel}</p>
          <p className="mt-1 text-[44px] font-black leading-none tracking-tight text-slate-950 sm:text-5xl" data-testid="kpi-revenue">{money(d.revenue)}</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            {revDelta && <Delta {...revDelta} />}
            <span className="text-slate-500">vs période précédente</span>
            <span className="text-slate-500">· commission {money(d.commission)}</span>
          </div>
          <Sparkline values={d.days.map(x => x.usd)} />
        </div>
        <Tile label="Billets vendus" value={compact(d.ticketsInPeriod)} hint={tixDelta ? undefined : 'sur la période'} delta={tixDelta} sub={`${compact(d.soldAll)} au total`} />
        <Tile label="Remplissage" value={`${pct(d.soldAll, d.capacity)} %`} sub={`${compact(d.soldAll)} / ${compact(d.capacity)} places`} meter={d.capacity ? d.soldAll / d.capacity : 0} />
        <Tile wide label="Entrées au portique" value={`${pct(d.used, d.soldCount)} %`} sub={`${compact(d.used)} entrée(s) · ${d.denied} refus`} meter={d.soldCount ? d.used / d.soldCount : 0} />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Tile label="Ventes en ligne" value={money(d.onlineRevenue)} sub={`${d.onlineCount} commande(s) payée(s) · ${d.pendingOrders} en attente`} onClick={() => onOpen('orders')} />
        <Tile label="Commandes en ligne (total)" value={compact(orderStats?.paid ?? 0)} sub={`${orderStats?.tickets ?? 0} billet(s) · ${orderStats?.failed ?? 0} échouée(s)/expirée(s)`} onClick={() => onOpen('orders')} />
        <Tile wide label="Reversable aux organisateurs" value={money(Object.entries(balances || {}).filter(([k]) => eventId === 'all' || k === eventId).reduce((s, [, v]) => s + Math.max(0, v), 0))} sub={`${pendingPayouts.length} demande(s) en attente`} onClick={() => onOpen('organizers')} />
      </div>

      {/* Tendances */}
      <div className="grid gap-3 lg:grid-cols-2">
        <section className={card} aria-label="Recettes par jour">
          <ChartHeader title="Recettes par jour" sub={`${periodLabel} · survolez une colonne pour le détail`} />
          <ColumnChart
            data={(period > 90 ? weekly(d.days) : d.days).map(x => ({ label: x.label, value: x.usd, detail: `${money(x.usd)} · ${x.n} billet(s)` }))}
            format={v => money(v)}
          />
        </section>
        <section className={card} aria-label="Entrées par heure">
          <ChartHeader title="Entrées par heure" sub={d.lastScan ? `24 heures jusqu'au dernier scan (${new Date(d.lastScan).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })})` : 'Aucune entrée enregistrée pour le moment'} />
          <ColumnChart data={d.hours.map(h => ({ label: h.label, value: h.n, detail: `${h.n} entrée(s) entre ${h.label} et ${String((new Date(h.t).getHours() + 1) % 24).padStart(2, '0')} h` }))} format={v => compact(v)} />
        </section>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <section className={card} aria-label="Ventes par canal">
          <ChartHeader title="Ventes par canal" sub={`Billets vendus · ${periodLabel}`} />
          {d.channels.length ? <BarList rows={d.channels.map(c => ({ label: c.label, value: c.n, right: `${compact(c.n)} · ${money(c.usd)}` }))} /> : <Empty text="Aucune vente sur la période." />}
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

      {/* Événements */}
      <section className={card} aria-label="Événements">
        <div className="mb-3 flex items-center justify-between"><ChartHeader title="Événements" sub="À venir d'abord" /><button type="button" onClick={() => onOpen('events')} className="text-xs font-bold text-sky-800 underline">Gérer</button></div>
        {d.evRows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-left text-slate-500">
                <tr className="border-b border-slate-200"><th className="py-2 pr-3 font-semibold">Événement</th><th className="pr-3 font-semibold">Date</th><th className="w-48 pr-3 font-semibold">Remplissage</th><th className="pr-3 text-right font-semibold">Recettes</th><th className="pr-3 text-right font-semibold">Entrées</th><th className="font-semibold">Vente en ligne</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {d.evRows.slice(0, 12).map(r => (
                  <tr key={r.e.id} className={r.upcoming ? '' : 'text-slate-400'}>
                    <td className="py-2.5 pr-3"><span className="font-bold text-slate-900">{r.e.title}</span><br /><span className="text-slate-500">{r.e.venue}</span></td>
                    <td className="whitespace-nowrap pr-3 tabular-nums">{new Date(r.e.eventDate).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })}{!r.upcoming && <><br /><span className="text-[10px]">terminé</span></>}</td>
                    <td className="pr-3"><Meter value={r.cap ? r.sold / r.cap : 0} /><span className="tabular-nums text-slate-600">{compact(r.sold)} / {compact(r.cap)} · {pct(r.sold, r.cap)} %</span></td>
                    <td className="pr-3 text-right font-bold tabular-nums text-slate-900">{money(r.revenue)}</td>
                    <td className="pr-3 text-right tabular-nums">{compact(r.entered)}<span className="text-slate-400"> ({pct(r.entered, r.sold)} %)</span></td>
                    <td>{r.e.onlineSale === false || r.e.status === 'completed' ? <span className="text-slate-400">fermée</span> : <span className="inline-flex items-center gap-1 font-semibold text-slate-700"><span className="h-2 w-2 rounded-full" style={{ background: C.good }} aria-hidden />ouverte</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty text="Aucun événement. Créez le premier dans « Événements & Vente »." />}
      </section>

      {/* Activité récente */}
      <div className="grid gap-3 lg:grid-cols-2">
        <section className={card} aria-label="Derniers scans">
          <div className="mb-2 flex items-center justify-between"><ChartHeader title="Derniers passages au portique" /><button type="button" onClick={() => onOpen('logs')} className="text-xs font-bold text-sky-800 underline">Journal</button></div>
          {d.recentLogs.length ? (
            <ul className="divide-y divide-slate-100 text-xs">
              {d.recentLogs.map(l => (
                <li key={l.id} className="flex items-center gap-2 py-2">
                  <StatusIcon level={l.result === 'granted' ? 'good' : l.result === 'duplicate_denied' ? 'serious' : 'critical'} />
                  <span className="flex-1 truncate"><span className="font-semibold text-slate-900">{l.holderName}</span> <span className="text-slate-500">· {l.gate} · {l.result === 'granted' ? 'entrée' : l.result === 'duplicate_denied' ? 'déjà entré' : 'refusé'}</span></span>
                  <span className="tabular-nums text-slate-500">{new Date(l.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
                </li>
              ))}
            </ul>
          ) : <Empty text="Aucun scan pour le moment." />}
        </section>
        <section className={card} aria-label="Dernières commandes en ligne">
          <div className="mb-2 flex items-center justify-between"><ChartHeader title="Dernières commandes en ligne" /><button type="button" onClick={() => onOpen('orders')} className="text-xs font-bold text-sky-800 underline">Tout voir</button></div>
          {d.recentOrders.length ? (
            <ul className="divide-y divide-slate-100 text-xs">
              {d.recentOrders.map(o => (
                <li key={o.id} className="flex items-center gap-2 py-2">
                  <StatusIcon level={o.status === 'paid' ? 'good' : o.status === 'pending' ? 'warning' : o.status === 'refund_required' ? 'critical' : 'serious'} />
                  <span className="flex-1 truncate"><span className="font-semibold text-slate-900">{o.userName}</span> <span className="text-slate-500">· {o.quantity} × {o.tierName} · {o.eventTitle}</span></span>
                  <span className="font-bold tabular-nums text-slate-900">{money(o.totalUSD)}</span>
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

const ChartHeader: React.FC<{ title: string; sub?: string }> = ({ title, sub }) => (
  <div className="mb-3"><h2 className="text-sm font-black text-slate-950">{title}</h2>{sub && <p className="text-[11px] text-slate-500">{sub}</p>}</div>
);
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

const Tile: React.FC<{ label: string; value: string; sub?: string; hint?: string; delta?: { text: string; up: boolean } | null; meter?: number; onClick?: () => void; wide?: boolean }> = ({ label, value, sub, delta, meter, onClick, wide }) => {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag type={onClick ? 'button' : undefined} onClick={onClick} className={`min-w-0 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-[0_1px_2px_rgba(11,11,11,0.04)] ${wide ? 'col-span-2 sm:col-span-1' : ''} ${onClick ? 'transition hover:border-slate-400' : ''}`}>
      <p className="text-xs font-semibold text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-black tracking-tight text-slate-950">{value}</p>
      {delta && <p className="mt-0.5 text-xs"><Delta {...delta} /> <span className="text-slate-500">vs période précédente</span></p>}
      {meter !== undefined && <div className="mt-2"><Meter value={meter} /></div>}
      {sub && <p className="mt-1.5 text-[11px] text-slate-500">{sub}</p>}
    </Tag>
  );
};

/** Courbe miniature (tendance) dans la tuile principale. */
const Sparkline: React.FC<{ values: number[] }> = ({ values }) => {
  const w = 240, h = 36;
  const max = Math.max(...values, 1);
  if (values.length < 2) return null;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 3 - (v / max) * (h - 6)]);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="mt-3 h-9 w-full" preserveAspectRatio="none" aria-hidden>
      <path d={`${line} L${w},${h} L0,${h} Z`} fill={C.series} opacity="0.1" />
      <path d={line} fill="none" stroke={C.series} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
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
  const every = Math.ceil(data.length / 8);
  const total = data.reduce((s, x) => s + x.value, 0);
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
        {data.map((x, i) => {
          const cx = padL + slot * i + slot / 2;
          const bh = max ? (x.value / max) * ih : 0;
          const y = padT + ih - bh;
          return (
            <g key={i} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={0} aria-label={`${x.label} : ${x.detail}`}>
              <rect x={padL + slot * i} y={padT} width={slot} height={ih} fill="transparent" />
              {bh > 0 && <path d={roundedTop(cx - bw / 2, y, bw, bh, Math.min(4, bw / 2))} fill={hover === null || hover === i ? C.series : C.seriesSoft} />}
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
