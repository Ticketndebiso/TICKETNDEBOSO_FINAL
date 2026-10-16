// Vente en ligne : rôle Client, catalogue public, commandes, paiement simulé et FlexPay.
// Autonome : démarre deux serveurs KolaPass en mémoire et un faux FlexPay local.
// Usage : node server/tests/online.test.mjs
import http from 'node:http';
import { createApp } from '../app.mjs';
import { createMemoryStore } from '../store.mjs';
import { createPaymentProvider } from '../payments.mjs';
import { TEAM } from './equipe.mjs';

let passed = 0;
function ok(cond, msg, extra) {
  if (!cond) { console.error(`✗ ${msg}`, extra !== undefined ? JSON.stringify(extra).slice(0, 600) : ''); process.exit(1); }
  passed++; console.log(`✓ ${msg}`);
}
const listen = handler => new Promise(r => { const s = http.createServer(handler); s.listen(0, '127.0.0.1', () => r(s)); });
const urlOf = s => `http://127.0.0.1:${s.address().port}`;

function client(base) {
  let cookie = '';
  return async (method, url, body, { csrf = true } = {}) => {
    const res = await fetch(base + url, {
      method,
      headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}), ...(csrf ? { 'X-Requested-With': 'kolapass' } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = /Max-Age=0/.test(set) ? '' : set.split(';')[0];
    let json = null;
    try { json = await res.json(); } catch { /* vide */ }
    return { status: res.status, json };
  };
}

async function bootstrap(base) {
  const admin = client(base);
  let r = await admin('POST', '/api/setup', { setupCode: 'code', name: 'Admin', login: 'chef', password: 'Gombe-Kin-2026', organizationName: 'KolaPass Test' , team: TEAM });
  ok(r.status === 201, 'serveur initialisé');
  await admin('PUT', '/api/settings', { promoCodes: [{ code: 'WEB20', percent: 20, online: true }, { code: 'GUICHET50', percent: 50 }], rates: { CDF: 2800, XOF: 600, EUR: 0.9 } });
  r = await admin('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'],
    title: 'Concert Fleuve', venue: 'Stade des Martyrs', city: 'Kinshasa', eventDate: new Date(Date.now() + 10 * 86400_000).toISOString(),
    description: 'Grand concert au bord du fleuve.', standardPriceUSD: 10, standardCap: 10, vipPriceUSD: 0, vipCap: 5, vvipPriceUSD: 100, vvipCap: 0,
  });
  ok(r.status === 200 && r.json.result.onlineSale === true, 'événement créé (vente en ligne ouverte par défaut)');
  return { admin, ev: r.json.result };
}
const avail = async (base, evId, tier = 'Standard') => {
  const r = await (await fetch(`${base}/api/public/events`)).json();
  return r.events.find(e => e.id === evId)?.tiers.find(t => t.name === tier)?.available;
};

// =====================================================================
// 1. Paiement simulé (MODE TEST)
// =====================================================================
const simStore = createMemoryStore();
const sim = await listen(createApp({ store: simStore, setupCode: 'code', payment: createPaymentProvider({}) }));
const S = urlOf(sim);
const { admin, ev } = await bootstrap(S);

let r = await (await fetch(`${S}/api/public/events`)).json();
ok(r.payment.provider === 'simulation' && r.payment.testMode === true, 'catalogue public : mode TEST annoncé');
const pub = r.events.find(e => e.id === ev.id);
ok(pub && pub.description && pub.tiers.length === 2 && pub.tiers[0].available === 10, 'catalogue public : description, catégories ouvertes, places restantes', pub);
ok(!('commissionRatePercent' in pub) && !('ownerId' in pub), 'catalogue public : aucune donnée interne');

