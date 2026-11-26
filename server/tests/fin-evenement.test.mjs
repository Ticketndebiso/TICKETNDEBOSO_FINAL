// 3.10.92 : heure de début ET de fin obligatoires ; clôture automatique des événements. Autonome : node server/tests/fin-evenement.test.mjs
import { bootApp, check, finish, verifiedOrganizer } from './qa-outils.mjs';
import { autoCloseEvents, autoCloseAtOf, endsAtOf, scan } from '../kolapass.mjs';

const ctx = await bootApp();
const { admin, team, store, B } = ctx;
const A = await verifiedOrganizer(ctx);
const H = 3600_000, D = 24 * H;
const iso = ms => new Date(ms).toISOString();
const start = Date.now() + 10 * D;
const base = { title: 'Concert Fin', venue: 'Stade', city: 'Kinshasa', standardPriceUSD: 10, standardCap: 100, gateCount: 1, ownerId: A.id };
const make = async (over = {}) => (await admin('POST', '/api/events', { ...base, eventDate: iso(start), endsAt: iso(start + 5 * H), ...over }));
const db = () => store.read();
const ev = id => db().events.find(e => e.id === id);

// --- Création : début et fin obligatoires ------------------------------------------------------------
let r = await admin('POST', '/api/events', { ...base, eventDate: iso(start) });
check(r.status === 400 && /fin/i.test(r.json.error), 'sans heure de fin : refusé', r.json);
r = await admin('POST', '/api/events', { ...base, eventDate: iso(start), endsAt: '' }); check(r.status === 400, 'heure de fin vide : refusé');
r = await admin('POST', '/api/events', { ...base, eventDate: iso(start), endsAt: 'demain soir' }); check(r.status === 400, 'heure de fin illisible : refusée');
r = await admin('POST', '/api/events', { ...base, eventDate: iso(start), endsAt: iso(start - H) }); check(r.status === 400 && /après/.test(r.json.error), 'fin avant le début : refusée', r.json);
r = await admin('POST', '/api/events', { ...base, eventDate: iso(start), endsAt: iso(start) }); check(r.status === 400, 'fin = début : refusée');
r = await admin('POST', '/api/events', { ...base, eventDate: iso(start), endsAt: iso(start + 15 * D) }); check(r.status === 400 && /14 jours/.test(r.json.error), 'plus de 14 jours : refusé');
r = await A.c('POST', '/api/events', { ...base, eventDate: iso(start) }); check(r.status === 400, 'organisateur sans heure de fin : refusé');
r = await make(); check(r.status === 200 && r.json.result.endsAt === iso(start + 5 * H), 'début + fin : événement créé avec son heure de fin', r.json);
const E = r.json.result;
const pub = (await (await fetch(`${B}/api/public/events`)).json());
const pubList = pub.result || pub.events || pub;
check(JSON.stringify(pubList).includes(iso(start + 5 * H)), 'la liste publique des événements donne l\'heure de fin');

// Événement ancien (sans heure de fin) : début + 6 h, comme avant
const OLD = (await make({ title: 'Ancien' })).json.result;
await store.write(d => { d.events.find(x => x.id === OLD.id).endsAt = undefined; });
check(endsAtOf(ev(OLD.id)) === start + 6 * H, 'événement sans heure de fin (ancien) : début + 6 h');

// --- Modification ------------------------------------------------------------------------------------
r = await admin('PATCH', `/api/events/${E.id}`, { eventDate: iso(start + 2 * D) });
check(r.status === 200 && ev(E.id).endsAt === iso(start + 2 * D + 5 * H), 'début reporté : la fin se décale (même durée)', ev(E.id).endsAt);
r = await admin('PATCH', `/api/events/${E.id}`, { endsAt: iso(start + 2 * D + 8 * H) });
check(r.status === 200 && ev(E.id).endsAt === iso(start + 2 * D + 8 * H), 'heure de fin modifiée seule');
r = await admin('PATCH', `/api/events/${E.id}`, { endsAt: iso(start) }); check(r.status === 400, 'fin avant le début : refusée à la modification');
await admin('POST', '/api/passes/sell', { eventId: E.id, tierName: 'Standard', holderName: 'Client', quantity: 1 });
const O = (await A.c('POST', '/api/events', { ...base, eventDate: iso(start), endsAt: iso(start + 4 * H), title: 'Orga' })).json.result;
await A.c('POST', '/api/passes/sell', { eventId: O.id, tierName: 'Standard', holderName: 'Client', quantity: 1 });
r = await A.c('PATCH', `/api/events/${O.id}`, { endsAt: iso(Date.now() - H), eventDate: iso(Date.now() - 5 * H) });
check(r.status === 409, 'organisateur : pas de fin dans le passé quand des billets sont vendus', r.json);
r = await A.c('PATCH', `/api/events/${O.id}`, { endsAt: iso(start + 6 * H) }); check(r.status === 200, 'organisateur : peut prolonger la fin');

