// src/components/DirectionPanels.tsx — blocs de pilotage communs au tableau de bord du Chef d'entreprise
// et à celui de l'administrateur (3.10.93) : objectifs, ventes sur douze mois, événements à surveiller,
// trésorerie. Données agrégées uniquement (aucune donnée d'acheteur) ; lecture seule.
import React from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, Gauge, Landmark, Target, TrendingDown, TrendingUp } from 'lucide-react';
import type { Analytics, ObjectiveMetric, ObjectivePeriod, ServerState } from '../lib/api';

export type DirectionTarget = 'analytics' | 'finance' | 'team-events' | 'inv-revenue';
interface BaseProps { onOpen: (tab: DirectionTarget) => void; money: (usd: number) => string }

const card = 'rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-[0_1px_2px_rgba(11,11,11,0.04)]';
const int = (n: number) => Math.round(n).toLocaleString('fr-FR');
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const monthLabel = (key: string) => { const [y, m] = key.split('-').map(Number); return `${MONTHS[m - 1]} ${String(y).slice(2)}`; };
const PERIODS: Array<{ k: ObjectivePeriod; label: string }> = [{ k: 'month', label: 'Ce mois-ci' }, { k: 'quarter', label: 'Ce trimestre' }, { k: 'year', label: 'Cette année' }];

