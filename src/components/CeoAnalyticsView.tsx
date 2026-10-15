// src/components/CeoAnalyticsView.tsx — « Analyse et objectifs » du Chef d'entreprise (2.9.0).
// Objectifs par mois, trimestre et année ; réel, projection de fin de période et rythme nécessaire ; ventes des
// douze derniers mois et prévision des trois suivants ; remplissage prévu de chaque événement à venir.
// L'administrateur voit le même tableau en lecture seule.
import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Gauge, LineChart, Save, Target, TrendingDown, TrendingUp } from 'lucide-react';
import { ApiError, op, type Analytics, type MetricSet, type ObjectiveMetric, type ObjectivePeriod } from '../lib/api';

interface Props {
  analytics: Analytics;
  money: (usd: number) => string;
  /** Chef d'entreprise : peut fixer les objectifs. */
  canEdit: boolean;
  onChanged: () => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
}

const PERIOD_LABEL: Record<ObjectivePeriod, string> = { month: 'Mois en cours', quarter: 'Trimestre en cours', year: 'Année en cours' };
const METRICS: Array<{ k: ObjectiveMetric; label: string; hint: string; money?: boolean }> = [
  { k: 'grossUSD', label: 'Ventes de billets', hint: 'montant des billets vendus', money: true },
  { k: 'commissionUSD', label: 'Commissions', hint: 'revenu de Ticket Nde Biso', money: true },
  { k: 'tickets', label: 'Billets vendus', hint: 'en ligne et au guichet' },
  { k: 'events', label: 'Nouveaux événements', hint: 'créés sur la période' },
  { k: 'organizers', label: 'Organisateurs actifs', hint: 'ayant vendu sur la période' },
];
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const monthLabel = (key: string) => { const [y, m] = key.split('-').map(Number); return `${MONTHS[m - 1]} ${String(y).slice(2)}`; };
const int = (n: number) => Math.round(n).toLocaleString('fr-FR');

type Status = { label: string; icon: React.ReactNode; cls: string };
function statusOf(actual: number, projected: number, target?: number): Status | null {
  if (!target) return null;
  if (actual >= target) return { label: 'Objectif atteint', icon: <CheckCircle2 className="h-3.5 w-3.5" />, cls: 'border-emerald-300 bg-emerald-50 text-emerald-900' };
  const r = projected / target;
  if (r >= 1) return { label: 'En bonne voie', icon: <TrendingUp className="h-3.5 w-3.5" />, cls: 'border-sky-300 bg-sky-50 text-sky-900' };
  if (r >= 0.85) return { label: 'Juste en dessous', icon: <Gauge className="h-3.5 w-3.5" />, cls: 'border-amber-300 bg-amber-50 text-amber-900' };
  return { label: 'En retard', icon: <TrendingDown className="h-3.5 w-3.5" />, cls: 'border-rose-300 bg-rose-50 text-rose-900' };
}

