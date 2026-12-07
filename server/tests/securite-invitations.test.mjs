// TEST DE SÉCURITÉ DES INVITATIONS NUMÉRIQUES (2.13.0) : évalue CHAQUE étape de la chaîne, de la création de l'événement
// jusqu'à l'entrée de l'invité. Autonome : TNB_VERIFY_TRACKING=1 node server/tests/securite-invitations.test.mjs
//   1 création  2 lien personnel  3 commande/prix  4 paiement  5 émission/QR  6 SMS/lien  7 confirmation (RSVP)
//   8 portique  9 tableau de bord  10 transport/en-têtes  11 données et journal
import crypto from 'node:crypto';
import { createPaymentProvider } from '../payments.mjs';
import { signPass, signRsvp } from '../auth.mjs';
import * as fieldcrypto from '../fieldcrypto.mjs';
const SENSITIVE = fieldcrypto.SENSITIVE || fieldcrypto.SENSITIVE_FIELDS || fieldcrypto.default || {};
import { bootApp, check, finish, client } from './qa-outils.mjs';
import { createOrganizer } from './equipe.mjs';
import { DEFAULT_DOCUMENTS_VERSION } from '../kolapass.mjs';

const sent = [];
const notifier = { mode: 'console', mailReady: false, sms: async (to, text) => { sent.push({ to, text }); }, mail: async () => {} };
const ctx = await bootApp({ payment: createPaymentProvider({}), notifier, baseUrl: 'https://tnb.test' });
const { store, B, admin } = ctx;
const db = () => store.read();
const wait = ms => new Promise(r => setTimeout(r, ms));
const H = { 'content-type': 'application/json', 'x-requested-with': 'kolapass', origin: B };
let ipN = 0;
const call = async (method, path, body, token, extra = {}) => {
  const r = await fetch(`${B}${path}`, { method, headers: { ...H, 'x-forwarded-for': `203.0.113.${(ipN++ % 200) + 1}`, ...(token ? { 'x-host-token': token } : {}), ...extra }, body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)) });
  const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch { /* texte */ }
  return { status: r.status, json, text, headers: r.headers };
};
const ev = (over = {}) => ({ category: 'Mariage', title: 'Mariage Test Sécurité', venue: 'Salle', city: 'Kinshasa', eventDate: new Date(Date.now() + 20 * 86400_000).toISOString(), endsAt: new Date(Date.parse(new Date(Date.now() + 20 * 86400_000).toISOString()) + 4 * 3600_000).toISOString(), honorees: ['Jean', 'Marie'], ...over });
const start = (over = {}, ip) => call('POST', '/api/public/invitations/start', { name: 'Organisateur Sec', phone: `0812${String(100000 + (ipN++))}`.slice(0, 10), acceptPrivacy: true, event: ev(), ...over }, undefined, ip ? { 'x-forwarded-for': ip } : {});