const c1 = client(S);
r = await c1('POST', '/api/public/register', { name: 'Marie Kabila', phone: '12345', password: 'Fleuve-2026-ok', acceptPrivacy: true });
ok(r.status === 400, 'inscription : téléphone invalide refusé');
r = await c1('POST', '/api/public/register', { name: 'Marie Kabila', phone: '+243 81 234 5678', password: 'court', acceptPrivacy: true });
ok(r.status === 400, 'inscription : mot de passe trop faible refusé');
r = await c1('POST', '/api/public/register', { name: 'Marie Kabila', phone: '+243 81 234 5678', email: 'marie@example.cd', password: 'Fleuve-2026-ok', acceptPrivacy: true });
ok(r.status === 201 && r.json.user.role === 'client' && r.json.user.login === '243812345678', 'inscription client (identifiant = téléphone normalisé)', r.json);
r = await client(S)('POST', '/api/public/register', { name: 'Autre', phone: '0812345678', password: 'Fleuve-2026-ok', acceptPrivacy: true });
ok(r.status === 409, 'inscription : numéro déjà utilisé refusé');
const c1b = client(S);
r = await c1b('POST', '/api/auth/login', { login: '0812345678', password: 'Fleuve-2026-ok' });
ok(r.status === 200 && r.json.user.role === 'client', 'connexion du client avec son numéro au format local');

