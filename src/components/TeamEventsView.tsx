// src/components/TeamEventsView.tsx — « Événements » de l'équipe de validation (2.9.0) : Chef d'entreprise,
// Responsable commercial, Admin financier. Événements en cours (à venir ou du jour) et passés, avec ventes,
// remplissage, état de clôture et sommes dues. Aucune donnée d'acheteur.
import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, CalendarDays, CheckCircle2, Clock, Flag, Lock, MapPin, Phone, Search, Ticket, User, X } from 'lucide-react';
import type { Dues, ServerState } from '../lib/api';
import type { TicketingEvent } from '../types';
import { PHASES, eventPhase, firstFilledPhase, splitByPhase, type EventPhase } from '../utils/eventPhase';
import { EventPhaseTabs } from './EventPhaseTabs';

interface Props {
  state: ServerState;
  money: (usd: number) => string;
  /** 3.10.92 : ouvre le dossier complet de l'événement ; sans lui, le clic ouvre l'aperçu public. */
  onOpenDossier?: (eventId: string) => void;
}

const HOUR = 3600_000;
const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }) : '');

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

const timeOf = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '');

/** 3.10.92 — Aperçu d'un événement : ce que voit le public (photo, date, lieu, présentation, tarifs) puis la situation financière. Aucune donnée d'acheteur. */
const EventPreview: React.FC<{ ev: TicketingEvent; due?: Dues['events'][number]; stage: Stage; money: (usd: number) => string; onClose: () => void }> = ({ ev, due, stage, money, onClose }) => {
  useEffect(() => {
    const onKey = (k: KeyboardEvent) => { if (k.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const sold = ev.tiers.reduce((n, t) => n + (t.sold || 0), 0);
  const cap = ev.tiers.reduce((n, t) => n + (t.capacity || 0), 0);
  const gross = ev.tiers.reduce((n, t) => n + (t.sold || 0) * (t.priceUSD || 0), 0);
  const pct = cap ? Math.round((sold / cap) * 100) : 0;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/60 p-3 sm:p-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`Aperçu de l'événement ${ev.title}`} className="relative w-full max-w-2xl space-y-4 rounded-2xl bg-white p-4 shadow-xl sm:p-5" onClick={x => x.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Aperçu de l'événement · {ev.code}</p>
            <h2 className="text-lg font-black text-slate-950">{ev.title}</h2>
            <span className={`mt-1 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${stage.cls}`}>{stage.icon} {stage.label}</span>
          </div>
          <button type="button" autoFocus onClick={onClose} aria-label="Fermer l'aperçu" className="shrink-0 rounded-xl border-2 border-slate-300 p-1.5 text-slate-700 hover:bg-slate-100"><X className="h-4 w-4" /></button>
        </div>
        {ev.imageId && <img src={`/api/public/media/${ev.imageId}`} alt="" className="aspect-[16/9] w-full rounded-2xl object-cover" />}
        <div className="space-y-1.5 text-sm text-slate-800">
          <p className="flex items-center gap-2"><CalendarDays className="h-4 w-4 shrink-0 text-rose-700" /> <span className="capitalize">{day(ev.eventDate)}</span> de {timeOf(ev.eventDate)}{ev.endsAt ? ` à ${timeOf(ev.endsAt)}` : ''}</p>
          <p className="flex items-center gap-2"><MapPin className="h-4 w-4 shrink-0 text-rose-700" /> {ev.venue}{ev.city ? `, ${ev.city}` : ''}</p>
          <p className="flex items-center gap-2"><User className="h-4 w-4 shrink-0 text-rose-700" /> Organisé par {ev.organizerName}</p>
          {ev.organizerPhone && <p className="flex items-center gap-2"><Phone className="h-4 w-4 shrink-0 text-rose-700" /> <a href={`tel:${ev.organizerPhone}`} className="font-mono underline">{ev.organizerPhone}</a></p>}
        </div>
        {ev.description && <p className="whitespace-pre-line rounded-2xl bg-slate-50 p-3 text-sm text-slate-700">{ev.description}</p>}
        <div>
          <div className="flex items-baseline justify-between text-xs"><span className="font-semibold text-slate-700">{sold.toLocaleString('fr-FR')} / {cap.toLocaleString('fr-FR')} billets</span><span className="font-mono font-bold text-slate-900">{pct} %</span></div>
          <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-200" role="img" aria-label={`Remplissage ${pct} %`}><span className="block h-full rounded-full bg-sky-600" style={{ width: `${Math.min(100, pct)}%` }} /></div>
          <table className="mt-2 w-full text-xs">
            <thead><tr className="text-left text-[10px] uppercase text-slate-500"><th className="py-1 font-bold">Catégorie</th><th className="py-1 font-bold">Tarif</th><th className="py-1 text-right font-bold">Vendus / places</th></tr></thead>
            <tbody>{ev.tiers.map(t => (
              <tr key={t.id} className="border-t border-slate-200"><td className="py-1 font-bold text-slate-800">{t.name}</td><td className="py-1 font-mono">{money(t.priceUSD || 0)}</td><td className="py-1 text-right font-mono">{(t.sold || 0).toLocaleString('fr-FR')} / {(t.capacity || 0).toLocaleString('fr-FR')}</td></tr>
            ))}</tbody>
          </table>
        </div>
        <dl className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-slate-50/60 p-3 text-xs sm:grid-cols-4">
          <div><dt className="text-slate-500">Ventes</dt><dd className="font-mono font-bold text-slate-900">{money(gross)}</dd></div>
          <div><dt className="text-slate-500">Commission</dt><dd className="font-mono font-bold text-slate-900">{ev.commissionRatePercent} %</dd></div>
          <div><dt className="text-slate-500">Reversé</dt><dd className="font-mono font-bold text-emerald-800">{money(due?.paidOutUSD || 0)}</dd></div>
          <div><dt className="text-slate-500">Reste dû</dt><dd className="font-mono font-bold text-sky-800">{money(Math.max(0, due?.remainingUSD || 0))}</dd></div>
        </dl>
        <ul className="space-y-1 text-[11px] text-slate-600">
          <li>Vente en ligne : {ev.onlineSale === false ? 'fermée' : 'ouverte'}{ev.plan ? ` · formule ${ev.plan}` : ''}</li>
          {ev.gates?.length ? <li>Portiques : {ev.gates.map(g => g.name).join(' · ')}</li> : null}
          {ev.endSignaled && <li>Fin signalée par {ev.endSignaled.by} le {day(ev.endSignaled.at)}</li>}
          {ev.closed && <li>Clos par {ev.closed.by} le {day(ev.closed.at)}</li>}
          {ev.cancelled && <li className="font-semibold text-rose-800">Annulé : {ev.cancelled.reason}. Acheteurs remboursés, aucun reversement.</li>}
        </ul>
      </div>
    </div>
  );
};

/** 3.10.93 : événement passé d'un organisateur — fiche verrouillée (l'historique est réservé à l'équipe de validation). */
export const SealedCard: React.FC<{ e: TicketingEvent }> = ({ e }) => (
  <div className="flex h-full min-w-0 flex-col gap-1.5 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-3 text-slate-600" data-sealed="true">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0"><p className="truncate text-sm font-black text-slate-800">{e.title}</p><p className="truncate text-[11px] text-slate-500">{e.code}</p></div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700"><Lock className="h-3 w-3" /> Passé</span>
      </div>
      <p className="flex items-center gap-1.5 text-[11px]"><CalendarDays className="h-3.5 w-3.5 shrink-0" /> {day(e.eventDate)}{e.venue ? ` · ${e.venue}` : ''}</p>
      <p className="text-[10.5px] leading-snug">Historique conservé, détail réservé à l'équipe de validation. Vos reversements restent dans « Reversements ».</p>
  </div>
);

export const TeamEventsView: React.FC<Props> = ({ state, money, onOpenDossier }) => {
  const [view, setView] = useState<EventPhase | null>(null);
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const now = Date.now();
  const dues: Dues | undefined = state.dues;
  const dueOf = (id: string) => dues?.events.find(r => r.eventId === id);
  const groups = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = state.events.filter(e => !term || `${e.code} ${e.title} ${e.organizerName} ${e.venue} ${e.city || ''}`.toLowerCase().includes(term));
    return splitByPhase(list, now);
  }, [state.events, q, now]);
  const phase: EventPhase = view ?? firstFilledPhase(groups);
  const past = groups.past;
  const shown = groups[phase];
  const toClose = past.filter(e => !e.closed && !e.cancelled).length;

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white/90 p-4 shadow-[0_1px_2px_rgba(11,11,11,0.04)] sm:p-5" aria-labelledby="team-events-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 id="team-events-title" className="flex items-center gap-2 text-lg font-black text-slate-950"><Ticket className="h-5 w-5 text-rose-700" /> Événements : en cours, à venir et passés</h1>
          <p className="text-xs text-slate-600">Ventes, remplissage, clôture et sommes dues de chaque événement. Un reversement n'est possible qu'une fois l'événement clos.</p>
        </div>
        <label className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-slate-400" />
          <input aria-label="Rechercher un événement" value={q} onChange={e => setQ(e.target.value)} placeholder="Événement, organisateur, lieu" className="w-full rounded-xl border-2 border-slate-200 py-1.5 pl-8 pr-3 text-xs" />
        </label>
      </div>
      <div className="space-y-2">
        <EventPhaseTabs value={phase} counts={{ ongoing: groups.ongoing.length, upcoming: groups.upcoming.length, past: groups.past.length }} onChange={setView} />
        {toClose > 0 && <p className="text-[11px] font-semibold text-amber-800">{toClose} événement(s) passé(s) pas encore clos</p>}
      </div>
      {shown.length === 0 ? (
        <p className="rounded-xl border-2 border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">{PHASES.find(x => x.key === phase)?.empty}</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {shown.map(e => {
            if (e.sealed) return <li key={e.id} className="min-w-0"><SealedCard e={e} /></li>;
            const st = stageOf(e, now);
            const sold = e.tiers.reduce((n, t) => n + (t.sold || 0), 0);
            const cap = e.tiers.reduce((n, t) => n + (t.capacity || 0), 0);
            const gross = e.tiers.reduce((n, t) => n + (t.sold || 0) * (t.priceUSD || 0), 0);
            const pct = cap ? Math.round((sold / cap) * 100) : 0;
            const d = dueOf(e.id);
            return (
              <li key={e.id} className="min-w-0">
               <div role="button" tabIndex={0} aria-label={onOpenDossier ? `Ouvrir le dossier de l'événement ${e.title}` : `Ouvrir l'aperçu de l'événement ${e.title}`} onClick={() => (onOpenDossier ? onOpenDossier(e.id) : setOpenId(e.id))} onKeyDown={k => { if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); if (onOpenDossier) onOpenDossier(e.id); else setOpenId(e.id); } }} className="h-full min-w-0 cursor-pointer space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5 transition hover:border-sky-400 hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-600">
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
                <p className="flex items-center justify-between gap-2 text-[10px] font-bold text-sky-800">
                  <span>{onOpenDossier ? 'Cliquer pour ouvrir le dossier' : 'Cliquer pour ouvrir l\'aperçu'}</span>
                  {onOpenDossier && <button type="button" onClick={x => { x.stopPropagation(); setOpenId(e.id); }} className="rounded-lg border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-700 hover:bg-slate-100">Aperçu public</button>}
                </p>
               </div>
              </li>
            );
          })}
        </ul>
      )}
      {(() => {
        const ev = openId ? state.events.find(x => x.id === openId) : undefined;
        return ev ? <EventPreview ev={ev} due={dueOf(ev.id)} stage={stageOf(ev, now)} money={money} onClose={() => setOpenId(null)} /> : null;
      })()}
    </section>
  );
};