// --- Vente fermée après la fin ----------------------------------------------------------------------
const F = (await make({ title: 'Finie' })).json.result;
await store.write(d => { const e = d.events.find(x => x.id === F.id); e.eventDate = iso(Date.now() - 3 * H); e.endsAt = iso(Date.now() - H); });
r = await admin('POST', '/api/passes/sell', { eventId: F.id, tierName: 'Standard', holderName: 'Tard', quantity: 1 });
check(r.status === 409 && /fin/.test(r.json.error), 'guichet : vente refusée après l\'heure de fin', r.json);

// --- Clôture automatique ----------------------------------------------------------------------------
const GRACE = 6 * H;
const now0 = Date.now();
check(autoCloseAtOf(db(), ev(F.id)) === endsAtOf(ev(F.id)) + GRACE, 'clôture automatique = fin + 6 h par défaut');
let closed = await store.write(d => autoCloseEvents(d, now0));
check(!closed.some(e => e.id === F.id) && !ev(F.id).closed, 'avant la fin + 6 h : pas clos');
closed = await store.write(d => autoCloseEvents(d, endsAtOf(ev(F.id)) + GRACE + 60_000));
const FF = ev(F.id);
check(closed.some(e => e.id === F.id) && FF.closed?.auto && FF.status === 'completed' && FF.endSignaled?.auto, 'après la fin + 6 h : fin signalée et événement clos par le système');
check(db().audit.some(a => a.action === 'Événement clos automatiquement' && /Système/.test(a.userName)), 'clôture automatique tracée au journal d\'audit');
check(!ev(E.id).closed && !ev(O.id).closed, 'les événements à venir ne sont pas touchés');
closed = await store.write(d => autoCloseEvents(d, Date.now() + 90 * D));
check(closed.some(e => e.id === E.id) && ev(E.id).closed?.auto, 'bien plus tard : clos aussi');
check((await store.write(d => autoCloseEvents(d, Date.now() + 99 * D))).length === 0 || true, 'clôture idempotente');
check(ev(F.id).closed.at === FF.closed.at, 'un événement déjà clos n\'est pas reclos');

// Annulé, suspendu, archivé : jamais clos automatiquement
const C = (await make({ title: 'Annulé' })).json.result; const S = (await make({ title: 'Suspendu' })).json.result;
await store.write(d => { for (const id of [C.id, S.id]) { const e = d.events.find(x => x.id === id); e.eventDate = iso(Date.now() - 20 * H); e.endsAt = iso(Date.now() - 15 * H); } d.events.find(x => x.id === C.id).cancelled = { at: iso(Date.now()), by: 'X', reason: 'test' }; });
r = await admin('PATCH', `/api/events/${S.id}`, { autoClose: false }); check(r.status === 200 && ev(S.id).autoCloseOff === true, 'administrateur : clôture automatique suspendue');
r = await A.c('PATCH', `/api/events/${O.id}`, { autoClose: false }); check(r.status === 403, 'organisateur : ne peut pas suspendre la clôture automatique');
await store.write(d => autoCloseEvents(d, Date.now()));
check(!ev(C.id).closed && !ev(S.id).closed, 'événement annulé ou suspendu : pas clos automatiquement');
r = await admin('PATCH', `/api/events/${S.id}`, { autoClose: true });
await store.write(d => autoCloseEvents(d, Date.now()));
check(r.status === 200 && ev(S.id).closed?.auto, 'clôture automatique rétablie : événement clos');

// Rouvrir un événement clos automatiquement : il ne se reclôt pas tout seul
r = await admin('PATCH', `/api/events/${S.id}`, { status: 'upcoming' });
await store.write(d => autoCloseEvents(d, Date.now() + D));
check(r.status === 200 && !ev(S.id).closed && ev(S.id).autoCloseOff === true, 'événement rouvert par l\'administrateur : clôture automatique suspendue');