// Droits du client
r = await c1('GET', '/api/state');
ok(r.status === 200 && r.json.events.length === 0 && r.json.passes.length === 0 && r.json.users.length === 0, 'client : ne reçoit que ses propres données');
for (const [m, u, b] of [['POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'X', venue: 'Y', eventDate: '2027-01-01', standardPriceUSD: 1, standardCap: 1 }],
  ['POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'X' }], ['POST', '/api/scan', { code: 'X', gate: 'A' }],
  ['PATCH', `/api/events/${ev.id}`, { onlineSale: false }], ['GET', '/api/backup']]) {
  r = await c1(m, u, b);
  ok(r.status === 403, `client : ${m} ${u} interdit`);
}
r = await admin('POST', '/api/orders', { eventId: ev.id, tierName: 'Standard', quantity: 1, method: 'mobile' });
ok(r.status === 403, 'le personnel n\'achète pas via la boutique en ligne');
r = await c1('POST', '/api/orders', { eventId: ev.id, tierName: 'Standard', quantity: 1, method: 'mobile' }, { csrf: false });
ok(r.status === 403, 'commande sans en-tête anti-CSRF refusée');

// Commande payée (simulation)
r = await c1('POST', '/api/orders', { eventId: ev.id, tierName: 'Standard', quantity: 2, holderNames: ['Marie Kabila', 'Paul Kabila'], method: 'mobile', currency: 'USD' });
ok(r.status === 201 && r.json.order.status === 'pending' && r.json.order.amount === 20 && r.json.order.payPhone === '243812345678', 'commande créée : 2 × 10 $, en attente de paiement', r.json);
ok(r.json.order.paymentAction?.type === 'simulate', 'paiement simulé proposé');
const o1 = r.json.order;
ok(await avail(S, ev.id) === 8, 'places réservées pendant le paiement (10 → 8)');
r = await admin('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'Guichet', quantity: 9 });
ok(r.status === 409, 'le guichet ne peut pas vendre les places réservées en ligne');
const c2 = client(S);
await c2('POST', '/api/public/register', { name: 'Jean Mbala', phone: '0991112233', password: 'Matadi-2026-ok', acceptPrivacy: true });
r = await c2('GET', `/api/orders/${o1.id}`);
ok(r.status === 404, 'un autre client ne voit pas la commande');
r = await c2('POST', `/api/orders/${o1.id}/simulate`, { outcome: 'paid' });
ok(r.status === 404, 'un autre client ne peut pas confirmer le paiement');
r = await c1('POST', `/api/orders/${o1.id}/simulate`, { outcome: 'paid' });
ok(r.status === 200 && r.json.order.status === 'paid' && r.json.order.passes.length === 2, 'paiement confirmé → 2 billets émis', r.json);
const [p1, p2] = r.json.order.passes;
ok(p1.holderName === 'Marie Kabila' && p2.holderName === 'Paul Kabila' && p1.qrPayload && p1.paymentRail === 'M-Pesa', 'billets nominatifs, QR signé, opérateur détecté');
ok(!('netOrganizerUSD' in p1) && !('platformFeeUSD' in p1), 'le client ne voit pas la commission');
r = await c1('POST', `/api/orders/${o1.id}/simulate`, { outcome: 'paid' });
ok(r.status === 409, 'paiement non rejouable (pas de billets en double)');
ok(await avail(S, ev.id) === 8, 'places vendues décomptées');
r = await c1('GET', '/api/state');
ok(r.json.passes.length === 2 && r.json.orders.length === 1, 'client : « Mes billets » et « Mes commandes »');
r = await admin('GET', '/api/state');
ok(r.json.orders.some(o => o.id === o1.id && o.status === 'paid') && r.json.passes.filter(p => p.orderId === o1.id).length === 2, 'administrateur : voit la commande et les billets vendus en ligne');
r = await admin('POST', '/api/scan', { code: p1.qrPayload, gate: 'Porte A' });
ok(r.json.result.outcome === 'valid_entry', 'billet acheté en ligne accepté au portique');
r = await (await fetch(`${S}/api/public/ticket?c=${p2.passCode}&s=${p2.qrSignature.replace('HMAC-SHA256:', '')}`)).json();
ok(r.passCode === p2.passCode, 'lien public du billet fonctionnel');

// Paiement refusé, en francs, avec code promo
r = await c1('POST', '/api/orders', { eventId: ev.id, tierName: 'Standard', quantity: 1, method: 'mobile', currency: 'CDF', promoCode: 'web20' });
ok(r.status === 201 && r.json.order.unitPriceUSD === 8 && r.json.order.amount === 22400 && r.json.order.currency === 'CDF', 'code promo et conversion en CDF calculés par le serveur', r.json.order);
r = await c1('POST', `/api/orders/${r.json.order.id}/simulate`, { outcome: 'failed' });
ok(r.json.order.status === 'failed', 'paiement refusé → commande échouée, aucun billet');
ok(await avail(S, ev.id) === 8, 'places libérées après refus');
r = await c1('POST', '/api/orders', { eventId: ev.id, tierName: 'Standard', quantity: 1, promoCode: 'FAUX' });
ok(r.status === 400, 'code promo inconnu refusé');
r = await c1('POST', '/api/orders', { eventId: ev.id, tierName: 'Standard', quantity: 1, promoCode: 'GUICHET50' });
ok(r.status === 400, 'code promo réservé au guichet refusé en ligne');
r = await admin('POST', '/api/users', { name: 'X', login: '0812345678', role: 'agent' });
ok(r.status === 400, 'identifiant du personnel au format téléphone refusé');

// Billet gratuit
r = await c2('POST', '/api/orders', { eventId: ev.id, tierName: 'VIP', quantity: 1, method: 'mobile' });
ok(r.status === 201 && r.json.order.status === 'paid' && r.json.order.passes.length === 1, 'catégorie gratuite : billet émis sans paiement');

// Limites
r = await c2('POST', '/api/orders', { eventId: ev.id, tierName: 'Standard', quantity: 9, method: 'mobile' });
ok(r.status === 409, 'plus de billets que de places : refusé');
r = await c2('POST', '/api/orders', { eventId: ev.id, tierName: 'Standard', quantity: 11 });
ok(r.status === 400, '10 billets maximum par commande');
for (let i = 0; i < 3; i++) await c2('POST', '/api/orders', { eventId: ev.id, tierName: 'Standard', quantity: 1, method: 'mobile' });
r = await c2('POST', '/api/orders', { eventId: ev.id, tierName: 'Standard', quantity: 1, method: 'mobile' });
ok(r.status === 429, '3 paiements en cours au maximum par client');
ok(await avail(S, ev.id) === 5, '3 places réservées');

// Expiration du délai de paiement
const pendingIds = simStore.read().orders.filter(o => o.status === 'pending').map(o => o.id);
await simStore.write(d => { for (const o of d.orders) if (pendingIds.includes(o.id)) o.expiresAt = new Date(Date.now() - 1000).toISOString(); });
ok(await avail(S, ev.id) === 8, 'délai de paiement dépassé : places libérées');
r = await c2('POST', `/api/orders/${pendingIds[0]}/simulate`, { outcome: 'paid' });
ok(r.status === 409, 'paiement après expiration refusé');

// Passage en exploitation : billets « payés » en mode test refusés au portique, exclus des reversements
r = await admin('GET', '/api/state');
ok(r.json.balances[ev.id] === 0, 'ventes de test exclues du solde reversable (aucun reversement possible)', r.json.balances);
r = await admin('POST', '/api/payouts', { eventId: ev.id, amountUSD: 1, destinationAccount: 'M-Pesa 0810000000' });
ok(r.status === 403, 'l\'administrateur ne lance pas de demande de reversement (il donne la validation finale)');
const liveApp = await listen(createApp({ store: simStore, setupCode: 'code', payment: createPaymentProvider({ PAYMENT_PROVIDER: 'flexpay', FLEXPAY_ENV: 'live', FLEXPAY_MERCHANT: 'M', FLEXPAY_TOKEN: 'T', PUBLIC_URL: 'https://x.test' }) }));
const liveAdmin = client(urlOf(liveApp));
await liveAdmin('POST', '/api/auth/login', { login: 'chef', password: 'Gombe-Kin-2026' });
r = await liveAdmin('POST', '/api/scan', { code: p2.qrPayload, gate: 'Porte A' });
ok(r.json.result.outcome === 'not_found' && r.json.result.testPass, 'en exploitation, un billet de test est refusé au portique', r.json);
liveApp.close();

// Fermeture de la vente en ligne
r = await admin('PATCH', `/api/events/${ev.id}`, { onlineSale: false });
ok(r.status === 200 && r.json.result.onlineSale === false, 'organisateur/admin : ferme la vente en ligne');
r = await (await fetch(`${S}/api/public/events`)).json();
ok(!r.events.some(e => e.id === ev.id), 'événement retiré du catalogue');
r = await c1('POST', '/api/orders', { eventId: ev.id, tierName: 'Standard', quantity: 1 });
ok(r.status === 409, 'commande refusée quand la vente en ligne est fermée');
sim.close();

// =====================================================================
// 2. FlexPay (faux serveur FlexPay local)
// =====================================================================
const fx = { requests: [], tx: new Map(), failNext: null, n: 0 };
const fake = await listen(async (req, res) => {
  let body = '';
  for await (const ch of req) body += ch;
  const json = body ? JSON.parse(body) : {};
  fx.requests.push({ method: req.method, url: req.url, auth: req.headers.authorization, body: json });
  const reply = o => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (req.headers.authorization !== 'Bearer tok-secret') return reply({ code: '1', message: 'Non autorisé' });
  if (req.url === '/api/rest/v1/paymentService' || req.url === '/card/pay') {
    if (fx.failNext) { const m = fx.failNext; fx.failNext = null; return reply({ code: '1', message: m }); }
    const orderNumber = `FPX${++fx.n}`;
    fx.tx.set(orderNumber, { reference: json.reference, orderNumber, status: '2', amount: json.amount, currency: json.currency });
    if (fx.garbleNext) { fx.garbleNext = false; res.writeHead(502, { 'Content-Type': 'text/html' }); return res.end('<html>Bad Gateway</html>'); }
    return reply(req.url === '/card/pay' ? { code: '0', message: 'ok', orderNumber, url: `https://carte.flexpay.test/${orderNumber}` } : { code: '0', message: 'Transaction envoyée', orderNumber });
  }
  const m = /^\/api\/rest\/v1\/check\/(\w+)$/.exec(req.url);
  if (m) { const t = fx.tx.get(m[1]); return reply(t ? { code: '0', message: 'ok', transaction: t } : { code: '1', message: 'Inconnue' }); }
  reply({ code: '1', message: 'route inconnue' });
});
const F = urlOf(fake);
const fp = await listen(createApp({
  store: createMemoryStore(), setupCode: 'code',
  payment: createPaymentProvider({ PAYMENT_PROVIDER: 'flexpay', FLEXPAY_ENV: 'live', FLEXPAY_MERCHANT: 'KOLAPASS', FLEXPAY_TOKEN: 'tok-secret', FLEXPAY_API_URL: `${F}/api/rest/v1`, FLEXPAY_CARD_URL: `${F}/card/pay`, PUBLIC_URL: 'https://billets.test' }),
}));
const P = urlOf(fp);
const boot = await bootstrap(P);
r = await (await fetch(`${P}/api/public/events`)).json();
ok(r.payment.provider === 'flexpay' && r.payment.available === true, 'FlexPay : configuré et annoncé');
const cf = client(P);
await cf('POST', '/api/public/register', { name: 'Aline Tshala', phone: '0851234567', password: 'Kinshasa-2026-ok', acceptPrivacy: true });

r = await cf('POST', '/api/orders', { eventId: boot.ev.id, tierName: 'Standard', quantity: 2, method: 'mobile', currency: 'CDF' });
ok(r.status === 201 && r.json.order.status === 'pending' && r.json.order.paymentAction.type === 'wait', 'FlexPay mobile : demande envoyée, client invité à valider sur son téléphone', r.json);
const fo = r.json.order;
const sent = fx.requests.find(x => x.url === '/api/rest/v1/paymentService');
ok(sent && sent.body.merchant === 'KOLAPASS' && sent.body.type === '1' && sent.body.phone === '243851234567' && sent.body.reference === fo.reference
  && sent.body.amount === '56000' && sent.body.currency === 'CDF' && sent.body.callbackUrl === 'https://billets.test/api/payments/flexpay/callback',
  'FlexPay mobile : requête conforme (marchand, téléphone 243…, référence, montant, devise, callback)', sent);
r = await fetch(`${P}/api/payments/flexpay/callback`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: '0', reference: fo.reference, orderNumber: fo.providerOrderNumber }) });
await new Promise(res => setTimeout(res, 150));
r = await cf('GET', `/api/orders/${fo.id}`);
ok(r.json.order.status === 'pending', 'callback falsifié « payé » ignoré : FlexPay dit « en attente »');
fx.tx.get(fo.providerOrderNumber).status = '0';
await new Promise(res => setTimeout(res, 1100)); // vérifications d'une même commande espacées d'au moins 1 s
await fetch(`${P}/api/payments/flexpay/callback`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reference: fo.reference }) });
await new Promise(res => setTimeout(res, 150));
r = await cf('GET', `/api/orders/${fo.id}`);
ok(r.json.order.status === 'paid' && r.json.order.passes.length === 2 && r.json.order.passes[0].paymentRail === 'Orange Money', 'paiement confirmé par FlexPay → billets émis', r.json.order);
ok(!r.json.order.passes[0].testPayment, 'billets FlexPay non marqués « test »');

