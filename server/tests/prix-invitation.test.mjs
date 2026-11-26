// Prix des invitations réglable (3.0.8) : prix de base et paliers dégressifs, validation, application aux commandes.
// Autonome : TNB_VERIFY_TRACKING=1 node server/tests/prix-invitation.test.mjs
import { readFileSync } from 'node:fs';
import { createPaymentProvider } from '../payments.mjs';
import { updateSettings, setPublishFee } from '../kolapass.mjs';
import { invitationPricing, unitPriceFor, cleanInvitationPricing } from '../invitation-pricing.mjs';
import { bootApp, check, finish } from './qa-outils.mjs';

const fail = m => { const e = new Error(m); e.status = 400; throw e; };
const clean = (b, cur = {}) => { try { return cleanInvitationPricing(b, cur, fail); } catch (e) { return { error: e.message }; } };

// ----- Module pur -----
check(invitationPricing({}).baseUSD === 0.6 && invitationPricing({}).publishFeeUSD === 0 && invitationPricing({}).publishFeeAmountUSD === 3 && invitationPricing(undefined).tiers.length === 0, 'sans réglage : 0,60 $, paiement de publication désactivé (montant 3 $ prêt) et aucun palier');
check(invitationPricing({ invitationPriceUSD: 'abc' }).baseUSD === 0.6 && invitationPricing({ invitationPriceUSD: 9999 }).baseUSD === 0.6, 'réglage corrompu : retour au prix par défaut');
const pr = { baseUSD: 0.6, tiers: [{ min: 100, priceUSD: 0.5 }, { min: 300, priceUSD: 0.4 }] };
check(unitPriceFor(pr, 1) === 0.6 && unitPriceFor(pr, 99) === 0.6 && unitPriceFor(pr, 100) === 0.5 && unitPriceFor(pr, 299) === 0.5 && unitPriceFor(pr, 300) === 0.4, 'palier le plus élevé atteint');
check(clean({ invitationPriceUSD: 0.7 }).invitationPriceUSD === 0.7 && clean({ invitationPriceUSD: '0,75' }).invitationPriceUSD === 0.75, 'prix accepté (virgule décimale comprise)');
for (const bad of [0, 0.01, -1, 51, 'x', null, NaN, Infinity]) check(clean({ invitationPriceUSD: bad }).error, `prix refusé : ${bad}`);
check(clean({ invitationTiers: [{ min: 100, priceUSD: 0.5 }] }).invitationTiers.length === 1, 'palier valide accepté');
check(clean({ invitationTiers: [{ min: 100, priceUSD: 0.6 }] }).error, 'palier au prix de base : refusé (pas de remise)');
check(clean({ invitationTiers: [{ min: 100, priceUSD: 0.5 }, { min: 300, priceUSD: 0.55 }] }).error, 'palier plus cher que le précédent : refusé');
check(clean({ invitationTiers: [{ min: 100, priceUSD: 0.5 }, { min: 100, priceUSD: 0.4 }] }).error, 'deux paliers au même seuil : refusé');
check(clean({ invitationTiers: [{ min: 1, priceUSD: 0.5 }] }).error && clean({ invitationTiers: [{ min: 2.5, priceUSD: 0.5 }] }).error, 'seuil < 2 ou non entier : refusé');
check(clean({ invitationTiers: Array.from({ length: 6 }, (_, i) => ({ min: 10 + i, priceUSD: 0.6 - i * 0.05 })) }).error, 'plus de 5 paliers : refusé');
check(clean({ invitationTiers: 'x' }).error, 'paliers : liste exigée');
check(clean({ invitationPriceUSD: 0.4 }, { invitationPriceUSD: 0.6, invitationTiers: [{ min: 100, priceUSD: 0.5 }] }).error, 'baisser le prix de base sous un palier existant : refusé');

