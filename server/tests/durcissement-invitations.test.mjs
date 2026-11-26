// Durcissement du module invitations (3.1.0) : pas de lien dans les textes envoyés par SMS, calendrier (.ics) correctement échappé,
// lien personnel renouvelable, grosses écritures sans dépassement de pile.
// Autonome : TNB_VERIFY_TRACKING=1 node server/tests/durcissement-invitations.test.mjs
import { createPaymentProvider } from '../payments.mjs';
import { createMemoryStore } from '../store.mjs';
import { hasLink, hostToken, pendingManageSms, rsvpIcs, rsvpPath } from '../hotes.mjs';
import { bootApp, check, finish } from './qa-outils.mjs';

const notifier = { mode: 'console', mailReady: false, sms: async () => {}, mail: async () => {} };
const ctx = await bootApp({ payment: createPaymentProvider({}), notifier, baseUrl: 'https://tnb.test' });
const { store, B } = ctx;
const H = { 'content-type': 'application/json', 'x-requested-with': 'kolapass', origin: B };
let ipn = 10;
const call = async (method, path, body, token) => {
  const r = await fetch(`${B}${path}`, { method, headers: { ...H, 'x-forwarded-for': `198.18.0.${(ipn++ % 250) + 1}`, ...(token ? { 'x-host-token': token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  let json = null; try { json = await r.json(); } catch { /* vide */ }
  return { status: r.status, json };
};
const ev = (over = {}) => ({ category: 'Mariage', title: 'Mariage de Jean et Marie', venue: 'Salle Royale', city: 'Kinshasa', eventDate: new Date(Date.now() + 20 * 86400_000).toISOString(), endsAt: new Date(Date.parse(new Date(Date.now() + 20 * 86400_000).toISOString()) + 4 * 3600_000).toISOString(), honorees: ['Jean', 'Marie'], ...over });
const start = (name, phone, event = ev()) => call('POST', '/api/public/invitations/start', { name, phone, acceptPrivacy: true, event });

// ----- 1. Aucun lien web dans les textes qui partent par SMS -----
for (const bad of ['http://evil.example/x', 'https://banque-cd.com', 'www.promo.cd', 'wa.me/243812345678', 'Gagnez sur bit.ly/abc', 'cliquez promo.com', 'ftp://x.y/z']) check(hasLink(bad), `lien détecté : ${bad}`);
for (const ok of ['Mariage de Jean et Marie', 'Dr. Jean-Paul Mukendi', 'Hôtel Memling, Gombe', 'Salle 3.5 étage', 'M. et Mme Kalala', 'Anniversaire des 30 ans', 'Avenue du 30 juin n°12']) check(!hasLink(ok), `texte légitime accepté : ${ok}`);
let r = await start('Papa Mukendi', '0812345678', ev({ title: 'Gagnez : https://evil.example/x' }));
check(r.status === 400 && /liens web/.test(r.json.error || ''), 'intitulé avec lien : refusé', r.json);
r = await start('Papa Mukendi', '0812345678', ev({ venue: 'www.salle-fete.cd' }));
check(r.status === 400, 'lieu avec lien : refusé');
r = await start('Papa Mukendi', '0812345678', ev({ honorees: ['Jean', 'promo.com'] }));
check(r.status === 400, 'personne à l\'honneur avec lien : refusée');
r = await start('Papa Mukendi', '0812345678');
check(r.status === 201, 'événement normal accepté');
const T = r.json.token, EID = r.json.eventId;
r = await call('POST', `/api/host/events/${EID}/orders`, { mode: 'individual', template: 'mariage-royal', guests: [{ name: 'Visitez http://evil.example', phone: '0811000001' }] }, T);
check(r.status === 400, 'nom d\'invité avec lien : refusé');
r = await call('POST', `/api/host/events/${EID}/orders`, { mode: 'group', template: 'mariage-royal', groups: [{ table: 'Table www.x.com', members: [{ name: 'Paul', phone: '0811000002' }] }] }, T);
check(r.status === 400, 'nom de groupe avec lien : refusé');
r = await call('PATCH', `/api/host/events/${EID}`, { faire: { intro: 'Réservez sur https://evil.example' } }, T);
check(r.status === 400, 'faire-part : texte avec lien refusé');
r = await call('POST', `/api/host/events/${EID}/cancel`, { reason: 'Voir bit.ly/xyz' }, T);
check(r.status === 400, 'motif d\'annulation (envoyé par SMS) avec lien : refusé');
check((await call('GET', '/api/host/me', undefined, T)).json.events.find(x => x.id === EID).cancelled !== true, 'événement non annulé après le refus');

// ----- 2. Calendrier (.ics) -----
await store.write(d => { d.events.find(x => x.id === EID).title = 'Mariage; Jean, Marie\\fête'; });
r = await call('POST', `/api/host/events/${EID}/orders`, { mode: 'individual', template: 'mariage-royal', guests: [{ name: 'Invité Un', phone: '0811000003' }] }, T);
const oid = r.json.order.id;
await call('POST', `/api/orders/${oid}/simulate`, { outcome: 'paid' }, T);
const d1 = store.read(); const p = d1.passes.find(x => x.eventId === EID && x.hostInvitation);
const url = new URL('http://x' + rsvpPath(p));
const ics = rsvpIcs(d1, url.searchParams.get('c'), url.searchParams.get('s'));
check(ics.includes('SUMMARY:Mariage\\; Jean\\, Marie\\\\fête'), 'ics : « ; » « , » et « \\ » échappés', ics.split('\r\n').find(l => l.startsWith('SUMMARY')));
check(!/\r\n[^A-Z]/.test(ics.replace(/\r\n$/, '')) && ics.split('\r\n').every(l => !l || /^[A-Z-]+[;:]/.test(l)), 'ics : aucune ligne parasite (pas d\'injection de propriété)');

// ----- 3. Lien personnel renouvelable -----
const oldTok = T;
check((await call('GET', '/api/host/me', undefined, oldTok)).status === 200, 'ancien lien valide avant renouvellement');
r = await call('POST', '/api/host/link/rotate', {}, oldTok);
check(r.status === 200 && r.json.token && r.json.token !== oldTok, 'renouvellement : nouveau lien', r.status);
const newTok = r.json.token;
check((await call('GET', '/api/host/me', undefined, oldTok)).status === 401, 'l\'ancien lien ne fonctionne plus');
check((await call('GET', '/api/host/me', undefined, newTok)).status === 200, 'le nouveau lien fonctionne');
check((await call('GET', `/api/host/events/${EID}/dashboard`, undefined, newTok)).status === 200 && (await call('GET', `/api/host/events/${EID}/dashboard`, undefined, oldTok)).status === 401, 'tableau de bord : nouveau lien seul accepté');
const gu = store.read().users.find(u => u.guestHost && u.id === newTok.split('.')[0]);
check(newTok === hostToken(store.read(), gu), 'jeton recalculable côté serveur, jamais stocké');
const sms = pendingManageSms(store.read(), 'https://tnb.test').find(x => x.userId === gu.id);
check(sms && sms.text.includes(newTok) && !sms.text.includes(oldTok), 'le nouveau lien est envoyé par SMS au numéro du propriétaire (et lui seul)');
check((await call('POST', '/api/host/link/rotate', {})).status === 401, 'sans lien : refusé');
let tok = newTok, last;
for (let i = 0; i < 4; i++) { last = await call('POST', '/api/host/link/rotate', {}, tok); if (last.status === 200) tok = last.json.token; }
check(last.status === 200, 'jusqu\'à 5 renouvellements par jour');
last = await call('POST', '/api/host/link/rotate', {}, tok);
check(last.status === 429, 'sixième renouvellement : refusé (429)');
// Un compte avec mot de passe n'utilise pas ce mécanisme.
const reg = await call('POST', '/api/public/register', { name: 'Hôte Compte', phone: '0899000111', email: 'hote.compte@example.com', password: 'Gombe-Kin-2026', acceptPrivacy: true });
check(reg.status >= 400 || !reg.json?.token, 'les comptes à mot de passe n\'ont pas de lien personnel renouvelable (rien à tester ici)');

// ----- 4. Grosse écriture : plus de dépassement de pile -----
const big = createMemoryStore({ verify: false });
let ok = true;
try { await big.write(d => { for (let i = 0; i < 150_000; i++) d.passes.push({ id: `big${i}`, passCode: `BG${i}`, eventId: 'x', status: 'valid' }); }); } catch { ok = false; }
await new Promise(r => setTimeout(r, 1500));
check(ok && big.read().passes.length === 150_000, 'écriture de 150 000 billets en un lot : sans dépassement de pile');
finish('Durcissement du module invitations (3.1.0)');