r = await cf('POST', '/api/orders', { eventId: boot.ev.id, tierName: 'Standard', quantity: 1, method: 'mobile', currency: 'USD' });
const under = r.json.order;
Object.assign(fx.tx.get(under.providerOrderNumber), { status: '0', amount: '1' });
r = await cf('GET', `/api/orders/${under.id}`);
ok(r.json.order.status === 'refund_required' && !r.json.order.passes.length, 'montant payé inférieur au prix : aucun billet, argent reçu « à rembourser » (2.10.0)');

r = await cf('POST', '/api/orders', { eventId: boot.ev.id, tierName: 'Standard', quantity: 1, method: 'card', currency: 'USD' });
ok(r.status === 201 && r.json.order.paymentAction.type === 'redirect' && r.json.order.paymentAction.url.startsWith('https://carte.flexpay.test/'), 'carte bancaire : redirection vers la page FlexPay');
const cardReq = fx.requests.find(x => x.url === '/card/pay');
ok(cardReq.body.approve_url === `https://billets.test/?commande=${r.json.order.id}`, 'carte : retour vers la commande du client');
fx.tx.get(r.json.order.providerOrderNumber).status = '1';
r = await cf('GET', `/api/orders/${r.json.order.id}`);
ok(r.json.order.status === 'failed', 'carte refusée → commande échouée');

