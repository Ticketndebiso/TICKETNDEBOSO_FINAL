// 3.10.92 : rapprochement du relevé de l'agrégateur (CSV) avec les commandes. Autonome : node server/tests/rapprochement-agregateur.test.mjs
import { bootApp, check, fakeFlexPay, finish, newClient, sleep, verifiedOrganizer } from './qa-outils.mjs';
import { parseStatement, parseAmount, splitCsv } from '../releve-agregateur.mjs';

// --- Lecture du fichier -------------------------------------------------------------------------------------
check(parseAmount('1 234,50') === 1234.5 && parseAmount('1,234.50') === 1234.5 && parseAmount('12 USD') === 12 && parseAmount('abc') === null && parseAmount('1.234,5') === 1234.5, 'montants : formats français et anglais');
check(splitCsv('a;b\n"x;y";2').length === 2 && splitCsv('a;b\n"x;y";2')[1][0] === 'x;y', 'CSV : séparateur ; et guillemets');
check(splitCsv('a,b\r\n1,2\r\n')[1][1] === '2' && splitCsv('a\tb\n1\t2')[1][1] === '2', 'CSV : virgule et tabulation');
let ps = parseStatement('Référence;N° transaction;Montant;Devise;Statut;Date\nR1;T1;10,00;USD;Succès;2026-11-20');
check(ps.problems.length === 0 && ps.lines[0].status === 'success' && ps.lines[0].amount === 10 && ps.lines[0].date === '2026-11-20', 'colonnes françaises reconnues', ps);
ps = parseStatement('reference,amount,code\nR1,5,0\nR2,5,1');
check(ps.lines[0].status === 'success' && ps.lines[1].status === 'failure', 'colonne « code » : 0 = réussi, 1 = échec');
check(parseStatement('Nom;Montant\nA;1').problems.length === 1, 'sans colonne de référence : refusé');
check(parseStatement('').problems.length === 1 && parseStatement('Référence;Montant').problems.length === 1, 'fichier vide ou sans données : refusé');

