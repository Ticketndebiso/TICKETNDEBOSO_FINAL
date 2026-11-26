// 3.10.92 : vente en ligne et génération de plages fermées 2 h 30 après l'heure de début. Autonome : node server/tests/vente-limite.test.mjs
import { bootApp, check, finish, verifiedOrganizer, newClient } from './qa-outils.mjs';
import { salesCutoffOf } from '../kolapass.mjs';

const ctx = await bootApp();
const { admin, store, B } = ctx;
const A = await verifiedOrganizer(ctx);
const H = 3600_000, MIN = 60_000, D = 24 * H;
const iso = ms => new Date(ms).toISOString();
const future = Date.now() + 10 * D;
const base = { title: 'Concert Limite', venue: 'Stade', city: 'Kinshasa', standardPriceUSD: 10, standardCap: 500, gateCount: 1, ownerId: A.id };
const make = async title => (await admin('POST', '/api/events', { ...base, title, eventDate: iso(future), endsAt: iso(future + 8 * H) })).json.result;
const db = () => store.read();
/** Place le début de l'événement `agoMin` minutes dans le passé ; la fin `endInMin` minutes dans le futur. */
const setTimes = (id, agoMin, endInMin) => store.write(d => { const e = d.events.find(x => x.id === id); e.eventDate = iso(Date.now() - agoMin * MIN); e.endsAt = iso(Date.now() + endInMin * MIN); });
const c = await newClient(B);
const order = id => c('POST', '/api/orders', { eventId: id, tierName: 'Standard', quantity: 1, method: 'mobile' });
const plage = (id, from) => admin('POST', '/api/batches', { eventId: id, tierName: 'Standard', startNumber: from, endNumber: from + 4, name: 'Plage' });
const guichet = id => admin('POST', '/api/passes/sell', { eventId: id, tierName: 'Standard', holderName: 'Porte', quantity: 1 });
const catalog = async () => { const j = await (await fetch(`${B}/api/public/events`)).json(); return JSON.stringify(j.result || j.events || j); };

// --- Avant le début : tout est ouvert ---------------------------------------------------------------
const E = await make('Limite A');
let r = await order(E.id); check(r.status === 200 || r.status === 201, 'avant le début : commande en ligne acceptée', r.json);
r = await plage(E.id, 1); check(r.status === 200 || r.status === 201, 'avant le début : plage générée', r.json);
const cat0 = JSON.parse(await catalog());
const listed = (cat0.result || cat0.events || cat0).find?.(e => e.id === E.id);
check(listed && listed.salesClosesAt === iso(future + 150 * MIN), 'catalogue public : heure de fermeture de la vente = début + 2 h 30', listed?.salesClosesAt);

// --- Commencé depuis 2 h 20 : encore ouvert ----------------------------------------------------------
await setTimes(E.id, 140, 200);
r = await order(E.id); check(r.status === 200 || r.status === 201, 'début il y a 2 h 20 : commande en ligne encore acceptée', r.json);
r = await plage(E.id, 10); check(r.status === 200 || r.status === 201, 'début il y a 2 h 20 : plage encore acceptée', r.json);

// --- Commencé depuis 2 h 40 : fermé en ligne et plages, guichet ouvert -------------------------------------
await setTimes(E.id, 160, 200);
r = await order(E.id); check(r.status === 409 && /en ligne est fermée/.test(r.json.error) && /2 h 30/.test(r.json.error), 'début il y a 2 h 40 : commande en ligne refusée (2 h 30)', r.json);
r = await plage(E.id, 20); check(r.status === 409 && /plages fermée/.test(r.json.error), 'début il y a 2 h 40 : génération de plage refusée', r.json);
r = await guichet(E.id); check(r.status === 200 || r.status === 201, 'début il y a 2 h 40 : le guichet reste ouvert jusqu\'à la fin', r.json);
check(!(await catalog()).includes(E.id), 'catalogue public : l\'événement n\'est plus proposé à la vente en ligne');
const nb = db().batches.length;
await plage(E.id, 30); check(db().batches.length === nb, 'aucune plage créée après la limite');

// --- Une commande déjà en cours de paiement n'est pas perdue ------------------------------------------
const P = await make('Limite Paiement');
r = await order(P.id); const pend = r.json.order;
await setTimes(P.id, 200, 100);
r = await c('POST', `/api/orders/${pend.id}/simulate`, { outcome: 'paid' });
check(r.status === 200 && r.json.order?.status === 'paid', 'commande créée avant la limite, payée après : billets bien émis', r.json);

// --- Fin plus proche que la limite : la fin l'emporte -------------------------------------------------
const S = await make('Limite Courte');
await setTimes(S.id, 90, -10);
check(salesCutoffOf(db(), db().events.find(e => e.id === S.id)) === Date.parse(db().events.find(e => e.id === S.id).endsAt), 'événement court : la limite ne dépasse jamais l\'heure de fin');
r = await order(S.id); check(r.status === 409, 'événement court terminé : commande refusée', r.json);

// --- Réglage de l'administrateur ----------------------------------------------------------------------
r = await admin('PUT', '/api/settings', { salesCutoffMinutes: 721 }); check(r.status === 400, 'réglage > 720 minutes : refusé');
r = await admin('PUT', '/api/settings', { salesCutoffMinutes: -5 }); check(r.status === 400, 'réglage négatif : refusé');
r = await admin('PUT', '/api/settings', { salesCutoffMinutes: 300 }); check(r.status === 200 && db().settings.salesCutoffMinutes === 300, 'réglage à 300 minutes enregistré', r.json);
r = await order(E.id); check(r.status === 200 || r.status === 201, 'limite portée à 5 h : événement commencé il y a 2 h 40 de nouveau ouvert', r.json);
r = await admin('PUT', '/api/settings', { salesCutoffMinutes: 0 }); check(r.status === 200, 'réglage à 0 accepté');
const Z = await make('Limite Zéro'); await setTimes(Z.id, 1, 300);
r = await order(Z.id); check(r.status === 409, 'limite à 0 : fermé dès l\'heure de début', r.json);
r = await admin('PUT', '/api/settings', { salesCutoffMinutes: 150 }); check(r.status === 200, 'retour à 150 minutes');

finish();