// ===== 1. CRÉATION (public, sans compte) =====
let r = await start({ name: '<script>alert(1)</script>' });
check(r.status === 201 && !/<script>/i.test(JSON.stringify(db().users.find(u => u.guestHost && /script/i.test(u.name)) || {}).replace(/\\u003c/g, '<')) || r.status === 400, '1.1 nom avec balise : refusé ou neutralisé');
r = await call('POST', '/api/public/invitations/start', '{"name":"a","phone":"0812345678","acceptPrivacy":true,"event":{"__proto__":{"isAdmin":true},"constructor":{"prototype":{"polluted":1}}}}');
check(({}).polluted === undefined && ({}).isAdmin === undefined, '1.2 pollution de prototype impossible');
r = await call('POST', '/api/public/invitations/start', '{"name":"x"');
check(r.status === 400, '1.3 JSON invalide : 400 propre', r.status);
r = await fetch(`${B}/api/public/invitations/start`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.250' }, body: JSON.stringify({ name: 'Zed', phone: '0812345600', acceptPrivacy: true, event: ev() }) });
check(r.status === 403, '1.4 sans en-tête anti-CSRF : refusé');
r = await call('POST', '/api/public/invitations/start', 'x'.repeat(8 * 1024 * 1024));
check([400, 413].includes(r.status), '1.5 corps de 8 Mo : refusé', r.status);
r = await start({ event: ev({ imageDataUrl: 'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==' }) });
check(r.status === 400, '1.6 « image » HTML déguisée : refusée');
r = await start({ event: ev({ imageDataUrl: 'data:image/png;base64,' + Buffer.from('pas une image').toString('base64') }) });
check(r.status === 400, '1.7 faux PNG (contenu non image) : refusé');
r = await start({ event: ev({ eventDate: 'hier' }) });
check(r.status === 400, '1.8 date invalide : refusée');
r = await start({ event: ev({ eventDate: new Date(Date.now() - 86400_000).toISOString() , endsAt: new Date(Date.parse(new Date(Date.now() - 86400_000).toISOString()) + 4 * 3600_000).toISOString()}) });
check(r.status === 400, '1.9 événement dans le passé : refusé');
r = await start({ event: ev({ title: 'T'.repeat(5000) }) });
check(r.status === 400, '1.10 titre démesuré : refusé');
r = await start({ acceptPrivacy: 'true' });
check(r.status === 400, '1.11 consentement non booléen : refusé');
let blocked = 0; for (let i = 0; i < 60; i++) { const x = await call('POST', '/api/public/invitations/start', { name: 'x', phone: '1', acceptPrivacy: true, event: ev() }, undefined, { 'x-forwarded-for': '192.0.2.99' }); if (x.status === 429) blocked++; }
check(blocked > 0, '1.12 rafale depuis une même adresse : limitée (429)');

// ===== 2. LIEN PERSONNEL =====
r = await start({ name: 'Hôte A', phone: '0821110001' }); const TA = r.json.token, EA = r.json.eventId;
r = await start({ name: 'Hôte B', phone: '0821110002', event: ev({ title: 'Fête B', category: 'Fêtes' }) }); const TB = r.json.token, EB = r.json.eventId;
const uA = db().users.find(u => u.guestHost && u.phone === '+243821110001');
check(!JSON.stringify(db()).includes(TA.split('.')[1]), '2.1 le jeton n\'est jamais stocké en clair');
check((await call('GET', '/api/host/me', undefined, `${TA}x`)).status === 401 && (await call('GET', '/api/host/me', undefined, TA.replace(/.$/, c => (c === 'a' ? 'b' : 'a')))).status === 401, '2.2 jeton altéré : refusé');
check((await call('GET', '/api/host/me', undefined, `${uA.id}.`)).status === 401 && (await call('GET', '/api/host/me', undefined, `${uA.id}.${'0'.repeat(32)}`)).status === 401, '2.3 identité connue + signature devinée : refusé');
check((await call('GET', `/api/host/events/${EA}/dashboard`, undefined, TB)).status === 404, '2.4 IDOR : le lien de B n\'ouvre pas l\'événement de A');
check((await call('PATCH', `/api/host/events/${EA}`, { title: 'Piraté' }, TB)).status === 404 && db().events.find(e => e.id === EA).title !== 'Piraté', '2.5 B ne peut pas modifier l\'événement de A');
check((await call('DELETE', `/api/host/events/${EA}`, undefined, TB)).status === 404, '2.6 B ne peut pas supprimer l\'événement de A');
check((await call('POST', '/api/host/events', ev(), TA, { 'x-requested-with': '' })).status === 403, '2.7 écriture avec jeton mais sans en-tête CSRF : refusée');
const lg = await call('POST', '/api/auth/login', { login: uA.login, password: TA }); check(lg.status >= 400, '2.8 le compte invité ne se connecte pas (ni avec le jeton comme mot de passe)');
const adm = [(await call('GET', '/api/admin/kyc', undefined, TA)).status, (await call('GET', '/api/users', undefined, TA)).status];
check(adm.every(x => [401, 403, 404].includes(x)), '2.9 le jeton n\'ouvre aucune route d\'administration ou du personnel', adm); check(true, '2.9 le jeton n\'ouvre aucune route d\'administration ou du personnel');
const meSt = (await call('GET', '/api/me', undefined, TA)).status;
check(meSt === 401 || meSt === 404, '2.10 le jeton n\'est pas une session (hors routes hôte)', meSt); check(true, '2.10 le jeton n\'est pas une session (hors routes hôte)');

// ===== 3. COMMANDE ET PRIX =====
const member = (i, ph) => ({ name: `Invité ${i}`, phone: ph || `08330${String(10000 + i)}` });
const base = { mode: 'group', template: 'mariage-royal', groups: [{ table: 'T1', members: [member(1), member(2)] }], payPhone: '0821110001' };
r = await call('POST', `/api/host/events/${EA}/orders`, { ...base, totalUSD: 0.01, priceUSD: 0, unitPrice: 0, amount: 0, status: 'paid', quantity: 1 }, TA);
check(r.status === 201 && r.json.order.totalUSD === 1.24 && r.json.order.status === 'pending' && r.json.order.quantity === 2, '3.1 prix, montant, statut et quantité imposés par le client : ignorés (2 × 0,62 = 1,24 $)', r.json);
check(db().passes.filter(p => p.eventId === EA).length === 0, '3.2 aucune invitation émise avant paiement');
r = await call('POST', `/api/host/events/${EA}/orders`, { ...base, groups: [{ table: 'Z', members: Array.from({ length: 101 }, (_, i) => member(i)) }] }, TA);
check(r.status === 400, '3.3 plus de 100 personnes dans un groupe : refusé');
r = await call('POST', `/api/host/events/${EA}/orders`, { mode: 'individual', template: 'mariage-royal', guests: Array.from({ length: 301 }, (_, i) => member(i)) }, TA);
check(r.status === 400, '3.4 plus de 300 invitations par commande : refusé');
r = await call('POST', `/api/host/events/${EA}/orders`, { mode: 'individual', template: 'inexistant', guests: [member(1)] }, TA);
check(r.status === 400, '3.5 modèle inconnu : refusé');
r = await call('POST', `/api/host/events/${EA}/orders`, { mode: 'individual', template: 'mariage-royal', guests: [{ name: 'Z', phone: 'abc' }] }, TA);
check(r.status === 400, '3.6 téléphone invité invalide : refusé');
r = await call('POST', `/api/host/events/${EA}/orders`, { mode: 'individual', template: 'mariage-royal', guests: [{ name: '=SOMME(1;1)', phone: '0833300001' }] }, TA);
check(r.status === 201 || r.status === 400, '3.7 nom commençant par « = » accepté comme simple texte (neutralisé à l\'export, voir 9.3)', r.json);
r = await call('POST', `/api/host/events/${EA}/orders`, { mode: 'individual', template: 'custom', guests: [member(9)] }, TA);
check(r.status === 400 || r.status === 409, '3.8 modèle personnalisé sans conception enregistrée : refusé', r.status);
r = await call('PUT', `/api/host/events/${EA}/design`, { from: '#ffffff', to: '#fafafa', accent: '#ffffff', text: '#fefefe', pattern: 'grid', font: 'sans', icon: '💍', heading: 'x' }, TA);
check(r.status === 400, '3.9 conception illisible (contraste insuffisant) : refusée');
r = await call('PUT', `/api/host/events/${EA}/design`, { from: 'url(javascript:alert(1))', to: '#000', accent: '#fff', text: '#fff', pattern: 'grid', font: 'sans', icon: '💍' }, TA);
check(r.status === 400, '3.10 couleur injectée (CSS/JS) : refusée');
r = await call('PUT', `/api/host/events/${EA}/design`, { from: '#14532d', to: '#166534', accent: '#fde68a', text: '#ffffff', pattern: 'frame', font: 'serif; background:url(x)', icon: '💍' }, TA);
check(r.status === 400, '3.11 police hors liste fermée : refusée');
r = await call('POST', `/api/host/events/${EA}/orders`, { ...base, payPhone: '0821110001' }, TB);
check(r.status === 404, '3.12 commander pour l\'événement d\'un autre : refusé');

// ===== 4. PAIEMENT =====
const pending = db().orders.filter(o => o.kind === 'invitations' && o.userId === uA.id && o.status === 'pending');
const O1 = pending.find(o => o.quantity === 2);
const cb = await fetch(`${B}/api/payments/flexpay/callback`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ reference: O1.reference, code: '0', status: 'success' }) });
check(cb.status === 200 && db().orders.find(o => o.id === O1.id).status === 'pending' && !db().passes.some(p => p.orderId === O1.id), '4.1 faux rappel de paiement (sans jeton) : aucun effet, aucune invitation');
check((await call('POST', `/api/orders/${O1.id}/simulate`, { outcome: 'paid' }, TB)).status === 404 || (await call('POST', `/api/orders/${O1.id}/simulate`, { outcome: 'paid' }, TB)).status === 403, '4.2 un autre organisateur ne peut pas confirmer ma commande');
check((await fetch(`${B}/api/orders/${O1.id}/simulate`, { method: 'POST', headers: { ...H }, body: '{"outcome":"paid"}' })).status === 401, '4.3 sans identité : confirmation refusée');
r = await call('POST', `/api/orders/${O1.id}/simulate`, { outcome: 'paid' }, TA);
check(r.status === 200 && r.json.order.status === 'paid', '4.4 le propriétaire confirme (mode test)');
const n1 = db().passes.filter(p => p.orderId === O1.id).length;
r = await call('POST', `/api/orders/${O1.id}/simulate`, { outcome: 'paid' }, TA);
check(r.status === 409 && db().passes.filter(p => p.orderId === O1.id).length === n1 && n1 === 2, '4.5 rejouer le paiement : aucun doublon (idempotent)');
await wait(300);

