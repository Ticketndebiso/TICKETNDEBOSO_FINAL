// QA : perte financière par billet — double entrée (portiques simultanés, rejeu hors ligne, synchronisation
// répétée), billet bloqué / annulé, billet de test en exploitation, événement clos, mauvais portique.
// Autonome : TNB_VERIFY_TRACKING=1 node server/tests/qa-billets.test.mjs
import http from 'node:http';
import { createApp } from '../app.mjs';
import { createPaymentProvider } from '../payments.mjs';
import { check, finish, bootApp, verifiedOrganizer, newClient, fakeFlexPay, client } from './qa-outils.mjs';

const ctx = await bootApp({ payment: createPaymentProvider({}) }); // simulation (MODE TEST)
const { admin, store, B } = ctx;
const db = () => store.read();
const future = new Date(Date.now() + 10 * 86400_000).toISOString();
const A = await verifiedOrganizer(ctx);
const ev = (await A.c('POST', '/api/events', { standardGates: ['Porte 0', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4', 'Porte 5', 'Porte 6', 'Porte 7', 'Porte 8', 'Porte 9', 'Porte 10', 'Porte 11', 'Porte 12', 'Porte 13', 'Porte 14', 'Porte A', 'Porte B', 'Porte H'], title: 'Portiques', venue: 'Stade', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: 200 })).json.result;
const sold = (await A.c('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'Lot', quantity: 20 })).json.result.passes;
async function agent(login) {
  const pw = (await admin('POST', '/api/users', { name: login, login, role: 'agent' })).json.temporaryPassword;
  const c = client(B);
  await c('POST', '/api/auth/login', { login, password: pw });
  await c('POST', '/api/auth/password', { currentPassword: pw, newPassword: `Gombe-Porte-${login.slice(-1)}-2026x` });
  return c;
}
const agents = [];
for (let i = 0; i < 5; i++) agents.push(await agent(`agent.qa${i}`));
const granted = code => db().logs.filter(l => l.passCode === code && l.result === 'granted').length;

// 1. Même QR, 5 portiques × 3 tentatives, au même instant
let r = await Promise.all(agents.flatMap((g, i) => [0, 1, 2].map(() => g('POST', '/api/scan', { code: sold[0].qrPayload, gate: `Porte ${i}` }))));
check(r.filter(x => x.json?.result?.outcome === 'valid_entry').length === 1 && granted(sold[0].passCode) === 1, `même QR à 5 portiques (15 scans simultanés) : ${r.filter(x => x.json?.result?.outcome === 'valid_entry').length} entrée`);

// 2. Scan en ligne + synchronisations hors ligne simultanées du même billet par deux autres portiques
const t = new Date(Date.now() - 60_000).toISOString();
r = await Promise.all([
  agents[0]('POST', '/api/scan', { code: sold[1].qrPayload, gate: 'Porte 0' }),
  agents[1]('POST', '/api/scan/sync', { scans: [{ qr: sold[1].qrPayload, gate: 'Porte 1', timestamp: t }] }),
  agents[2]('POST', '/api/scan/sync', { scans: [{ qr: sold[1].qrPayload, gate: 'Porte 2', timestamp: t }] }),
]);
check(granted(sold[1].passCode) === 1 && db().passes.find(p => p.id === sold[1].id).status === 'used', `en ligne + 2 synchronisations hors ligne simultanées : ${granted(sold[1].passCode)} entrée accordée`);

// 3. Même lot hors ligne envoyé deux fois (réponse perdue, le téléphone renvoie) : une seule entrée,
//    et le renvoi ne doit pas être présenté comme une fraude (fausse alerte au responsable).
const batch = [2, 3, 4].map(i => ({ qr: sold[i].qrPayload, gate: 'Porte 3', timestamp: new Date(Date.now() - 30_000 + i).toISOString() }));
const first = await agents[3]('POST', '/api/scan/sync', { scans: batch });
const again = await agents[3]('POST', '/api/scan/sync', { scans: batch });
check(first.json.result.results.every(x => x.outcome === 'valid_entry') && [2, 3, 4].every(i => granted(sold[i].passCode) === 1), 'lot hors ligne renvoyé : une seule entrée par billet');
const reOut = again.json.result.results.map(x => x.outcome);
check(!reOut.includes('fraud_duplicate'), `renvoi à l'identique du même lot (même portique, même heure) reconnu comme renvoi, pas comme fraude (obtenu : ${reOut.join(',')})`);

// 4. Lot hors ligne contenant deux fois le même billet + billet inconnu + signature falsifiée
const forged = JSON.stringify({ v: 2, code: sold[5].passCode, sig: 'a'.repeat(64) });
r = await agents[4]('POST', '/api/scan/sync', { scans: [{ qr: sold[6].qrPayload, gate: 'Porte 4' }, { qr: sold[6].qrPayload, gate: 'Porte 4' }, { qr: forged, gate: 'Porte 4' }, { qr: JSON.stringify({ v: 2, code: 'E99-INCONNU', sig: 'b'.repeat(64) }), gate: 'Porte 4' }] });
check(granted(sold[6].passCode) === 1 && db().passes.find(p => p.id === sold[5].id).status === 'valid', 'hors ligne : doublon dans le même lot → 1 entrée ; signature falsifiée → refusée, billet intact');

// 5. Billet bloqué : refusé en ligne et hors ligne ; réactivé après une entrée → reste « utilisé »
await A.c('POST', `/api/passes/${sold[7].id}/blacklist`, { reason: 'perdu / volé' });
r = await agents[0]('POST', '/api/scan', { code: sold[7].qrPayload, gate: 'Porte 0' });
const r2 = await agents[1]('POST', '/api/scan/sync', { scans: [{ qr: sold[7].qrPayload, gate: 'Porte 1' }] });
check(r.json.result.outcome === 'blacklisted' && r2.json.result.results[0].outcome === 'blacklisted' && granted(sold[7].passCode) === 0, 'billet bloqué : refusé en ligne et hors ligne');
await A.c('POST', `/api/passes/${sold[0].id}/blacklist`, { reason: 'contrôle' });
await A.c('POST', `/api/passes/${sold[0].id}/reactivate`);
r = await agents[0]('POST', '/api/scan', { code: sold[0].qrPayload, gate: 'Porte 0' });
check(r.json.result.outcome === 'fraud_duplicate', 'billet déjà entré, bloqué puis réactivé : reste « utilisé » (pas de seconde entrée)');

// 6. Événement clos par l'administrateur : billets refusés ; rouvert : les billets déjà utilisés le restent
const ev2 = (await A.c('POST', '/api/events', { standardGates: ['Porte 0', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4', 'Porte 5', 'Porte 6', 'Porte 7', 'Porte 8', 'Porte 9', 'Porte 10', 'Porte 11', 'Porte 12', 'Porte 13', 'Porte 14', 'Porte A', 'Porte B', 'Porte H'], title: 'Clos', venue: 'Salle', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: 20 })).json.result;
const s2 = (await A.c('POST', '/api/passes/sell', { eventId: ev2.id, tierName: 'Standard', holderName: 'X', quantity: 3 })).json.result.passes;
await agents[0]('POST', '/api/scan', { code: s2[0].qrPayload, gate: 'Porte 0' });
await A.c('PATCH', `/api/events/${ev2.id}`, { status: 'completed' });
r = await agents[0]('POST', '/api/scan', { code: s2[1].qrPayload, gate: 'Porte 0' });
const r3 = await agents[0]('POST', '/api/scan/sync', { scans: [{ qr: s2[2].qrPayload, gate: 'Porte 0' }] });
check(r.json.result.outcome === 'not_found' && r3.json.result.results[0].outcome === 'not_found' && granted(s2[1].passCode) + granted(s2[2].passCode) === 0, 'événement terminé : billets refusés en ligne et hors ligne');
await A.c('PATCH', `/api/events/${ev2.id}`, { status: 'upcoming' });
r = await agents[0]('POST', '/api/scan', { code: s2[0].qrPayload, gate: 'Porte 0' });
check(r.json.result.outcome === 'fraud_duplicate', 'événement rouvert : billet déjà entré toujours refusé');

// 7. Billets « payés » en MODE TEST, puis passage au paiement réel (même base) : refusés au portique
const buyer = await newClient(B);
const o = (await buyer('POST', '/api/orders', { eventId: ev.id, tierName: 'Standard', quantity: 2, method: 'mobile' })).json.order;
await buyer('POST', `/api/orders/${o.id}/simulate`, { outcome: 'paid' });
const testPasses = db().passes.filter(p => p.orderId === o.id);
check(testPasses.length === 2 && testPasses.every(p => p.testPayment), 'MODE TEST : 2 billets émis, marqués « paiement de test »');
const prodSrv = await new Promise(res => { const s = http.createServer(createApp({ store, setupCode: 'code-qa', trustProxy: true, payment: fakeFlexPay() })); s.listen(0, '127.0.0.1', () => res(s)); });
const P = `http://127.0.0.1:${prodSrv.address().port}`;
const agP = client(P);
await agP('POST', '/api/auth/login', { login: 'agent.qa0', password: 'Gombe-Porte-0-2026x' });
r = await agP('POST', '/api/scan', { code: testPasses[0].qrPayload, gate: 'Porte 0' });
const r4 = await agP('POST', '/api/scan/sync', { scans: [{ qr: testPasses[1].qrPayload, gate: 'Porte 0' }] });
check(r.json?.result?.outcome === 'not_found' && r4.json?.result?.results?.[0]?.outcome === 'not_found', 'exploitation (paiement réel) : billets de test refusés en ligne et hors ligne', [r.json, r4.json]);

// 8. Contrôle hors ligne autorisé avec portiques par lot : billet présenté au mauvais portique (en ligne et hors ligne)
const ev3 = (await admin('POST', '/api/events', { standardGates: ['Porte 0', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4', 'Porte 5', 'Porte 6', 'Porte 7', 'Porte 8', 'Porte 9', 'Porte 10', 'Porte 11', 'Porte 12', 'Porte 13', 'Porte 14', 'Porte A', 'Porte B', 'Porte H'], title: 'Lots', venue: 'Stade', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: 50, ownerId: A.id })).json.result;
const s3 = (await admin('POST', '/api/passes/sell', { eventId: ev3.id, tierName: 'Standard', holderName: 'Lot A', quantity: 2 })).json.result.passes;
r = await admin('PATCH', `/api/events/${ev3.id}`, { offlineScan: true, offlineGates: ['Porte Nord', 'Porte Sud'] });
const gateOf = db().passes.find(p => p.id === s3[0].id).offlineGate;
const wrong = gateOf === 'Porte Nord' ? 'Porte Sud' : 'Porte Nord';
r = await agents[0]('POST', '/api/scan', { code: s3[0].qrPayload, gate: wrong });
const r5 = await agents[1]('POST', '/api/scan/sync', { scans: [{ qr: s3[1].qrPayload, gate: wrong }] });
check(r.json.result.outcome === 'not_found' && r5.json.result.results[0].outcome === 'not_found' && db().passes.filter(p => p.eventId === ev3.id && p.status === 'used').length === 0, `lot affecté à « ${gateOf} » : refusé à « ${wrong} » (en ligne et hors ligne), billets non consommés`);
r = await agents[0]('POST', '/api/scan', { code: s3[0].qrPayload, gate: gateOf.toUpperCase() });
check(r.json.result.outcome === 'valid_entry', 'bon portique (casse différente) : entrée');

// 9. Rejeu hors ligne d'un scan horodaté AVANT une entrée en ligne : ne crée pas de seconde entrée
r = await agents[2]('POST', '/api/scan', { code: sold[8].qrPayload, gate: 'Porte 2' });
r = await agents[3]('POST', '/api/scan/sync', { scans: [{ qr: sold[8].qrPayload, gate: 'Porte 3', timestamp: new Date(Date.now() - 3600_000).toISOString() }] });
check(granted(sold[8].passCode) === 1, 'scan hors ligne antidaté rejoué après une entrée en ligne : pas de seconde entrée');

// Invariant global : « utilisé » ⇔ exactement une entrée accordée
const used = db().passes.filter(p => p.status === 'used' || p.checkedInAt);
check(used.every(p => granted(p.passCode) === 1) && db().logs.filter(l => l.result === 'granted').length === used.length, `invariant : ${used.length} billets entrés = ${db().logs.filter(l => l.result === 'granted').length} entrées accordées`);
await store.flush();
prodSrv.close(); ctx.srv.close();
finish('QA billets');
