// REVENUS DES INVITATIONS (3.0.0) : le Chef d'entreprise et l'administrateur voient combien rapportent les invitations,
// par événement d'hôte et par créateur. Autonome : TNB_VERIFY_TRACKING=1 node server/tests/revenus-invitations.test.mjs
import { bootApp, check, finish, fakeFlexPay, sleep } from './qa-outils.mjs';

const notifier = { mode: 'console', mailReady: false, sms: async () => {}, mail: async () => {} };
const fp = fakeFlexPay();
const ctx = await bootApp({ payment: fp, notifier, baseUrl: 'https://tnb.test' });
const { store, B, admin, team } = ctx;
const H = { 'content-type': 'application/json', 'x-requested-with': 'kolapass', origin: B };
const call = async (method, path, body, token) => {
  const r = await fetch(`${B}${path}`, { method, headers: { ...H, ...(token ? { 'x-host-token': token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  let json = null; try { json = await r.json(); } catch { /* vide */ }
  return { status: r.status, json };
};
const ev = title => ({ category: 'Mariage', title, honorees: ['Jean', 'Marie'], venue: 'Salle Royale', city: 'Kinshasa', eventDate: new Date(Date.now() + 20 * 86400_000).toISOString() , endsAt: new Date(Date.parse(new Date(Date.now() + 20 * 86400_000).toISOString()) + 4 * 3600_000).toISOString()});
const start = (name, phone, title) => call('POST', '/api/public/invitations/start', { name, phone, acceptPrivacy: true, event: ev(title) });
const order = (n, label) => ({ mode: 'individual', template: 'mariage-royal', guests: Array.from({ length: n }, (_, i) => ({ name: `${label} ${i + 1}`, phone: `08${String(10000000 + i + n * 7).slice(0, 8)}` })), payPhone: '0812345678' });
async function payOrder(token, eventId, n, label, outcome = 'paid') {
  const r = await call('POST', `/api/host/events/${eventId}/orders`, order(n, label), token);
  if (r.status !== 201) throw new Error(`commande ${r.status} ${JSON.stringify(r.json)}`);
  fp.outcome.set(r.json.order.reference, outcome);
  if (outcome !== 'pending') await call('GET', `/api/orders/${r.json.order.id}`, undefined, token);
  return r.json.order;
}

// Deux créateurs sans compte, deux événements chacun pour le premier.
const a = await start('Papa Mukendi', '0812345678', 'Mariage Mukendi');
const a2 = await call('POST', '/api/host/events', { ...ev('Fête Mukendi'), category: 'Fêtes' }, a.json.token);
const b = await start('Mama Kabila', '0899999999', 'Gala Kabila');
check(a.status === 201 && b.status === 201, 'deux créateurs sans compte');
const evA1 = a.json.eventId, evA2 = a2.json?.event?.id || a2.json?.id, evB = b.json.eventId;
check(!!evA2, 'second événement du premier créateur', a2.json);

await payOrder(a.json.token, evA1, 3, 'Invité A1');
await payOrder(a.json.token, evA2, 2, 'Invité A2');
await payOrder(b.json.token, evB, 5, 'Invité B');
await payOrder(b.json.token, evB, 1, 'Refusé', 'failed');
await payOrder(b.json.token, evB, 4, 'Attente', 'pending');
await sleep(300);

// Accès
check((await admin('GET', '/api/invitations/revenue')).status === 200, 'l\'administrateur peut consulter');
const ceo = team.ceo;
const rc = await ceo('GET', '/api/invitations/revenue');
check(rc.status === 200, 'le Chef d\'entreprise peut consulter');
for (const role of ['finance', 'commercial']) check((await team[role]('GET', '/api/invitations/revenue')).status === 403, `${role} : refusé`);
check((await call('GET', '/api/invitations/revenue')).status === 401, 'sans session : refusé');
check((await call('GET', '/api/invitations/revenue', undefined, a.json.token)).status === 401, 'un hôte, même avec son lien : refusé');

// Chiffres
const R = rc.json;
check(R.priceUSD === 0.62, 'prix unitaire 0,62 $');
check(R.totals.invitations === 10 && R.totals.paidOrders === 3, '10 invitations payées en 3 commandes', R.totals);
check(R.totals.revenueUSD === 6.2, 'revenu 10 × 0,62 = 6,20 $', R.totals);
check(R.totals.pendingUSD === 2.48, 'commande en attente (4 × 0,62) comptée à part, pas en revenu', R.totals);
check(R.totals.failedOrders === 1, 'paiement échoué : aucun revenu');
check(R.totals.events === 3 && R.totals.creators === 2 && R.totals.guestCreators === 2, '3 événements, 2 créateurs (sans compte)', R.totals);
const eB = R.events.find(e => e.id === evB), eA1 = R.events.find(e => e.id === evA1);
check(eB.revenueUSD === 3.1 && eB.invitations === 5 && eB.creatorName === 'Mama Kabila' && eB.creatorPhone, 'événement : revenu, invitations, créateur et téléphone', eB);
check(eA1.revenueUSD === 1.86 && eA1.creatorName === 'Papa Mukendi', 'événement du premier créateur');
check(R.events[0].revenueUSD >= R.events[1].revenueUSD, 'événements triés par revenu décroissant');
const cA = R.creators.find(c => c.name === 'Papa Mukendi');
check(cA.events === 2 && cA.invitations === 5 && cA.revenueUSD === 3.1 && cA.guest === true, 'créateur : 2 événements, 5 invitations, 3,10 $', cA);
check(Math.abs(R.events.reduce((s, e) => s + e.revenueUSD, 0) - R.totals.revenueUSD) < 0.001 && Math.abs(R.creators.reduce((s, c) => s + c.revenueUSD, 0) - R.totals.revenueUSD) < 0.001, 'les lignes par événement et par créateur somment au total');
check(R.days.length >= 1 && Math.abs(R.days.reduce((s, d) => s + d.revenueUSD, 0) - 6.2) < 0.001, 'revenu par jour cohérent');

// Filtre de dates
const none = await ceo('GET', '/api/invitations/revenue?from=2000-01-01&to=2000-01-02');
check(none.json.totals.revenueUSD === 0 && none.json.events.length === 0, 'filtre de dates : période vide = 0');
const all = await ceo('GET', `/api/invitations/revenue?from=2000-01-01&to=${new Date().toISOString().slice(0, 10)}`);
check(all.json.totals.revenueUSD === 6.2, 'filtre de dates : période complète');
check((await ceo('GET', '/api/invitations/revenue?from=pas-une-date')).json.totals.revenueUSD === 6.2, 'date invalide ignorée');

// Paiements simulés (mode test) : jamais comptés comme revenu
const setTest = v => store.write(d => { d.orders.find(o => o.kind === 'invitations' && o.status === 'paid').testMode = v; });
await setTest(true);
const t = (await ceo('GET', '/api/invitations/revenue')).json.totals;
check(t.testRevenueUSD > 0 && t.revenueUSD < 6.2, 'paiement simulé compté à part (revenu test), pas dans le revenu réel', t);
await setTest(false);

// CSV
const csv = await fetch(`${B}/api/invitations/revenue.csv`, { headers: { 'x-requested-with': 'kolapass' } });
check(csv.status === 401, 'CSV sans session refusé');
const csv2 = await ceo('GET', '/api/invitations/revenue.csv');
check(csv2.status === 200 && /Revenu USD/.test(csv2.text) && /Mama Kabila/.test(csv2.text) && csv2.text.split('\r\n').filter(Boolean).length === 4, 'CSV : en-tête + 3 événements', csv2.text.slice(0, 120));

// Audit et protection des données
check(store.read().audit.some(x => /revenus invitations/.test(x.action || '')), 'chaque consultation est tracée au journal d\'audit');
check(!JSON.stringify(R).includes('"password') && !JSON.stringify(R).includes('hash') && !JSON.stringify(R).includes('qrPayload'), 'aucun secret dans la réponse');

finish('revenus des invitations');
