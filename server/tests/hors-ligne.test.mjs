// 2.9.3 : scan uniquement en ligne par défaut ; le contrôle hors ligne n'est autorisé que par l'administrateur,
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

// 2. Seul l'administrateur autorise
r = await agentA('PATCH', `/api/events/${ev.id}`, { offlineScan: true });
ok(r.status === 403, 'un agent ne peut pas autoriser le hors ligne', r);
await store.write(d => { d.events.find(e => e.id === ev.id).ownerId = 'org-test'; });
let err;
try { await store.write(d => updateEvent(d, { id: 'org-test', role: 'organizer', name: 'Organisateur' }, ev.id, { offlineScan: true })); } catch (e) { err = e; }
ok(err?.status === 403 && /administrateur/.test(err.message), 'l\'organisateur propriétaire ne peut pas autoriser le hors ligne', err?.message);
r = await admin('PATCH', `/api/events/${ev.id}`, { offlineScan: true });
ok(r.status === 200 && r.json.result.offlineScan?.by === 'Admin', 'l\'administrateur autorise le contrôle hors ligne (nom et date tracés)', r.json);
r = await admin('GET', '/api/state');
ok(r.json.audit.some(a => /contrôle hors ligne AUTORISÉ/.test(a.details || a.detail || JSON.stringify(a))), 'autorisation inscrite au journal d\'audit');

r = await agentA('GET', '/api/state');
const pA = r.json.passes.find(p => p.id === sold[0].id);
const pOther = r.json.passes.find(p => p.id === sold2[0].id);
ok(pA.offlineKey === offlineKeyOf(sold[0].qrSignature) && pOther.offlineKey === '', 'empreintes envoyées seulement pour l\'événement autorisé');
const agEv = r.json.events.find(e => e.id === ev.id);
ok(agEv.offlineScan?.by === 'Admin' && !agEv.offlineScan.byId, 'l\'agent voit l\'autorisation (sans identifiant interne)');

// 3. Deux portiques hors ligne, même billet : le premier passe, le second est signalé à la synchronisation
const t1 = new Date(Date.now() - 120_000).toISOString(), t2 = new Date(Date.now() - 60_000).toISOString();
r = await agentB('POST', '/api/scan/sync', { scans: [{ qr: sold[1].qrPayload, gate: 'Porte B', timestamp: t2 }] });
ok(r.json.result.results[0].outcome === 'valid_entry', 'portique B synchronise en premier : entrée enregistrée');
mails.length = 0;
r = await agentA('POST', '/api/scan/sync', { scans: [{ qr: sold[1].qrPayload, gate: 'Porte A', timestamp: t1 }] });
ok(r.json.result.results[0].outcome === 'fraud_duplicate', 'portique A synchronise ensuite : même billet signalé « déjà entré »', r.json.result);
ok(mails.some(m => m.to === 'admin@exemple.cd' && /Alerte portique/.test(m.subject) && /DÉJÀ ENTRÉ/.test(m.text) && /Agent Porte A/.test(m.text)), 'les administrateurs reçoivent une alerte immédiate (doublon découvert à la synchronisation)', mails);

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

// 5. Scan en ligne : rien ne change ; synchronisation normale sans alerte
mails.length = 0;
r = await agentA('POST', '/api/scan', { code: sold[2].qrPayload, gate: 'Porte A' });
ok(r.json.result.outcome === 'valid_entry' && !r.json.result.offlineUnauthorized, 'scan en ligne : entrée normale');
r = await agentA('POST', '/api/scan/sync', { scans: [{ qr: sold[3].qrPayload, gate: 'Porte A', timestamp: t2 }] });
ok(r.json.result.results[0].outcome === 'valid_entry' && !r.json.result.results[0].offlineUnauthorized && mails.length === 0, 'synchronisation autorisée et sans doublon : pas d\'alerte');

// 6. Retrait par l'administrateur
r = await admin('PATCH', `/api/events/${ev.id}`, { offlineScan: false });
ok(r.status === 200 && !r.json.result.offlineScan, 'l\'administrateur retire l\'autorisation');
r = await agentA('GET', '/api/state');
ok(r.json.passes.every(p => p.offlineKey === ''), 'après retrait : plus aucune empreinte hors ligne chez les agents');
r = await admin('PATCH', `/api/events/${ev.id}`, { offlineScan: false });
ok(r.status === 400, 'retirer une autorisation déjà retirée : « aucune modification »');

srv.close();
console.log(`\n${passed} vérifications réussies (contrôle hors ligne sur autorisation de l'administrateur).`);