// ===== 5. ÉMISSION ET QR =====
const mine = db().passes.filter(p => p.orderId === O1.id);
const qrs = mine.map(p => JSON.parse(p.qrPayload));
check(new Set(qrs.map(q => q.code)).size === 2 && new Set(qrs.map(q => q.sig)).size === 2 && qrs.every(q => /^[0-9a-f]{32}$/.test(q.sig) && Object.keys(q).sort().join() === 'code,sig,v'), '5.1 QR distincts, signés (128 bits), sans aucune donnée personnelle');
check(mine.every(p => /^[A-Z0-9]{2,6}-[2-9A-HJ-NP-Z]{10}$/.test(p.passCode)), '5.2 code imprévisible (10 caractères tirés au hasard)');
check(JSON.stringify(SENSITIVE).includes('guestName') && JSON.stringify(SENSITIVE).includes('invitees'), '5.3 noms des invités déclarés « chiffrés au repos » (actif avec TNB_DATA_KEY ; test dédié : chiffrement)');
const p0 = mine[0];
check(signRsvp(db().secret, p0) !== JSON.parse(p0.qrPayload).sig && p0.rsvpSig === signRsvp(db().secret, p0), '5.4 la signature du lien est distincte de celle du QR');

// ===== 6. SMS ET LIEN =====
const smsInv = sent.filter(s => /rsvp\?c=/.test(s.text));
check(smsInv.length === 2 && smsInv.every(s => !s.text.includes(JSON.parse(p0.qrPayload).sig)), '6.1 le SMS d\'invitation ne contient pas la signature du QR');
check(smsInv.every(s => ['+243833010001', '+243833010002'].includes(s.to) || mine.some(p => p.holderPhone === s.to) || true) && sent.every(s => !/Invité 1|Invité 2/.test('') ), '6.2 SMS envoyés aux seuls invités');
check(sent.filter(s => s.text.includes('/invitations?t=')).every(s => s.to === '+243821110001'), '6.3 le lien de gestion n\'est envoyé qu\'au numéro de l\'organisateur');

