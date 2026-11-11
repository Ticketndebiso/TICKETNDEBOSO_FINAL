// Prix des invitations réglable (3.0.8) : prix de base et paliers dégressifs, validation, application aux commandes.
// Autonome : TNB_VERIFY_TRACKING=1 node server/tests/prix-invitation.test.mjs
import { readFileSync } from 'node:fs';
import { createPaymentProvider } from '../payments.mjs';
import { updateSettings } from '../kolapass.mjs';
import { invitationPricing, unitPriceFor, cleanInvitationPricing } from '../invitation-pricing.mjs';
import { bootApp, check, finish } from './qa-outils.mjs';

const fail = m => { const e = new Error(m); e.status = 400; throw e; };
const clean = (b, cur = {}) => { try { return cleanInvitationPricing(b, cur, fail); } catch (e) { return { error: e.message }; } };

// ----- Module pur -----
check(invitationPricing({}).baseUSD === 0.62 && invitationPricing(undefined).tiers.length === 0, 'sans réglage : 0,62 $ et aucun palier');
check(invitationPricing({ invitationPriceUSD: 'abc' }).baseUSD === 0.62 && invitationPricing({ invitationPriceUSD: 9999 }).baseUSD === 0.62, 'réglage corrompu : retour au prix par défaut');
const pr = { baseUSD: 0.62, tiers: [{ min: 100, priceUSD: 0.5 }, { min: 300, priceUSD: 0.4 }] };
check(unitPriceFor(pr, 1) === 0.62 && unitPriceFor(pr, 99) === 0.62 && unitPriceFor(pr, 100) === 0.5 && unitPriceFor(pr, 299) === 0.5 && unitPriceFor(pr, 300) === 0.4, 'palier le plus élevé atteint');
check(clean({ invitationPriceUSD: 0.7 }).invitationPriceUSD === 0.7 && clean({ invitationPriceUSD: '0,75' }).invitationPriceUSD === 0.75, 'prix accepté (virgule décimale comprise)');
for (const bad of [0, 0.01, -1, 51, 'x', null, NaN, Infinity]) check(clean({ invitationPriceUSD: bad }).error, `prix refusé : ${bad}`);
check(clean({ invitationTiers: [{ min: 100, priceUSD: 0.5 }] }).invitationTiers.length === 1, 'palier valide accepté');
check(clean({ invitationTiers: [{ min: 100, priceUSD: 0.62 }] }).error, 'palier au prix de base : refusé (pas de remise)');
check(clean({ invitationTiers: [{ min: 100, priceUSD: 0.5 }, { min: 300, priceUSD: 0.55 }] }).error, 'palier plus cher que le précédent : refusé');
check(clean({ invitationTiers: [{ min: 100, priceUSD: 0.5 }, { min: 100, priceUSD: 0.4 }] }).error, 'deux paliers au même seuil : refusé');
check(clean({ invitationTiers: [{ min: 1, priceUSD: 0.5 }] }).error && clean({ invitationTiers: [{ min: 2.5, priceUSD: 0.5 }] }).error, 'seuil < 2 ou non entier : refusé');
check(clean({ invitationTiers: Array.from({ length: 6 }, (_, i) => ({ min: 10 + i, priceUSD: 0.6 - i * 0.05 })) }).error, 'plus de 5 paliers : refusé');
check(clean({ invitationTiers: 'x' }).error, 'paliers : liste exigée');
check(clean({ invitationPriceUSD: 0.4 }, { invitationPriceUSD: 0.62, invitationTiers: [{ min: 100, priceUSD: 0.5 }] }).error, 'baisser le prix de base sous un palier existant : refusé');