/** Ventes des 12 derniers mois et prévision des 3 suivants (fourchette), avec la ligne d'objectif mensuel. */
const ForecastChart: React.FC<{ a: Analytics; metric: 'grossUSD' | 'commissionUSD' | 'tickets'; fmt: (n: number) => string; monthTarget?: number }> = ({ a, metric, fmt, monthTarget }) => {
  const [hover, setHover] = useState<number | null>(null);
  const rows = [
    ...a.months.map((m, i) => ({ key: m.key, v: m[metric], low: m[metric], high: m[metric], kind: i === a.months.length - 1 ? 'current' as const : 'actual' as const })),
    ...a.forecast.map(f => ({ key: f.key, v: f[metric], low: f[`${metric}Low` as const], high: f[`${metric}High` as const], kind: 'forecast' as const })),
  ];
  const W = 720, H = 250, L = 56, R = 12, T = 18, Bm = 34;
  const max = Math.max(1, ...rows.map(r => r.high), monthTarget || 0) * 1.1;
  const bw = (W - L - R) / rows.length;
  const y = (v: number) => T + (H - T - Bm) * (1 - v / max);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(f => f * max);
  const h = hover !== null ? rows[hover] : null;
  return (
    <div>
      <p className="min-h-5 text-[11px] font-semibold text-slate-700" aria-live="polite">
        {h ? `${monthLabel(h.key)} : ${fmt(h.v)} ${h.kind === 'forecast' ? `(prévision, entre ${fmt(h.low)} et ${fmt(h.high)})` : h.kind === 'current' ? '(mois en cours, au jour d\'aujourd\'hui)' : '(réel)'}` : 'Survolez ou touchez une colonne pour le détail.'}
      </p>
      <div className="scroll-x">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[520px]" role="img" aria-label="Ventes par mois et prévision des trois prochains mois">
          {ticks.map(t => (
            <g key={t}>
              <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#e2e8f0" strokeWidth={1} />
              <text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize={11} fill="#64748b">{metric === 'tickets' ? int(t) : t >= 1000 ? `${Math.round(t / 1000)} k` : Math.round(t)}</text>
            </g>
          ))}
          {rows.map((r, i) => {
            const x = L + i * bw + 3; const w = bw - 6;
            const fc = r.kind === 'forecast';
            return (
              <g key={r.key} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onClick={() => setHover(i)} style={{ cursor: 'pointer' }}>
                <rect x={L + i * bw} y={T} width={bw} height={H - T - Bm} fill="transparent" />
                {r.v > 0 && <rect x={x} y={y(r.v)} width={w} height={Math.max(2, y(0) - y(r.v))} rx={4} fill="#2a78d6" fillOpacity={fc ? 0.28 : r.kind === 'current' ? 0.7 : 1} stroke={fc ? '#2a78d6' : 'none'} strokeDasharray={fc ? '4 3' : undefined} strokeWidth={fc ? 1.5 : 0} />}
                {fc && r.high > r.low && <line x1={x + w / 2} x2={x + w / 2} y1={y(r.high)} y2={y(r.low)} stroke="#334155" strokeWidth={1.5} />}
                {fc && r.high > r.low && [r.high, r.low].map(v => <line key={v} x1={x + w / 2 - 5} x2={x + w / 2 + 5} y1={y(v)} y2={y(v)} stroke="#334155" strokeWidth={1.5} />)}
                {hover === i && <rect x={L + i * bw + 1} y={T} width={bw - 2} height={H - T - Bm} fill="#0f172a" fillOpacity={0.05} />}
                <text x={x + w / 2} y={H - Bm + 16} textAnchor="middle" fontSize={11} fill={fc ? '#2a78d6' : '#475569'} fontWeight={fc ? 700 : 400}>{i % 2 === 0 || rows.length < 10 ? monthLabel(r.key) : ''}</text>
              </g>
            );
          })}
          {monthTarget ? (
            <g>
              <line x1={L} x2={W - R} y1={y(monthTarget)} y2={y(monthTarget)} stroke="#be123c" strokeWidth={2} strokeDasharray="6 4" />
              <text x={W - R} y={y(monthTarget) - 5} textAnchor="end" fontSize={11} fontWeight={700} fill="#9f1239">Objectif mensuel {fmt(monthTarget)}</text>
            </g>
          ) : null}
          <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} stroke="#94a3b8" strokeWidth={1} />
        </svg>
      </div>
      <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-slate-600">
        <span className="flex items-center gap-1"><span className="h-2.5 w-3 rounded-sm bg-[#2a78d6]" /> Réel</span>
        <span className="flex items-center gap-1"><span className="h-2.5 w-3 rounded-sm border border-dashed border-[#2a78d6] bg-[#2a78d6]/30" /> Prévision (trait : fourchette)</span>
        {monthTarget ? <span className="flex items-center gap-1"><span className="h-0 w-4 border-t-2 border-dashed border-rose-700" /> Objectif mensuel</span> : null}
      </div>
    </div>
  );
};