// --- Rapprochement ------------------------------------------------------------------------------------------
const pay = fakeFlexPay();
const ctx = await bootApp({ payment: pay });
const { admin, team, store, B } = ctx;
const A = await verifiedOrganizer(ctx);
const future = new Date(Date.now() + 10 * 86400_000).toISOString();
const ev = (await admin('POST', '/api/events', { title: 'Festival Relevé', venue: 'Stade', city: 'Kinshasa', eventDate: future, standardPriceUSD: 10, standardCap: 200, gateCount: 1, ownerId: A.id, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString() })).json.result;
const buyer = await newClient(B);
async function order(qty, outcome) {
  const o = (await buyer('POST', '/api/orders', { eventId: ev.id, tierName: 'Standard', quantity: qty, method: 'mobile' })).json.order;
  if (outcome) { pay.outcome.set(o.reference, outcome); await sleep(1100); await buyer('GET', `/api/orders/${o.id}`); await sleep(50); }
  return o;
}
const oa = await order(2, 'paid'), ob = await order(3, 'paid'), od = await order(1, 'paid'), oe = await order(4, 'paid'), oc = await order(1, null);
const dbo = Object.fromEntries(store.read().orders.map(o => [o.reference, o]));
check(dbo[oa.reference].status === 'paid' && dbo[oc.reference].status === 'pending', 'préparation : commandes payées et en attente');
const today = new Date().toISOString().slice(0, 10);
const amt = o => dbo[o.reference].amount;
const csv = [
  'Date;Référence;N° transaction;Montant;Devise;Statut;Frais',
  `2026-01-02;ANCIEN-1;X0;5;USD;Succès;0,1`,                                              // début de période (bord)
  `${today};${oa.reference};T1;${amt(oa)};USD;Succès;0,3`,                                 // concordant
  `${today};${ob.reference};T2;${amt(ob) - 1};USD;Succès;0,3`,                             // montant différent
  `${today};${oc.reference};T3;${amt(oc)};USD;Succès;0,3`,                                 // payé chez l'agrégateur, pas confirmé chez nous
  `${today};TNB-INCONNU;T4;10;USD;Succès;0,3`,                                            // encaissé sans commande
  `${today};${od.reference};T5;${amt(od)};USD;Échec;0`,                                    // refusé chez lui, payé chez nous
  `${today};${oa.reference};T1;${amt(oa)};USD;Succès;0,3`,                                 // doublon
  `${today};ECHEC-OK;T6;7;USD;Échec;0`,                                                   // échec sans commande : ignoré
  `2099-01-01;FUTUR-1;X9;5;USD;Succès;0,1`,                                               // fin de période (bord)
].join('\n');
let r = await team.finance('POST', '/api/reconciliation/import', { csv });
check(r.status === 200, 'Admin financier : relevé rapproché', r.json);
const R = r.json.result;
const kinds = k => R.items.filter(i => i.kind === k);
check(kinds('amount_mismatch').length === 1 && kinds('amount_mismatch')[0].orderReference === ob.reference && kinds('amount_mismatch')[0].severity === 'critical', 'montant différent détecté', R.items);
check(kinds('paid_not_confirmed').length === 1 && kinds('paid_not_confirmed')[0].orderReference === oc.reference, 'payé chez l\'agrégateur, en attente chez nous');
check(kinds('missing_in_app').length === 3 && kinds('missing_in_app').some(i => i.reference === 'TNB-INCONNU'), 'encaissé sans commande (inconnu + 2 lignes de bord)');
check(kinds('paid_but_failed').length === 1 && kinds('paid_but_failed')[0].orderReference === od.reference, 'payé chez nous, refusé chez l\'agrégateur');
check(kinds('duplicate').length === 1, 'doublon dans le relevé');
check(kinds('missing_in_statement').some(i => i.orderReference === oe.reference), 'commande payée absente du relevé', kinds('missing_in_statement'));
check(!R.items.some(i => i.reference === 'ECHEC-OK'), 'échec sans commande : ignoré');
check(R.summary.ok === 1 && R.summary.critical >= 3 && /graves/.test(R.conclusion), 'résumé : 1 concordante, écarts graves', R.summary);
check(R.range?.from === '2026-01-02' && R.range?.to === '2099-01-01' && R.range.edgeDaysExcluded === true, 'période déduite du relevé');
check(!/payPhone|holderPhone|\+243|0812/.test(JSON.stringify(R)), 'aucun téléphone dans la réponse');
check(R.totals.statement.USD > 0 && R.totals.fees.USD > 0, 'totaux du relevé et frais', R.totals);

// Relevé parfaitement concordant
const good = ['Référence;Montant;Devise;Statut', `${oa.reference};${amt(oa)};USD;Succès`, `${ob.reference};${amt(ob)};USD;Succès`, `${od.reference};${amt(od)};USD;Succès`, `${oe.reference};${amt(oe)};USD;Succès`].join('\n');
r = await admin('POST', '/api/reconciliation/import', { csv: good });
check(r.status === 200 && r.json.result.summary.ok === 4 && r.json.result.summary.critical === 0 && r.json.result.summary.warn === 0 && /concordent/.test(r.json.result.conclusion), 'relevé concordant : aucun écart', r.json.result?.summary);
r = await team.ceo('POST', '/api/reconciliation/import', { csv: good });
check(r.status === 200, 'Chef d\'entreprise : autorisé');

// Accès et erreurs
r = await team.commercial('POST', '/api/reconciliation/import', { csv: good }); check(r.status === 403, 'Responsable commercial : refusé');
r = await A.c('POST', '/api/reconciliation/import', { csv: good }); check(r.status === 403, 'organisateur : refusé');
r = await buyer('POST', '/api/reconciliation/import', { csv: good }); check(r.status === 403, 'client : refusé');
r = await admin('POST', '/api/reconciliation/import', { csv: 'Nom;Montant\nA;1' }); check(r.status === 400, 'relevé sans référence : 400');
r = await admin('POST', '/api/reconciliation/import', { csv: '' }); check(r.status === 400, 'relevé vide : 400');
r = await admin('POST', '/api/reconciliation/import', { csv: '=cmd|x;1\n'.repeat(3) + 'Référence;Montant\n' }); check(r.status === 400, 'faux relevé : 400');
check(store.read().audit.some(a => a.action === 'Relevé agrégateur rapproché'), 'opération tracée dans le journal d\'audit');
check(!JSON.stringify(store.read()).includes('TNB-INCONNU'), 'le relevé n\'est pas conservé');

finish();
