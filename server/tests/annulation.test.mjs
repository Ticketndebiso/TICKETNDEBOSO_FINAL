// 2.10.1 : annulation d'un événement et remboursement suivi des billets ; données protégées chez les agents.
// Autonome : node server/tests/annulation.test.mjs
import { bootApp, check, client, fakeFlexPay, finish, newClient, sleep, verifiedOrganizer } from './qa-outils.mjs';
import { recordCommissionTransfer, treasuryOf } from '../kolapass.mjs';

const sms = [], mails = [];
const notifier = { mode: 'off', mailReady: true, problems: [], describe: 'test', sms: async (to, text) => { sms.push({ to, text }); }, mail: async (to, subject, text) => { mails.push({ to, subject, text }); } };
const pay = fakeFlexPay();
const ctx = await bootApp({ payment: pay, notifier });
const { admin, team, store, B } = ctx;
const db = () => store.read();
await admin('PUT', '/api/settings', { financeEmail: 'finance@exemple.cd' });
const A = await verifiedOrganizer(ctx);
const future = new Date(Date.now() + 12 * 86400_000).toISOString();
const mkEv = async (c, title, extra = {}) => (await c('POST', '/api/events', { title, venue: 'Stade', city: 'Kinshasa', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: 100, gateCount: 2, ...extra })).json.result;