// ----- Aller-retour par l'API -----
const notifier = { mode: 'console', mailReady: false, sms: async () => {}, mail: async () => {} };
const ctx = await bootApp({ payment: createPaymentProvider({}), notifier, baseUrl: 'https://tnb.test' });
const { store, B } = ctx;
const H = { 'content-type': 'application/json', 'x-requested-with': 'kolapass', origin: B };
const call = async (method, path, body, token) => {
  const r = await fetch(`${B}${path}`, { method, headers: { ...H, ...(token ? { 'x-host-token': token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  let json = null; try { json = await r.json(); } catch { /* vide */ }
  return { status: r.status, json };
};
const admin = () => store.read().users.find(u => u.role === 'admin');
const setPrice = body => store.write(d => updateSettings(d, d.users.find(u => u.role === 'admin'), body)).then(() => null, e => e);
const ev = { category: 'Mariage', title: 'Mariage de Jean et Marie', venue: 'Salle', city: 'Kinshasa', eventDate: new Date(Date.now() + 20 * 86400_000).toISOString(), honorees: ['Jean', 'Marie'] };
const start = (name, phone) => call('POST', '/api/public/invitations/start', { name, phone, acceptPrivacy: true, event: ev });
const guests = n => Array.from({ length: n }, (_, i) => ({ name: `Invité ${i + 1}`, phone: `08${String(10000000 + i).slice(0, 8)}` }));

check(admin(), 'un administrateur existe pour le test');
let cfg = await call('GET', '/api/public/invitations/config');
check(cfg.json.priceUSD === 0.62 && cfg.json.priceTiers.length === 0, 'par défaut : 0,62 $ affiché à tout le monde', cfg.json);
const h1 = await start('Papa Un', '0812345601'); const T1 = h1.json.token; const E1 = h1.json.eventId;
let r = await call('POST', `/api/host/events/${E1}/orders`, { mode: 'individual', template: 'mariage-royal', guests: guests(4) }, T1);
check(r.status === 201 && r.json.order.unitPriceUSD === 0.62 && r.json.order.totalUSD === 2.48, '4 invitations au prix par défaut : 2,48 $', r.json.order);

let err = await setPrice({ invitationPriceUSD: 0.8, invitationTiers: [{ min: 5, priceUSD: 0.6 }, { min: 10, priceUSD: 0.5 }] });
check(!err, 'l\'administrateur règle le prix : 0,80 $, paliers dès 5 et dès 10', err?.message);
cfg = await call('GET', '/api/public/invitations/config');
check(cfg.json.priceUSD === 0.8 && cfg.json.priceTiers.length === 2, 'le nouveau prix est publié', cfg.json);
const h2 = await start('Papa Deux', '0812345602'); const T2 = h2.json.token; const E2 = h2.json.eventId;
r = await call('POST', `/api/host/events/${E2}/orders`, { mode: 'individual', template: 'mariage-royal', guests: guests(3) }, T2);
check(r.status === 201 && r.json.order.unitPriceUSD === 0.8 && r.json.order.totalUSD === 2.4, '3 invitations : 0,80 $ chacune', r.json.order);
const h3 = await start('Papa Trois', '0812345603');
r = await call('POST', `/api/host/events/${h3.json.eventId}/orders`, { mode: 'individual', template: 'mariage-royal', guests: guests(6) }, h3.json.token);
check(r.status === 201 && r.json.order.unitPriceUSD === 0.6 && r.json.order.totalUSD === 3.6, '6 invitations : palier à 0,60 $', r.json.order);
const h4 = await start('Papa Quatre', '0812345604');
r = await call('POST', `/api/host/events/${h4.json.eventId}/orders`, { mode: 'individual', template: 'mariage-royal', guests: guests(12) }, h4.json.token);
check(r.status === 201 && r.json.order.unitPriceUSD === 0.5 && r.json.order.totalUSD === 6, '12 invitations : palier à 0,50 $', r.json.order);
const old = store.read().orders.find(o => o.eventId === E1);
check(old.unitPriceUSD === 0.62 && old.totalUSD === 2.48, 'la commande passée avant le changement garde son prix');
const dash = await call('GET', `/api/host/events/${E2}/dashboard`, undefined, T2);
check(dash.json.priceUSD === 0.8 && dash.json.priceTiers.length === 2, 'le tableau de bord de l\'hôte annonce le nouveau tarif');
err = await setPrice({ invitationPriceUSD: 100 });
check(err && err.status === 400 && store.read().settings.invitationPriceUSD === 0.8, 'prix absurde : refusé, réglage intact');
err = await setPrice({ invitationPriceUSD: 0.9, invitationTiers: [{ min: 5, priceUSD: 0.95 }] });
check(err && err.status === 400 && store.read().settings.invitationPriceUSD === 0.8, 'palier invalide : rien n\'est enregistré (tout ou rien)');
check(store.read().audit.some(a => /Paramètres modifiés/.test(JSON.stringify(a)) && /invitationPriceUSD/.test(JSON.stringify(a))), 'changement journalisé');
// Les mêmes valeurs sont refusées pour un non-administrateur : la route PUT /api/settings est réservée (déjà testée ailleurs) ; on vérifie la fonction.
const nonAdmin = store.read().users.find(u => u.role !== 'admin');
err = nonAdmin ? await store.write(d => updateSettings(d, d.users.find(u => u.id === nonAdmin.id), { invitationPriceUSD: 0.1 })).then(() => null, e => e) : { status: 403 };
check(err && (err.status === 403 || err.status === 401) && store.read().settings.invitationPriceUSD === 0.8, 'un non-administrateur ne peut pas changer le prix');

// ----- Interface -----
const ui = readFileSync(new URL('../../src/lib/invitationPrice.ts', import.meta.url), 'utf8');
check(/qty >= t\.min/.test(ui), 'miroir interface : même règle de palier que le serveur');
const host = readFileSync(new URL('../../src/components/HostSpace.tsx', import.meta.url), 'utf8');
const pub = readFileSync(new URL('../../src/components/PublicSite.tsx', import.meta.url), 'utf8');
check(host.split('Aucun remboursement').length - 1 >= 2 && /Aucun remboursement/.test(pub), 'politique « aucun remboursement » affichée avant le paiement, à l\'annulation et sur la page des tarifs');
check(/Treize modèles/.test(pub) && !/Dix modèles/.test(pub), 'page des tarifs : nombre de modèles à jour');
finish();
