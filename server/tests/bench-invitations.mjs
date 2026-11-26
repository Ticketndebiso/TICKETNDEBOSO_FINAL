// Mesure (pas un test) : latence des routes d'invitations avec une base chargée. node server/tests/bench-invitations.mjs [nbBillets]
import { createPaymentProvider } from '../payments.mjs';
import { rsvpPath } from '../hotes.mjs';
import { bootApp } from './qa-outils.mjs';
import { createMemoryStore } from '../store.mjs';
const N = Number(process.argv[2] || 200000);
const notifier = { mode: 'console', mailReady: false, sms: async () => {}, mail: async () => {} };
const ctx = await bootApp({ store: createMemoryStore({ verify: false }), payment: createPaymentProvider({}), notifier, baseUrl: 'https://tnb.test' });
const { store, B } = ctx;
const H = { 'content-type': 'application/json', 'x-requested-with': 'kolapass', origin: B };
let ipn = 1;
const call = async (method, path, body, token) => { const t = performance.now(); const r = await fetch(`${B}${path}`, { method, headers: { ...H, 'x-forwarded-for': `203.0.113.${(ipn++ % 250) + 1}`, ...(token ? { 'x-host-token': token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }); const j = await r.json().catch(() => null); return { status: r.status, json: j, ms: Math.round(performance.now() - t) }; };
const ev = { category: 'Mariage', title: 'Mariage', venue: 'Salle', city: 'Kinshasa', eventDate: new Date(Date.now() + 20 * 86400_000).toISOString(), endsAt: new Date(Date.parse(new Date(Date.now() + 20 * 86400_000).toISOString()) + 4 * 3600_000).toISOString(), honorees: ['Jean', 'Marie'] };
const h = await call('POST', '/api/public/invitations/start', { name: 'Papa', phone: '0812345601', acceptPrivacy: true, event: ev });
const T = h.json.token, E = h.json.eventId;
const guests = n => Array.from({ length: n }, (_, i) => ({ name: `Invité ${i + 1}`, phone: `08${String(10000000 + i).slice(0, 8)}` }));
const order = async n => { const o = await call('POST', `/api/host/events/${E}/orders`, { mode: 'individual', template: 'mariage-royal', guests: guests(n) }, T); return o; };
// Charge : N billets d'autres événements
for (let s = 0; s < N; s += 5000) await store.write(d => { for (let i = s; i < Math.min(N, s + 5000); i++) d.passes.push({ id: `fake${i}`, passCode: `ZZ${i}`, eventId: 'autre', status: 'valid', holderName: 'X', qrPayload: '{}' }); });
const o = await order(300); const orderId = o.json.order.id;
const pay = await call('POST', `/api/orders/${orderId}/simulate`, { outcome: 'paid' }, T);
const d = store.read(); const p = d.passes.find(x => x.eventId === E && x.hostInvitation);
const link = rsvpPath(p).replace('/rsvp', '/api/public/rsvp');
const rows = [];
const t = async (name, f, n = 5) => { const xs = []; let last; for (let i = 0; i < n; i++) { last = await f(); xs.push(last.ms); } xs.sort((a, b) => a - b); rows.push(`${name.padEnd(34)} médiane ${String(xs[xs.length >> 1]).padStart(5)} ms  max ${String(xs.at(-1)).padStart(5)} ms  (${last.status})`); };
console.log(`Base : ${store.read().passes.length} billets`);
console.log('paiement 300 invitations :', pay.ms, 'ms', pay.status);
await t('RSVP : ouverture du lien', () => call('GET', link));
await t('RSVP : réponse', () => call('POST', link, { answer: 'confirmed' }));
await t('tableau de bord (300 invités)', () => call('GET', `/api/host/events/${E}/dashboard`, undefined, T));
await t('export CSV', () => call('GET', `/api/host/events/${E}/dashboard.csv`, undefined, T), 3);
await t('commande de 50 invitations', () => order(50), 3);
await t('config publique (GET 200)', () => call('GET', '/api/public/invitations/config'));
await t('lien invalide (code inconnu)', () => call('GET', '/api/public/rsvp?c=NOPE&s=abc'));
console.log(rows.join('\n'));
if (process.env.PROFILE) {
  const { rsvpView } = await import('../hotes.mjs');
  const u = new URL('http://x' + link); const c = u.searchParams.get('c'), sg = u.searchParams.get('s');
  let t0 = performance.now(); const dbx = store.read(); console.log('store.read', Math.round(performance.now() - t0));
  t0 = performance.now(); rsvpView(dbx, c, sg); console.log('rsvpView', Math.round(performance.now() - t0));
  t0 = performance.now(); dbx.passes.find(x => x.passCode === c); console.log('find', Math.round(performance.now() - t0));
}
process.exit(0);
