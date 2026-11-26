// QA : pertes financières liées aux billets — survente, paiements en double / tardifs / désordonnés,
// invariants de la trésorerie, reversements simultanés, dépôts, billets de test, changements de rôle.
// Autonome : TNB_VERIFY_TRACKING=1 node server/tests/qa-argent.test.mjs
import { check, finish, bootApp, verifiedOrganizer, newClient, fakeFlexPay, sleep, client } from './qa-outils.mjs';
import { treasuryOf, duesOf, payoutBalance } from '../kolapass.mjs';
import { closeForPayout, approveAll } from './equipe.mjs';

const pay = fakeFlexPay();
const ctx = await bootApp({ payment: pay });
const { admin, team, store, B } = ctx;
const db = () => store.read();
const future = new Date(Date.now() + 20 * 86400_000).toISOString();
const A = await verifiedOrganizer(ctx);

// ---------------------------------------------------------------------------
// 1. Survente : commandes en ligne, guichet et plages en même temps sur les dernières places
// ---------------------------------------------------------------------------
let r = await A.c('POST', '/api/events', { standardGates: ['Porte 0', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4', 'Porte 5', 'Porte 6', 'Porte 7', 'Porte 8', 'Porte 9', 'Porte 10', 'Porte 11', 'Porte 12', 'Porte 13', 'Porte 14', 'Porte A', 'Porte B', 'Porte H'], title: 'Concert QA', venue: 'Stade', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), standardPriceUSD: 20, standardCap: 12, vipPriceUSD: 50, vipCap: 3 });
const ev = r.json.result;
const buyers = [];
for (let i = 0; i < 25; i++) buyers.push(await newClient(B));
const jobs = [
  ...buyers.map(c => c('POST', '/api/orders', { eventId: ev.id, tierName: 'Standard', quantity: 1 + (buyers.indexOf(c) % 2), method: 'mobile' })),
  ...Array.from({ length: 8 }, (_, i) => A.c('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: `Guichet ${i}` })),
  ...Array.from({ length: 4 }, (_, i) => admin('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: `Guichet admin ${i}`, quantity: 2 })),
  ...Array.from({ length: 3 }, (_, i) => A.c('POST', '/api/batches', { eventId: ev.id, tierName: 'Standard', startNumber: i * 3 + 1, endNumber: i * 3 + 3 })),
];
const out = await Promise.all(jobs);
const tierOf = (e, n) => db().events.find(x => x.id === e.id).tiers.find(t => t.name === n);
const passesOf = (e, n) => db().passes.filter(p => p.eventId === e.id && p.tierName === n);
const pendingSeats = (e, n) => db().orders.filter(o => o.eventId === e.id && o.tierName === n && o.status === 'pending' && Date.parse(o.expiresAt) > Date.now()).reduce((s, o) => s + o.quantity, 0);
check(passesOf(ev, 'Standard').length + pendingSeats(ev, 'Standard') <= 12, `survente : billets émis (${passesOf(ev, 'Standard').length}) + places réservées (${pendingSeats(ev, 'Standard')}) ≤ capacité 12`, out.map(x => x.status));
check(tierOf(ev, 'Standard').sold === passesOf(ev, 'Standard').length, `compteur tier.sold (${tierOf(ev, 'Standard').sold}) = billets réellement émis (${passesOf(ev, 'Standard').length})`);
check(out.filter(x => x.status >= 500).length === 0, 'aucune erreur 5xx pendant la rafale');

// Paiement de toutes les commandes acceptées : rappels FlexPay en double / en rafale, consultation simultanée.
const accepted = out.slice(0, buyers.length).map((x, i) => ({ x, c: buyers[i] })).filter(({ x }) => x.status === 201);
for (const { x } of accepted) pay.outcome.set(x.json.order.reference, 'paid');
await Promise.all(accepted.flatMap(({ x, c }) => [
  fetch(`${B}/api/payments/flexpay/callback`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reference: x.json.order.reference, orderNumber: x.json.order.providerOrderNumber }) }),
  fetch(`${B}/api/payments/flexpay/callback`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reference: x.json.order.reference }) }),
  c('GET', `/api/orders/${x.json.order.id}`),
  c('GET', `/api/orders/${x.json.order.id}`),
]));
for (let i = 0; i < 40 && db().orders.some(o => o.eventId === ev.id && o.status === 'pending'); i++) {
  await sleep(1100);
  await Promise.all(accepted.map(({ x, c }) => c('GET', `/api/orders/${x.json.order.id}`)));
}
const ordersEv = db().orders.filter(o => o.eventId === ev.id);
check(ordersEv.every(o => o.status === 'paid'), `toutes les commandes payées confirmées (${ordersEv.filter(o => o.status === 'paid').length}/${ordersEv.length})`, ordersEv.map(o => o.status));
const byOrder = new Map();
for (const p of db().passes) if (p.orderId) byOrder.set(p.orderId, (byOrder.get(p.orderId) || 0) + 1);
check(ordersEv.every(o => (byOrder.get(o.id) || 0) === (o.status === 'paid' ? o.quantity : 0)), 'rappels en double + consultations simultanées : exactement quantity billets par commande payée (aucune double émission)');
check(tierOf(ev, 'Standard').sold === passesOf(ev, 'Standard').length && passesOf(ev, 'Standard').length <= 12, `après paiement : ${passesOf(ev, 'Standard').length} billets ≤ 12, compteur cohérent`);

// 1b. Rafale entrelacée (guichet, plages et commandes mélangés) puis expiration des réservations
{
  const e = (await A.c('POST', '/api/events', { standardGates: ['Porte 0', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4', 'Porte 5', 'Porte 6', 'Porte 7', 'Porte 8', 'Porte 9', 'Porte 10', 'Porte 11', 'Porte 12', 'Porte 13', 'Porte 14', 'Porte A', 'Porte B', 'Porte H'], title: 'Entrelacé', venue: 'Salle', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), standardPriceUSD: 5, standardCap: 10 })).json.result;
  const cs = []; for (let i = 0; i < 6; i++) cs.push(await newClient(B));
  const mixed = [];
  for (let i = 0; i < 6; i++) {
    mixed.push(A.c('POST', '/api/passes/sell', { eventId: e.id, tierName: 'Standard', holderName: `G${i}`, quantity: 2 }));
    mixed.push(cs[i]('POST', '/api/orders', { eventId: e.id, tierName: 'Standard', quantity: 1, method: 'mobile' }));
    if (i % 3 === 0) mixed.push(A.c('POST', '/api/batches', { eventId: e.id, tierName: 'Standard', startNumber: i + 1, endNumber: i + 3 }));
  }
  const res = await Promise.all(mixed);
  const issued = passesOf(e, 'Standard').length, held = pendingSeats(e, 'Standard');
  check(issued + held <= 10 && tierOf(e, 'Standard').sold === issued, `rafale entrelacée : ${issued} émis + ${held} réservés ≤ 10, compteur = ${tierOf(e, 'Standard').sold}`, res.map(x => x.status));
  await store.write(d => { for (const o of d.orders) if (o.eventId === e.id && o.status === 'pending') o.expiresAt = new Date(Date.now() - 1).toISOString(); });
  const left = 10 - issued;
  r = left > 0 ? await A.c('POST', '/api/passes/sell', { eventId: e.id, tierName: 'Standard', holderName: 'Libéré', quantity: left }) : { status: 200 };
  check(r.status === 200 && passesOf(e, 'Standard').length === 10, `réservations expirées : les ${left} place(s) retenue(s) sont revendables au guichet (capacité pleine, pas plus)`, r.json);
  r = await A.c('POST', '/api/passes/sell', { eventId: e.id, tierName: 'Standard', holderName: 'De trop' });
  check(r.status === 409, 'complet : vente supplémentaire refusée');
}

// ---------------------------------------------------------------------------
// 2. Paiement tardif (après expiration) quand la catégorie a été vendue entre-temps → à rembourser
// ---------------------------------------------------------------------------
const late = await newClient(B);
r = await late('POST', '/api/orders', { eventId: ev.id, tierName: 'VIP', quantity: 2, method: 'mobile' });
const lateOrder = r.json.order;
check(r.status === 201, 'commande VIP x2 en attente');
await store.write(d => { d.orders.find(o => o.id === lateOrder.id).expiresAt = new Date(Date.now() - 1000).toISOString(); }); // le délai passe
r = await admin('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'VIP', holderName: 'Guichet VIP', quantity: 3 });
check(r.status === 200, 'les places libérées par l\'expiration sont revendues au guichet (3 VIP)');
pay.outcome.set(lateOrder.reference, 'paid');
await fetch(`${B}/api/payments/flexpay/callback`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reference: lateOrder.reference }) });
await sleep(300);
let lo = db().orders.find(o => o.id === lateOrder.id);
check(lo.status === 'refund_required' && !db().passes.some(p => p.orderId === lo.id) && tierOf(ev, 'VIP').sold === 3, 'paiement reçu après expiration, VIP complet : « à rembourser », aucun billet, pas de survente', lo.status);
// Rappel répété et vérification manuelle : rien ne change (pas d'émission sur refund_required).
await sleep(1100);
await fetch(`${B}/api/payments/flexpay/callback`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reference: lateOrder.reference }) });
r = await admin('POST', `/api/orders/${lateOrder.id}/check`);
await sleep(200);
lo = db().orders.find(o => o.id === lateOrder.id);
check(lo.status === 'refund_required' && tierOf(ev, 'VIP').sold === 3, 'rappel répété / vérification manuelle : la commande reste « à rembourser »');
// L'argent reçu pour cette commande doit apparaître quelque part en trésorerie (dû au client).
const tr0 = treasuryOf(db());
const refundTracked = JSON.stringify(tr0).includes('refund') || JSON.stringify(duesOf(db()).totals).includes('refund');
check(refundTracked, `trésorerie : l'argent encaissé pour une commande « à rembourser » (${lo.totalUSD} $) est suivi (dû au client)`, { collected: tr0.collectedUSD, keys: Object.keys(tr0) });
// Une action pour marquer le remboursement effectué existe-t-elle ? (sinon la commande bloque l'archivage pour toujours)
check(Math.abs(tr0.refundDueUSD - lo.totalUSD) < 0.01 && tr0.refundDue === 1, 'trésorerie : montant dû aux clients (refundDueUSD) = la commande à rembourser', tr0);
const rNoRef = await team.finance('POST', `/api/orders/${lateOrder.id}/refunded`, {});
const rAdmin = await admin('POST', `/api/orders/${lateOrder.id}/refunded`, { reference: 'X' });
const rOk = await team.finance('POST', `/api/orders/${lateOrder.id}/refunded`, { reference: 'MPESA-REMB-0001' });
check(rNoRef.status === 400 && rAdmin.status === 403 && rOk.status === 200 && db().orders.find(o => o.id === lateOrder.id).status === 'refunded', 'remboursement effectué : par l\'Admin financier seul, avec référence obligatoire', [rNoRef.status, rAdmin.status, rOk.status]);
const tr1 = treasuryOf(db());
check(tr1.refundDue === 0 && Math.abs(tr1.refundedUSD - lo.totalUSD) < 0.01, 'après remboursement : plus rien de dû au client, montant remboursé suivi');
const rTwice = await team.finance('POST', `/api/orders/${lateOrder.id}/refunded`, { reference: 'MPESA-REMB-0002' });
check(rTwice.status === 409, 'remboursement enregistré une seule fois');

