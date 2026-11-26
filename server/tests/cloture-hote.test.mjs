// Clôture d'un événement d'hôte (3.0.7) : possible seulement après la date, réservée au propriétaire, sans effet sur les invitations existantes.
// Autonome : TNB_VERIFY_TRACKING=1 node server/tests/cloture-hote.test.mjs
import { createPaymentProvider } from '../payments.mjs';
import { bootApp, check, finish } from './qa-outils.mjs';

const notifier = { mode: 'console', mailReady: false, sms: async () => {}, mail: async () => {} };
const ctx = await bootApp({ payment: createPaymentProvider({}), notifier, baseUrl: 'https://tnb.test' });
const { store, B } = ctx;
const H = { 'content-type': 'application/json', 'x-requested-with': 'kolapass', origin: B };
const call = async (method, path, body, token) => {
  const r = await fetch(`${B}${path}`, { method, headers: { ...H, ...(token ? { 'x-host-token': token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  let json = null; try { json = await r.json(); } catch { /* vide */ }
  return { status: r.status, json };
};
const ev = (over = {}) => ({ category: 'Mariage', title: 'Mariage de Jean et Marie', venue: 'Salle Royale', city: 'Kinshasa', eventDate: new Date(Date.now() + 20 * 86400_000).toISOString(), endsAt: new Date(Date.parse(new Date(Date.now() + 20 * 86400_000).toISOString()) + 4 * 3600_000).toISOString(), honorees: ['Jean', 'Marie'], ...over });
const start = (name, phone, event) => call('POST', '/api/public/invitations/start', { name, phone, acceptPrivacy: true, event });

let r = await start('Papa Mukendi', '0812345678', ev());
const T = r.json.token; const EID = r.json.eventId;
r = await start('Autre', '0899999999', ev({ title: 'Autre fête', category: 'Fêtes' }));
const T2 = r.json.token;

r = await call('POST', `/api/host/events/${EID}/close`, {}, T);
check(r.status === 409, 'avant la date : clôture refusée', r.json);
let me = await call('GET', '/api/host/me', undefined, T);
let e = me.json.events.find(x => x.id === EID);
check(e.closed === false && e.eventOver === false, 'avant la date : ni terminé ni passé');

// L'événement a eu lieu (date reculée directement en base : la création refuse le passé).
await store.write(d => { d.events.find(x => x.id === EID).eventDate = new Date(Date.now() - 86400_000).toISOString(); });
me = await call('GET', '/api/host/me', undefined, T);
check(me.json.events.find(x => x.id === EID).eventOver === true, 'après la date : l\'interface peut proposer la clôture');
check((await call('POST', `/api/host/events/${EID}/close`, {}, T2)).status === 404, 'un autre organisateur ne peut pas clôturer mon événement');
check((await call('POST', `/api/host/events/${EID}/close`, {})).status === 401, 'sans lien ni session : refusé');
r = await call('POST', `/api/host/events/${EID}/close`, {}, T);
check(r.status === 200 && r.json.closed === true && r.json.status === 'completed', 'clôture acceptée après la date', r.json);
me = await call('GET', '/api/host/me', undefined, T);
e = me.json.events.find(x => x.id === EID);
check(e.closed === true && !e.cancelled, 'l\'événement est « terminé », pas « annulé »');
check((await call('POST', `/api/host/events/${EID}/close`, {}, T)).status === 409, 'double clôture refusée');
r = await call('POST', `/api/host/events/${EID}/orders`, { mode: 'individual', template: 'mariage-royal', guests: [{ name: 'Invité Tardif', phone: '0811000009' }] }, T);
check(r.status === 409 && /plus d'invitations/.test(r.json.error || r.json.message || ''), 'plus de nouvelles invitations après la clôture', r.json);
check((await call('GET', `/api/host/events/${EID}/dashboard`, undefined, T)).status === 200, 'le suivi reste consultable');
check(store.read().audit.some(a => /clôturé/.test(JSON.stringify(a))), 'action journalisée');

// Un événement annulé ne se clôture pas.
r = await start('Troisième', '0877777777', ev({ title: 'Troisième fête', category: 'Fêtes' }));
await call('POST', `/api/host/events/${r.json.eventId}/cancel`, { reason: 'Imprévu' }, r.json.token);
await store.write(d => { d.events.find(x => x.id === r.json.eventId).eventDate = new Date(Date.now() - 86400_000).toISOString(); });
check((await call('POST', `/api/host/events/${r.json.eventId}/close`, {}, r.json.token)).status === 409, 'un événement annulé ne se clôture pas');
finish('Clôture d\'un événement d\'hôte (3.0.7)');