const ev = await mkEv(admin, 'Concert annulé', { ownerId: A.id, vipPriceUSD: 25, vipCap: 10 });
const adminSale = (await admin('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'Famille Kabila', holderPhone: '0812223344', quantity: 3 })).json.result.passes;
const orgaSale = (await A.c('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'Guichet orga', quantity: 2 })).json.result.passes;
const buyer = await newClient(B);
const o1 = (await buyer('POST', '/api/orders', { eventId: ev.id, tierName: 'VIP', quantity: 2, method: 'mobile' })).json.order;
pay.outcome.set(o1.reference, 'paid'); await sleep(1100); await buyer('GET', `/api/orders/${o1.id}`); await sleep(50);
check(db().orders.find(o => o.id === o1.id).status === 'paid', 'avant annulation : commande en ligne payée (2 billets VIP)');
const o2 = (await (await newClient(B))('POST', '/api/orders', { eventId: ev.id, tierName: 'Standard', quantity: 1, method: 'mobile' })).json.order;
// 2.10.2 : toutes les commissions sont virées avant l'annulation (cas qui donnait « Commissions à virer » négatif).
await store.write(d => { d.settings.bankAccounts = { collection: { bankName: 'Banque A', accountNumber: '0001112223' }, commission: { bankName: 'Banque B', accountNumber: '0009998887' } }; });
const finUser = db().users.find(x => x.role === 'finance');
const fullCommission = treasuryOf(db()).commissionToTransferUSD;
await store.write(d => recordCommissionTransfer(d, d.users.find(x => x.id === finUser.id), { amountUSD: String(fullCommission), reference: 'VIR-COM-0001' }));
const soldBefore = db().events.find(x => x.id === ev.id).tiers.reduce((n, t) => n + t.sold, 0);
const before = treasuryOf(db());

notifier.mode = 'console'; // SMS disponibles à partir d'ici (vérification des comptes faite plus haut sans SMS)
// Refus
let r = await admin('POST', `/api/events/${ev.id}/cancel`, { confirmCode: ev.code });
check(r.status === 400 && /Motif/.test(r.json.error), 'annulation sans motif : refusée');
r = await admin('POST', `/api/events/${ev.id}/cancel`, { reason: 'Artiste malade', confirmCode: 'EVT-FAUX' });
check(r.status === 400 && /code de l'événement/.test(r.json.error), 'annulation sans le bon code de confirmation : refusée');
r = await A.c('POST', `/api/events/${ev.id}/cancel`, { reason: 'x', confirmCode: ev.code });
check(r.status === 403, 'l\'organisateur ne peut pas annuler lui-même (il le demande à l\'administrateur)');
r = await team.finance('POST', `/api/events/${ev.id}/cancel`, { reason: 'x', confirmCode: ev.code });
check(r.status === 403, 'l\'Admin financier ne peut pas annuler');

// Annulation
r = await admin('POST', `/api/events/${ev.id}/cancel`, { reason: 'Artiste malade', confirmCode: ev.code.toLowerCase() });
check(r.status === 200 && r.json.result.counts.tickets === 7 && r.json.result.counts.ordersToRefund === 1 && r.json.result.counts.ordersAbandoned === 1 && r.json.result.counts.guichetToRefund === 3 && r.json.result.counts.organizerTickets === 2, 'annulation : 7 billets annulés, 1 commande à rembourser, 1 paiement en cours abandonné, 3 billets du guichet admin à rembourser, 2 billets de l\'organisateur', r.json?.result?.counts || r.json);
const e = db().events.find(x => x.id === ev.id);
check(e.cancelled?.reason === 'Artiste malade' && e.status === 'completed' && e.onlineSale === false, 'événement marqué annulé, fermé, vente en ligne fermée');
check(db().passes.filter(p => p.eventId === ev.id).every(p => p.status === 'cancelled'), 'tous les billets de l\'événement sont annulés');
check(db().orders.find(o => o.id === o1.id).status === 'refund_required' && db().orders.find(o => o.id === o2.id).status === 'failed', 'commande payée « à rembourser », commande en cours abandonnée');
r = await admin('POST', `/api/events/${ev.id}/cancel`, { reason: 'encore', confirmCode: ev.code });
check(r.status === 409, 'annulation faite une seule fois');

// 2.10.2 : défauts trouvés par le test global
check(soldBefore === 7 && e.tiers.reduce((n, t) => n + t.sold, 0) === 0 && e.tiers.find(t => t.name === 'Standard').soldBeforeCancel === 5, 'places écoulées : les billets annulés ne comptent plus (7 → 0), ancien chiffre gardé', e.tiers);
r = await admin('POST', '/api/batches', { eventId: ev.id, tierName: 'Standard', startNumber: 1, endNumber: 5, distributorName: 'Revendeur' });
check(r.status === 409 && /annulé/.test(r.json.error), 'plage de billets sur un événement annulé : refusée', r.json);
r = await A.c('POST', '/api/batches', { eventId: ev.id, tierName: 'Standard', startNumber: 1, endNumber: 5 });
check(r.status >= 400, 'plage refusée aussi pour l\'organisateur');
r = await admin('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'X', quantity: 1 });
check(r.status === 409, 'vente sur un événement annulé : refusée');
r = await admin('POST', `/api/passes/${adminSale[0].id}/blacklist`, { reason: "test" });
check(r.status === 409 && db().passes.find(p => p.id === adminSale[0].id).status === 'cancelled', 'billet annulé : ne peut être ni bloqué ni réactivé (il reste annulé)', r.json);
r = await admin('POST', `/api/passes/${adminSale[0].id}/reactivate`, {});
check(r.status === 409 && db().passes.find(p => p.id === adminSale[0].id).status === 'cancelled', 'réactivation d\'un billet annulé : refusée');
const mid = treasuryOf(db());
check(mid.commissionToTransferUSD === 0 && mid.commissionToReturnUSD > 0, `commissions déjà virées sur des billets annulés : ${mid.commissionToReturnUSD} $ à ramener au compte 1 (plus de montant négatif)`, mid);
await store.write(d => recordCommissionTransfer(d, d.users.find(x => x.id === finUser.id), { amountUSD: String(mid.commissionToReturnUSD), reference: 'VIR-RETOUR-0001', direction: 'return' }));
const back = treasuryOf(db());
check(back.commissionToReturnUSD === 0 && back.commissionToTransferUSD === 0 && db().transfers[0].kind === 'commission_return', 'retour des commissions enregistré : compte 2 → compte 1, plus rien à ramener', back);
r = await admin('POST', `/api/events/${ev.id}/close`, {});
check(r.status === 409, 'un événement annulé ne se déclare pas clos');

// Portique
const ag = client(B); const t = (await admin('POST', '/api/users', { name: 'Agent', login: 'agent.ann', role: 'agent' })).json.temporaryPassword;
await ag('POST', '/api/auth/login', { login: 'agent.ann', password: t }); await ag('POST', '/api/auth/password', { currentPassword: t, newPassword: 'Gombe-Porte-Ann-2026x' });
r = await ag('POST', '/api/scan', { code: adminSale[0].qrPayload, gate: 'Porte 1' });
check(r.json.result.outcome === 'not_found' && r.json.result.eventCancelled === true, 'billet d\'un événement annulé : refusé au portique (« événement annulé »)');

// Trésorerie et remboursements
const after = treasuryOf(db());
check(Math.abs(after.refundDueUSD - (o1.totalUSD + 30)) < 0.01 && after.refundDue === 2, `trésorerie : ${after.refundDueUSD} $ dus aux acheteurs (commande en ligne + vente au guichet de l'administration)`, after);
check(Math.abs((before.collectedUSD - after.collectedUSD) - (o1.totalUSD + 30)) < 0.01 && Math.abs(after.expectedCollectionBalanceUSD - before.expectedCollectionBalanceUSD - mid.commissionToReturnUSD) < 0.01, 'l\'argent sort des ventes mais reste attendu sur le compte d\'encaissement jusqu\'au remboursement (+ commissions ramenées du compte 2)', { b: before.expectedCollectionBalanceUSD, a: after.expectedCollectionBalanceUSD });
r = await team.finance('GET', '/api/state');
const rows = r.json.refunds || [];
const gRow = rows.find(x => x.kind === 'guichet'), oRow = rows.find(x => x.kind === 'order' && x.id === o1.id);
check(gRow && gRow.tickets === 3 && gRow.totalUSD === 30 && gRow.userPhone === '0812223344' && gRow.userName === 'Famille Kabila' && /^vente-[0-9a-f]{16}$/.test(gRow.id) && oRow, 'l\'Admin financier voit les deux remboursements (guichet : 3 billets, 30 $, téléphone du porteur)', rows);
r = await team.ceo('GET', '/api/state');
check((r.json.refunds || []).every(x => !x.userPhone && !x.payPhone) && (r.json.refunds || []).some(x => x.userName === 'F. K.'), 'le Chef d\'entreprise voit les remboursements sans téléphone et avec les initiales de l\'acheteur', r.json.refunds);
check(r.json.events.find(x => x.id === ev.id)?.cancelled?.reason === 'Artiste malade', 'l\'équipe voit que l\'événement est annulé');
r = await team.finance('POST', `/api/sales/${encodeURIComponent(gRow.id)}/refunded`, {});
check(r.status === 400, 'remboursement du guichet sans référence : refusé');
r = await admin('POST', `/api/sales/${encodeURIComponent(gRow.id)}/refunded`, { reference: 'X' });
check(r.status === 403, 'remboursement enregistré par l\'Admin financier seulement');
r = await team.finance('POST', `/api/sales/${encodeURIComponent(gRow.id)}/refunded`, { reference: 'RECU-ESPECES-0001' });
check(r.status === 200 && r.json.result.tickets === 3, 'remboursement du guichet enregistré (3 billets)');
r = await team.finance('POST', `/api/sales/${encodeURIComponent(gRow.id)}/refunded`, { reference: 'RECU-ESPECES-0002' });
check(r.status === 409, 'vente au guichet remboursée une seule fois');
r = await team.finance('POST', `/api/orders/${o1.id}/refunded`, { reference: 'MPESA-REMB-0101' });
check(r.status === 200, 'commande en ligne remboursée');
const fin = treasuryOf(db());
check(fin.refundDue === 0 && Math.abs(fin.refundedUSD - (o1.totalUSD + 30)) < 0.01, 'après remboursements : plus rien de dû, montants remboursés suivis');

// Aucun retour en arrière, aucun reversement
r = await admin('PATCH', `/api/events/${ev.id}`, { status: 'upcoming' });
check(r.status === 409, 'un événement annulé ne peut pas être rouvert');
r = await admin('PATCH', `/api/events/${ev.id}`, { onlineSale: true });
check(r.status === 409, 'un événement annulé ne peut pas être remis en vente');
r = await A.c('POST', '/api/payouts', { eventId: ev.id, amountUSD: 5 });
check(r.status >= 400 && /annulé/.test(r.json?.error || ''), 'aucun reversement possible sur un événement annulé', r.json);

// Messages
check(sms.some(m => /0812223344|243812223344/.test(m.to) && /ANNULÉ/.test(m.text) && /30 \$/.test(m.text)), 'SMS au porteur des billets du guichet (montant remboursé)', sms);
check(sms.some(m => /ANNULÉ/.test(m.text) && m.text.includes(`${o1.totalUSD} $`)), 'SMS à l\'acheteur en ligne', sms.map(m => m.text));
check(mails.some(m => m.to === 'finance@exemple.cd' && /Remboursements à faire/.test(m.subject)), 'e-mail au service financier');

// Un reversement déjà payé bloque l'annulation automatique
const ev2 = await mkEv(admin, 'Déjà payé', { ownerId: A.id });
await admin('POST', '/api/passes/sell', { eventId: ev2.id, tierName: 'Standard', holderName: 'Cash', quantity: 5 });
await store.write(d => { d.payouts.unshift({ id: 'pay-test-ann', eventId: ev2.id, eventTitle: 'Déjà payé', organizerName: 'Orga', amountUSD: 20, status: 'completed', requestedAt: new Date().toISOString(), paymentRail: 'M-Pesa', destinationAccount: 'x' }); });
r = await admin('POST', `/api/events/${ev2.id}/cancel`, { reason: 'Pluie', confirmCode: ev2.code });
check(r.status === 409 && /reversement a déjà été payé/.test(r.json.error), 'reversement déjà payé : annulation refusée (fonds à restituer d\'abord)');

// Données chez les agents : initiales seulement hors contrôle hors ligne
const ev3 = await mkEv(admin, 'Liste agents');
await admin('POST', '/api/passes/sell', { eventId: ev3.id, tierName: 'Standard', holderName: 'Jean-Paul Mukendi', quantity: 1 });
r = await ag('GET', '/api/state');
const p3 = r.json.passes.find(p => p.eventId === ev3.id);
check(p3 && p3.holderName === 'J.-P. M.' && p3.offlineKey, 'liste reçue à l\'avance : initiales du porteur seulement (« J.-P. M. »), empreinte présente', p3);
await admin('PATCH', `/api/events/${ev3.id}`, { offlineScan: true });
r = await ag('GET', '/api/state');
check(r.json.passes.find(p => p.eventId === ev3.id).holderName === 'Jean-Paul Mukendi', 'contrôle hors ligne autorisé : nom complet (affiché sans réseau)');
await admin('PATCH', `/api/events/${ev3.id}`, { offlineScan: false });
const sold3 = db().passes.find(p => p.eventId === ev3.id);
r = await ag('POST', '/api/scan', { code: sold3.qrPayload, gate: 'Porte 1' });
check(r.json.result.outcome === 'valid_entry' && r.json.result.pass.holderName === 'Jean-Paul Mukendi', 'scan en ligne : le serveur renvoie le nom complet pour vérifier l\'identité');

// 2.10.2 : référence de vente libre (espaces, barre oblique) : le remboursement reste possible
const ev4 = await mkEv(admin, 'Référence libre');
await admin('POST', '/api/passes/sell', { eventId: ev4.id, tierName: 'Standard', holderName: 'Client Libre', holderPhone: '0899990000', quantity: 2, paymentReference: 'Reçu 12/A espèces' });
await admin('POST', `/api/events/${ev4.id}/cancel`, { reason: 'Salle indisponible', confirmCode: ev4.code });
const row4 = (await team.finance('GET', '/api/state')).json.refunds.find(x => x.eventId === ev4.id);
check(row4 && row4.reference === 'Reçu 12/A espèces' && row4.tickets === 2, 'vente à référence libre listée (2 billets)', row4);
r = await team.finance('POST', `/api/sales/${encodeURIComponent(row4.id)}/refunded`, { reference: 'RECU-0003' });
check(r.status === 200 && r.json.result.tickets === 2, 'remboursement d\'une vente à référence libre enregistré', r.json);

ctx.srv.close();
finish('Annulation et remboursements (2.10.1 et 2.10.2)');