export const CeoAnalyticsView: React.FC<Props> = ({ analytics: a, money, canEdit, onChanged, onNotify }) => {
  const [period, setPeriod] = useState<ObjectivePeriod>('month');
  const [metric, setMetric] = useState<'grossUSD' | 'commissionUSD' | 'tickets'>('grossUSD');
  const p = a.periods[period];
  const [form, setForm] = useState<Record<ObjectiveMetric, string>>({ grossUSD: '', commissionUSD: '', tickets: '', events: '', organizers: '' });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const t = a.objectives[period] || {};
    setForm(Object.fromEntries(METRICS.map(m => [m.k, t[m.k] !== undefined ? String(t[m.k]) : ''])) as Record<ObjectiveMetric, string>);
  }, [period, a.objectives]);
  const fmt = (k: ObjectiveMetric, n: number) => (METRICS.find(m => m.k === k)?.money ? money(n) : int(n));
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try { await op('PUT', '/api/objectives', { period, targets: form }); onNotify('success', `Objectifs enregistrés : ${PERIOD_LABEL[period].toLowerCase()}.`); onChanged(); }
    catch (err) { onNotify('error', err instanceof ApiError ? err.message : 'Erreur inattendue.'); }
    finally { setBusy(false); }
  };
  const elapsedPct = Math.round((p.elapsedDays / p.totalDays) * 100);
  const atRisk = useMemo(() => a.events.filter(e => e.risk !== 'low'), [a.events]);
  const target = p.target as Partial<MetricSet>;

  return (
    <div className="space-y-6">
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white/90 p-4 shadow-[0_1px_2px_rgba(11,11,11,0.04)] sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-lg font-black text-slate-950"><Target className="h-5 w-5 text-rose-700" /> Analyse prédictive et objectifs</h1>
            <p className="text-xs text-slate-600">
              {PERIOD_LABEL[period]} : {elapsedPct} % écoulé, {Math.ceil(p.remainingDays)} jour(s) restant(s).{' '}
              {a.reliable ? `Projection fondée sur le rythme des 30 derniers jours et la tendance de ${a.historyMonths} mois.` : 'Historique encore court : projection fondée sur le rythme des 30 derniers jours seulement.'}
            </p>
          </div>
          <div className="flex gap-1" role="tablist">
            {(['month', 'quarter', 'year'] as const).map(k => (
              <button key={k} type="button" role="tab" aria-selected={period === k} onClick={() => setPeriod(k)} className={`rounded-xl border-2 px-3 py-1.5 text-xs font-bold ${period === k ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>{k === 'month' ? 'Mois' : k === 'quarter' ? 'Trimestre' : 'Année'}</button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {METRICS.map(m => {
            const actual = p.actual[m.k]; const proj = p.projected[m.k]; const tgt = target[m.k];
            const st = statusOf(actual, proj, tgt);
            const base = Math.max(tgt || 0, proj, actual, 1);
            const need = tgt && tgt > actual && p.remainingDays > 0 ? (tgt - actual) / p.remainingDays : 0;
            return (
              <article key={m.k} className="min-w-0 space-y-2 rounded-2xl border border-slate-200 bg-white p-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{m.label}</p>
                <p className="font-mono text-xl font-black text-slate-950">{fmt(m.k, actual)}</p>
                <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-100" role="img" aria-label={`${m.label} : ${fmt(m.k, actual)} réalisés, ${fmt(m.k, proj)} prévus en fin de période${tgt ? `, objectif ${fmt(m.k, tgt)}` : ''}`}>
                  <span className="absolute inset-y-0 left-0 rounded-full bg-sky-200" style={{ width: `${Math.min(100, (proj / base) * 100)}%` }} />
                  <span className="absolute inset-y-0 left-0 rounded-full bg-sky-700" style={{ width: `${Math.min(100, (actual / base) * 100)}%` }} />
                  {tgt ? <span className="absolute inset-y-0 w-0.5 bg-rose-700" style={{ left: `${Math.min(99.5, (tgt / base) * 100)}%` }} /> : null}
                </div>
                <dl className="space-y-0.5 text-[11px]">
                  <div className="flex justify-between gap-2"><dt className="text-slate-500">Prévu en fin de période</dt><dd className="font-mono font-bold text-sky-800">{fmt(m.k, proj)}</dd></div>
                  <div className="flex justify-between gap-2"><dt className="text-slate-500">Objectif</dt><dd className="font-mono font-bold text-slate-900">{tgt ? fmt(m.k, tgt) : 'à définir'}</dd></div>
                  {need > 0 && m.k !== 'organizers' && <div className="flex justify-between gap-2"><dt className="text-slate-500">Rythme nécessaire</dt><dd className="font-mono font-semibold text-slate-700">{m.money ? `${fmt(m.k, need)} / jour` : need >= 1 ? `${need.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} / jour` : `1 tous les ${Math.max(1, Math.round(1 / need))} j`}</dd></div>}
                </dl>
                {st ? <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${st.cls}`}>{st.icon} {st.label}</span> : <span className="text-[10px] text-slate-500">{m.hint}</span>}
              </article>
            );
          })}
        </div>
        <p className="text-[11px] text-slate-500">Barre foncée : réalisé ; barre claire : prévu en fin de période ; trait rouge : objectif.</p>
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr] [&>*]:min-w-0">
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white/90 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><LineChart className="h-4 w-4 text-sky-700" /> 12 derniers mois et prévision à 3 mois</h2>
            <div className="flex gap-1">
              {([['grossUSD', 'Ventes'], ['commissionUSD', 'Commissions'], ['tickets', 'Billets']] as const).map(([k, l]) => (
                <button key={k} type="button" onClick={() => setMetric(k)} className={`rounded-lg border-2 px-2.5 py-1 text-[11px] font-bold ${metric === k ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>{l}</button>
              ))}
            </div>
          </div>
          <ForecastChart a={a} metric={metric} fmt={n => fmt(metric, n)} monthTarget={a.objectives.month?.[metric]} />
          <p className="text-[11px] text-slate-500">Prévision : tendance linéaire des 6 derniers mois complets ; la fourchette correspond à l'écart habituel entre les mois. Une prévision n'est pas une garantie : elle se recalcule à chaque vente.</p>
        </section>

        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white/90 p-4 sm:p-5">
          <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><Target className="h-4 w-4 text-rose-700" /> Objectifs : {PERIOD_LABEL[period].toLowerCase()}</h2>
          {a.objectives[period]?.updatedBy && <p className="text-[11px] text-slate-500">Fixés par {a.objectives[period]!.updatedBy} le {new Date(a.objectives[period]!.updatedAt!).toLocaleDateString('fr-FR')}.</p>}
          <form onSubmit={save} className="space-y-2">
            {METRICS.map(m => (
              <label key={m.k} className="flex items-center justify-between gap-3 text-xs">
                <span className="font-semibold text-slate-700">{m.label}{m.money ? ' ($)' : ''}</span>
                <input inputMode="decimal" aria-label={`Objectif : ${m.label}`} disabled={!canEdit} value={form[m.k]} onChange={e => setForm({ ...form, [m.k]: e.target.value })} placeholder="à définir" className="w-36 rounded-lg border-2 border-slate-300 px-2 py-1.5 text-right font-mono text-xs disabled:bg-slate-50" />
              </label>
            ))}
            {canEdit ? (
              <button disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border-2 border-slate-800 bg-slate-800 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"><Save className="h-3.5 w-3.5" /> Enregistrer les objectifs</button>
            ) : <p className="text-[11px] text-slate-500">Les objectifs sont fixés par le Chef d'entreprise.</p>}
          </form>
          <p className="text-[11px] text-slate-500">Montants en dollars (devise de référence) ; l'affichage suit la devise choisie en haut de l'écran (USD ou CDF).</p>
        </section>
      </div>

      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white/90 p-4 sm:p-5">
        <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><Gauge className="h-4 w-4 text-sky-700" /> Remplissage prévu des événements à venir {atRisk.length > 0 && <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-900"><AlertTriangle className="h-3 w-3" /> {atRisk.length} à soutenir</span>}</h2>
        {a.events.length === 0 ? <p className="rounded-xl border-2 border-dashed border-slate-200 p-5 text-center text-xs text-slate-500">Aucun événement à venir.</p> : (
          <div className="scroll-x">
            <table className="w-full min-w-[640px] text-xs">
              <thead><tr className="border-b-2 border-slate-200 text-left text-[11px] text-slate-500"><th className="py-2 pr-2">Événement</th><th className="pr-2">Date</th><th className="pr-2 text-right">Vendus</th><th className="pr-2 text-right">Vitesse</th><th className="pr-2 text-right">Prévu le jour J</th><th className="pr-2">Remplissage prévu</th><th>Risque</th></tr></thead>
              <tbody>
                {a.events.map(e => (
                  <tr key={e.eventId} className="border-b border-slate-100">
                    <td className="py-2 pr-2"><p className="font-bold text-slate-900">{e.title}</p><p className="text-[10px] text-slate-500">{e.code} · {e.organizerName}</p></td>
                    <td className="pr-2 whitespace-nowrap">{new Date(e.eventDate).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })} <span className="text-slate-500">(J−{Math.ceil(e.daysLeft)})</span></td>
                    <td className="pr-2 text-right font-mono">{int(e.sold)} / {int(e.capacity)}</td>
                    <td className="pr-2 text-right font-mono">{e.velocityPerDay.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} / j</td>
                    <td className="pr-2 text-right font-mono font-bold">{int(e.projectedSold)}</td>
                    <td className="pr-2"><div className="flex items-center gap-2"><div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-sky-600" style={{ width: `${e.projectedFillPercent}%` }} /></div><span className="font-mono">{e.projectedFillPercent} %</span></div></td>
                    <td>{e.risk === 'high' ? <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-900"><TrendingDown className="h-3 w-3" /> Élevé</span> : e.risk === 'medium' ? <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-900"><Gauge className="h-3 w-3" /> Moyen</span> : <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-900"><CheckCircle2 className="h-3 w-3" /> Faible</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-[11px] text-slate-500">Prévu le jour J = vendus + vitesse des 7 derniers jours × jours restants (sans dépasser la jauge). Risque élevé : moins de 30 % de remplissage prévu ; moyen : moins de 60 %.</p>
      </section>
    </div>
  );
};
