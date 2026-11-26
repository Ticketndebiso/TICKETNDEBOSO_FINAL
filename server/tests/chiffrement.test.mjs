// Chiffrement au repos et sceaux d'intégrité de l'argent qui entre (commandes) et qui sort (reversements).
// Vérifie sur les FICHIERS réellement écrits (journal, photographie, copie du jour) qu'aucun numéro Mobile
// Money, compte de reversement, nom ou téléphone d'acheteur n'apparaît en clair ; que tout se relit après
// redémarrage ; qu'une base en clair est migrée ; qu'une mauvaise clé est refusée ; qu'une modification faite
// directement dans le fichier (montant, compte de destination, sceau retiré) bloque billets et paiements.
// Autonome : node server/tests/chiffrement.test.mjs
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../app.mjs';
import { createFileStore, DataFileError } from '../store.mjs';
import { createPaymentProvider } from '../payments.mjs';
import { setDataKey } from '../auth.mjs';
import { DEFAULT_DOCUMENTS_VERSION, decidePayout, issueOrder } from '../kolapass.mjs';
import { checkSeal, decodeRecord, encodeRecord, sealMissing } from '../fieldcrypto.mjs';
import { TEAM, createOrganizer, teamClients, closeForPayout } from './equipe.mjs';

let passed = 0;
const ok = (c, m, x) => { if (!c) { console.error(`✗ ${m}`, x !== undefined ? JSON.stringify(x).slice(0, 600) : ''); process.exit(1); } passed++; console.log(`✓ ${m}`); };
const KEY = 'cle-de-test-chiffrement-au-repos-2026-tres-longue';

// --- Unitaire --------------------------------------------------------------------------------------------
setDataKey(KEY);
const u0 = { id: 'u1', name: 'Kabeya', phone: '+243812345678', payoutInfo: { method: 'mobile', operator: 'M-Pesa', accountNumber: '0812345678', accountName: 'Kabeya Mutombo' } };
const e0 = encodeRecord('users', u0);
ok(e0 !== u0 && u0.phone === '+243812345678' && u0.payoutInfo.accountNumber === '0812345678', 'chiffrement : l\'enregistrement en mémoire n\'est pas modifié');
ok(e0.phone.startsWith('enc1:') && e0.payoutInfo.accountNumber.startsWith('enc1:') && e0.payoutInfo.operator === 'M-Pesa' && e0.id === 'u1' && e0.payoutInfo.method === 'mobile', 'chiffrement : téléphone et compte chiffrés, champs non sensibles intacts');
const o0 = encodeRecord('orders', { id: 'o', holderNames: ['A', 'B'], payPhone: '243812' });
ok(o0.holderNames.startsWith('encj:') && o0.payPhone.startsWith('enc1:'), 'chiffrement : liste de noms et numéro de paiement chiffrés');
const back = JSON.parse(JSON.stringify(o0)); decodeRecord('orders', back);
ok(JSON.stringify(back.holderNames) === '["A","B"]' && back.payPhone === '243812', 'déchiffrement : valeurs d\'origine retrouvées');
ok(encodeRecord('users', u0).phone !== e0.phone, 'chiffrement : deux écritures de la même valeur diffèrent (vecteur aléatoire)');
const tampered = JSON.parse(JSON.stringify(e0)); tampered.phone = tampered.phone.slice(0, -4) + 'AAAA';
let threw = false; try { decodeRecord('users', tampered); } catch { threw = true; }
ok(threw, 'déchiffrement : valeur chiffrée altérée refusée (authentification GCM)');

