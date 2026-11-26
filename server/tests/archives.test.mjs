// Archivage des événements terminés et soldés : conditions, fichier chiffré et anonymisé, retrait de la base
// (mémoire, fichier), résumé gardé, opérations bloquées, restauration, fichier modifié refusé.
// Autonome : node server/tests/archives.test.mjs
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { createApp } from '../app.mjs';
import { createBackupManager } from '../backups.mjs';
import { createFileStore, createMemoryStore } from '../store.mjs';
import { createPaymentProvider } from '../payments.mjs';
import { decryptBuffer, isEncryptedBuffer, setDataKey } from '../auth.mjs';
import { TEAM, approveAll, closeForPayout, secondFinance, teamClients } from './equipe.mjs';

let passed = 0;
const ok = (c, m, x) => { if (!c) { console.error(`✗ ${m}`, x !== undefined ? JSON.stringify(x).slice(0, 600) : ''); process.exit(1); } passed++; console.log(`✓ ${m}`); };
const listen = h => new Promise(r => { const s = http.createServer(h); s.listen(0, '127.0.0.1', () => r(s)); });
function client(base) {
  let cookie = '';
  return async (method, url, body) => {
    const res = await fetch(base + url, { method, headers: { 'X-Requested-With': 'kolapass', ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get('set-cookie'); if (set) cookie = /Max-Age=0/.test(set) ? '' : set.split(';')[0];
    return { status: res.status, json: await res.json().catch(() => null) };
  };
}
const days = n => new Date(Date.now() + n * 86400_000).toISOString();

async function suite(label, store, dataDir) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-arch-'));
  const backups = createBackupManager({ store, dir, log: () => {} });
  const srv = await listen(createApp({ store, backups, setupCode: 'code', payment: createPaymentProvider({}) }));
  const B = `http://127.0.0.1:${srv.address().port}`;
  const admin = client(B);
  const setup = await admin('POST', '/api/setup', { setupCode: 'code', name: 'Admin', login: 'chef', password: 'Gombe-Kin-2026' , team: TEAM });
  const team = await teamClients(() => client(B), setup.json, admin);
  const orgaPw = (await admin('POST', '/api/users', { name: 'Orga', login: 'orga', role: 'organizer' , documents: ['RCCM'] })).json.temporaryPassword;
  const orga = client(B);
  await orga('POST', '/api/auth/login', { login: 'orga', password: orgaPw });
  await orga('POST', '/api/auth/password', { currentPassword: orgaPw, newPassword: 'Lingwala-77-ok' });

  // Ancien événement (il y a 60 jours) avec des ventes au guichet de l'administration, et un événement récent.
  const old = (await admin('POST', '/api/events', { commissionRatePercent: 10, standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Concert d\'été', venue: 'Stade', eventDate: days(1), endsAt: new Date(Date.parse(days(1)) + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: 100, ownerId: (await admin('GET', '/api/state')).json.users.find(u => u.login === 'orga').id })).json.result;
  const recent = (await admin('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Récent', venue: 'Salle', eventDate: days(-5), endsAt: new Date(Date.parse(days(-5)) + 4 * 3600_000).toISOString(), standardPriceUSD: 5, standardCap: 10 })).json.result;
  let r = await admin('POST', '/api/passes/sell', { eventId: old.id, tierName: 'Standard', holderName: 'Marie Kabila', holderPhone: '+243810000001', quantity: 3 });
  ok(r.status === 200, `[${label}] 3 billets vendus (noms et téléphones des participants)`);
  const passCodes = r.json.result.passes.map(p => p.passCode);
  const st0 = (await admin('GET', '/api/state')).json;
  const p0 = st0.passes.find(p => p.passCode === passCodes[0]);
  r = await admin('POST', '/api/scan', { code: JSON.stringify({ code: p0.passCode, sig: p0.qrSignature.replace('HMAC-SHA256:', '') }), gate: 'A' });
  ok(r.json.result.outcome === 'valid_entry', `[${label}] une entrée scannée`);
  // L'événement « ancien » est vendu et scanné avant son heure de fin (la vente ferme à la fin), puis daté d'il y a 60 jours.
  await admin('PATCH', `/api/events/${old.id}`, { eventDate: days(-60) });

  r = await orga('GET', '/api/archives');
  ok(r.status === 403, `[${label}] organisateur : pas d'accès aux archives`);
  r = await admin('GET', '/api/archives');
  ok(r.status === 200 && r.json.blocked.some(e => e.id === old.id && /solde de 27 \$ à reverser/.test(e.blocker)) && !r.json.archivable.some(e => e.id === recent.id), `[${label}] solde non reversé (27 $) : archivage bloqué ; événement récent non proposé`, r.json);
  r = await admin('POST', `/api/archives/${old.id}`);
  ok(r.status === 409 && /solde/.test(r.json.error), `[${label}] archivage refusé tant que le solde n'est pas reversé`);
  r = await admin('POST', `/api/archives/${recent.id}`);
  ok(r.status === 409 && /moins de 30 jours/.test(r.json.error), `[${label}] événement de moins de 30 jours : archivage refusé`);

  // Solde reversé : archivage possible.
  // 2.8.0 : coordonnées vérifiées, fin signalée par l'organisateur, événement déclaré clos par l'administrateur ;
  // la demande est lancée par l'Admin financier pour l'organisateur et payée par un autre Admin financier.
  const finance2 = await secondFinance(admin, () => client(B), team, `finance2.${label.replace(/\W/g, '').toLowerCase()}`);
  r = await team.finance('POST', '/api/payouts', { eventId: old.id, amountUSD: 1 });
  ok(r.status === 409 && /clôture/.test(r.json.error), `[${label}] pas de reversement avant la clôture`, r.json);
  r = await orga('PUT', '/api/organizer/payout', { method: 'mobile', operator: 'M-Pesa', accountNumber: '0810000002', accountName: 'Orga' });
  ok(r.status === 200, `[${label}] coordonnées de transfert de l'organisateur`, r.json);
  await team.finance('POST', `/api/organizers/${r.json.user.id}/verify-payout`, {});
  await closeForPayout(admin, orga, old.id);
  const payR = await team.finance('POST', '/api/payouts', { eventId: old.id, amountUSD: 27, destinationAccount: '0810000002' });
  ok(payR.status === 201 || payR.status === 200, `[${label}] demande lancée par l'Admin financier`, payR.json);
  const pay = payR.json.result;
  await team.finance('POST', '/api/deposits', { eventId: old.id, amountUSD: 30, reference: 'BORD-ARCH-1' }); // espèces du guichet déposées (2.9.0)
  r = await approveAll(team, pay.id, 'MPESA-1', finance2);
  ok(r.status === 200, `[${label}] reversement validé (Chef d'entreprise, Responsable commercial, administrateur) puis payé par un autre Admin financier`, r.json);
  r = await admin('GET', '/api/archives');
  ok(r.json.archivable.some(e => e.id === old.id && e.passes === 3), `[${label}] solde reversé : événement archivable (3 billets)`);
  const filesBefore = fs.existsSync(path.join(dir, 'archives')) ? fs.readdirSync(path.join(dir, 'archives')).length : 0;
  r = await admin('POST', `/api/archives/${old.id}`);
  ok(r.status === 200 && r.json.result.archived && r.json.result.archived.counts.passes === 3 && r.json.result.archived.counts.used === 1 && r.json.result.archived.totals.grossUSD === 30 && r.json.result.archived.totals.payoutsUSD === 27, `[${label}] archivé : résumé gardé (3 billets, 1 entrée, 30 $ de recette, 27 $ reversés)`, r.json);
  const arch = r.json.result.archived;
  const st = (await admin('GET', '/api/state')).json;
  ok(!st.passes.some(p => p.eventId === old.id) && !st.logs.some(l => l.eventId === old.id) && !st.payouts.some(p => p.eventId === old.id), `[${label}] billets, scans et reversements retirés de la base`);
  ok(st.events.find(e => e.id === old.id)?.archived?.file === arch.file, `[${label}] l'événement reste visible avec son résumé`);
  const files = fs.readdirSync(path.join(dir, 'archives'));
  ok(files.length === filesBefore + 1 && files.includes(arch.file), `[${label}] fichier d'archive écrit : ${arch.file}`);
  const buf = fs.readFileSync(path.join(dir, 'archives', arch.file));
  ok(isEncryptedBuffer(buf) && !buf.includes(Buffer.from('Kabila')), `[${label}] archive chiffrée (TNB_DATA_KEY)`);
  const content = JSON.parse(zlib.gunzipSync(decryptBuffer(buf)).toString('utf8'));
  ok(content.passes.length === 3 && content.passes.every(p => p.holderName === 'Anonyme' && !p.holderPhone) && !JSON.stringify(content).includes('Kabila') && !JSON.stringify(content).includes('243810000001'), `[${label}] données personnelles anonymisées dans l'archive (comptabilité seulement)`);

  // Opérations bloquées sur un événement archivé.
  r = await admin('POST', '/api/scan', { code: JSON.stringify({ code: passCodes[1], sig: 'x' }), gate: 'A' });
  ok(r.json.result.outcome === 'not_found', `[${label}] billet d'un événement archivé : inconnu au portique`);
  for (const [m, u, b] of [['POST', '/api/passes/sell', { eventId: old.id, tierName: 'Standard', holderName: 'X' }], ['PATCH', `/api/events/${old.id}`, { status: 'upcoming' }], ['POST', '/api/payouts', { eventId: old.id, amountUSD: 1, destinationAccount: 'x' }]]) {
    r = await (u === '/api/payouts' ? team.finance : admin)(m, u, b);
    ok(r.status === 409 && /archivé/.test(r.json.error), `[${label}] ${m} ${u.split('/').slice(0, 3).join('/')} refusé : événement archivé`);
  }

  if (dataDir) {
    // Après redémarrage : la base relue ne contient plus les billets archivés.
    await store.close();
    const again = createFileStore(dataDir, { verify: true });
    ok(!again.read().passes.some(p => p.eventId === old.id) && again.read().events.find(e => e.id === old.id).archived.counts.passes === 3, `[${label}] après redémarrage : billets absents, résumé présent`);
    await again.close();
    srv.close();
    return;
  }

  // Fichier modifié : restauration refusée.
  fs.writeFileSync(path.join(dir, 'archives', arch.file), Buffer.concat([buf, Buffer.from('x')]));
  r = await admin('POST', `/api/archives/${old.id}/restore`);
  ok(r.status === 422 && /empreinte/.test(r.json.error), `[${label}] archive modifiée : restauration refusée`);
  fs.writeFileSync(path.join(dir, 'archives', arch.file), buf);
  r = await admin('POST', `/api/archives/${old.id}/restore`);
  ok(r.status === 200 && !r.json.result.archived, `[${label}] restauration de l'archive`, r.json);
  const st2 = (await admin('GET', '/api/state')).json;
  const back = st2.passes.filter(p => p.eventId === old.id);
  ok(back.length === 3 && back.every(p => p.holderName === 'Anonyme') && back.filter(p => p.status === 'used').length === 1 && st2.payouts.some(p => p.id === pay.id), `[${label}] billets, entrée et reversement revenus (noms anonymisés)`);
  r = await admin('POST', '/api/scan', { code: JSON.stringify({ code: p0.passCode, sig: p0.qrSignature.replace('HMAC-SHA256:', '') }), gate: 'A' });
  ok(['fraud_duplicate', 'not_found'].includes(r.json.result.outcome), `[${label}] billet déjà entré (événement clos) : toujours refusé après restauration`);
  srv.close();
}

setDataKey('0123456789abcdef'.repeat(4));
await suite('mémoire', createMemoryStore());
const dd = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-arch-file-'));
await suite('fichier', createFileStore(dd, { verify: true }), dd);
console.log(`\n${passed} vérifications réussies (archivage).`);
process.exit(0);