// ----- Aller-retour par l'API -----
const notifier = { mode: 'console', mailReady: false, sms: async () => {}, mail: async () => {} };
const ctx = await bootApp({ pricing: 'default', payment: createPaymentProvider({}), notifier, baseUrl: 'https://tnb.test' });
const { store, B } = ctx;
const H = { 'content-type': 'application/json', 'x-requested-with': 'kolapass', origin: B };
const call = async (method, path, body, token) => {
  const r = await fetch(`${B}${path}`, { method, headers: { ...H, ...(token ? { 'x-host-token': token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  let json = null; try { json = await r.json(); } catch { /* vide */ }
  return { status: r.status, json };
};
const admin = () => store.read().users.find(u => u.role === 'admin');
const setPrice = body => store.write(d => updateSettings(d, d.users.find(u => u.role === 'admin'), body)).then(() => null, e => e);
const ev = { category: 'Mariage', title: 'Mariage de Jean et Marie', venue: 'Salle', city: 'Kinshasa', eventDate: new Date(Date.now() + 20 * 86400_000).toISOString(), endsAt: new Date(Date.parse(new Date(Date.now() + 20 * 86400_000).toISOString()) + 4 * 3600_000).toISOString(), honorees: ['Jean', 'Marie'] };
const start = (name, phone) => call('POST', '/api/public/invitations/start', { name, phone, acceptPrivacy: true, event: ev });
const guests = n => Array.from({ length: n }, (_, i) => ({ name: `Invité ${i + 1}`, phone: `08${String(10000000 + i).slice(0, 8)}` }));

check(admin(), 'un administrateur existe pour le test');
let cfg = await call('GET', '/api/public/invitations/config');
check(cfg.json.priceUSD === 0.6 && cfg.json.publishFeeUSD === 0 && cfg.json.priceTiers.length === 0, 'par défaut : 0,60 $ l\'invitation, publication gratuite (paiement désactivé)', cfg.json);
const eAct = await store.write(d => setPublishFee(d, d.users.find(u => u.role === 'admin'), { enabled: true })).then(() => null, e => e);
check(!eAct, 'l\'administrateur active le paiement de publication', eAct?.message);
cfg = await call('GET', '/api/public/invitations/config');
check(cfg.json.publishFeeUSD === 3, 'activé : 3 $ de publication affichés à tout le monde', cfg.json);

// --- Publication d'un événement (3 $) ajoutée à la première commande ---
const h1 = await start('Papa Un', '0812345601'); const T1 = h1.json.token; const E1 = h1.json.eventId;
let me1 = await call('GET', '/api/host/me', undefined, T1);
check(me1.json.events.find(x => x.id === E1).published === false && me1.json.publishFeeUSD === 3, 'avant tout paiement : événement non publié, frais annoncés (3 $)');
let dash0 = await call('GET', `/api/host/events/${E1}/dashboard`, undefined, T1);
check(dash0.json.event.published === false && dash0.json.publishFeeUSD === 3, 'tableau de bord avant paiement : non publié, 3 $ annoncés');
let r = await call('POST', `/api/host/events/${E1}/orders`, { mode: 'individual', template: 'mariage-royal', guests: guests(4) }, T1);
check(r.status === 201 && r.json.order.unitPriceUSD === 0.6 && r.json.order.publishFeeUSD === 3 && r.json.order.totalUSD === 5.4, 'première commande de 4 : 3 $ de publication + 4 × 0,60 $ = 5,40 $', r.json.order);
const O1 = r.json.order.id;
r = await call('POST', `/api/host/events/${E1}/orders`, { mode: 'individual', template: 'mariage-royal', guests: guests(2).map(g => ({ ...g, phone: g.phone.replace(/0$/, '9') })) }, T1);
check(r.status === 409 && /publication/.test(r.json.error || ''), 'un 2e paiement est refusé tant que celui de la publication est en cours (pas de double facturation)', r.json);
let pay = await call('POST', `/api/orders/${O1}/simulate`, { outcome: 'paid' }, T1);
check(pay.status === 200, 'paiement confirmé');
me1 = await call('GET', '/api/host/me', undefined, T1);
check(me1.json.events.find(x => x.id === E1).published === true, 'après paiement : événement publié');
dash0 = await call('GET', `/api/host/events/${E1}/dashboard`, undefined, T1);
check(dash0.json.event.published === true && dash0.json.publishFeeUSD === 0, 'tableau de bord après paiement : publié, plus aucun frais annoncé (l\'écran n\'affiche plus 3 $)', dash0.json.publishFeeUSD);
r = await call('POST', `/api/host/events/${E1}/orders`, { mode: 'individual', template: 'mariage-royal', guests: guests(2).map(g => ({ ...g, phone: g.phone.replace(/\d$/, '8') })) }, T1);
check(r.status === 201 && r.json.order.publishFeeUSD === 0 && r.json.order.totalUSD === 1.2, 'commande suivante : plus de frais de publication (2 × 0,60 $ = 1,20 $)', r.json.order);
// Les anciens événements (commande déjà réglée avant la 3.10.92) ne repaient pas la publication.
const hL = await start('Papa Ancien', '0812345611');
await store.write(d => { d.orders.push({ id: 'ord-ancien', kind: 'invitations', eventId: hL.json.eventId, userId: d.events.find(e => e.id === hL.json.eventId).ownerId, status: 'paid', quantity: 1, totalUSD: 0.62, createdAt: new Date().toISOString() }); });
r = await call('POST', `/api/host/events/${hL.json.eventId}/orders`, { mode: 'individual', template: 'mariage-royal', guests: guests(1) }, hL.json.token);
check(r.status === 201 && r.json.order.publishFeeUSD === 0, 'événement d\'avant la 3.10.92 déjà payé : considéré comme publié');
// Un paiement abandonné n'a pas publié l'événement : le suivant porte à nouveau les frais.
const hA = await start('Papa Abandon', '0812345612');
r = await call('POST', `/api/host/events/${hA.json.eventId}/orders`, { mode: 'individual', template: 'mariage-royal', guests: guests(1) }, hA.json.token);
const OA = r.json.order.id;
check((await call('POST', `/api/host/orders/${OA}/cancel`, {}, hA.json.token)).status === 200, 'commande abandonnée');
r = await call('POST', `/api/host/events/${hA.json.eventId}/orders`, { mode: 'individual', template: 'mariage-royal', guests: guests(1) }, hA.json.token);
check(r.status === 201 && r.json.order.publishFeeUSD === 3 && r.json.order.totalUSD === 3.6, 'après abandon : événement toujours non publié, frais dus (3,60 $ au total)', r.json.order);

// --- Réglage par l'administrateur ---
let err = await setPrice({ invitationPriceUSD: 0.8, eventPublishFeeUSD: 5, invitationTiers: [{ min: 5, priceUSD: 0.6 }, { min: 10, priceUSD: 0.5 }] });
check(!err, 'l\'administrateur règle : 0,80 $, publication 5 $, paliers dès 5 et dès 10', err?.message);
cfg = await call('GET', '/api/public/invitations/config');
check(cfg.json.priceUSD === 0.8 && cfg.json.publishFeeUSD === 5 && cfg.json.priceTiers.length === 2, 'les nouveaux tarifs sont publiés', cfg.json);
const mk = async (name, phone, n) => { const h = await start(name, phone); const o = await call('POST', `/api/host/events/${h.json.eventId}/orders`, { mode: 'individual', template: 'mariage-royal', guests: guests(n) }, h.json.token); return o.json.order; };
let o = await mk('Papa Deux', '0812345602', 3);
check(o.unitPriceUSD === 0.8 && o.publishFeeUSD === 5 && o.totalUSD === 7.4, '3 invitations : 5 $ + 3 × 0,80 $ = 7,40 $', o);
o = await mk('Papa Trois', '0812345603', 6);
check(o.unitPriceUSD === 0.6 && o.totalUSD === 8.6, '6 invitations : palier à 0,60 $ (5 + 3,60)', o);
o = await mk('Papa Quatre', '0812345604', 12);
check(o.unitPriceUSD === 0.5 && o.totalUSD === 11, '12 invitations : palier à 0,50 $ (5 + 6)', o);
const old = store.read().orders.find(x => x.id === O1);
check(old.unitPriceUSD === 0.6 && old.publishFeeUSD === 3 && old.totalUSD === 5.4, 'la commande passée avant le changement garde son prix et ses frais');
err = await setPrice({ eventPublishFeeUSD: 0 });
check(!err && invitationPricing(store.read().settings).publishFeeUSD === 0, 'publication à 0 $ : gratuite');
o = await mk('Papa Cinq', '0812345605', 2);
check(o.publishFeeUSD === 0 && o.totalUSD === 1.6, 'publication gratuite : seules les invitations sont facturées (2 × 0,80 $)', o);
for (const bad of [-1, 51, 'x', null]) { const e2 = await setPrice({ eventPublishFeeUSD: bad }); check(e2 && e2.status === 400, `frais de publication refusés : ${bad}`); }
err = await setPrice({ invitationPriceUSD: 100 });
check(err && err.status === 400 && store.read().settings.invitationPriceUSD === 0.8, 'prix absurde : refusé, réglage intact');
err = await setPrice({ invitationPriceUSD: 0.9, invitationTiers: [{ min: 5, priceUSD: 0.95 }] });
check(err && err.status === 400 && store.read().settings.invitationPriceUSD === 0.8, 'palier invalide : rien n\'est enregistré (tout ou rien)');
check(store.read().audit.some(a => /Paramètres modifiés/.test(JSON.stringify(a)) && /eventPublishFeeUSD/.test(JSON.stringify(a))), 'changement journalisé');
const nonAdmin = store.read().users.find(u => u.role !== 'admin');
err = nonAdmin ? await store.write(d => updateSettings(d, d.users.find(u => u.id === nonAdmin.id), { invitationPriceUSD: 0.1 })).then(() => null, e => e) : { status: 403 };
check(err && (err.status === 403 || err.status === 401) && store.read().settings.invitationPriceUSD === 0.8, 'un non-administrateur ne peut pas changer les tarifs');
const dash = await call('GET', `/api/host/events/${E1}/dashboard`, undefined, T1);
check(dash.json.priceUSD === 0.8 && dash.json.priceTiers.length === 2 && dash.json.publishFeeUSD === 0, 'le tableau de bord de l\'hôte annonce les tarifs en vigueur');

// ----- Interface -----
const ui = readFileSync(new URL('../../src/lib/invitationPrice.ts', import.meta.url), 'utf8');
check(/qty >= t\.min/.test(ui), 'miroir interface : même règle de palier que le serveur');
const host = readFileSync(new URL('../../src/components/HostSpace.tsx', import.meta.url), 'utf8');
const pub = readFileSync(new URL('../../src/components/PublicSite.tsx', import.meta.url), 'utf8');
check(host.split('Aucun remboursement').length - 1 >= 2 && /Aucun remboursement/.test(pub), 'politique « aucun remboursement » affichée avant le paiement, à l\'annulation et sur la page des tarifs');
check(/Treize modèles/.test(pub) && !/Dix modèles/.test(pub), 'page des tarifs : nombre de modèles à jour');
finish();
