// 2.13.0 : le lien entre l'achat d'un billet et la confirmation de l'opération Mobile Money.
// Un billet n'existe que si FlexPay confirme le paiement de CETTE commande : ni le client, ni un rappel, ni un
// simple message ne suffisent. Autonome : TNB_VERIFY_TRACKING=1 node server/tests/achat-mobile-money.test.mjs
import { bootApp, check, fakeFlexPay, finish, newClient, sleep, verifiedOrganizer } from './qa-outils.mjs';
import { setDataKey } from '../auth.mjs';
import { callbackTokenOf } from '../payments.mjs';

setDataKey('cle-de-test-achat-momo-2026-assez-longue-pour-aes');
const fp = fakeFlexPay();
const ctx = await bootApp({ payment: fp });
const { admin, store, B } = ctx;
const future = new Date(Date.now() + 10 * 86400_000).toISOString();
const ev = (await admin('POST', '/api/events', { standardGates: ['P1'], title: 'Concert Momo', venue: 'Stade', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: 20 })).json.result;
const buy = async (c, q = 1) => (await c('POST', '/api/orders', { eventId: ev.id, tierName: 'Standard', quantity: q, method: 'mobile' })).json.order;
const state = id => store.read().orders.find(o => o.id === id);
const passesOf = id => store.read().passes.filter(p => p.orderId === id);
const ping = (ref, t) => fetch(`${B}/api/payments/flexpay/callback?t=${t}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reference: ref, status: '0', code: '0' }) });

const c1 = await newClient(B);
let o = await buy(c1, 2);
check(o.status === 'pending' && o.passes?.length === 0 && passesOf(o.id).length === 0, 'commande créée : en attente, aucun billet');
check(!!o.providerOrderNumber, 'numéro de transaction FlexPay enregistré dès la demande de paiement', o.providerOrderNumber);

// 1. Un rappel qui affirme « payé » ne suffit pas : FlexPay dit encore « en attente ».
await ping(o.reference, callbackTokenOf(o.reference)); await sleep(200);
check(state(o.id).status === 'pending' && passesOf(o.id).length === 0, 'rappel « payé » alors que FlexPay répond « en attente » : aucun billet');

// 2. FlexPay confirme : billets émis, liés à la commande, avec la trace de la confirmation.
fp.outcome.set(o.reference, 'paid');
await sleep(1100); // le serveur espace de 1 s deux vérifications de la même commande
await ping(o.reference, callbackTokenOf(o.reference)); await sleep(300);
let s = state(o.id);
check(s.status === 'paid' && passesOf(o.id).length === 2, 'FlexPay confirme : commande payée, 2 billets émis');
check(passesOf(o.id).every(p => p.orderId === o.id && p.transactionReference === o.reference), 'chaque billet est lié à la commande et à sa référence');
check(/FlexPay/.test(s.paymentNote || '') && !!s.paidAt && s.providerOrderNumber === o.providerOrderNumber, 'la commande garde la trace : confirmé par FlexPay, date, numéro de transaction');

// 3. Le client voit sa preuve de paiement ; un autre client ne voit pas la commande.
const view = (await c1('GET', `/api/orders/${o.id}`)).json.order;
check(view.status === 'paid' && view.provider === 'flexpay' && view.providerOrderNumber === o.providerOrderNumber && view.passes.length === 2, 'le client reçoit billets + numéro de transaction');
const other = await newClient(B);
check((await other('GET', `/api/orders/${o.id}`)).status === 404, 'un autre client ne peut pas lire cette commande');

// 4. Rappel répété : pas de second jeu de billets.
await sleep(1100);
await ping(o.reference, callbackTokenOf(o.reference)); await sleep(300);
check(passesOf(o.id).length === 2, 'rappel répété : aucun billet en double');

// 5. Paiement refusé : aucun billet, places rendues.
const c2 = await newClient(B);
const o2 = await buy(c2);
fp.outcome.set(o2.reference, 'failed');
await c2('GET', `/api/orders/${o2.id}`); await sleep(200);
await c2('GET', `/api/orders/${o2.id}`); await sleep(200);
check(state(o2.id).status === 'failed' && passesOf(o2.id).length === 0, 'paiement refusé par l\'opérateur : commande échouée, aucun billet');

// 6. Montant différent reçu : jamais de billet, à rembourser.
const c3 = await newClient(B);
const o3 = await buy(c3);
fp.outcome.set(o3.reference, 'mismatch');
await c3('GET', `/api/orders/${o3.id}`); await sleep(200);
check(state(o3.id).status === 'refund_required' && passesOf(o3.id).length === 0, 'montant ou devise différents : aucun billet, commande à rembourser');

// 7. Le client ne peut pas se déclarer payé lui-même (la simulation est fermée avec un vrai prestataire).
const c4 = await newClient(B);
const o4 = await buy(c4);
const sim = await c4('POST', `/api/orders/${o4.id}/simulate`, { outcome: 'paid' });
check(sim.status === 403 && passesOf(o4.id).length === 0 && state(o4.id).status === 'pending', 'le client ne peut pas marquer sa commande « payée » lui-même');
ctx.srv.close();
finish('Achat de billet lié à la confirmation Mobile Money (2.13.0)');
