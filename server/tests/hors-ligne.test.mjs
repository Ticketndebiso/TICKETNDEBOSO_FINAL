// 2.9.3 / 2.9.5 : scan uniquement en ligne par défaut ; hors ligne : un portique par lot de billets ; le contrôle hors ligne n'est autorisé que par l'administrateur,
// événement par événement. Doublons découverts à la synchronisation, scans hors ligne non autorisés.
// Autonome : node server/tests/hors-ligne.test.mjs
import http from 'node:http';
import { createApp } from '../app.mjs';
import { createMemoryStore } from '../store.mjs';
import { createPaymentProvider } from '../payments.mjs';
import { offlineKeyOf, updateEvent } from '../kolapass.mjs';
import { TEAM } from './equipe.mjs';

let passed = 0;
const ok = (c, m, x) => { if (!c) { console.error(`✗ ${m}`, x !== undefined ? JSON.stringify(x).slice(0, 500) : ''); process.exit(1); } passed++; console.log(`✓ ${m}`); };
const listen = h => new Promise(r => { const s = http.createServer(h); s.listen(0, '127.0.0.1', () => r(s)); });
function client(base, ip) {
  let cookie = '';
  const call = async (method, url, body) => {
    const res = await fetch(base + url, {
      method,
      headers: { 'X-Requested-With': 'kolapass', 'X-Forwarded-For': ip, ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = /Max-Age=0/.test(set) ? '' : set.split(';')[0];
    return { status: res.status, json: await res.json().catch(() => null) };
  };
  return call;
}
let ipN = 10;
const newIp = () => `203.0.113.${ipN++}`;
const now30 = () => Math.floor(Date.now() / 30_000);


const mails = [];
const store = createMemoryStore();
const srv = await listen(createApp({ store, setupCode: 'code', secureCookies: true, trustProxy: true, payment: createPaymentProvider({}),
  notifier: { mode: 'off', mailReady: true, problems: [], describe: 'test', sms: async () => {}, mail: async (to, subject, text) => { mails.push({ to, subject, text }); } } }));
const B = `http://127.0.0.1:${srv.address().port}`;
const admin = client(B, newIp());
let r = await admin('POST', '/api/setup', { setupCode: 'code', name: 'Admin', login: 'chef', password: 'Gombe-Kin-2026', team: TEAM });
ok(r.status === 201, 'administrateur créé');
await store.write(d => { d.users.find(u => u.login === 'chef').email = 'admin@exemple.cd'; });
const mkEvent = async title => (await admin('POST', '/api/events', {
  title, venue: 'Stade des Martyrs', city: 'Kinshasa', eventDate: new Date(Date.now() + 10 * 86400_000).toISOString(),
  standardPriceUSD: 10, standardCap: 200, vipPriceUSD: 0, vipCap: 0, vvipPriceUSD: 0, vvipCap: 0,
})).json.result;
const ev = await mkEvent('Concert Fleuve');
const ev2 = await mkEvent('Match Vita');
ok(!ev.offlineScan && !ev2.offlineScan, 'nouvel événement : contrôle hors ligne désactivé par défaut');
r = await admin('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'Guichet', quantity: 4 });
const sold = r.json.result.passes;
r = await admin('POST', '/api/passes/sell', { eventId: ev2.id, tierName: 'Standard', holderName: 'Guichet', quantity: 2 });
const sold2 = r.json.result.passes;

r = await admin('POST', '/api/users', { name: 'Agent Porte A', login: 'agent.a', role: 'agent' });
const agentA = client(B, newIp());
await agentA('POST', '/api/auth/login', { login: 'agent.a', password: r.json.temporaryPassword });
await agentA('POST', '/api/auth/password', { currentPassword: r.json.temporaryPassword, newPassword: 'Porte-A-Kin-2026' });
r = await admin('POST', '/api/users', { name: 'Agent Porte B', login: 'agent.b', role: 'agent' });
const agentB = client(B, newIp());
await agentB('POST', '/api/auth/login', { login: 'agent.b', password: r.json.temporaryPassword });
await agentB('POST', '/api/auth/password', { currentPassword: r.json.temporaryPassword, newPassword: 'Porte-B-Kin-2026' });

// 1. Par défaut : aucune empreinte hors ligne chez les agents (le téléphone ne peut rien vérifier sans réseau)
r = await agentA('GET', '/api/state');
ok(r.json.passes.length === 6 && r.json.passes.every(p => p.offlineKey === ''), 'par défaut : aucune empreinte hors ligne envoyée aux agents');
ok(r.json.events.every(e => !e.offlineScan), 'par défaut : les événements vus par l\'agent sont « en ligne uniquement »');

// 2. Seul l'administrateur autorise, et seulement après avoir défini les portiques (2.9.5)
r = await agentA('PATCH', `/api/events/${ev.id}`, { offlineScan: true, offlineGates: ['Porte A', 'Porte B'] });
ok(r.status === 403, 'un agent ne peut pas autoriser le hors ligne', r);
await store.write(d => { d.events.find(e => e.id === ev.id).ownerId = 'org-test'; });
let err;
try { await store.write(d => updateEvent(d, { id: 'org-test', role: 'organizer', name: 'Organisateur' }, ev.id, { offlineScan: true, offlineGates: ['Porte A'] })); } catch (e) { err = e; }
ok(err?.status === 403 && /administrateur/.test(err.message), 'l\'organisateur propriétaire ne peut pas autoriser le hors ligne', err?.message);
r = await admin('PATCH', `/api/events/${ev.id}`, { offlineScan: true });
ok(r.status === 400 && /portiques/.test(r.json.error), '2.9.5 : sans portiques définis, l\'autorisation est refusée', r.json);
r = await admin('PATCH', `/api/events/${ev.id}`, { offlineScan: true, offlineGates: Array.from({ length: 21 }, (_, i) => `P${i}`) });
ok(r.status === 400, '2.9.5 : 20 portiques au plus');
// Deux autres ventes au guichet avant l'autorisation : trois lots (4, 2 et 2 billets)
const saleB = (await admin('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'Famille Mbuyi', quantity: 2 })).json.result.passes;
const saleC = (await admin('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'Famille Kalala', quantity: 2 })).json.result.passes;
r = await admin('PATCH', `/api/events/${ev.id}`, { offlineScan: true, offlineGates: ['Porte A', ' Porte B ', 'porte a'] });
ok(r.status === 200 && r.json.result.offlineScan?.by === 'Admin' && JSON.stringify(r.json.result.offlineScan.gates) === '["Porte A","Porte B"]', 'l\'administrateur autorise avec ses portiques (noms nettoyés, doublons retirés, auteur tracé)', r.json.result.offlineScan);
r = await admin('GET', '/api/state');
ok(r.json.audit.some(a => /contrôle hors ligne AUTORISÉ — 2 portique/.test(JSON.stringify(a))), 'autorisation et répartition inscrites au journal d\'audit');
const gateOf = id => r.json.passes.find(p => p.id === id)?.offlineGate;
ok(sold.every(p => gateOf(p.id) === gateOf(sold[0].id)) && saleB.every(p => gateOf(p.id) === gateOf(saleB[0].id)) && saleC.every(p => gateOf(p.id) === gateOf(saleC[0].id)), 'chaque lot (vente au guichet) est rattaché à un seul portique');
const load = g => r.json.passes.filter(p => p.eventId === ev.id && p.offlineGate === g).length;
ok(gateOf(sold[0].id) === 'Porte A' && load('Porte A') === 4 && load('Porte B') === 4, 'lots répartis pour équilibrer les portiques (4 et 4)', { A: load('Porte A'), B: load('Porte B') });
ok(r.json.passes.filter(p => p.eventId === ev2.id).every(p => !p.offlineGate), 'les billets d\'un événement non autorisé n\'ont pas de portique');
// Ventes après l'autorisation : le lot reçoit aussitôt le portique le moins chargé
const saleD = (await admin('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'Retardataire', quantity: 1 })).json.result.passes;
const plage = (await admin('POST', '/api/batches', { eventId: ev.id, tierName: 'Standard', startNumber: 1, endNumber: 3, distributorName: 'Revendeur Matonge' })).json.result;
r = await admin('GET', '/api/state');
ok(gateOf(saleD[0].id) === 'Porte A', 'billet vendu après l\'autorisation : portique attribué aussitôt');
ok(plage.passes.every(p => gateOf(p.id) === 'Porte B'), 'plage créée après l\'autorisation : toute la plage au même portique (le moins chargé)');

r = await agentA('GET', '/api/state');
const pA = r.json.passes.find(p => p.id === sold[0].id);
const pOther = r.json.passes.find(p => p.id === sold2[0].id);
ok(pA.offlineKey === offlineKeyOf(sold[0].qrSignature) && pA.offlineGate === 'Porte A' && pOther.offlineKey === '' && !pOther.offlineGate, 'empreintes et portiques envoyés seulement pour l\'événement autorisé');
const agEv = r.json.events.find(e => e.id === ev.id);
ok(agEv.offlineScan?.by === 'Admin' && !agEv.offlineScan.byId && agEv.offlineScan.gates.length === 2, 'l\'agent voit l\'autorisation et les portiques (sans identifiant interne)');
ok(['Porte A', 'Porte B'].every(g => r.json.settings.gates.includes(g)), 'les portiques de l\'événement sont proposés sur le téléphone de l\'agent');
const sig0 = sold[0].qrSignature.replace('HMAC-SHA256:', '');
const pub = await fetch(`${B}/api/public/ticket?c=${sold[0].passCode}&s=${sig0}`).then(x => x.json());
ok(pub.entryGate === 'Porte A', 'le billet de l\'acheteur indique son portique (« Entrée par »)', pub);

// 3. Billet copié présenté à deux portiques : refusé au mauvais portique, même s'il est le premier
const t1 = new Date(Date.now() - 120_000).toISOString(), t2 = new Date(Date.now() - 60_000).toISOString();
r = await agentB('POST', '/api/scan', { code: sold[1].qrPayload, gate: 'Porte B' });
ok(r.json.result.outcome === 'not_found' && r.json.result.wrongGate === true && r.json.result.expectedGate === 'Porte A', 'en ligne : billet présenté au mauvais portique refusé, avec le bon portique indiqué', r.json.result);
r = await admin('GET', '/api/state');
ok(r.json.passes.find(p => p.id === sold[1].id).status === 'valid' && r.json.logs.some(l => l.passId === sold[1].id && /Mauvais portique/.test(l.notes)), 'le billet reste valable pour son portique ; le refus est au journal');
r = await agentB('POST', '/api/scan/sync', { scans: [{ qr: sold[1].qrPayload, gate: 'Porte B', timestamp: t1 }] });
ok(r.json.result.results[0].outcome === 'not_found', 'hors ligne puis synchronisé : un scan au mauvais portique n\'enregistre pas d\'entrée');
r = await agentA('POST', '/api/scan/sync', { scans: [{ qr: sold[1].qrPayload, gate: 'Porte A', timestamp: t2 }] });
ok(r.json.result.results[0].outcome === 'valid_entry', 'au bon portique : entrée enregistrée');
// Deux téléphones au MÊME portique (contraire à la règle) : le doublon est signalé à la synchronisation
mails.length = 0;
r = await agentB('POST', '/api/scan/sync', { scans: [{ qr: sold[1].qrPayload, gate: 'Porte A', timestamp: t2 }] });
ok(r.json.result.results[0].outcome === 'fraud_duplicate', 'même portique, deuxième téléphone : doublon signalé « déjà entré »', r.json.result);
ok(mails.some(m => m.to === 'admin@exemple.cd' && /Alerte portique/.test(m.subject) && /DÉJÀ ENTRÉ/.test(m.text) && /Agent Porte B/.test(m.text)), 'les administrateurs reçoivent une alerte immédiate (doublon découvert à la synchronisation)', mails);
r = await admin('POST', '/api/scan', { code: saleB[0].qrPayload, gate: 'Bureau' });
ok(r.json.result.outcome === 'valid_entry', 'l\'administrateur (au bureau) n\'est pas limité par le portique');

// 4. Scan hors ligne sur un événement NON autorisé (ancienne application) : billet marqué utilisé, anomalie tracée
mails.length = 0;
r = await agentA('POST', '/api/scan/sync', { scans: [{ qr: sold2[0].qrPayload, gate: 'Porte A', timestamp: t2 }] });
const res = r.json.result.results[0];
ok(res.outcome === 'valid_entry' && res.offlineUnauthorized === true, 'scan hors ligne non autorisé : signalé (et le billet ne pourra plus resservir)', res);
r = await agentB('POST', '/api/scan', { code: sold2[0].qrPayload, gate: 'Porte B' });
ok(r.json.result.outcome === 'fraud_duplicate', 'le même billet présenté ensuite en ligne est refusé');
r = await admin('GET', '/api/state');
const lg = r.json.logs.find(l => l.passId === sold2[0].id && l.offlineUnauthorized);
ok(lg && /HORS LIGNE NON AUTORISÉ/.test(lg.notes), 'journal des accès : scan hors ligne non autorisé clairement marqué', lg);
ok(mails.some(m => /n'était pas autorisé/.test(m.text)), 'les administrateurs sont prévenus du scan hors ligne non autorisé');

// 5. Scan en ligne au bon portique : entrée normale ; synchronisation sans doublon : pas d'alerte
mails.length = 0;
r = await agentA('POST', '/api/scan', { code: sold[2].qrPayload, gate: 'porte a' });
ok(r.json.result.outcome === 'valid_entry' && !r.json.result.offlineUnauthorized, 'scan en ligne au bon portique (majuscules indifférentes) : entrée normale');
r = await agentA('POST', '/api/scan/sync', { scans: [{ qr: sold[3].qrPayload, gate: 'Porte A', timestamp: t2 }] });
ok(r.json.result.results[0].outcome === 'valid_entry' && !r.json.result.results[0].offlineUnauthorized && mails.length === 0, 'synchronisation autorisée et sans doublon : pas d\'alerte');

// 6. Autorisation d'avant la 2.9.5 (sans portiques) : ne vaut plus autorisation
await store.write(d => { d.events.find(e => e.id === ev2.id).offlineScan = { at: new Date().toISOString(), by: 'Ancien' }; });
r = await agentA('GET', '/api/state');
ok(r.json.passes.filter(p => p.eventId === ev2.id).every(p => p.offlineKey === ''), 'autorisation 2.9.3 sans portiques : aucune empreinte hors ligne envoyée');
await store.write(d => { d.events.find(e => e.id === ev2.id).offlineScan = undefined; });

// 7. Retrait par l'administrateur
r = await admin('PATCH', `/api/events/${ev.id}`, { offlineScan: false });
ok(r.status === 200 && !r.json.result.offlineScan, 'l\'administrateur retire l\'autorisation');
r = await agentA('GET', '/api/state');
ok(r.json.passes.every(p => p.offlineKey === '' && !p.offlineGate), 'après retrait : plus d\'empreinte ni de portique chez les agents');
r = await agentB('POST', '/api/scan', { code: plage.passes[0].qrPayload, gate: 'Porte A' });
ok(r.json.result.outcome === 'valid_entry', 'après retrait : plus de contrainte de portique (scan en ligne)');
r = await admin('PATCH', `/api/events/${ev.id}`, { offlineScan: false });
ok(r.status === 400, 'retirer une autorisation déjà retirée : « aucune modification »');

srv.close();
console.log(`\n${passed} vérifications réussies (contrôle hors ligne sur autorisation de l'administrateur).`);