fx.failNext = 'Solde insuffisant';
r = await cf('POST', '/api/orders', { eventId: boot.ev.id, tierName: 'Standard', quantity: 1, method: 'mobile' });
ok(r.status === 502 && /Solde insuffisant/.test(r.json.error), 'refus immédiat de FlexPay transmis au client', r.json);
r = await cf('GET', '/api/state');
ok(r.json.orders.find(o => o.status === 'failed' && /Solde/.test(o.failureReason)), 'commande refusée enregistrée comme échouée');
r = await cf('POST', `/api/orders/${fo.id}/simulate`, { outcome: 'paid' });
ok(r.status === 403, 'paiement réel : simulation impossible');

// Réponse FlexPay incomplète ou d'une autre commande : ni payée, ni annulée
r = await cf('POST', '/api/orders', { eventId: boot.ev.id, tierName: 'Standard', quantity: 1, method: 'mobile' });
const odd = r.json.order;
Object.assign(fx.tx.get(odd.providerOrderNumber), { status: '0', amount: undefined });
r = await cf('GET', `/api/orders/${odd.id}`);
ok(r.json.order.status === 'pending', 'confirmation sans montant : commande laissée en attente');
Object.assign(fx.tx.get(odd.providerOrderNumber), { amount: '10', reference: 'CMD-AUTRE' });
await new Promise(res => setTimeout(res, 4100));
r = await cf('GET', `/api/orders/${odd.id}`);
ok(r.json.order.status === 'pending', 'transaction d\'une autre référence : ignorée');