// --- Bout en bout sur fichier ---------------------------------------------------------------------------
let ipN = 60;
function client(base, ip = `203.0.113.${ipN++}`) {
  let cookie = '';
  return async (method, url, body) => {
    const res = await fetch(base + url, { method, headers: { 'X-Requested-With': 'kolapass', 'X-Forwarded-For': ip, ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get('set-cookie'); if (set) cookie = /Max-Age=0/.test(set) ? '' : set.split(';')[0];
    return { status: res.status, json: await res.json().catch(() => null) };
  };
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-chiffre-'));
let store = createFileStore(dir, { verify: true });
let srv = await new Promise(r => { const s = http.createServer(createApp({ store, setupCode: 'code', trustProxy: true, payment: createPaymentProvider({}) })); s.listen(0, '127.0.0.1', () => r(s)); });
const B = `http://127.0.0.1:${srv.address().port}`;
const admin = client(B);
const setupR = await admin('POST', '/api/setup', { setupCode: 'code', name: 'Admin', login: 'chef', password: 'Gombe-Kin-2026' , team: TEAM });
const team = await teamClients(() => client(B), setupR.json, admin);
// Organisateur ouvert par l'administrateur (2.6.0 : plus d'inscription en ligne des organisateurs).
const { c: orga, id: orgaId } = await createOrganizer(admin, () => client(B), { name: 'Orga Secret', organizationName: 'Secret SARL', phone: '0815550101', email: 'secret@ex.cd' });
let r;
await orga('POST', '/api/organizer/documents', { version: DEFAULT_DOCUMENTS_VERSION, contract: true, partnership: true });
await orga('PUT', '/api/organizer/payout', { method: 'mobile', operator: 'M-Pesa', accountNumber: '0815550199', accountName: 'Titulaire Confidentiel' });
await admin('PATCH', `/api/organizers/${orgaId}`, { status: 'approved', plan: 'online' });
await team.finance('POST', `/api/organizers/${orgaId}/verify-payout`, {});
r = await orga('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Concert Chiffré', venue: 'Stade', eventDate: new Date(Date.now() + 30 * 86400_000).toISOString(), endsAt: new Date(Date.parse(new Date(Date.now() + 30 * 86400_000).toISOString()) + 4 * 3600_000).toISOString(), standardPriceUSD: 20, standardCap: 100 });
const ev = r.json.result;
await admin('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'Acheteur Discret', holderPhone: '0817770777', quantity: 2 });
const cl = client(B);
await cl('POST', '/api/public/register', { name: 'Cliente Privée', phone: '0998880888', password: 'Matonge-Kin-2026', acceptPrivacy: true });
r = await cl('POST', '/api/orders', { eventId: ev.id, tierName: 'Standard', quantity: 1, method: 'mobile', payPhone: '0998880889' });
const orderId = r.json.order.id;
await closeForPayout(admin, orga, ev.id); // 2.8.0 : reversement après clôture
r = await orga('POST', '/api/payouts', { eventId: ev.id, amountUSD: 10 });
ok(r.status === 200 || r.status === 201, 'reversement demandé', r);
const payoutId = store.read().payouts[0].id;
ok(store.read().payouts[0].seal && store.read().orders[0].seal, 'commande et reversement scellés à la création');
await store.drain();
const SECRETS = ['815550199', 'Titulaire Confidentiel', 'Acheteur Discret', '817770777', '998880888', '998880889', 'Cliente Privée', 'secret@ex.cd', '815550101'];
const journal = fs.readFileSync(path.join(dir, 'kolapass.journal'), 'utf8');
const where = (o, s, at = '') => typeof o === 'string' ? (o.includes(s) ? [at] : []) : o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => where(v, s, Array.isArray(o) ? at : `${at}.${k}`)) : [];
for (const line of journal.trim().split(String.fromCharCode(10))) for (const s of SECRETS) { const w = where(JSON.parse(line), s); if (w.length) console.error('FUITE', s, [...new Set(w)].join(' ')); }
ok(journal.length > 0 && SECRETS.every(s => !journal.includes(s)), 'journal : aucun numéro, compte, nom ou e-mail en clair', SECRETS.filter(s => journal.includes(s)));
ok(journal.includes('enc1:'), 'journal : valeurs chiffrées présentes');
await store.flush();
const snap = fs.readFileSync(path.join(dir, 'kolapass.json'), 'utf8');
ok(SECRETS.every(s => !snap.includes(s)), 'photographie kolapass.json : rien en clair', SECRETS.filter(s => snap.includes(s)));
ok(snap.includes('Concert Chiffré'), 'photographie : les données non personnelles restent lisibles (titre d\'événement)');
const copies = fs.readdirSync(path.join(dir, 'sauvegardes'));
ok(copies.length && copies.every(f => f.endsWith('.enc')), 'copie du jour : fichier entièrement chiffré', copies);
ok(store.read().users.find(u => u.id === orgaId).payoutInfo.accountNumber.includes('815550199'), 'en mémoire : coordonnées en clair pour l\'application');
srv.close(); await store.close();

// Redémarrage : tout se relit
store = createFileStore(dir, { verify: true });
const db = store.read();
ok(db.users.find(u => u.id === orgaId).payoutInfo.accountName === 'Titulaire Confidentiel' && db.passes.some(p => p.holderPhone && p.holderPhone.includes('817770777')) && db.orders[0].payPhone.includes('998880889'), 'redémarrage : données déchiffrées correctement');
ok(checkSeal('orders', db.orders[0]) && checkSeal('payouts', db.payouts[0]), 'redémarrage : sceaux valides');
await store.close();

// Mauvaise clé : démarrage refusé (jamais une base vide)
setDataKey('une-autre-cle-qui-ne-convient-pas-du-tout');
let err = null; try { createFileStore(dir); } catch (e) { err = e; }
ok(err instanceof DataFileError && /TNB_DATA_KEY/.test(err.message), 'mauvaise clé : démarrage refusé avec un message clair', err?.message);
setDataKey('');
err = null; try { createFileStore(dir); } catch (e) { err = e; }
ok(err instanceof DataFileError, 'clé absente : démarrage refusé');
setDataKey(KEY);

// Falsification directe du fichier : montant et compte de destination du reversement, montant de la commande
const file = path.join(dir, 'kolapass.json');
const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
raw.payouts.find(p => p.id === payoutId).amountUSD = 5000;
raw.orders.find(o => o.id === orderId).quantity = 8;
fs.writeFileSync(file, JSON.stringify(raw));
store = createFileStore(dir, { verify: true });
let adminUser = store.read().users.find(u => u.role === 'ceo'); // 1re étape du circuit : Chef d'entreprise
err = null;
try { await store.write(d => decidePayout(d, adminUser, payoutId, { status: 'approved' })); } catch (e) { err = e; }
ok(err && err.status === 409 && /intégrité/.test(err.message), 'reversement falsifié (5 000 $) : paiement bloqué', err?.message);
ok(store.read().payouts.find(p => p.id === payoutId).status === 'pending', 'reversement falsifié : reste en attente');
err = null;
try { await store.write(d => issueOrder(d, d.orders.find(o => o.id === orderId), 'test')); } catch (e) { err = e; }
ok(err && err.status === 409 && store.read().passes.filter(p => p.orderId === orderId).length === 0, 'commande falsifiée (8 billets au lieu de 1) : aucun billet émis', err?.message);
await store.close();

// Sceau retiré : toujours refusé (pas de nouveau sceau posé en silence au démarrage)
const raw2 = JSON.parse(fs.readFileSync(file, 'utf8'));
const pz = raw2.payouts.find(p => p.id === payoutId); pz.amountUSD = 10; delete pz.seal;
fs.writeFileSync(file, JSON.stringify(raw2));
store = createFileStore(dir, { verify: true });
ok(sealMissing(store.read()) === 0, 'sceau retiré : la base contient d\'autres sceaux, aucune remise en place automatique');
adminUser = store.read().users.find(u => u.role === 'ceo');
err = null;
try { await store.write(d => decidePayout(d, adminUser, payoutId, { status: 'approved' })); } catch (e) { err = e; }
ok(err && err.status === 409, 'sceau retiré : paiement bloqué');
r = null;
try { await store.write(d => decidePayout(d, adminUser, payoutId, { status: 'rejected', reason: 'Falsifié' })); r = 'ok'; } catch (e) { r = e.message; }
ok(r === 'ok', 'reversement suspect : le Chef d\'entreprise peut toujours le rejeter');
await store.close();

// Migration : base existante écrite SANS clé, puis démarrage avec la clé
setDataKey('');
const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-clair-'));
let s2 = createFileStore(dir2, { verify: true });
await s2.write(d => {
  d.users.push({ id: 'u-old', role: 'organizer', name: 'Ancien', phone: '+243811112222', payoutInfo: { method: 'mobile', operator: 'M-Pesa', accountNumber: '0811112222', accountName: 'Ancien Titulaire' } });
  d.payouts.unshift({ id: 'pay-open', eventId: 'e', amountUSD: 12, paymentRail: 'M-Pesa', destinationAccount: 'M-Pesa 0811112222', status: 'pending', requestedAt: new Date().toISOString() });
  d.payouts.unshift({ id: 'pay-old', eventId: 'e', amountUSD: 30, paymentRail: 'M-Pesa', destinationAccount: 'M-Pesa 0811112222', status: 'completed', requestedAt: new Date().toISOString() });
});
await s2.close();
ok(fs.readFileSync(path.join(dir2, 'kolapass.json'), 'utf8').includes('0811112222'), 'sans clé (essai) : données en clair (avertissement au démarrage)');
setDataKey(KEY);
s2 = createFileStore(dir2, { verify: true });
const migrated = fs.readFileSync(path.join(dir2, 'kolapass.json'), 'utf8');
ok(!migrated.includes('0811112222') && !migrated.includes('Ancien Titulaire'), 'avec la clé : base existante chiffrée automatiquement au démarrage');
ok(s2.read().users[0].payoutInfo.accountNumber === '0811112222', 'migration : données intactes en mémoire');
const n = await s2.write(d => sealMissing(d));
ok(n === 1 && checkSeal('payouts', s2.read().payouts.find(p => p.id === 'pay-old')), 'migration : reversements terminés scellés une seule fois');
ok(!s2.read().payouts.find(p => p.id === 'pay-open').seal, 'migration (2.9.0) : une demande encore ouverte n\'est jamais scellée d\'office (elle reste bloquée : à rejeter et relancer)');
ok(await s2.write(d => sealMissing(d)) === 0, 'migration : pas de second scellement');
await s2.close();

fs.rmSync(dir, { recursive: true, force: true });
fs.rmSync(dir2, { recursive: true, force: true });
console.log(`\n${passed} vérifications réussies (chiffrement au repos et intégrité).`);
