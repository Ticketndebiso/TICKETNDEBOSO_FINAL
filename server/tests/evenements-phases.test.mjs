// 3.10.93 — Événements : trois rubriques (en cours · à venir à plus de 14 jours · passés) et historique des événements passés réservé à
// l'équipe de validation. Autonome : TNB_VERIFY_TRACKING=1 node server/tests/evenements-phases.test.mjs
import fs from 'node:fs';
import { createPaymentProvider } from '../payments.mjs';
import { eventPhaseOf, isEventSealed, UPCOMING_FAR_DAYS } from '../kolapass.mjs';
import { bootApp, check, finish, newClient, verifiedOrganizer } from './qa-outils.mjs';

const ctx = await bootApp({ payment: createPaymentProvider({}) });
const { admin, team, store, B } = ctx;
const db = () => store.read();
const H = 3600_000, D = 24 * H;
const iso = ms => new Date(Date.now() + ms).toISOString();
const A = await verifiedOrganizer(ctx);
const Z = await verifiedOrganizer(ctx); // un autre organisateur
const mk = async (c, title, startMs, durMs = 4 * H) => (await c('POST', '/api/events', { standardGates: ['Porte A'], title, venue: 'Salle', city: 'Kinshasa', eventDate: iso(startMs), endsAt: iso(startMs + durMs), standardPriceUSD: 10, standardCap: 200, plan: 'online' })).json.result;

// ----- Règle des phases (serveur) -----
const E = {
  live: await mk(A.c, 'Concert en cours', 3 * D),
  near: await mk(A.c, 'Dans 13 jours', 13 * D),
  far: await mk(A.c, 'Dans 20 jours', 20 * D),
  gone: await mk(A.c, 'Terminé depuis longtemps', 2 * D),
  fresh: await mk(A.c, 'Terminé il y a une heure', 2 * D),
  shut: await mk(A.c, 'Clos', 2 * D),
  other: await mk(Z.c, 'Autre organisateur', 3 * D),
};
check(Object.values(E).every(e => e?.id), 'sept événements créés', E);
// billets des événements qui vont devenir passés (avant de les vieillir)
for (const key of ['gone', 'fresh', 'shut']) {
  const r = await A.c('POST', '/api/batches', { eventId: E[key].id, tierName: 'Standard', name: 'Plage', startNumber: 1, endNumber: 3, distributorName: 'Revendeur' });
  check(r.status === 200 || r.status === 201, `plage créée pour « ${E[key].title} »`, r.json);
}
const back = (id, startAgoMs, endAgoMs) => store.write(d => { const e = d.events.find(x => x.id === id); e.eventDate = iso(-startAgoMs); e.endsAt = iso(-endAgoMs); });
await back(E.gone.id, 20 * H, 16 * H);   // fin il y a 16 h (> 6 h de délai) : scellé
await back(E.fresh.id, 5 * H, 1 * H);    // fin il y a 1 h : passé, mais pas encore scellé
await back(E.shut.id, 30 * H, 26 * H);
await store.write(d => { d.events.find(x => x.id === E.shut.id).closed = { at: iso(-H), by: 'Admin', byId: 'x' }; });
const ev = id => db().events.find(x => x.id === id);
const phase = k => eventPhaseOf(ev(E[k].id));
check(phase('live') === 'ongoing' && phase('near') === 'ongoing', 'dans 3 jours et dans 13 jours : « en cours »');
check(phase('far') === 'upcoming' && UPCOMING_FAR_DAYS === 14, 'dans 20 jours : « à venir »');
check(['gone', 'fresh', 'shut'].every(k => phase(k) === 'past'), 'heure de fin dépassée ou événement clos : « passé »');
const mid = { eventDate: iso(14 * D - H), endsAt: iso(15 * D) }, over = { eventDate: iso(14 * D + H), endsAt: iso(15 * D) };
check(eventPhaseOf(mid) === 'ongoing' && eventPhaseOf(over) === 'upcoming', 'limite des 14 jours : 13 j 23 h = en cours, 14 j 1 h = à venir');
check(eventPhaseOf({ eventDate: iso(-H), endsAt: iso(2 * H) }) === 'ongoing', 'commencé mais pas fini : en cours');
check(eventPhaseOf({ eventDate: iso(-H), endsAt: iso(2 * H), status: 'completed' }) === 'past', 'déclaré terminé : passé');
check(isEventSealed(db(), ev(E.gone.id)) && isEventSealed(db(), ev(E.shut.id)), 'scellés : fin dépassée de plus de 6 h, ou clos');
check(!isEventSealed(db(), ev(E.fresh.id)) && !isEventSealed(db(), ev(E.live.id)), 'pas scellés : fini depuis 1 h (délai de clôture), ou à venir');
await store.write(d => { const e = d.events.find(x => x.id === E.gone.id); e.autoCloseOff = true; });
check(!isEventSealed(db(), ev(E.gone.id)), 'clôture automatique suspendue et fin non signalée : non scellé (l\'organisateur doit pouvoir signaler la fin)');
await store.write(d => { const e = d.events.find(x => x.id === E.gone.id); e.endSignaled = { at: iso(-8 * H), by: 'Orga', byId: 'x' }; });
check(isEventSealed(db(), ev(E.gone.id)), 'fin signalée : scellé');

