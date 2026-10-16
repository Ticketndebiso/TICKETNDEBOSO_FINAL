// src/components/TeamEventsView.tsx — « Événements » de l'équipe de validation (2.9.0) : Chef d'entreprise,
// Responsable commercial, Admin financier. Événements en cours (à venir ou du jour) et passés, avec ventes,
// remplissage, état de clôture et sommes dues. Aucune donnée d'acheteur.
import React, { useMemo, useState } from 'react';
import { CalendarClock, CalendarDays, CheckCircle2, Clock, Flag, Lock, MapPin, Search, Ticket } from 'lucide-react';
import type { Dues, ServerState } from '../lib/api';
import type { TicketingEvent } from '../types';

interface Props {
  state: ServerState;
  money: (usd: number) => string;
}

const HOUR = 3600_000;
const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }) : '');

/** Une seule règle : un événement est « passé » douze heures après son début, ou dès qu'il est clos. */
const isPast = (e: TicketingEvent, now: number) => !!e.closed || e.status === 'completed' || Date.parse(e.eventDate) + 12 * HOUR < now;

type Stage = { label: string; icon: React.ReactNode; cls: string };
function stageOf(e: TicketingEvent, now: number): Stage {
  if (e.cancelled) return { label: `Annulé le ${day(e.cancelled.at)}`, icon: <Lock className="h-3.5 w-3.5" />, cls: 'border-rose-400 bg-rose-50 text-rose-900' };
  if (e.closed) return { label: `Clos le ${day(e.closed.at)}`, icon: <Lock className="h-3.5 w-3.5" />, cls: 'border-emerald-300 bg-emerald-50 text-emerald-900' };
  if (e.endSignaled) return { label: 'Fin signalée, clôture à faire', icon: <Flag className="h-3.5 w-3.5" />, cls: 'border-sky-300 bg-sky-50 text-sky-900' };
  const t = Date.parse(e.eventDate);
  if (t + 12 * HOUR < now) return { label: 'Passé, fin à signaler', icon: <Clock className="h-3.5 w-3.5" />, cls: 'border-amber-300 bg-amber-50 text-amber-900' };
  if (t <= now + 24 * HOUR) return { label: 'Aujourd\'hui', icon: <CalendarClock className="h-3.5 w-3.5" />, cls: 'border-rose-300 bg-rose-50 text-rose-900' };
  return { label: `Dans ${Math.ceil((t - now) / (24 * HOUR))} j`, icon: <CalendarDays className="h-3.5 w-3.5" />, cls: 'border-slate-300 bg-white text-slate-700' };
}

export const TeamEventsView: React.FC<Props> = ({ state, money }) => {
  const [view, setView] = useState<'current' | 'past'>('current');
  const [q, setQ] = useState('');
  const now = Date.now();
  const dues: Dues | undefined = state.dues;
  const dueOf = (id: string) => dues?.events.find(r => r.eventId === id);
  const { current, past } = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = state.events.filter(e => !term || `${e.code} ${e.title} ${e.organizerName} ${e.venue} ${e.city || ''}`.toLowerCase().includes(term));
    const cur = list.filter(e => !isPast(e, now)).sort((a, b) => Date.parse(a.eventDate) - Date.parse(b.eventDate));
    const pas = list.filter(e => isPast(e, now)).sort((a, b) => Date.parse(b.eventDate) - Date.parse(a.eventDate));
    return { current: cur, past: pas };
  }, [state.events, q, now]);
  const shown = view === 'current' ? current : past;
  const toClose = past.filter(e => !e.closed && !e.cancelled).length;

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white/90 p-4 shadow-[0_1px_2px_rgba(11,11,11,0.04)] sm:p-5" aria-labelledby="team-events-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 id="team-events-title" className="flex items-center gap-2 text-lg font-black text-slate-950"><Ticket className="h-5 w-5 text-rose-700" /> Événements en cours et passés</h1>
          <p className="text-xs text-slate-600">Ventes, remplissage, clôture et sommes dues de chaque événement. Un reversement n'est possible qu'une fois l'événement clos.</p>
        </div>
        <label className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-slate-400" />
          <input aria-label="Rechercher un événement" value={q} onChange={e => setQ(e.target.value)} placeholder="Événement, organisateur, lieu" className="w-full rounded-xl border-2 border-slate-200 py-1.5 pl-8 pr-3 text-xs" />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2" role="tablist">
        {([['current', `En cours et à venir (${current.length})`], ['past', `Passés (${past.length})`]] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={view === k} onClick={() => setView(k)} className={`rounded-xl border-2 px-3 py-1.5 text-xs font-bold ${view === k ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>{l}</button>
        ))}
        {toClose > 0 && <span className="text-[11px] font-semibold text-amber-800">{toClose} événement(s) passé(s) pas encore clos</span>}
      </div>
      {shown.length === 0 ? (
        <p className="rounded-xl border-2 border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">{view === 'current' ? 'Aucun événement en cours ni à venir.' : 'Aucun événement passé.'}</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {shown.map(e => {
            const st = stageOf(e, now);
            const sold = e.tiers.reduce((n, t) => n + (t.sold || 0), 0);
            const cap = e.tiers.reduce((n, t) => n + (t.capacity || 0), 0);
            const gross = e.tiers.reduce((n, t) => n + (t.sold || 0) * (t.priceUSD || 0), 0);
            const pct = cap ? Math.round((sold / cap) * 100) : 0;
            const d = dueOf(e.id);
            return (
              <li key={e.id} className="min-w-0 space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-black text-slate-950">{e.title}</p>
                    <p className="truncate text-[11px] text-slate-500">{e.code} · {e.organizerName}</p>
                  </div>
                  <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${st.cls}`}>{st.icon} {st.label}</span>
                </div>
                <p className="flex items-center gap-1.5 text-[11px] text-slate-600"><CalendarDays className="h-3.5 w-3.5 shrink-0" /> {day(e.eventDate)} <MapPin className="ml-1 h-3.5 w-3.5 shrink-0" /> <span className="truncate">{e.venue}{e.city ? `, ${e.city}` : ''}</span></p>
                <div>
                  <div className="flex items-baseline justify-between text-[11px]"><span className="font-semibold text-slate-700">{sold.toLocaleString('fr-FR')} / {cap.toLocaleString('fr-FR')} billets</span><span className="font-mono font-bold text-slate-900">{pct} %</span></div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-200" role="img" aria-label={`Remplissage ${pct} %`}><span className="block h-full rounded-full bg-sky-600" style={{ width: `${Math.min(100, pct)}%` }} /></div>
                </div>
                <dl className="grid grid-cols-3 gap-2 text-[11px]">
                  <div><dt className="text-slate-500">Ventes</dt><dd className="font-mono font-bold text-slate-900">{money(gross)}</dd></div>
                  <div><dt className="text-slate-500">Reversé</dt><dd className="font-mono font-bold text-emerald-800">{money(d?.paidOutUSD || 0)}</dd></div>
                  <div><dt className="text-slate-500">Reste dû</dt><dd className="font-mono font-bold text-sky-800">{money(Math.max(0, d?.remainingUSD || 0))}</dd></div>
                </dl>
                {e.cancelled && <p className="text-[10px] font-semibold text-rose-800">Annulé : {e.cancelled.reason}. Acheteurs remboursés, aucun reversement.</p>}
                {e.closed && <p className="flex items-center gap-1 text-[10px] text-slate-500"><CheckCircle2 className="h-3 w-3" /> Fin signalée par {e.endSignaled?.by || '—'} · clos par {e.closed.by}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
