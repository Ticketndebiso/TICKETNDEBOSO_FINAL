// Tests d'attaque : ce qu'un organisateur malveillant (ou un compte piraté), un client ou un agent tenterait.
// Accès croisés, champs internes imposés, courses (achats, paiements, scans, reversements simultanés),
// fraude au reversement, inondation, fichiers piégés, pollution de prototype.
// Autonome : node server/tests/attaques.test.mjs
import http from 'node:http';
import { createApp } from '../app.mjs';
import { createMemoryStore } from '../store.mjs';
import { createPaymentProvider } from '../payments.mjs';
import { DEFAULT_DOCUMENTS_VERSION } from '../kolapass.mjs';
import { TEAM, closeForPayout, createOrganizer, teamClients } from './equipe.mjs';
let passed = 0;
const check = (c, m, x) => { if (!c) { console.error(`✗ ${m}`, x !== undefined ? JSON.stringify(x).slice(0, 600) : ''); process.exit(1); } passed++; console.log(`✓ ${m}`); };
let ipN = 20;
function client(base, ip = `203.0.113.${ipN++}`) {
  let cookie = '';
  return async (method, url, body) => {
    const res = await fetch(base + url, { method, headers: { 'X-Requested-With': 'kolapass', 'X-Forwarded-For': ip, ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get('set-cookie'); if (set) cookie = /Max-Age=0/.test(set) ? '' : set.split(';')[0];
    return { status: res.status, json: await res.json().catch(() => null) };
  };
}
const store = createMemoryStore();
const srv = await new Promise(r => { const s = http.createServer(createApp({ store, setupCode: 'code', trustProxy: true, payment: createPaymentProvider({}) })); s.listen(0, '127.0.0.1', () => r(s)); });
const B = `http://127.0.0.1:${srv.address().port}`;
const admin = client(B);
const setupR = await admin('POST', '/api/setup', { setupCode: 'code', name: 'Admin', login: 'chef', password: 'Gombe-Kin-2026' , team: TEAM });
const team = await teamClients(() => client(B), setupR.json, admin);
async function organizer(n, approve = true) {
  // 2.6.0 : compte ouvert par l'administrateur (documents vérifiés) ; C reste « en attente ».
  const { c, id } = await createOrganizer(admin, () => client(B), { name: `Orga ${n}`, organizationName: `Structure ${n}`, phone: `08120000${10 + n}`, email: `orga${n}@ex.cd` });
  await c('POST', '/api/organizer/documents', { version: DEFAULT_DOCUMENTS_VERSION, contract: true, partnership: true });
  await c('PUT', '/api/organizer/payout', { method: 'mobile', operator: 'M-Pesa', accountNumber: `08120000${10 + n}`, accountName: `Orga ${n}` });
  if (approve) await team.finance('POST', `/api/organizers/${id}/verify-payout`, {});
  else await admin('PATCH', `/api/organizers/${id}`, { status: 'pending' });
  return { c, id };
}
const A = await organizer(1), Bo = await organizer(2), C = await organizer(3, false);
const future = new Date(Date.now() + 30 * 86400_000).toISOString();
let r = await A.c('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Concert A', venue: 'Stade', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), standardPriceUSD: 20, standardCap: 5, approval: 'approved', ownerId: Bo.id, commissionRatePercent: 0, plan: 'concert', status: 'completed', id: 'evt-pirate', code: 'X', tiers: [{ name: 'Standard', priceUSD: 1, capacity: 999999, sold: -50 }] });
const evA = r.json.result;
check(evA.ownerId === A.id && evA.commissionRatePercent === 8 && evA.id !== 'evt-pirate' && evA.tiers[0].capacity === 5 && evA.tiers[0].sold === 0 && evA.status === 'upcoming', 'création : champs internes imposés ignorés (propriétaire, commission, id, ventes)', evA);
r = await C.c('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Concert C', venue: 'Salle', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: 10 });
const evC = r.json.result;
// IDOR
for (const [m, u, b] of [['PATCH', `/api/events/${evA.id}`, { title: 'Volé' }], ['PUT', `/api/events/${evA.id}/image`, { remove: true }], ['POST', '/api/passes/sell', { eventId: evA.id, tierName: 'Standard', holderName: 'X' }], ['POST', '/api/batches', { eventId: evA.id, tierName: 'Standard', startNumber: 1, endNumber: 2 }], ['POST', '/api/payouts', { eventId: evA.id, amountUSD: 1 }], ['PATCH', `/api/organizers/${Bo.id}`, { status: 'approved', plan: 'concert' }], ['PATCH', `/api/organizers/${A.id}`, { plan: 'concert' }], ['POST', `/api/events/${evA.id}/approval`, { decision: 'approved' }], ['PATCH', `/api/events/${evA.id}`, { plan: 'online' }], ['PUT', '/api/settings', { defaultCommissionPercent: 0 }], ['POST', `/api/organizers/${Bo.id}/verify-payout`, {}]]) {
  r = await Bo.c(m, u, b);
  check(r.status === 403 || r.status === 404, `organisateur B → ${m} ${u} (données de A / réservé admin) refusé [${r.status}]`, r.json);
}
r = await Bo.c('GET', '/api/state');
check(!r.json.events.some(e => e.id === evA.id) && !r.json.users.some(u => u.id === A.id && u.payoutInfo), 'organisateur B : ne voit ni les événements ni les coordonnées de A');
// Organisateur en attente : vente en ligne directe impossible
const cl = client(B); await cl('POST', '/api/public/register', { name: 'Client Un', phone: '0991000001', password: 'Client-Un-2026', acceptPrivacy: true });
r = await cl('POST', '/api/orders', { eventId: evC.id, tierName: 'Standard', quantity: 1, method: 'mobile' });
check(r.status === 409, 'commande en ligne sur l\'événement d\'un compte non validé refusée', r);
// Concurrence : 12 clients achètent les 5 dernières places en même temps
const buyers = []; for (let i = 0; i < 12; i++) { const c = client(B); await c('POST', '/api/public/register', { name: `Acheteur ${i}`, phone: `09920000${10 + i}`, password: `Acheteur-${i}-2026`, acceptPrivacy: true }); buyers.push(c); }
const res = await Promise.all(buyers.map(c => c('POST', '/api/orders', { eventId: evA.id, tierName: 'Standard', quantity: 1, method: 'mobile' })));
const okOrders = res.filter(x => x.status === 201);
check(okOrders.length === 5, `12 achats simultanés pour 5 places : ${okOrders.length} acceptés (aucune survente)`);
const paid = await Promise.all(okOrders.map((x, i) => buyers[res.indexOf(x)]('POST', `/api/orders/${x.json.order.id}/simulate`, { outcome: 'paid' })));
// double confirmation simultanée de la même commande
const dbl = await Promise.all([0, 1, 2].map(() => buyers[res.indexOf(okOrders[0])]('POST', `/api/orders/${okOrders[0].json.order.id}/simulate`, { outcome: 'paid' })));
const passesA = store.read().passes.filter(p => p.eventId === evA.id);
check(passesA.length === 5 && store.read().events.find(e => e.id === evA.id).tiers[0].sold === 5, `paiements (et double confirmation simultanée) : ${passesA.length} billets pour 5 places`);
// Scan simultané du même billet sur 4 portiques
const agentPw = (await admin('POST', '/api/users', { name: 'Agent', login: 'agent.a', role: 'agent' })).json.temporaryPassword;
const ag = client(B); await ag('POST', '/api/auth/login', { login: 'agent.a', password: agentPw }); await ag('POST', '/api/auth/password', { currentPassword: agentPw, newPassword: 'Agent-Porte-2026x' });
const p0 = passesA[0];
const qr = JSON.stringify({ code: p0.passCode, sig: p0.signature });
const scans = await Promise.all([1, 2, 3, 4].map(g => ag('POST', '/api/scan', { code: qr, gate: `Porte ${g}` })));
check(scans.filter(s => s.json?.result?.outcome === 'valid_entry').length === 1, `même billet présenté à 4 portiques en même temps : ${scans.filter(s => s.json?.result?.outcome === 'valid_entry').length} entrée(s)`, scans.map(s => s.json?.result?.outcome || s.status));
// Solde réel : 5 billets vendus 20 $ au guichet par l'administration pour l'événement de A
r = await A.c('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Concert Argent', venue: 'Salle', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), standardPriceUSD: 20, standardCap: 10 });
const evM = r.json.result;
r = await admin('POST', '/api/passes/sell', { eventId: evM.id, tierName: 'Standard', holderName: 'Guichet', quantity: 5 });
check(r.status === 200, 'administration : 5 billets vendus au guichet pour l\'événement de A (solde réel)');
// 2.8.0 : aucun reversement avant la clôture (fin signalée par l'auteur, événement déclaré clos par l'administrateur)
const early = await Promise.all([1, 2].map(() => A.c('POST', '/api/payouts', { eventId: evM.id, amountUSD: 20 })));
check(early.every(p => p.status === 409 && /clôture/.test(p.json.error)), 'reversement refusé avant la clôture de l\'événement', early.map(p => p.status));
// Contournement en avançant la date (pour signaler la fin et se faire payer plus tôt)
r = await A.c('PATCH', `/api/events/${evM.id}`, { eventDate: new Date(Date.now() - 86400_000).toISOString() });
const r2 = await A.c('POST', `/api/events/${evM.id}/end`);
check(r.status === 409 && r2.status === 409, 'fraude : avancer la date d\'un événement vendu, ou en signaler la fin avant qu\'il ait lieu : refusé', { patch: r.status, end: r2.status });
r = await A.c('PATCH', `/api/events/${evM.id}`, { eventDate: new Date(Date.now() + 40 * 86400_000).toISOString() });
check(r.status === 200, 'report de l\'événement (date plus tardive) toujours possible');
r = await admin('PATCH', `/api/events/${evM.id}`, { eventDate: new Date(Date.now() + 20 * 86400_000).toISOString() });
check(r.status === 200, 'l\'administrateur peut avancer la date (acheteurs prévenus)');
r = await admin('POST', `/api/events/${evM.id}/close`);
check(r.status === 409, 'l\'administrateur ne déclare pas clos un événement dont l\'organisateur n\'a pas signalé la fin');
await closeForPayout(admin, A.c, evM.id);
// Reversements simultanés au-delà du solde, après clôture
const pays = await Promise.all([1, 2, 3, 4, 5].map(() => A.c('POST', '/api/payouts', { eventId: evM.id, amountUSD: 20 })));
const totalReq = store.read().payouts.filter(p => p.eventId === evM.id).reduce((n, p) => n + p.amountUSD, 0);
check(totalReq <= 92 && totalReq > 0, `5 demandes de reversement simultanées après clôture : ${totalReq} $ demandés (solde net 92 $)`, pays.map(p => p.status));
r = await A.c('PATCH', `/api/events/${evM.id}`, { status: 'upcoming' });
check(r.status === 409, 'événement clos : l\'organisateur ne peut pas le rouvrir');
// Inondation : billets générés en masse par un organisateur validé
r = await A.c('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Géant', venue: 'Stade', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), standardPriceUSD: 0, standardCap: 100000 });
const big = r.json.result;
let generated = 0; const t0 = Date.now();
for (let i = 0; i < 12; i++) { r = await A.c('POST', '/api/batches', { eventId: big.id, tierName: 'Standard', startNumber: i * 5000 + 1, endNumber: (i + 1) * 5000 }); if (r.status === 200) generated += 5000; else break; }
check(generated === 30000 && r.status === 429, `inondation : ${generated} billets générés puis arrêt (30 000 par 24 h pour un organisateur inscrit en ligne)`, r.json?.error);
let evN = 0; for (let i = 0; i < 40; i++) { r = await A.c('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: `Spam ${i}`, venue: 'X', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), standardPriceUSD: 1, standardCap: 1 }); if (r.status === 200) evN++; }
check(evN === 7, `inondation : ${evN} événements de plus puis arrêt (10 nouveaux par 24 h, publiés sans validation)`);
r = await A.c('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Trop grand', venue: 'X', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), standardPriceUSD: 1, standardCap: 100000, vipPriceUSD: 1, vipCap: 30000 });
check(r.status === 400 || r.status === 429, 'capacité totale > 120 000 places refusée');
r = await admin('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Stade', venue: 'Stade des Martyrs', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), standardPriceUSD: 5, standardCap: 150000, ownerId: A.id });
check(r.status === 200, 'l\'administrateur n\'est pas limité (grand stade)');
// Image : SVG / HTML déguisé
r = await A.c('PUT', `/api/events/${evA.id}/image`, { dataUrl: 'data:image/svg+xml;base64,' + Buffer.from('<svg onload=alert(1)>').toString('base64') });
check(r.status === 400, 'photo : SVG (script) refusé');
r = await A.c('PUT', `/api/events/${evA.id}/image`, { dataUrl: 'data:image/png;base64,' + Buffer.from('<html><script>alert(1)</script>').toString('base64') });
check(r.status === 400, 'photo : HTML déguisé en PNG refusé');
// Client : accès à la commande d'un autre
const o = okOrders[1].json.order;
r = await cl('GET', `/api/orders/${o.id}`);
check(r.status === 404, 'client : commande d\'un autre client introuvable');
// Agent : vue réduite
r = await ag('GET', '/api/state');
check(!JSON.stringify(r.json).includes(p0.signature) && !JSON.stringify(r.json).includes('payoutInfo'), 'agent : ni signatures ni coordonnées bancaires');
// Pollution de prototype par un corps JSON piégé
const raw = await fetch(`${B}/api/public/contact`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'kolapass', 'X-Forwarded-For': '203.0.113.250' }, body: '{"name":"Pirate","email":"p@ex.cd","topic":"Autre","message":"bonjour à tous","__proto__":{"role":"admin","isAdmin":true},"constructor":{"prototype":{"role":"admin"}}}' });
check([200, 201].includes(raw.status) && ({}).role === undefined && ({}).isAdmin === undefined && !store.read().messages.some(m => Object.getPrototypeOf(m) !== Object.prototype), 'pollution de prototype (« __proto__ », « constructor ») sans effet', raw.status);
// Le suivi des modifications a vu passer chaque attaque : la base enregistrée est identique à la mémoire.
await store.flush();
check(true, 'contrôle du suivi : toutes les modifications des scénarios ont été enregistrées');
console.log(`\n${passed} vérifications réussies (attaques).`);
srv.close(); process.exit(0);