// ----- Ce que reçoit chaque rôle -----
const st = async c => (await c('GET', '/api/state')).json;
let s = await st(A.c);
const byId = id => s.events.find(x => x.id === id);
check(byId(E.live.id)?.tiers?.length > 0 && !byId(E.live.id).sealed, 'organisateur : événement en cours complet (billets, tarifs)');
check(byId(E.gone.id)?.sealed === true && byId(E.gone.id).tiers.length === 0 && byId(E.shut.id)?.sealed === true, 'organisateur : événements passés scellés = fiche réduite, sans tarifs ni billets');
check(!byId(E.fresh.id)?.sealed && byId(E.fresh.id)?.tiers?.length > 0, 'organisateur : événement fini depuis 1 h encore complet (délai de grâce)');
check(byId(E.other.id) === undefined, 'organisateur : jamais les événements d\'un autre');
check(!s.batches.some(b => [E.gone.id, E.shut.id].includes(b.eventId)) && s.batches.some(b => b.eventId === E.fresh.id), 'organisateur : plus de plages des événements scellés, gardées pour l\'autre');
check(!s.passes.some(p => [E.gone.id, E.shut.id].includes(p.eventId)) && s.passes.some(p => p.eventId === E.fresh.id), 'organisateur : plus de billets des événements scellés');
check(!s.logs.some(l => [E.gone.id, E.shut.id].includes(l.eventId)), 'organisateur : plus de journal de scans des événements scellés');
check(Array.isArray(s.balances) || typeof s.balances === 'object', 'organisateur : soldes de reversement conservés');
const sa = await st(admin);
check(sa.events.find(x => x.id === E.gone.id)?.tiers?.length > 0 && !sa.events.find(x => x.id === E.gone.id).sealed && sa.passes.some(p => p.eventId === E.gone.id), 'administrateur : historique complet des événements passés (billets compris)');
for (const [who, c] of [['Chef d\'entreprise', team.ceo], ['Responsable commercial', team.commercial], ['Admin financier', team.finance]]) {
  const x = await st(c);
  check(x.events.find(e => e.id === E.gone.id) && !x.events.find(e => e.id === E.gone.id).sealed, `${who} : voit l'événement passé`);
}

// ----- Dossier (revenus, scans, tout le reste) -----
const dos = (c, id) => c('GET', `/api/events/${id}/dossier`);
check((await dos(A.c, E.gone.id)).status === 403 && /équipe de validation/.test((await dos(A.c, E.gone.id)).json.error || ''), 'organisateur : dossier d\'un événement passé refusé (403)');
check((await dos(A.c, E.shut.id)).status === 403, 'organisateur : dossier d\'un événement clos refusé');
check((await dos(A.c, E.fresh.id)).status === 200 && (await dos(A.c, E.live.id)).status === 200, 'organisateur : dossier des événements non scellés accessible');
for (const [who, c] of [['administrateur', admin], ['Chef d\'entreprise', team.ceo], ['Responsable commercial', team.commercial], ['Admin financier', team.finance]]) {
  check((await dos(c, E.gone.id)).status === 200 && (await dos(c, E.shut.id)).status === 200, `${who} : dossier des événements passés accessible`);
}
check((await dos(Z.c, E.gone.id)).status === 403, 'un autre organisateur : refusé');

