// 2.9.3 → 2.10.0 : portiques par catégorie définis à la création (Standard ; VIP et VVIP d'office) ; scan en ligne
// par catégorie de portique ; hors ligne (autorisé par l'administrateur ou l'organisateur) : un portique par billet
// (lot) ; listes reçues à l'avance par les agents ; doublons et scans hors ligne non autorisés signalés.
// Autonome : node server/tests/hors-ligne.test.mjs
import http from 'node:http';
import { createApp } from '../app.mjs';
import { createMemoryStore } from '../store.mjs';
import { createPaymentProvider } from '../payments.mjs';
import { offlineKeyOf, updateEvent, eventGatesInput } from '../kolapass.mjs';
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
const when = new Date(Date.now() + 10 * 86400_000).toISOString();
const base = { venue: 'Stade des Martyrs', city: 'Kinshasa', eventDate: when, endsAt: new Date(Date.parse(when) + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: 200 };

// 1. Création : les portiques sont obligatoires ; VIP et VVIP ajoutés d'office
r = await admin('POST', '/api/events', { ...base, title: 'Sans portiques', vipPriceUSD: 30, vipCap: 50 });
ok(r.status === 400 && /portiques Standard/.test(r.json.error), 'création sans nombre de portiques : refusée', r.json);
r = await admin('POST', '/api/events', { ...base, title: 'Nom réservé', standardGates: ['Porte A', 'VIP'] });
ok(r.status === 400 && /réservés/.test(r.json.error), 'les noms « VIP » et « VVIP » sont réservés');
r = await admin('POST', '/api/events', { ...base, title: 'Trop', gateCount: 21 });
ok(r.status === 400, '20 portiques Standard au plus');
r = await admin('POST', '/api/events', { ...base, title: 'Concert Fleuve', gateCount: 2, vipPriceUSD: 30, vipCap: 50, vvipPriceUSD: 80, vvipCap: 20 });
const ev = r.json.result;
ok(r.status < 300 && JSON.stringify(ev.gates) === JSON.stringify([{ name: 'Porte 1', kind: 'Standard' }, { name: 'Porte 2', kind: 'Standard' }, { name: 'VIP', kind: 'VIP' }, { name: 'VVIP', kind: 'VVIP' }]), 'gateCount 2 + VIP + VVIP : quatre portiques créés, catégorisés', ev.gates);
r = await admin('POST', '/api/events', { ...base, title: 'Match Vita', standardGates: ['Tribune Nord', ' Tribune Sud ', 'tribune nord'] });
const ev2 = r.json.result;
ok(JSON.stringify(ev2.gates.map(g => g.name)) === '["Tribune Nord","Tribune Sud"]', 'noms de portiques nettoyés et dédoublonnés ; pas de VIP sans catégorie VIP');
const g3 = eventGatesInput({ gateCount: 0 }, [{ name: 'Standard', capacity: 0 }, { name: 'VIP', capacity: 40 }], true);
ok(JSON.stringify(g3) === '[{"name":"VIP","kind":"VIP"}]', 'gala VIP seulement : aucun portique Standard exigé, portique VIP créé');
ok(!ev.offlineScan, 'nouvel événement : contrôle hors ligne désactivé par défaut');

const sell = (e, tierName, q, holderName = 'Guichet') => admin('POST', '/api/passes/sell', { eventId: e.id, tierName, holderName, quantity: q }).then(x => x.json.result.passes);
const std = await sell(ev, 'Standard', 4), vip = await sell(ev, 'VIP', 2), vvip = await sell(ev, 'VVIP', 1), other = await sell(ev2, 'Standard', 2);

const agent = async (login, name) => {
  const t = (await admin('POST', '/api/users', { name, login, role: 'agent' })).json.temporaryPassword;
  const c = client(B, newIp());
  await c('POST', '/api/auth/login', { login, password: t });
  await c('POST', '/api/auth/password', { currentPassword: t, newPassword: `Gombe-${name.length}-Kinshasa-2026x` });
  return c;
};
const a1 = await agent('agent.p1', 'Agent Porte 1'), a2 = await agent('agent.p2', 'Agent Porte 2'), aV = await agent('agent.vip', 'Agent VIP');

// 2. Listes reçues à l'avance par les agents ; liste réduite au portique VIP / VVIP
r = await a1('GET', '/api/state');
ok(r.json.passes.length === 9 && r.json.passes.every(p => p.offlineKey), 'les agents reçoivent à l\'avance les listes de tous les billets des événements en cours');
ok(['Porte 1', 'Porte 2', 'VIP', 'VVIP', 'Tribune Nord'].every(g => r.json.settings.gates.includes(g)) && r.json.events.find(e => e.id === ev.id).gates.length === 4, 'portiques des événements proposés aux agents');
r = await aV('GET', '/api/state?liste=premium');
ok(r.json.passes.length === 3 && r.json.passes.every(p => ['VIP', 'VVIP'].includes(p.tierName)), 'agent au portique VIP : seulement les billets VIP et VVIP', r.json.passes.map(p => p.tierName));

// 3. En ligne : un Standard passe par n'importe quel portique Standard, jamais par VIP / VVIP
r = await a1('POST', '/api/scan', { code: std[0].qrPayload, gate: 'VIP' });
ok(r.json.result.outcome === 'not_found' && r.json.result.wrongGate && /Porte 1 ou Porte 2/.test(r.json.result.gateMessage) && /scan sécurisé/.test(r.json.result.gateMessage), 'billet Standard au portique VIP : refusé, « Veuillez vous présenter au portique : Porte 1 ou Porte 2 »', r.json.result);
r = await a1('POST', '/api/scan', { code: std[0].qrPayload, gate: 'VVIP' });
ok(r.json.result.wrongGate === true, 'billet Standard au portique VVIP : refusé');
r = await a1('POST', '/api/scan', { code: std[0].qrPayload, gate: 'Porte 2' });
ok(r.json.result.outcome === 'valid_entry', 'billet Standard à un portique Standard (Porte 2) : validé');
r = await a1('POST', '/api/scan', { code: std[1].qrPayload, gate: 'porte 1' });
ok(r.json.result.outcome === 'valid_entry', 'autre billet Standard à l\'autre portique Standard (majuscules indifférentes) : validé');
r = await aV('POST', '/api/scan', { code: vip[0].qrPayload, gate: 'Porte 1' });
ok(r.json.result.wrongGate && r.json.result.expectedGate === 'VIP', 'billet VIP au portique Standard : refusé, portique VIP indiqué');
r = await aV('POST', '/api/scan', { code: vvip[0].qrPayload, gate: 'VIP' });
ok(r.json.result.wrongGate && r.json.result.expectedGate === 'VVIP', 'billet VVIP au portique VIP : refusé, portique VVIP indiqué');
r = await aV('POST', '/api/scan', { code: vip[0].qrPayload, gate: 'VIP' });
ok(r.json.result.outcome === 'valid_entry', 'billet VIP au portique VIP : validé');
r = await admin('GET', '/api/state');
ok(r.json.passes.find(p => p.id === vvip[0].id).status === 'valid' && r.json.logs.some(l => l.passId === vvip[0].id && /Mauvais portique/.test(l.notes)), 'un billet refusé au mauvais portique reste valable ; refus au journal');
r = await admin('POST', '/api/scan', { code: vvip[0].qrPayload, gate: 'Bureau' });
ok(r.json.result.outcome === 'valid_entry', 'l\'administrateur (au bureau) n\'est pas limité par les portiques');

// 4. Autorisation hors ligne : administrateur ou organisateur propriétaire, jamais un agent
r = await a1('PATCH', `/api/events/${ev.id}`, { offlineScan: true });
ok(r.status === 403, 'un agent ne peut pas autoriser le hors ligne', r);
await store.write(d => { d.events.find(e => e.id === ev2.id).ownerId = 'org-test'; });
let res2;
await store.write(d => { res2 = updateEvent(d, { id: 'org-test', role: 'organizer', name: 'Organisatrice Vita' }, ev2.id, { offlineScan: true }); });
ok(res2.offlineScan?.by === 'Organisatrice Vita' && res2.offlineScan.gates.join() === 'Tribune Nord,Tribune Sud', 'l\'organisateur / partenaire propriétaire peut autoriser le hors ligne de son événement');
let err;
try { await store.write(d => updateEvent(d, { id: 'autre-orga', role: 'organizer', name: 'Autre' }, ev.id, { offlineScan: true })); } catch (e) { err = e; }
ok(err?.status === 403, 'un autre organisateur ne peut pas');

// Deux autres ventes Standard avant l'autorisation : lots de 4, 2, 2 (dont 2 déjà entrés)
const saleB = await sell(ev, 'Standard', 2, 'Famille Mbuyi'), saleC = await sell(ev, 'Standard', 2, 'Famille Kalala');
r = await admin('PATCH', `/api/events/${ev.id}`, { offlineScan: true });
ok(r.status === 200 && r.json.result.offlineScan.gates.join() === 'Porte 1,Porte 2,VIP,VVIP', 'l\'administrateur autorise : portiques de l\'événement repris (définis à la création)');
r = await admin('GET', '/api/state');
const gateOf = id => r.json.passes.find(p => p.id === id)?.offlineGate;
ok(vip.every(p => gateOf(p.id) === 'VIP') && vvip.every(p => gateOf(p.id) === 'VVIP'), 'hors ligne : billets VIP rattachés au portique VIP, VVIP au portique VVIP');
ok([std, saleB, saleC].every(l => l.every(p => gateOf(p.id) === gateOf(l[0].id) && /^Porte [12]$/.test(gateOf(p.id)))), 'chaque lot Standard rattaché à un seul portique Standard');
const load = g => r.json.passes.filter(p => p.eventId === ev.id && p.offlineGate === g).length;
ok(load('Porte 1') === 4 && load('Porte 2') === 4, 'lots Standard répartis pour équilibrer les portiques (4 et 4)', { p1: load('Porte 1'), p2: load('Porte 2') });
r = await admin('GET', '/api/state');
ok(r.json.audit.some(a => /contrôle hors ligne AUTORISÉ — 4 portique/.test(JSON.stringify(a))), 'autorisation et répartition au journal d\'audit');
const saleD = await sell(ev, 'Standard', 1, 'Retardataire');
const plage = (await admin('POST', '/api/batches', { eventId: ev.id, tierName: 'Standard', startNumber: 1, endNumber: 3, distributorName: 'Revendeur Matonge' })).json.result;
const vipLate = await sell(ev, 'VIP', 1, 'VIP tardif');
r = await admin('GET', '/api/state');
ok(/^Porte [12]$/.test(gateOf(saleD[0].id)) && plage.passes.every(p => gateOf(p.id) === gateOf(plage.passes[0].id)) && gateOf(vipLate[0].id) === 'VIP', 'billets vendus après l\'autorisation : portique attribué aussitôt, selon la catégorie');
const sig0 = std[2].qrSignature.replace('HMAC-SHA256:', '');
const pub = await fetch(`${B}/api/public/ticket?c=${std[2].passCode}&s=${sig0}`).then(x => x.json());
ok(pub.entryGate === gateOf(std[2].id), 'le billet de l\'acheteur indique son portique (« Entrée par »)', pub);

// 5. Hors ligne : au mauvais portique, refus avec le message ; au bon portique, validé directement
const right = gateOf(std[2].id), wrong = right === 'Porte 1' ? 'Porte 2' : 'Porte 1';
r = await a2('POST', '/api/scan', { code: std[2].qrPayload, gate: wrong });
ok(r.json.result.wrongGate && r.json.result.gateMessage === `Veuillez vous présenter au portique : ${right} pour un scan sécurisé.`, 'mauvais portique Standard : « Veuillez vous présenter au portique : … pour un scan sécurisé »', r.json.result);
const t1 = new Date(Date.now() - 120_000).toISOString(), t2 = new Date(Date.now() - 60_000).toISOString();
r = await a2('POST', '/api/scan/sync', { scans: [{ qr: std[2].qrPayload, gate: wrong, timestamp: t1 }] });
ok(r.json.result.results[0].outcome === 'not_found', 'synchronisé depuis le mauvais portique : aucune entrée enregistrée');
r = await a1('POST', '/api/scan/sync', { scans: [{ qr: std[2].qrPayload, gate: right, timestamp: t2 }] });
ok(r.json.result.results[0].outcome === 'valid_entry', 'au bon portique : validé directement');
mails.length = 0;
r = await a2('POST', '/api/scan/sync', { scans: [{ qr: std[2].qrPayload, gate: right, timestamp: t2 }] });
ok(r.json.result.results[0].outcome === 'fraud_duplicate', 'deuxième téléphone au même portique (contraire à la règle) : doublon signalé');
ok(mails.some(m => m.to === 'admin@exemple.cd' && /Alerte portique/.test(m.subject) && /DÉJÀ ENTRÉ/.test(m.text)), 'alerte e-mail immédiate aux administrateurs');

// 6. Scan hors ligne sur un événement non autorisé : marqué utilisé, anomalie tracée
await store.write(d => { const e = d.events.find(x => x.id === ev2.id); e.offlineScan = undefined; });
mails.length = 0;
r = await a1('POST', '/api/scan/sync', { scans: [{ qr: other[0].qrPayload, gate: 'Tribune Nord', timestamp: t2 }] });
ok(r.json.result.results[0].outcome === 'valid_entry' && r.json.result.results[0].offlineUnauthorized === true, 'scan hors ligne non autorisé : signalé, billet consommé');
r = await admin('GET', '/api/state');
ok(r.json.logs.some(l => l.passId === other[0].id && l.offlineUnauthorized && /HORS LIGNE NON AUTORISÉ/.test(l.notes)) && mails.some(m => /n'était pas autorisé/.test(m.text)), 'journal et e-mail : scan hors ligne non autorisé');

// 7. Portiques modifiés pendant le hors ligne : billets répartis à nouveau ; retrait de l'autorisation
r = await admin('PATCH', `/api/events/${ev.id}`, { standardGates: ['Porte 1', 'Porte 3'] });
ok(r.status === 200 && r.json.result.gates.map(g => g.name).join() === 'Porte 1,Porte 3,VIP,VVIP', 'portiques Standard modifiés (VIP / VVIP gardés)');
r = await admin('GET', '/api/state');
ok(r.json.passes.filter(p => p.eventId === ev.id && p.tierName === 'Standard').every(p => ['Porte 1', 'Porte 3'].includes(p.offlineGate)), 'les billets de l\'ancien portique sont rattachés aux portiques restants');
r = await admin('PATCH', `/api/events/${ev.id}`, { offlineScan: false });
ok(r.status === 200 && !r.json.result.offlineScan && r.json.result.gates.length === 4, 'retrait de l\'autorisation : portiques de l\'événement conservés');
r = await a1('GET', '/api/state');
ok(r.json.passes.filter(p => p.eventId === ev.id).every(p => !p.offlineGate), 'après retrait : plus de portique imposé par billet');
r = await a1('POST', '/api/scan', { code: saleD[0].qrPayload, gate: 'Porte 3' });
ok(r.json.result.outcome === 'valid_entry', 'après retrait : un Standard passe de nouveau par n\'importe quel portique Standard');
r = await a1('POST', '/api/scan', { code: vipLate[0].qrPayload, gate: 'Porte 3' });
ok(r.json.result.wrongGate === true, 'après retrait : un VIP reste refusé au portique Standard');

// 8. Événement ancien sans portiques : aucune contrainte en ligne ; hors ligne : portiques à saisir
await store.write(d => { d.events.find(x => x.id === ev2.id).gates = undefined; });
r = await a1('POST', '/api/scan', { code: other[1].qrPayload, gate: 'Où que ce soit' });
ok(r.json.result.outcome === 'valid_entry', 'événement d\'avant la 2.10 (sans portiques) : pas de contrainte de portique');
await store.write(d => { const e = d.events.find(x => x.id === ev2.id); e.ownerId = undefined; });
r = await admin('PATCH', `/api/events/${ev2.id}`, { offlineScan: true });
ok(r.status === 400 && /portiques/.test(r.json.error), 'hors ligne sur un événement sans portiques : portiques à définir d\'abord');
r = await admin('PATCH', `/api/events/${ev2.id}`, { offlineScan: true, offlineGates: ['Nord', 'Sud'] });
ok(r.status === 200 && r.json.result.gates.length === 2, 'portiques saisis à l\'autorisation (événement ancien)');

srv.close();
console.log(`\n${passed} vérifications réussies (portiques par catégorie et contrôle hors ligne).`);
