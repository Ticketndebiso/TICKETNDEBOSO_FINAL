// 3.10.92 : dossier d'événement (ventes, portiques, commissions, reversements, remboursements, clôture), calculé côté serveur.
// Autonome : node server/tests/dossier-evenement.test.mjs
import { bootApp, check, client, fakeFlexPay, finish, newClient, sleep, verifiedOrganizer } from './qa-outils.mjs';
import { approveAll, closeForPayout } from './equipe.mjs';

const pay = fakeFlexPay();
const ctx = await bootApp({ payment: pay });
const { admin, team, store, B } = ctx;
const db = () => store.read();
const A = await verifiedOrganizer(ctx);
const A2 = await verifiedOrganizer(ctx);
const future = new Date(Date.now() + 10 * 86400_000).toISOString();
const ev = (await admin('POST', '/api/events', { title: 'Festival Dossier', venue: 'Stade', city: 'Kinshasa', eventDate: future, standardPriceUSD: 10, standardCap: 100, vipPriceUSD: 25, vipCap: 20, gateCount: 2, ownerId: A.id, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString() })).json.result;

// Ventes : guichet de l'administration (3 × 10 $), guichet de l'organisateur (2 × 10 $), en ligne (2 × VIP 25 $)
const adminSale = (await admin('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'Famille Kabila', holderPhone: '0812223344', quantity: 3 })).json.result.passes;
await A.c('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'Guichet orga', quantity: 2 });
const buyer = await newClient(B);
const o1 = (await buyer('POST', '/api/orders', { eventId: ev.id, tierName: 'VIP', quantity: 2, method: 'mobile' })).json.order;
pay.outcome.set(o1.reference, 'paid'); await sleep(1100); await buyer('GET', `/api/orders/${o1.id}`); await sleep(50);

// Portique : une entrée acceptée, puis le même billet refusé (doublon)
const ag = client(B); const tp = (await admin('POST', '/api/users', { name: 'Agent Dossier', login: 'agent.dossier', role: 'agent' })).json.temporaryPassword;
await ag('POST', '/api/auth/login', { login: 'agent.dossier', password: tp }); await ag('POST', '/api/auth/password', { currentPassword: tp, newPassword: 'Gombe-Porte-Dossier-2026x' });
await ag('POST', '/api/scan', { code: adminSale[0].qrPayload, gate: 'Porte 1' });
await ag('POST', '/api/scan', { code: adminSale[0].qrPayload, gate: 'Porte 1' });

// Accès
const get = (c, id = ev.id) => c('GET', `/api/events/${id}/dossier`);
let r = await get(admin);
const d = r.json.result;
check(r.status === 200 && d?.event?.code === ev.code, 'administrateur : dossier ouvert');
for (const role of ['ceo', 'commercial', 'finance']) { r = await get(team[role]); check(r.status === 200 && r.json.result.event.id === ev.id, `${role} : dossier ouvert`); }
r = await get(A.c); check(r.status === 200, 'organisateur : dossier de son événement ouvert');
r = await get(A2.c); check(r.status === 403, 'autre organisateur : refusé');
r = await get(ag); check(r.status === 403, 'agent de portique : refusé');
r = await get(buyer); check(r.status === 403, 'client : refusé');
r = await get(client(B)); check(r.status === 401, 'sans connexion : refusé');
r = await get(admin, 'evt-inexistant'); check(r.status === 404, 'événement inconnu : 404');

// Ventes
check(d.sales.channels.guichetAdmin.tickets === 3 && d.sales.channels.guichetAdmin.grossUSD === 30, 'ventes : 3 billets / 30 $ au guichet de l\'administration', d.sales.channels);
check(d.sales.channels.organizer.tickets === 2 && d.sales.channels.organizer.grossUSD === 20, 'ventes : 2 billets / 20 $ au guichet de l\'organisateur');
check(d.sales.channels.online.tickets === 2 && d.sales.channels.online.grossUSD === 50, 'ventes : 2 billets VIP / 50 $ en ligne');
check(d.sales.total.tickets === 7 && d.sales.total.grossUSD === 100 && d.sales.sold === 7 && d.sales.capacity === 120, 'ventes : total 7 billets / 100 $, capacité 120');
check(d.sales.tiers.find(t => t.name === 'VIP')?.issued === 2 && d.sales.tiers.find(t => t.name === 'Standard')?.issued === 5, 'ventes par catégorie');
check(d.sales.orders.paid === 1 && d.sales.orders.paidUSD === 50, 'commande en ligne payée comptée');

// Portiques
check(d.entries.checkedIn === 1 && d.entries.scans.granted === 1 && d.entries.scans.duplicates === 1, 'portiques : 1 entrée, 1 doublon refusé', d.entries);
check(d.entries.scans.byGate.find(g => g.gate === 'Porte 1')?.granted === 1 && d.entries.eligible === 7, 'portiques : entrée par porte, billets attendus 7');

// Commissions
const fee = d.commission;
check(fee.collectedByPlatformUSD === Math.round((d.sales.channels.online.commissionUSD + d.sales.channels.guichetAdmin.commissionUSD) * 100) / 100 && fee.collectedByPlatformUSD > 0, 'commissions de l\'événement : en ligne + guichet administration', fee);
check(fee.organizerUSD >= 0 && fee.organizerNetUSD > 0, 'commissions : part des ventes de l\'organisateur à part');

// Avant la clôture : reversement impossible, le dossier l'explique
let dd = (await get(admin)).json.result;
check(dd.balances.payoutOpen === false && /clôture/.test(dd.balances.closureProblem) && dd.event.isPast === false, 'avant la clôture : reversement fermé, motif affiché');
// Clôture, puis demande de reversement
await closeForPayout(admin, A.c, ev.id);
dd = (await get(admin)).json.result;
check(dd.event.closed && dd.event.isPast && dd.balances.payoutOpen === true, 'clôture : événement clos, reversement ouvert');
check(dd.timeline.some(t => /déclaré clos/.test(t.label)) && dd.timeline.some(t => /Fin signalée/.test(t.label)), 'chronologie : fin signalée et clôture');
r = await A.c('POST', '/api/payouts', { eventId: ev.id, amountUSD: 5 });
check(r.status === 200, 'demande de reversement de l\'organisateur acceptée', r.json);
const payId = r.json.result?.id;
dd = (await get(admin)).json.result;
check(dd.payouts.length === 1 && dd.payouts[0].status === 'pending' && /Chef d'entreprise/.test(dd.payouts[0].nextStep) && dd.balances.inProgressUSD === 5, 'dossier : demande de reversement en attente du Chef d\'entreprise', dd.payouts);
check(dd.alerts.some(a => /demande\(s\) de reversement/.test(a.text)), 'alerte : reversement en cours');
r = await approveAll(team, payId, 'MPESA-DOSSIER-1');
check(r.status === 200, 'circuit complet : reversement payé', r.json);
dd = (await get(admin)).json.result;
check(dd.payouts[0].status === 'completed' && dd.payouts[0].approvals.length === 4 && dd.balances.paidOutUSD === 5 && dd.balances.inProgressUSD === 0, 'dossier : reversement payé, 4 validations tracées, solde mis à jour', dd.balances);
check(dd.payouts[0].approvals.every(a => a.by && !('sig' in a) && !('signature' in a)), 'validations : sans signature technique');
check(dd.cash.collectedUSD === 30 && dd.cash.notDepositedUSD === 30 && dd.alerts.some(a => /espèces/i.test(a.text)), 'espèces du guichet : 30 $ non versés signalés');

// Confidentialité : aucune donnée d'acheteur pour l'équipe de validation et l'organisateur
for (const [who, c] of [['ceo', team.ceo], ['commercial', team.commercial]]) {
  const txt = JSON.stringify((await get(c)).json);
  check(!/Kabila/.test(txt) && !/0812223344/.test(txt) && !/qrPayload|qrSignature|passCode/.test(txt), `${who} : dossier sans nom, téléphone ni QR code d'acheteur`);
}
const fin = JSON.stringify((await get(team.finance)).json);
check(!/qrPayload|qrSignature|passCode/.test(fin), 'finance : jamais de QR code');
// 3.10.93 : l'événement est clos, donc passé : son dossier (revenus, scans, journal) est réservé à l'équipe de validation.
const orgDos = await get(A.c);
check(orgDos.status === 403 && /équipe de validation/.test(orgDos.json.error || ''), 'organisateur : dossier d\'un événement clos fermé (historique réservé à l\'équipe de validation)');
check((await get(team.ceo)).json.result.journal.length > 0, 'journal d\'audit : administrateur et Chef d\'entreprise');
check(/•/.test((await get(team.ceo)).json.result.payouts.find(p => p.destinationAccount)?.destinationAccount || '•') , 'compte de destination masqué hors Admin financier');

// Événement annulé : alerte et remboursements
const ev2 = (await admin('POST', '/api/events', { title: 'Annulé Dossier', venue: 'Salle', city: 'Kinshasa', eventDate: future, standardPriceUSD: 10, standardCap: 50, gateCount: 1, ownerId: A.id, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString() })).json.result;
await admin('POST', '/api/passes/sell', { eventId: ev2.id, tierName: 'Standard', holderName: 'Client Guichet', quantity: 2 });
await admin('POST', `/api/events/${ev2.id}/cancel`, { reason: 'Artiste malade', confirmCode: ev2.code });
const c2 = (await get(team.ceo, ev2.id)).json.result;
check(c2.event.cancelled && c2.refunds.toDo === 1 && c2.refunds.toDoUSD === 20 && c2.alerts.some(a => a.level === 'danger'), 'événement annulé : remboursement à faire signalé', c2.refunds);
check(!/Client Guichet/.test(JSON.stringify(c2)), 'annulé : le nom de l\'acheteur est réduit aux initiales pour le Chef d\'entreprise');
const f2 = (await get(team.finance, ev2.id)).json.result;
check(f2.refunds.items[0]?.userName === 'Client Guichet', 'annulé : l\'Admin financier voit le nom pour rembourser');

// Compte organisateur suspendu ou pas encore validé : dossier refusé, rétabli à la validation
for (const status of ['suspended', 'pending']) {
  if (status === 'pending') await admin('PATCH', `/api/organizers/${A.id}`, { status });
  else await store.write(d => { d.users.find(x => x.id === A.id).organizerStatus = status; }); // la suspension réelle ferme aussi les sessions
  r = await get(A.c);
  check(r.status === 403 && /pas encore validé|suspendu/.test(r.json.error || ''), `organisateur « ${status} » : dossier refusé`, r.json);
  r = await get(team.ceo); check(r.status === 200, `organisateur « ${status} » : l'équipe garde l'accès au dossier`);
}
await store.write(d => { d.users.find(x => x.id === A.id).organizerStatus = 'approved'; });
r = await get(A.c); check(r.status === 403 && /équipe de validation/.test(r.json.error || ''), 'organisateur revalidé : plus de suspension, mais l\'événement est clos (passé) : dossier réservé à l\'équipe de validation', r.json);

finish();