// ----- Autres accès de l'organisateur -----
const sum = await A.c('GET', `/api/scan/summary?eventId=${E.gone.id}`);
check(sum.status === 404, 'organisateur : synthèse des entrées d\'un événement scellé introuvable', sum.json);
check((await A.c('GET', `/api/scan/summary?eventId=${E.fresh.id}`)).status === 200, 'organisateur : synthèse d\'un événement non scellé disponible');
const gonePass = db().passes.find(p => p.eventId === E.shut.id);
const scan = await A.c('POST', '/api/scan', { code: gonePass.passCode, gate: 'Porte A' });
check(scan.status === 403, 'organisateur : ne peut pas consulter un billet d\'un événement scellé', scan.json);
let r = await A.c('POST', '/api/batches', { eventId: E.shut.id, tierName: 'Standard', startNumber: 10, endNumber: 12 });
check(r.status === 403 || r.status === 409, 'organisateur : plus de nouvelle plage sur un événement scellé');
r = await A.c('POST', `/api/events/${E.shut.id}/invitations`, { tierName: 'Standard', template: 'concert', guests: [{ name: 'Invité' }] });
check(r.status === 403 || r.status === 409, 'organisateur : plus d\'invitation sur un événement scellé');
r = await A.c('POST', '/api/passes/sell', { eventId: E.shut.id, tierName: 'Standard', holderName: 'X', quantity: 1 });
check(r.status === 403 || r.status === 409, 'organisateur : plus de vente sur un événement scellé');

// ----- Agents : plus de billets des événements passés -----
const ag = db().users.find(x => x.role === 'agent');
let agentState = null;
if (ag) {
  const { client } = await import('./qa-outils.mjs');
  await store.write(d => { const u = d.users.find(x => x.id === ag.id); u.mustChangePassword = false; });
}
// (l'état d'un agent est calculé par stateFor : on le vérifie directement)
const { stateFor } = await import('../kolapass.mjs');
const fakeAgent = { id: 'agent-test', role: 'agent', active: true };
agentState = stateFor(db(), fakeAgent);
check(!agentState.events.some(e => [E.gone.id, E.shut.id].includes(e.id)) && agentState.events.some(e => e.id === E.live.id), 'agent : reçoit les événements à contrôler, plus ceux qui sont scellés');
check(!agentState.passes.some(p => [E.gone.id, E.shut.id].includes(p.eventId)), 'agent : plus de liste de billets des événements scellés');

// ----- Interface (lecture du code) -----
const read = f => fs.readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
const ph = read('src/utils/eventPhase.ts'), tabs = read('src/components/EventPhaseTabs.tsx'), team_ = read('src/components/TeamEventsView.tsx'), tp = read('src/components/TicketingProjectView.tsx'), app = read('src/KolaPassApp.tsx');
check(/UPCOMING_FAR_DAYS = 14/.test(ph) && /> UPCOMING_FAR_DAYS \* DAY \? 'upcoming' : 'ongoing'/.test(ph), 'interface : même règle des 14 jours que le serveur');
check(/En cours/.test(ph) && /À venir/.test(ph) && /Passés/.test(ph), 'interface : trois rubriques « En cours », « À venir », « Passés »');
check(/role="tablist"/.test(tabs) && /aria-selected/.test(tabs) && /réservé à l'équipe de validation/.test(tabs), 'sélecteur : accessible et rappel du verrouillage');
check(/<EventPhaseTabs/.test(tp) && /<EventPhaseTabs/.test(team_) && /pastLocked=\{!isAdminUser\}/.test(tp), 'onglet « Événements » et dossiers des équipes : trois rubriques ; verrouillage annoncé aux non-administrateurs');
check(/SealedCard/.test(team_) && /e\.sealed/.test(team_) && /ev\.sealed/.test(tp), 'événement scellé : fiche verrouillée, non cliquable');
check(/sealedEvents=\{state\.events\.filter\(e => e\.sealed\)\}/.test(app) && /events=\{state\.events\.filter\(e => !e\.sealed\)\}/.test(app), 'listes de vente, plages et invitations : sans les événements scellés');

finish();
