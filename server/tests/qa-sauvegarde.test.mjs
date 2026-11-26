// QA : restauration d'une ANCIENNE sauvegarde — l'argent payé et les entrées faites depuis peuvent-ils être
// payés / utilisés une seconde fois ? Les ventes payées depuis sont-elles perdues sans trace ?
// Autonome : TNB_VERIFY_TRACKING=1 node server/tests/qa-sauvegarde.test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createMemoryStore } from '../store.mjs';
import { createBackupManager } from '../backups.mjs';
import { payoutBalance, duesOf } from '../kolapass.mjs';
import { check, finish, bootApp, verifiedOrganizer, newClient, fakeFlexPay, sleep, client } from './qa-outils.mjs';
import { closeForPayout, approveAll } from './equipe.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-qa-sauv-'));
const store = createMemoryStore();
const backups = createBackupManager({ store, dir, log: () => {} });
const pay = fakeFlexPay();
const ctx = await bootApp({ payment: pay, store, backups });
const { admin, team, B } = ctx;
const db = () => store.read();
const A = await verifiedOrganizer(ctx);
const future = new Date(Date.now() + 10 * 86400_000).toISOString();

// Événement 1 : 10 billets vendus 10 $ au guichet de l'administration (part nette 90 $), clos, espèces déposées.
const e1 = (await admin('POST', '/api/events', { commissionRatePercent: 10, standardGates: ['Porte 0', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4', 'Porte 5', 'Porte 6', 'Porte 7', 'Porte 8', 'Porte 9', 'Porte 10', 'Porte 11', 'Porte 12', 'Porte 13', 'Porte 14', 'Porte A', 'Porte B', 'Porte H'], title: 'Payé', venue: 'Salle', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: 100, ownerId: A.id })).json.result;
await admin('POST', '/api/passes/sell', { eventId: e1.id, tierName: 'Standard', holderName: 'Cash', quantity: 10 });
await closeForPayout(admin, A.c, e1.id);
await team.finance('POST', '/api/deposits', { eventId: e1.id, amountUSD: '100', reference: 'BORD-SAUV-1' });
// Une demande de 10 $ ouverte au moment de la sauvegarde (protection existante : elle sera rejetée).
const openReq = (await A.c('POST', '/api/payouts', { eventId: e1.id, amountUSD: 10 })).json.result;
// Événement 2 (à venir) : billets pour le portique, ventes en ligne.
const e2 = (await admin('POST', '/api/events', { standardGates: ['Porte 0', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4', 'Porte 5', 'Porte 6', 'Porte 7', 'Porte 8', 'Porte 9', 'Porte 10', 'Porte 11', 'Porte 12', 'Porte 13', 'Porte 14', 'Porte A', 'Porte B', 'Porte H'], title: 'À venir', venue: 'Stade', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), standardPriceUSD: 25, standardCap: 100, ownerId: A.id })).json.result;
const gate = (await admin('POST', '/api/passes/sell', { eventId: e2.id, tierName: 'Standard', holderName: 'Entrée', quantity: 1 })).json.result.passes[0];

const snap = await backups.create('manuel', 'chef', 'avant les opérations du jour');
check(!!snap.name, `sauvegarde ${snap.name} créée`);

// ----- Après la sauvegarde -----
// (a) reversement du reste (80 $) payé à l'organisateur
const rq = (await A.c('POST', '/api/payouts', { eventId: e1.id, amountUSD: 80 })).json.result;
let r = await approveAll(team, rq.id, 'MPESA-APRES-SAUV');
check(r.status === 200 && db().payouts.find(p => p.id === rq.id).status === 'completed', 'après la sauvegarde : 80 $ reversés (transfert effectué)');
// (b) entrée au portique
const agPw = (await admin('POST', '/api/users', { name: 'Agent', login: 'agent.sauv', role: 'agent' })).json.temporaryPassword;
const ag = client(B); await ag('POST', '/api/auth/login', { login: 'agent.sauv', password: agPw }); await ag('POST', '/api/auth/password', { currentPassword: agPw, newPassword: 'Gombe-Porte-S-2026x' });
r = await ag('POST', '/api/scan', { code: gate.qrPayload, gate: 'Porte A' });
check(r.json.result.outcome === 'valid_entry', 'après la sauvegarde : le billet entre');
// (c) vente en ligne payée (argent réel reçu)
const buyer = await newClient(B);
const o = (await buyer('POST', '/api/orders', { eventId: e2.id, tierName: 'Standard', quantity: 2, method: 'mobile' })).json.order;
pay.outcome.set(o.reference, 'paid');
await sleep(1100); await buyer('GET', `/api/orders/${o.id}`); await sleep(50);
const paidCodes = db().passes.filter(p => p.orderId === o.id).map(p => p.passCode);
check(db().orders.find(x => x.id === o.id).status === 'paid' && paidCodes.length === 2, 'après la sauvegarde : commande en ligne payée (50 $), 2 billets');

// ----- Restauration de l'ancienne sauvegarde -----
await backups.restore(snap.name, 'chef');
const adm = client(B); await adm('POST', '/api/auth/login', { login: 'chef', password: 'Gombe-Kin-2026' });
check(db().payouts.find(p => p.id === openReq.id)?.status === 'rejected', 'protection existante : la demande ouverte dans la sauvegarde est rejetée (pas de double paiement de celle-ci)');

// (a) l'argent déjà payé redevient-il « dû » ?
const bal = payoutBalance(db(), e1.id);
const due = duesOf(db(), new Set([e1.id])).events[0];
check(Math.abs(bal - 10) <= 0.005, `après restauration : solde reversable = ${bal} $ (attendu 10 $ : les 80 $ payés restent payés ; la demande de 10 $, jamais payée, est rejetée et se relance)`, { paidOut: due?.paidOutUSD, remaining: due?.remainingUSD });
// L'organisateur redemande les 80 $ ; le circuit complet peut-il les payer une seconde fois ?
const relog = await import('./equipe.mjs');
const team2 = { ceo: await relog.relogin(() => client(B), 'ceo'), commercial: await relog.relogin(() => client(B), 'commercial'), finance: await relog.relogin(() => client(B), 'finance'), admin: adm };
const orgLogin = db().users.find(u => u.id === A.id).login;
const orgC = client(B);
const tmp = (await adm('PATCH', `/api/users/${A.id}`, { resetPassword: true })).json.temporaryPassword;
await orgC('POST', '/api/auth/login', { login: orgLogin, password: tmp });
await orgC('POST', '/api/auth/password', { currentPassword: tmp, newPassword: 'Orga-Restaure-Kin-2026x' });
r = await orgC('POST', '/api/payouts', { eventId: e1.id, amountUSD: 80 });
let second = null;
if (r.status === 200) second = await approveAll(team2, r.json.result.id, 'MPESA-DOUBLE');
check(!(second && second.status === 200), `pas de double paiement : les 80 $ déjà reversés ne peuvent pas être redemandés après la restauration (demande ${r.status})`, r.json?.error);

// (b) le billet entré depuis la sauvegarde peut-il entrer à nouveau ?
const ag2 = client(B); await ag2('POST', '/api/auth/login', { login: 'chef', password: 'Gombe-Kin-2026' });
r = await ag2('POST', '/api/scan', { code: gate.qrPayload, gate: 'Porte B' });
check(r.json?.result?.outcome !== 'valid_entry', `pas de seconde entrée : le billet entré après la sauvegarde reste « entré » (obtenu : ${r.json?.result?.outcome})`);

// (c) la commande payée depuis la sauvegarde : billets et argent retrouvés ou au moins signalés ?
const oBack = db().orders.find(x => x.id === o.id);
const codesBack = new Set(db().passes.map(p => p.passCode));
check(!!oBack && paidCodes.every(c => codesBack.has(c)), `vente en ligne payée après la sauvegarde : reprise (commande ${oBack ? oBack.status : 'ABSENTE'}, billets du client ${paidCodes.filter(c => codesBack.has(c)).length}/2)`);
const warned = db().audit.some(a => /perdu|depuis la sauvegarde|à vérifier|reversements? payés?/i.test(`${a.action} ${a.details}`));
check(warned, 'la restauration inscrit au journal les opérations financières reprises depuis l\'état précédent');
await store.flush();
ctx.srv.close();
fs.rmSync(dir, { recursive: true, force: true });
finish('QA sauvegarde / restauration');