// Paiement « échoué » d'abord puis réellement payé (ordre des rappels inversé chez l'opérateur).
const flip = await newClient(B);
r = await flip('POST', '/api/orders', { eventId: ev.id, tierName: 'Standard', quantity: 1, method: 'mobile' });
// Standard est peut-être complet ; on prend un événement neuf si besoin.
let ev2;
{
  const e = await A.c('POST', '/api/events', { standardGates: ['Porte 0', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4', 'Porte 5', 'Porte 6', 'Porte 7', 'Porte 8', 'Porte 9', 'Porte 10', 'Porte 11', 'Porte 12', 'Porte 13', 'Porte 14', 'Porte A', 'Porte B', 'Porte H'], title: 'Concert QA 2', venue: 'Salle', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), standardPriceUSD: 15, standardCap: 50 });
  ev2 = e.json.result;
}
r = await flip('POST', '/api/orders', { eventId: ev2.id, tierName: 'Standard', quantity: 1, method: 'mobile' });
const fo = r.json.order;
pay.outcome.set(fo.reference, 'failed');
await fetch(`${B}/api/payments/flexpay/callback`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reference: fo.reference }) });
await sleep(200);
check(db().orders.find(o => o.id === fo.id).status === 'failed', 'rappel « échoué » : commande échouée');
pay.outcome.set(fo.reference, 'paid'); // l'opérateur corrige : le client a finalement été débité
await sleep(1100);
await fetch(`${B}/api/payments/flexpay/callback`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reference: fo.reference }) });
r = await admin('POST', `/api/orders/${fo.id}/check`);
await sleep(200);
const fo2 = db().orders.find(o => o.id === fo.id);
check(fo2.status === 'paid' || fo2.status === 'refund_required', `paiement confirmé par l'opérateur APRÈS un premier « échoué » : client débité → billet ou « à rembourser » (obtenu : ${fo2.status})`);