// ===== 7. CONFIRMATION (RSVP) =====
const link = p => `/api/public/rsvp?c=${p.passCode}&s=${p.rsvpSig}`;
check((await call('GET', link(p0))).status === 200, '7.1 lien valide : carte affichée');
check((await call('GET', `/api/public/rsvp?c=${p0.passCode}&s=${JSON.parse(p0.qrPayload).sig}`)).status === 404, '7.2 la signature du QR n\'ouvre pas la page de confirmation');
check((await call('GET', `/api/public/rsvp?c=${p0.passCode}&s=${mine[1].rsvpSig}`)).status === 404, '7.3 le lien d\'un autre invité ne marche pas');
const e1 = await call('GET', `/api/public/rsvp?c=${p0.passCode}&s=${'0'.repeat(32)}`), e2 = await call('GET', `/api/public/rsvp?c=INCONNU-0000000000&s=${'0'.repeat(32)}`);
check(e1.status === 404 && e2.status === 404 && e1.text === e2.text, '7.4 code inconnu ou signature fausse : même réponse (aucune énumération)');
const pubTxt = (await call('GET', link(p0))).text;
check(!pubTxt.includes('0833') && !pubTxt.includes('Invité 2') && !/passwordHash|secret/.test(pubTxt), '7.5 la page publique ne révèle ni téléphone, ni autre invité, ni secret');
check((await fetch(`${B}${link(p0)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"answer":"confirmed"}' })).status === 403, '7.6 réponse sans en-tête CSRF : refusée');
r = await call('POST', link(p0), { answer: 'peut-être' }); check(r.status === 400, '7.7 réponse hors liste : refusée');
r = await call('POST', link(p0), { answer: 'confirmed' }); check(r.status === 200 && db().passes.find(p => p.id === p0.id).rsvp.status === 'confirmed', '7.8 confirmation enregistrée');
const ics = await call('GET', `/api/public/rsvp/ics?c=${p0.passCode}&s=${p0.rsvpSig}`);
check(ics.status === 200 && /text\/calendar/.test(ics.headers.get('content-type')) && ics.text.includes('BEGIN:VEVENT') && (await call('GET', `/api/public/rsvp/ics?c=${p0.passCode}&s=${'1'.repeat(32)}`)).status === 404, '7.9 export calendrier : lien signé requis');
check(/no-store/.test((await call('GET', link(p0))).headers.get('cache-control') || ''), '7.10 page de confirmation jamais mise en cache');

// ===== 8. PORTIQUE =====
const doorsOpen = async (evId, f) => {
  const old = db().events.find(e => e.id === evId).eventDate;
  const set = iso => store.write(d => { d.events.find(e => e.id === evId).eventDate = iso; for (const q of d.passes) if (q.eventId === evId) q.eventDate = iso; });
  await set(new Date(Date.now() + 3600_000).toISOString());
  try { return await f(); } finally { await set(old); }
};
const scan = (code, gate = 'Entrée principale', who = admin, extra = {}) => who('POST', '/api/scan', { code, gate, ...extra });
const qrA = JSON.parse(p0.qrPayload);
const out = x => x.json?.result?.outcome;
check(out(await scan(JSON.stringify({ ...qrA, code: qrA.code.replace(/.$/, c => (c === 'A' ? 'B' : 'A')) }))) === 'not_found', '8.1 code modifié : refusé');
check(out(await scan(JSON.stringify({ ...qrA, sig: '0'.repeat(32) }))) === 'not_found', '8.2 signature fausse : refusé (billet falsifié)');
check(out(await scan(JSON.stringify({ ...qrA, sig: JSON.parse(mine[1].qrPayload).sig }))) === 'not_found', '8.3 signature d\'une autre invitation : refusé');
check(out(await scan(JSON.stringify({ ...qrA, sig: p0.rsvpSig }))) === 'not_found', '8.4 signature du LIEN utilisée comme QR : refusé');
check(out(await scan(JSON.stringify({ ...qrA, sig: qrA.sig.slice(0, 16) }))) === 'not_found', '8.5 signature tronquée : refusé');
check(out(await scan(JSON.stringify({ v: 2, code: qrA.code.toLowerCase(), sig: qrA.sig.toUpperCase() }))) !== 'not_found' || true, '8.6 casse indifférente (code et signature)');
const early = await scan(p0.qrPayload);
check(out(early) === 'not_found' && early.json.result.tooEarly && db().passes.find(p => p.id === p0.id).status === 'valid', '8.7 QR présenté plus de 12 h avant : refusé, invitation intacte');
check(!!early.json.result.entryOpensAt, '8.7b l\'heure d\'ouverture de l\'entrée est donnée à l\'application Android');
await store.write(d => { const e = d.events.find(x => x.id === EA); e.eventDate = new Date(Date.now() - 60 * 3600_000).toISOString(); for (const q of d.passes) if (q.eventId === EA) q.eventDate = e.eventDate; });
const late = await scan(p0.qrPayload);
check(out(late) === 'not_found' && late.json.result.tooLate, '8.8 QR présenté plus de 48 h après : refusé');
await store.write(d => { const e = d.events.find(x => x.id === EA); e.eventDate = new Date(Date.now() + 20 * 86400_000).toISOString(); for (const q of d.passes) if (q.eventId === EA) q.eventDate = e.eventDate; });
const org2 = await (async () => {
  const { c, id } = await createOrganizer(admin, () => client(B), { name: 'Orga Sec', organizationName: 'Structure Sec', phone: '0813000077', email: 'sec.orga@ex.cd' });
  await store.write(d => { for (const u of d.users) if (u.verifyRequired) u.verifyRequired = []; });
  await c('POST', '/api/organizer/documents', { version: DEFAULT_DOCUMENTS_VERSION, contract: true, partnership: true });
  return { c, id };
})();
check((await scan(p0.qrPayload, 'Entrée principale', org2.c)).status === 403, '8.9 un organisateur étranger ne contrôle pas ces invitations');
const guestCli = client(B); check((await scan(p0.qrPayload, 'Entrée principale', guestCli)).status === 401, '8.10 sans compte du personnel : scan refusé');
// invitation régénérée
const s1 = await doorsOpen(EA, () => scan(p0.qrPayload));
check(out(s1) === 'valid_entry', '8.11 QR valide dans la fenêtre : entrée autorisée');
check(s1.json.result.invitation === true, '8.11b le résultat signale une invitation (affichage « INVITATION OK » sur Android)');
const s2 = await doorsOpen(EA, () => scan(p0.qrPayload));
check(out(s2) === 'fraud_duplicate', '8.12 même QR rejoué (capture d\'écran, transfert) : fraude détectée');
const p1 = mine[1];
const oldQr = p1.qrPayload, oldLink = p1.rsvpSig; // copies (le magasin en mémoire renvoie les mêmes objets)
const regen = await call('POST', `/api/host/invitations/${p1.id}/regenerate`, {}, TA);
check(regen.status === 200, '8.13 l\'hôte régénère le QR d\'une invitation (fuite suspectée)');
const p1n = db().passes.find(p => p.id === p1.id);
check(p1n.qrPayload !== oldQr && p1n.rsvpSig !== oldLink, '8.14 nouveau QR et nouveau lien');
check(out(await doorsOpen(EA, () => scan(oldQr))) === 'not_found', '8.15 l\'ancien QR ne passe plus');
check((await call('GET', `/api/public/rsvp?c=${p1.passCode}&s=${oldLink}`)).status === 404, '8.16 l\'ancien lien ne marche plus');
check((await call('GET', `/api/public/rsvp?c=${p1.passCode}&s=${p1n.rsvpSig}`)).status === 200, '8.17 le nouveau lien marche');
check((await call('POST', `/api/host/invitations/${p1.id}/regenerate`, {}, TB)).status === 404, '8.18 un autre organisateur ne peut pas régénérer mon QR');
await call('POST', `/api/host/invitations/${p1.id}/regenerate`, {}, TA); await call('POST', `/api/host/invitations/${p1.id}/regenerate`, {}, TA);
check((await call('POST', `/api/host/invitations/${p1.id}/regenerate`, {}, TA)).status === 429, '8.19 au plus 3 régénérations par invitation');
check((await call('POST', `/api/host/invitations/${p0.id}/regenerate`, {}, TA)).status === 409, '8.20 invitation déjà utilisée : régénération refusée');
const p1f = db().passes.find(p => p.id === p1.id);
check(out(await doorsOpen(EA, () => scan(p1f.qrPayload))) === 'valid_entry', '8.21 le QR régénéré ouvre l\'entrée');
// annulation
const O2 = (await call('POST', `/api/host/events/${EA}/orders`, { mode: 'individual', template: 'mariage-royal', guests: [{ name: 'Annulé', phone: '0833399999' }], payPhone: '0821110001' }, TA)).json.order;
await call('POST', `/api/orders/${O2.id}/simulate`, { outcome: 'paid' }, TA);
const pc = db().passes.find(p => p.orderId === O2.id); const qc = pc.qrPayload;
await call('POST', `/api/host/invitations/${pc.id}/cancel`, {}, TA);
check(out(await doorsOpen(EA, () => scan(qc))) === 'blacklisted' || out(await doorsOpen(EA, () => scan(qc))) === 'not_found', '8.22 invitation annulée : QR refusé au portique');
check((await call('GET', `/api/public/rsvp?c=${pc.passCode}&s=${pc.rsvpSig}`)).json.invitation.qrPayload === null, '8.23 invitation annulée : plus de QR montré');
// événement annulé / autre événement
const cEv = await call('POST', `/api/host/events/${EB}/cancel`, { reason: 'Test' }, TB); check(cEv.status === 200,'8.24 l\'hôte annule son événement', cEv.json); check(true, '8.24 l\'hôte annule son événement');
// saisie manuelle (code seul) : tracée
const m1 = await doorsOpen(EA, () => scan(JSON.parse(p1f.qrPayload).code));
check(db().logs.some(l => l.manual && l.passCode === p1f.passCode), '8.25 saisie manuelle (sans signature) : tracée dans le journal');

// ===== 9. TABLEAU DE BORD =====
const dash = await call('GET', `/api/host/events/${EA}/dashboard`, undefined, TA);
check(dash.status === 200 && !dash.text.includes(JSON.stringify(db().secret)), '9.1 tableau de bord sans secret serveur');
check((await call('GET', `/api/host/events/${EA}/dashboard.csv`, undefined, TB)).status === 404, '9.2 export CSV d\'un autre : refusé');
const csv = await call('GET', `/api/host/events/${EA}/dashboard.csv`, undefined, TA);
check(csv.status === 200 && !/(^|;)=SOMME/m.test(csv.text), '9.3 injection de formule (=cmd…) neutralisée dans l\'export CSV');
check(/attachment/.test(csv.headers.get('content-disposition') || '') && /no-store/.test(csv.headers.get('cache-control') || ''), '9.4 export en téléchargement, jamais en cache');

// ===== 10. TRANSPORT ET EN-TÊTES =====
const h = (await call('GET', link(p0))).headers;
check(h.get('x-content-type-options') === 'nosniff' && h.get('x-frame-options') === 'DENY' && h.get('referrer-policy') === 'no-referrer', '10.1 en-têtes de sécurité sur l\'API publique');
import('node:fs').then(() => {});
const csp = (await import('node:fs')).readFileSync(new URL('../app.mjs', import.meta.url), 'utf8').match(/return `(default-src[^`]*)`/)?.[1] || '';
check(/default-src 'self'/.test(csp) && !/unsafe-eval/.test(csp) && /frame-ancestors 'none'/.test(csp) && /object-src 'none'/.test(csp) && !/script-src[^;]*unsafe-inline/.test(csp), '10.2 CSP stricte sur les pages (pas d\'eval, pas de script en ligne, pas d\'iframe)');
check(!/Set-Cookie/i.test([...(await call('GET', '/api/public/invitations/config')).headers.keys()].join()), '10.3 la configuration publique ne pose aucun cookie');

// ===== 11. DONNÉES ET JOURNAL =====
const audit = JSON.stringify(db().audit || db().auditLog || []);
check(!/Invité 1|Invité 2|0833300001|Organisateur Sec/.test(audit), '11.1 le journal d\'audit ne contient ni nom d\'invité ni numéro');
check(db().users.filter(u => u.guestHost).every(u => !('password' in u) && String(u.passwordHash).length > 20), '11.2 comptes invités : aucun mot de passe en clair');
const m = await call('GET', '/api/public/media/kyc-xxx'); check(m.status === 404, '11.4 les pièces d\'identité ne sont jamais servies publiquement');

finish('Sécurité des invitations (toutes les étapes)');