// Passerelle muette (réponse illisible) : la commande reste en attente, puis est confirmée par le retour FlexPay
fx.garbleNext = true;
r = await cf('POST', '/api/orders', { eventId: boot.ev.id, tierName: 'Standard', quantity: 1, method: 'mobile' });
ok(r.status === 201 && r.json.order.status === 'pending' && !r.json.order.providerOrderNumber, 'passerelle muette : commande gardée en attente (pas d\'échec hâtif)', r.json);
const lost = r.json.order;
const lostNum = [...fx.tx.values()].find(t => t.reference === lost.reference).orderNumber;
fx.tx.get(lostNum).status = '0';
await fetch(`${P}/api/payments/flexpay/callback`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: `reference=${lost.reference}&orderNumber=${lostNum}&code=0` });
await new Promise(res => setTimeout(res, 200));
r = await cf('GET', `/api/orders/${lost.id}`);
ok(r.json.order.status === 'paid', 'retour FlexPay (formulaire) : numéro adopté, paiement vérifié, billets émis', r.json.order);
r = await boot.admin('POST', `/api/orders/${lost.id}/check`);
ok(r.status === 200 && r.json.order.status === 'paid', 'vérification manuelle par le personnel disponible');
r = await cf('POST', `/api/orders/${lost.id}/check`);
ok(r.status === 403, 'vérification manuelle réservée au personnel');

fp.close(); fake.close();
console.log(`\n${passed} vérifications réussies (vente en ligne).`);
process.exit(0);