const Head: React.FC<{ title: string; sub?: string; icon: React.ReactNode; go?: () => void; goLabel?: string }> = ({ title, sub, icon, go, goLabel }) => (
  <div className="mb-3 flex items-start justify-between gap-2">
    <div className="min-w-0">
      <h2 className="flex items-center gap-2 text-sm font-black text-slate-950">{icon}{title}</h2>
      {sub && <p className="mt-0.5 text-[11px] text-slate-500">{sub}</p>}
    </div>
    {go && <button type="button" onClick={go} className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-sky-800 underline">{goLabel || 'Détail'} <ArrowRight className="h-3.5 w-3.5" /></button>}
  </div>
);

const Bar: React.FC<{ ratio: number; projected?: number; tone: string }> = ({ ratio, projected, tone }) => (
  <div className="relative h-2.5 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={`${Math.round(Math.min(1, ratio) * 100)} % de l'objectif`}>
    {projected !== undefined && <div className="absolute inset-y-0 left-0 rounded-full bg-slate-300/80" style={{ width: `${Math.min(100, Math.max(0, projected) * 100)}%` }} />}
    <div className={`absolute inset-y-0 left-0 rounded-full ${tone}`} style={{ width: `${Math.min(100, Math.max(0, ratio) * 100)}%` }} />
  </div>
);

/** Verdict d'un objectif : atteint, en bonne voie, juste en dessous, en retard (même règle que « Analyse et objectifs »). */
function verdict(actual: number, projected: number, target: number) {
  if (actual >= target) return { label: 'Atteint', cls: 'text-emerald-800', icon: <CheckCircle2 className="h-3.5 w-3.5" />, tone: 'bg-emerald-600' };
  const r = projected / target;
  if (r >= 1) return { label: 'En bonne voie', cls: 'text-sky-800', icon: <TrendingUp className="h-3.5 w-3.5" />, tone: 'bg-sky-600' };
  if (r >= 0.85) return { label: 'Juste en dessous', cls: 'text-amber-800', icon: <Gauge className="h-3.5 w-3.5" />, tone: 'bg-amber-500' };
  return { label: 'En retard', cls: 'text-rose-800', icon: <TrendingDown className="h-3.5 w-3.5" />, tone: 'bg-rose-600' };
}

/** Objectifs du mois, du trimestre et de l'année : ventes de billets et commissions, avec la projection de fin de période. */
export const ObjectivesPanel: React.FC<BaseProps & { analytics: Analytics; canEdit?: boolean }> = ({ analytics: a, money, onOpen, canEdit }) => {
  const metrics: Array<{ k: ObjectiveMetric; label: string }> = [{ k: 'grossUSD', label: 'Ventes de billets' }, { k: 'commissionUSD', label: 'Commissions' }];
  const anyTarget = PERIODS.some(p => metrics.some(m => (a.periods[p.k].target as Record<string, number | undefined>)[m.k]));
  return (
    <section className={card} aria-label="Objectifs">
      <Head title="Objectifs" icon={<Target className="h-4 w-4 text-rose-700" />} sub="Réel, et trait gris = projection de fin de période" go={() => onOpen('analytics')} goLabel={canEdit ? 'Fixer les objectifs' : 'Analyse'} />
      {!anyTarget && <p className="mb-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-600">{canEdit ? 'Aucun objectif fixé pour le moment : fixez-les dans « Analyse et objectifs » pour suivre le rythme ici.' : 'Aucun objectif fixé par le Chef d\'entreprise pour le moment.'}</p>}
      <div className="grid gap-4 sm:grid-cols-3">
        {PERIODS.map(p => {
          const per = a.periods[p.k];
          const target = per.target as Record<string, number | undefined>;
          return (
            <div key={p.k} className="space-y-3">
              <p className="text-[11px] font-black uppercase tracking-wide text-slate-500">{p.label} <span className="font-semibold normal-case">· jour {per.elapsedDays}/{per.totalDays}</span></p>
              {metrics.map(m => {
                const actual = per.actual[m.k]; const proj = per.projected[m.k]; const t = target[m.k];
                const v = t ? verdict(actual, proj, t) : null;
                return (
                  <div key={m.k}>
                    <div className="flex items-baseline justify-between gap-2 text-xs"><span className="font-bold text-slate-800">{m.label}</span><span className="font-mono font-black tabular-nums text-slate-950">{money(actual)}</span></div>
                    <Bar ratio={t ? actual / t : 0} projected={t ? proj / t : undefined} tone={v?.tone || 'bg-slate-400'} />
                    <p className="mt-0.5 flex items-center justify-between gap-2 text-[10.5px] text-slate-500">
                      <span>{t ? `Objectif ${money(t)}` : 'Pas d\'objectif'}</span>
                      {v && <span className={`inline-flex items-center gap-1 font-bold ${v.cls}`}>{v.icon}{v.label}</span>}
                    </p>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </section>
  );
};

/** Ventes des douze derniers mois et prévision du mois suivant (colonnes SVG, sans bibliothèque). */
export const MonthsPanel: React.FC<BaseProps & { analytics: Analytics }> = ({ analytics: a, money, onOpen }) => {
  const rows = [
    ...a.months.map((m, i) => ({ key: m.key, v: m.grossUSD, kind: i === a.months.length - 1 ? 'current' : 'actual' } as const)),
    ...a.forecast.slice(0, 1).map(f => ({ key: f.key, v: f.grossUSD, kind: 'forecast' } as const)),
  ];
  const max = Math.max(1, ...rows.map(r => r.v));
  const total12 = a.months.reduce((s, m) => s + m.grossUSD, 0);
  const next = a.forecast[0];
  return (
    <section className={card} aria-label="Ventes sur douze mois">
      <Head title="Ventes de billets · 12 mois" icon={<TrendingUp className="h-4 w-4 text-sky-700" />} sub={`Total ${money(total12)}${next ? ` · prévision ${monthLabel(next.key)} : ${money(next.grossUSD)}` : ''}`} go={() => onOpen('analytics')} goLabel="Prévisions" />
      <div className="flex h-36 items-end gap-1" role="img" aria-label="Ventes de billets par mois">
        {rows.map(r => (
          <div key={r.key} className="flex h-full min-w-0 flex-1 flex-col justify-end" title={`${monthLabel(r.key)} : ${money(r.v)}${r.kind === 'forecast' ? ' (prévision)' : r.kind === 'current' ? ' (mois en cours)' : ''}`}>
            <div className={`w-full rounded-t ${r.kind === 'forecast' ? 'border border-dashed border-sky-600 bg-sky-100' : r.kind === 'current' ? 'bg-sky-400' : 'bg-sky-600'}`} style={{ height: `${Math.max(r.v > 0 ? 3 : 0, (r.v / max) * 100)}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-1 text-[9.5px] text-slate-500">
        {rows.map((r, i) => <span key={r.key} className={`min-w-0 flex-1 truncate text-center ${r.kind === 'forecast' ? 'font-bold text-sky-700' : ''}`}>{i % 2 === 0 || rows.length < 8 ? monthLabel(r.key).split(' ')[0] : ''}</span>)}
      </div>
      {!a.reliable && <p className="mt-2 text-[11px] text-slate-500">Historique court ({a.historyMonths} mois) : la prévision est indicative.</p>}
    </section>
  );
};

/** Événements à venir dont le remplissage prévu est faible : ce qu'il faut promouvoir ou surveiller. */
export const AtRiskPanel: React.FC<BaseProps & { analytics: Analytics }> = ({ analytics: a, onOpen }) => {
  const order = { high: 0, medium: 1, low: 2 } as const;
  const rows = a.events.filter(e => e.risk !== 'low').sort((x, y) => order[x.risk] - order[y.risk] || x.daysLeft - y.daysLeft).slice(0, 5);
  return (
    <section className={card} aria-label="Événements à surveiller">
      <Head title="Événements à surveiller" icon={<AlertTriangle className="h-4 w-4 text-amber-600" />} sub="Remplissage prévu à la date de l'événement" go={() => onOpen('team-events')} goLabel="Tous les événements" />
      {rows.length ? (
        <ul className="space-y-3">
          {rows.map(e => (
            <li key={e.eventId}>
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="min-w-0 truncate font-bold text-slate-900">{e.title}</span>
                <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-black ${e.risk === 'high' ? 'border-rose-300 bg-rose-50 text-rose-800' : 'border-amber-300 bg-amber-50 text-amber-900'}`}>{e.risk === 'high' ? 'Risque élevé' : 'À surveiller'}</span>
              </div>
              <Bar ratio={e.capacity ? e.sold / e.capacity : 0} projected={Math.min(1, e.projectedFillPercent / 100)} tone={e.risk === 'high' ? 'bg-rose-600' : 'bg-amber-500'} />
              <p className="mt-0.5 text-[10.5px] text-slate-500">{int(e.sold)} / {int(e.capacity)} places · {e.daysLeft >= 0 ? `dans ${e.daysLeft} j` : 'passé'} · remplissage prévu {Math.round(e.projectedFillPercent)} % · {e.organizerName}</p>
            </li>
          ))}
        </ul>
      ) : <p className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-900"><CheckCircle2 className="h-4 w-4" /> Aucun événement à venir en difficulté.</p>}
    </section>
  );
};

/** Trésorerie : ce qui a été encaissé, la part de la plateforme, ce qui reste dû aux organisateurs. */
export const TreasuryPanel: React.FC<BaseProps & { state: ServerState }> = ({ state, money, onOpen }) => {
  const t = state.treasury;
  if (!t) return null;
  const items = [
    { label: 'Encaissé (billets)', value: t.collectedUSD, hint: 'En ligne + guichet, hors tests' },
    { label: 'Commissions', value: t.commissionUSD, hint: 'Revenu de la plateforme' },
    { label: 'Dû aux organisateurs', value: t.owedToOrganizersUSD, hint: 'Reste à reverser' },
    { label: 'Déjà reversé', value: t.paidOutUSD, hint: `${money(t.inProgressUSD)} en cours de validation` },
  ];
  return (
    <section className={card} aria-label="Trésorerie">
      <Head title="Trésorerie" icon={<Landmark className="h-4 w-4 text-sky-700" />} sub="Chiffres de la plateforme, toutes ventes confondues" go={() => onOpen('finance')} goLabel="Finance" />
      <dl className="grid grid-cols-2 gap-2">
        {items.map(i => (
          <div key={i.label} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3" title={i.hint}>
            <dt className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">{i.label}</dt>
            <dd className="mt-0.5 font-mono text-base font-black tabular-nums text-slate-950">{money(i.value || 0)}</dd>
            <p className="text-[10px] text-slate-500">{i.hint}</p>
          </div>
        ))}
      </dl>
    </section>
  );
};