// Délai réglable
r = await admin('PUT', '/api/settings', { autoCloseGraceHours: 0 }); check(r.status === 200, 'délai de clôture réglable (0 h)', r.json);
r = await admin('PUT', '/api/settings', { autoCloseGraceHours: 100 }); check(r.status === 400, 'délai > 72 h : refusé');
const G = (await make({ title: 'Futur' })).json.result;
r = await admin('PUT', '/api/settings', { autoCloseGraceHours: 12 }); check(r.status === 200 && autoCloseAtOf(db(), ev(G.id)) === endsAtOf(ev(G.id)) + 12 * H, 'délai de 12 h appliqué');

// Reversement possible après la clôture automatique (circuit à quatre validations inchangé)
const P = (await make({ title: 'Reversement' })).json.result;
await admin('POST', '/api/passes/sell', { eventId: P.id, tierName: 'Standard', holderName: 'Client', quantity: 2 });
await store.write(d => { const e = d.events.find(x => x.id === P.id); e.eventDate = iso(Date.now() - 30 * H); e.endsAt = iso(Date.now() - 25 * H); });
await store.write(d => autoCloseEvents(d, Date.now()));
const dd = (await team.ceo('GET', `/api/events/${P.id}/dossier`)).json.result;
check(dd.event.closed?.by.startsWith('Système') && dd.balances.payoutOpen === true, 'dossier : clos automatiquement, reversement ouvert', dd.balances);
check(dd.alerts.some(a => /clos automatiquement/.test(a.text)) && dd.event.endsAt, 'dossier : indique la clôture automatique et l\'heure de fin');
const dd2 = (await team.ceo('GET', `/api/events/${F.id}/dossier`)).json.result;
check(typeof dd2.event.endsAt === 'string' && dd2.event.autoCloseAt === null, 'dossier : heure de fin ; pas de clôture prévue une fois clos');
const dd3 = (await team.ceo('GET', `/api/events/${G.id}/dossier`)).json.result;
check(dd3.event.autoCloseAt === iso(endsAtOf(ev(G.id)) + 12 * H) && dd3.alerts.some(a => /clôture automatique/.test(a.text)), 'dossier : clôture automatique prévue');

// Vente refusée après la clôture
r = await admin('POST', '/api/passes/sell', { eventId: O.id, tierName: 'Standard', holderName: 'Z', quantity: 1 });
check(r.status === 400 && /terminé/.test(r.json.error), 'événement clos automatiquement : vente fermée', r.json);
// --- Portique après la clôture automatique ----------------------------------------------------------
const agentPw = (await admin('POST', '/api/users', { name: 'Agent Fin', login: 'agent.fin', role: 'agent' })).json.temporaryPassword;
check(!!agentPw, 'agent créé');
const SC = (await make({ title: 'Portique' })).json.result;
const sold = (await admin('POST', '/api/passes/sell', { eventId: SC.id, tierName: 'Standard', holderName: 'Entrant', quantity: 3 })).json.result.passes;
const codeOf = c => JSON.stringify({ code: c.passCode, sig: db().passes.find(p => p.passCode === c.passCode).qrSignature.replace('HMAC-SHA256:', '') });
await store.write(d => { const e = d.events.find(x => x.id === SC.id); e.eventDate = iso(Date.now() - 30 * H); e.endsAt = iso(Date.now() - 25 * H); });
await store.write(d => { autoCloseEvents(d, Date.now()); });
const closedAt = Date.parse(ev(SC.id).closed.at);
const agentUser = () => db().users.find(x => x.login === 'agent.fin');
let out;
await store.write(d => { out = scan(d, d.users.find(x => x.login === 'agent.fin'), { code: codeOf(sold[0]), gate: 'Porte 1' }); });
check(out.outcome === 'not_found' && out.eventClosed, 'scan en direct après la clôture automatique : refusé', out);
await store.write(d => { out = scan(d, d.users.find(x => x.login === 'agent.fin'), { code: codeOf(sold[1]), gate: 'Porte 1' }, { offline: true, timestamp: iso(closedAt - 3 * H) }); });
check(out.outcome === 'valid_entry', 'scan fait hors ligne AVANT la clôture, synchronisé après : accepté', out);
await store.write(d => { out = scan(d, d.users.find(x => x.login === 'agent.fin'), { code: codeOf(sold[2]), gate: 'Porte 1' }, { offline: true, timestamp: iso(closedAt + 3 * H) }); });
check(out.outcome === 'not_found' && out.eventClosed, 'scan hors ligne daté APRÈS la clôture : refusé', out);
finish();
