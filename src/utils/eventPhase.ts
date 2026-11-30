// src/utils/eventPhase.ts — les trois rubriques d'événements (3.10.93). Même règle que le serveur (eventPhaseOf, server/kolapass.mjs).
//   En cours   : en direct, ou qui commence dans 14 jours au plus (vente ouverte) ;
//   À venir    : qui commence dans plus de 14 jours ;
//   Passés     : heure de fin dépassée, ou événement clos. Ils restent dans l'historique ; leur détail est réservé à l'équipe de validation.
import type { TicketingEvent } from '../types';

export type EventPhase = 'ongoing' | 'upcoming' | 'past';
export const UPCOMING_FAR_DAYS = 14;
const DAY = 86_400_000;
const SIX_HOURS = 6 * 3_600_000;

/** Fin de l'événement : heure de fin enregistrée, sinon début + 6 h (anciens événements). */
export const endOfEvent = (e: Pick<TicketingEvent, 'eventDate' | 'endsAt'>): number => {
  const t = e.endsAt ? Date.parse(e.endsAt) : NaN;
  return Number.isFinite(t) ? t : Date.parse(e.eventDate) + SIX_HOURS;
};

export function eventPhase(e: Pick<TicketingEvent, 'eventDate' | 'endsAt' | 'closed' | 'status'>, now: number = Date.now()): EventPhase {
  if (e.closed || e.status === 'completed' || endOfEvent(e) < now) return 'past';
  return Date.parse(e.eventDate) - now > UPCOMING_FAR_DAYS * DAY ? 'upcoming' : 'ongoing';
}

export const PHASES: Array<{ key: EventPhase; label: string; empty: string; hint: string }> = [
  { key: 'ongoing', label: 'En cours', empty: 'Aucun événement en cours.', hint: 'En direct, ou qui commence dans 14 jours au plus' },
  { key: 'upcoming', label: `À venir (+ de ${UPCOMING_FAR_DAYS} jours)`, empty: `Aucun événement à venir à plus de ${UPCOMING_FAR_DAYS} jours.`, hint: `Qui commencent dans plus de ${UPCOMING_FAR_DAYS} jours` },
  { key: 'past', label: 'Passés', empty: 'Aucun événement passé.', hint: 'Terminés ou clos : l\'historique reste, son détail est réservé à l\'équipe de validation' },
];

/** Répartit les événements dans les trois rubriques (en cours et à venir : du plus proche au plus lointain ; passés : du plus récent au plus ancien). */
export function splitByPhase<T extends Pick<TicketingEvent, 'eventDate' | 'endsAt' | 'closed' | 'status'>>(list: T[], now: number = Date.now()): Record<EventPhase, T[]> {
  const out: Record<EventPhase, T[]> = { ongoing: [], upcoming: [], past: [] };
  for (const e of list) out[eventPhase(e, now)].push(e);
  const byDate = (a: T, b: T) => Date.parse(a.eventDate) - Date.parse(b.eventDate);
  out.ongoing.sort(byDate); out.upcoming.sort(byDate); out.past.sort((a, b) => byDate(b, a));
  return out;
}

/** Rubrique à ouvrir au départ : la première qui contient quelque chose (en cours, puis à venir, puis passés). */
export const firstFilledPhase = (g: Record<EventPhase, unknown[]>): EventPhase => (g.ongoing.length ? 'ongoing' : g.upcoming.length ? 'upcoming' : g.past.length ? 'past' : 'ongoing');