// ---------------------------------------------------------------------------
// 3. Simulation : double confirmation simultanée, confirmation après expiration
// ---------------------------------------------------------------------------
{
  const { createPaymentProvider } = await import('../payments.mjs');
  const sim = await bootApp({ payment: createPaymentProvider({}) });
  const O = await verifiedOrganizer(sim);
  const e = (await O.c('POST', '/api/events', { standardGates: ['Porte 0', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4', 'Porte 5', 'Porte 6', 'Porte 7', 'Porte 8', 'Porte 9', 'Porte 10', 'Porte 11', 'Porte 12', 'Porte 13', 'Porte 14', 'Porte A', 'Porte B', 'Porte H'], title: 'Sim', venue: 'Salle', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: 3 })).json.result;
  const c1 = await newClient(sim.B);
  const o1 = (await c1('POST', '/api/orders', { eventId: e.id, tierName: 'Standard', quantity: 3, method: 'mobile' })).json.order;
  const sims = await Promise.all(Array.from({ length: 6 }, () => c1('POST', `/api/orders/${o1.id}/simulate`, { outcome: 'paid' })));
  const sdb = sim.store.read();
  check(sdb.passes.filter(p => p.orderId === o1.id).length === 3 && sims.filter(s => s.status === 200).length === 1, `simulation confirmée 6 fois en même temps : 3 billets, 1 seule confirmation acceptée (${sims.map(s => s.status)})`);
  const c2 = await newClient(sim.B);
  const e2 = (await O.c('POST', '/api/events', { standardGates: ['Porte 0', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4', 'Porte 5', 'Porte 6', 'Porte 7', 'Porte 8', 'Porte 9', 'Porte 10', 'Porte 11', 'Porte 12', 'Porte 13', 'Porte 14', 'Porte A', 'Porte B', 'Porte H'], title: 'Sim2', venue: 'Salle', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: 3 })).json.result;
  const o2 = (await c2('POST', '/api/orders', { eventId: e2.id, tierName: 'Standard', quantity: 1, method: 'mobile' })).json.order;
  await sim.store.write(d => { d.orders.find(o => o.id === o2.id).expiresAt = new Date(Date.now() - 1).toISOString(); });
  r = await c2('POST', `/api/orders/${o2.id}/simulate`, { outcome: 'paid' });
  check(r.status === 409 && !sim.store.read().passes.some(p => p.orderId === o2.id), 'simulation après expiration refusée, aucun billet');
  const t = treasuryOf(sim.store.read());
  check(t.collectedUSD === 0 && t.test.collectedUSD === 30, `billets payés en MODE TEST jamais comptés comme encaissés (encaissé ${t.collectedUSD} $, test ${t.test.collectedUSD} $)`);
  check(payoutBalance(sim.store.read(), e.id) === 0, 'billets de test : aucun droit à reversement');
  sim.srv.close();
}

// ---------------------------------------------------------------------------
// 4. Invariants de trésorerie (événement 2 : ventes en ligne réelles + guichet admin + ventes de l'organisateur)
// ---------------------------------------------------------------------------
const cl = [];
for (let i = 0; i < 6; i++) cl.push(await newClient(B));
const ords = await Promise.all(cl.map((c, i) => c('POST', '/api/orders', { eventId: ev2.id, tierName: 'Standard', quantity: 1 + (i % 3), method: 'mobile' })));
for (const o of ords) pay.outcome.set(o.json.order.reference, 'paid');
await sleep(1100);
await Promise.all(ords.map((o, i) => cl[i]('GET', `/api/orders/${o.json.order.id}`)));
await sleep(300);
await admin('POST', '/api/passes/sell', { eventId: ev2.id, tierName: 'Standard', holderName: 'Admin cash', quantity: 4 });
await A.c('POST', '/api/passes/sell', { eventId: ev2.id, tierName: 'Standard', holderName: 'Orga cash', quantity: 3 });
await A.c('POST', '/api/batches', { eventId: ev2.id, tierName: 'Standard', startNumber: 1, endNumber: 5 });
const paidOrders = db().orders.filter(o => o.status === 'paid' && !o.testMode);
const sumOrders = Math.round(paidOrders.reduce((n, o) => n + o.totalUSD, 0) * 100) / 100;
const t1 = treasuryOf(db());
check(Math.abs(t1.online.collectedUSD - sumOrders) < 0.005, `somme des commandes payées (${sumOrders} $) = encaissé en ligne (${t1.online.collectedUSD} $)`);
check(Math.abs(t1.commissionUSD + t1.organizersShareUSD - t1.collectedUSD) < 0.005, `commission (${t1.commissionUSD}) + part organisateurs (${t1.organizersShareUSD}) = encaissé (${t1.collectedUSD})`);
const commOrders = Math.round(paidOrders.reduce((n, o) => n + (o.commissionUSD || 0), 0) * 100) / 100;
check(Math.abs(commOrders - t1.online.commissionUSD) < 0.005, `commission enregistrée sur les commandes (${commOrders}) = commission en ligne de la trésorerie (${t1.online.commissionUSD})`);
check(duesOf(db()).events.every(d => d.remainingUSD >= -0.005), 'reste dû jamais négatif');

// Taux de commission fractionnaire : arrondi par billet vs par commande
{
  const e = (await admin('POST', '/api/events', { standardGates: ['Porte 0', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4', 'Porte 5', 'Porte 6', 'Porte 7', 'Porte 8', 'Porte 9', 'Porte 10', 'Porte 11', 'Porte 12', 'Porte 13', 'Porte 14', 'Porte A', 'Porte B', 'Porte H'], title: 'Arrondis', venue: 'Salle', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), standardPriceUSD: 3.33, standardCap: 100, ownerId: A.id, commissionRatePercent: 7.5 })).json.result;
  const c = await newClient(B);
  const o = (await c('POST', '/api/orders', { eventId: e.id, tierName: 'Standard', quantity: 7, method: 'mobile' })).json.order;
  pay.outcome.set(o.reference, 'paid');
  await sleep(1100); await c('GET', `/api/orders/${o.id}`); await sleep(100);
  const od = db().orders.find(x => x.id === o.id);
  const ps = db().passes.filter(p => p.orderId === o.id);
  const sumPrice = Math.round(ps.reduce((n, p) => n + p.pricePaidUSD, 0) * 100) / 100;
  const sumSplit = Math.round(ps.reduce((n, p) => n + p.platformFeeUSD + p.netOrganizerUSD, 0) * 100) / 100;
  check(od.status === 'paid' && sumPrice === od.totalUSD && sumSplit === od.totalUSD && Math.abs(od.commissionUSD + od.organizerNetUSD - od.totalUSD) < 0.005, `arrondis (7 × 3,33 $ à 7,5 %) : billets ${sumPrice} = commission+net ${sumSplit} = commande ${od.totalUSD}`);
}

// ---------------------------------------------------------------------------
// 5. Reversements : demandes simultanées, rejet puis nouvelle demande, modification, dépôts simultanés
// ---------------------------------------------------------------------------
await closeForPayout(admin, A.c, ev2.id);
const bal0 = payoutBalance(db(), ev2.id);
const reqs = await Promise.all(Array.from({ length: 8 }, () => A.c('POST', '/api/payouts', { eventId: ev2.id, amountUSD: Math.ceil(bal0 / 3) })));
const openSum = () => db().payouts.filter(p => p.eventId === ev2.id && p.status !== 'rejected').reduce((n, p) => n + p.amountUSD, 0);
check(openSum() <= bal0 + 0.005, `8 demandes simultanées de ${Math.ceil(bal0 / 3)} $ : ${openSum()} $ demandés ≤ solde ${bal0} $`, reqs.map(x => x.status));
const mine = db().payouts.filter(p => p.eventId === ev2.id && p.status === 'pending');
// Modification simultanée de deux demandes vers le haut par l'Admin financier.
const am = await Promise.all(mine.slice(0, 2).map(p => team.finance('POST', `/api/payouts/${p.id}/amend`, { amountUSD: String(Math.floor(bal0)), reason: 'courriel organisateur QA' })));
check(openSum() <= bal0 + 0.005, `modifications simultanées vers le haut : ${openSum()} $ ≤ ${bal0} $`, am.map(x => x.status));
// Rejet, puis nouvelle demande du montant libéré.
const victim = db().payouts.find(p => p.eventId === ev2.id && p.status === 'pending');
r = await team.ceo('PATCH', `/api/payouts/${victim.id}`, { status: 'rejected', reason: 'test QA' });
const freed = payoutBalance(db(), ev2.id);
r = await A.c('POST', '/api/payouts', { eventId: ev2.id, amountUSD: freed });
check(r.status === 200 && openSum() <= bal0 + 0.005, `rejet puis nouvelle demande (${freed} $) : total ${openSum()} $ ≤ ${bal0} $`);
// Dépôts des espèces du guichet admin : demandes simultanées au-delà du dû.
const cashDue = duesOf(db(), new Set([ev2.id])).events[0].cashNotDepositedUSD;
const deps = await Promise.all(Array.from({ length: 5 }, (_, i) => team.finance('POST', '/api/deposits', { eventId: ev2.id, amountUSD: String(cashDue), reference: `BORD-QA-${i}` })));
const deposited = (db().transfers || []).filter(t => t.kind === 'deposit' && t.eventId === ev2.id).reduce((n, t) => n + t.amountUSD, 0);
check(deposited <= cashDue + 0.005, `5 dépôts simultanés de ${cashDue} $ : ${deposited} $ enregistrés ≤ espèces du guichet ${cashDue} $`, deps.map(x => x.status));
// Paiement de toutes les demandes ouvertes.
for (const p of db().payouts.filter(x => x.eventId === ev2.id && x.status === 'pending')) await approveAll(team, p.id, `MPESA-QA-${p.id.slice(-4)}`);
const paidOut = db().payouts.filter(p => p.eventId === ev2.id && p.status === 'completed').reduce((n, p) => n + p.amountUSD, 0);
const due2 = duesOf(db(), new Set([ev2.id])).events[0];
check(paidOut <= due2.netUSD + 0.005 && due2.remainingUSD >= -0.005, `reversé ${paidOut} $ ≤ part nette ${due2.netUSD} $ ; reste dû ${due2.remainingUSD} $`);
const t2 = treasuryOf(db());
check(t2.owedToOrganizersUSD >= -0.005 && t2.expectedCollectionBalanceUSD >= -0.005, `trésorerie : dû aux organisateurs ${t2.owedToOrganizersUSD} $, solde attendu du compte d'encaissement ${t2.expectedCollectionBalanceUSD} $ (≥ 0)`);

// ---------------------------------------------------------------------------
// 6. Comptabilité recalculée à partir des rôles ACTUELS : un administrateur qui a vendu au guichet change de rôle
// ---------------------------------------------------------------------------
{
  const pw = (await admin('POST', '/api/users', { name: 'Guichetier Admin', login: 'guichet.admin', role: 'admin' })).json?.temporaryPassword;
  const g = client(B);
  await g('POST', '/api/auth/login', { login: 'guichet.admin', password: pw });
  await g('POST', '/api/auth/password', { currentPassword: pw, newPassword: 'Guichet-Admin-2026x' });
  const e = (await admin('POST', '/api/events', { standardGates: ['Porte 0', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4', 'Porte 5', 'Porte 6', 'Porte 7', 'Porte 8', 'Porte 9', 'Porte 10', 'Porte 11', 'Porte 12', 'Porte 13', 'Porte 14', 'Porte A', 'Porte B', 'Porte H'], title: 'Guichet', venue: 'Salle', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: 100, ownerId: A.id })).json.result;
  r = await g('POST', '/api/passes/sell', { eventId: e.id, tierName: 'Standard', holderName: 'Cash', quantity: 10 });
  check(r.status === 200, 'second administrateur : 10 billets vendus au guichet (100 $ en espèces)');
  await closeForPayout(admin, A.c, e.id);
  await team.finance('POST', '/api/deposits', { eventId: e.id, amountUSD: '100', reference: 'BORD-GUICHET-1' });
  const avail = payoutBalance(db(), e.id);
  r = await A.c('POST', '/api/payouts', { eventId: e.id, amountUSD: avail });
  await approveAll(team, r.json.result.id, 'MPESA-GUICHET-1');
  const before = duesOf(db(), new Set([e.id])).events[0];
  const gid = db().users.find(u => u.login === 'guichet.admin').id;
  r = await admin('PATCH', `/api/users/${gid}`, { role: 'agent' }); // départ du guichetier : rôle changé
  const after = duesOf(db(), new Set([e.id])).events[0];
  const tAfter = treasuryOf(db());
  check(r.status === 200, 'administrateur passé agent (changement de rôle autorisé)');
  check(after && after.netUSD === before.netUSD && after.remainingUSD >= -0.005, `changement de rôle du vendeur : part nette avant ${before.netUSD} $ / après ${after?.netUSD} $, reste dû après ${after?.remainingUSD} $ (attendu inchangé, ≥ 0)`);
  check(tAfter.owedToOrganizersUSD >= -0.005 && tAfter.cashNotDepositedUSD >= 0 && tAfter.cash.collectedUSD >= tAfter.cashDepositedUSD - 0.005, `trésorerie après le changement de rôle : espèces encaissées ${tAfter.cash.collectedUSD} $ ≥ déposées ${tAfter.cashDepositedUSD} $ ; dû aux organisateurs ${tAfter.owedToOrganizersUSD} $`);
}

await store.flush();
check(true, 'contrôle du suivi (TNB_VERIFY_TRACKING) : base enregistrée identique à la mémoire');
ctx.srv.close();
finish('QA argent');
