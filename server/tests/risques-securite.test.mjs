// 3.10.93 — Correction des risques de l'analyse sécurité : rotation de clé, cookie Secure automatique, 2FA par défaut, proxy,
// sauvegarde des pièces, contrôle des PDF/Office, antivirus, anti-robots, compteurs persistants, CSP.
// Autonome : TNB_VERIFY_TRACKING=1 node server/tests/risques-securite.test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { setDataKey, sealSecret, openSecret, needsRekey, integrityTag, encryptBuffer, decryptBuffer, bufferNeedsRekey, previousKeyCount } from '../auth.mjs';
import { appendAudit, verifyAudit } from '../audit.mjs';
import { sealRecord, checkSeal } from '../fieldcrypto.mjs';
import { signApproval } from '../kolapass.mjs';
import { rekeyDatabase, runRotation } from '../rotation.mjs';
import { createFileStore } from '../store.mjs';
import { createApp } from '../app.mjs';
import { createBackupManager, importPiecesBundle } from '../backups.mjs';
import { createPaymentProvider } from '../payments.mjs';
import { detectPieceType, pdfProblem } from '../pieces.mjs';
import { createClamdScanner } from '../antivirus.mjs';
import { createCaptcha, leadingZeroBits } from '../captcha.mjs';
import { createLimitStore } from '../limits.mjs';
import { toXlsx } from '../exports.mjs';
import { TEAM } from './equipe.mjs';
import { bootApp, check, finish, verifiedOrganizer, client } from './qa-outils.mjs';

const tmp = p => fs.mkdtempSync(path.join(os.tmpdir(), `tnb-${p}-`));
const KA = 'cle-A-'.padEnd(48, 'a'), KB = 'cle-B-'.padEnd(48, 'b');
const quiet = { log() {}, warn() {} };

// =====================================================================
// 1. Trousseau de clés : lecture avec l'ancienne clé, écriture avec la nouvelle
// =====================================================================
setDataKey(KA);
const sealedA = sealSecret('secret-un'), bufA = encryptBuffer(Buffer.from('fichier'));
setDataKey(KB, KA);
check(previousKeyCount() === 1 && openSecret(sealedA) === 'secret-un' && needsRekey(sealedA), 'rotation : une valeur chiffrée avec l\'ancienne clé se lit, et est signalée « à ré-écrire »');
check(!needsRekey(sealSecret('x')) && decryptBuffer(bufA).toString() === 'fichier' && bufferNeedsRekey(bufA) && !bufferNeedsRekey(encryptBuffer(Buffer.from('y'))), 'rotation : les nouvelles écritures utilisent la clé courante ; les fichiers de l\'ancienne clé se lisent');
setDataKey(KB);
let threw = false; try { openSecret(sealedA); } catch { threw = true; }
check(threw && previousKeyCount() === 0, 'ancienne clé retirée : l\'ancienne valeur n\'est plus lisible');

// =====================================================================
// 2. Ré-écriture des sceaux, validations et journal d'audit
// =====================================================================
setDataKey(KA);
const mkDb = () => {
  const db = { orders: [{ id: 'o1', userId: 'u', eventId: 'e', tierName: 't', quantity: 1, unitPriceUSD: 5, totalUSD: 5, currency: 'USD', amount: 5, method: 'm', createdAt: 'x' }, { id: 'o2', userId: 'u', eventId: 'e', tierName: 't', quantity: 2, unitPriceUSD: 5, totalUSD: 10, currency: 'USD', amount: 10, method: 'm', createdAt: 'y' }], payouts: [], transfers: [], audit: [], secret: sealSecret('cle-signature'), users: [{ id: 'u1', totpSecret: sealSecret('JBSWY3DPEHPK3PXP') }] };
  for (const o of db.orders) sealRecord('orders', o);
  const p = { id: 'p1', approvals: [] };
  p.approvals.push(signApproval(p, { step: 'ceo_approved', role: 'ceo', byId: 'u1', decision: 'approved', at: 't1' }));
  p.approvals.push(signApproval(p, { step: 'commercial_approved', role: 'commercial', byId: 'u2', decision: 'approved', at: 't2' }));
  db.payouts.push(p);
  for (let i = 0; i < 5; i++) appendAudit(db, { id: 'u1', name: 'Admin', role: 'admin' }, `Action ${i}`, `détail ${i}`);
  return db;
};
let db = mkDb();
setDataKey(KB, KA);
check(!checkSeal('orders', db.orders[0]) && !verifyAudit(db).ok, 'avant ré-écriture : les sceaux et le journal de l\'ancienne clé ne sont pas valides avec la nouvelle');
let rep = rekeyDatabase(db);
check(rep.secrets === 2 && rep.seals === 2 && rep.approvals === 2 && rep.audit === 5 && rep.problems.length === 0, 'ré-écriture : secrets, sceaux, validations et lignes du journal renouvelés', rep);
setDataKey(KB);
check(checkSeal('orders', db.orders[0]) && checkSeal('orders', db.orders[1]), 'après rotation : sceaux des commandes valides avec la seule clé courante');
const p1 = db.payouts[0];
check(signApproval({ ...p1, approvals: [p1.approvals[0]] }, p1.approvals[1]).sig === p1.approvals[1].sig, 'après rotation : la chaîne des validations est celle de la clé courante');
check(verifyAudit(db).ok && db.audit.length === 5 && openSecret(db.secret) === 'cle-signature', 'après rotation : journal d\'audit vérifié, secrets lisibles');
// Falsifications faites AVANT la rotation : jamais « réparées »
setDataKey(KA); db = mkDb(); db.orders[0].amount = 999; db.audit[2].action = 'Action truquée';
setDataKey(KB, KA);
rep = rekeyDatabase(db);
setDataKey(KB);
check(!checkSeal('orders', db.orders[0]) && checkSeal('orders', db.orders[1]), 'commande modifiée avant la rotation : son sceau reste invalide (pas de « blanchiment »)');
check(!verifyAudit(db).ok && rep.problems.length >= 2 && rep.audit === 0, 'journal déjà falsifié : rien n\'est ré-écrit, le problème est signalé', rep.problems);

// =====================================================================
// 3. Rotation complète au démarrage : base fichier, pièces, sauvegardes
// =====================================================================
setDataKey(KA);
const dir = tmp('rot'), bdir = path.join(dir, 'sauv'), pdir = path.join(dir, 'pieces');
let store = createFileStore(dir);
let backups = createBackupManager({ store, dir: bdir, piecesDir: pdir });
let ctx = await bootApp({ payment: createPaymentProvider({}), store, backups, piecesDir: pdir });
const orga = await verifiedOrganizer(ctx);
const ACCOUNT = store.read().users.find(u => u.id === orga.id).payoutInfo.accountNumber;
const pdf = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n% RCCM-ROTATION\ntrailer<</Root 1 0 R>>\n%%EOF\n');
let r = await ctx.admin('POST', `/api/pieces/for/${orga.id}`, { kind: 'registre', name: 'rccm.pdf', data: pdf.toString('base64') });
check(r.status === 201, 'pièce déposée avant la rotation', r.json);
const pieceId = r.json.piece.id;
const bk = await backups.create('manuel', 'test');
check(bk.encrypted && bk.pieces?.count === 1 && fs.existsSync(path.join(bdir, 'pieces', `${pieceId}.bin`)), 'sauvegarde chiffrée + copie du fichier chiffré de la pièce (hors base)');
ctx.srv.close(); await store.close();

setDataKey(KB, KA);
store = createFileStore(dir);
const out = await runRotation(store, [bdir], quiet);
check(out && out.clean && out.secrets >= 1 && out.files >= 1, 'rotation au démarrage : terminée sans problème', out);
await store.close();
setDataKey(KB); // ancienne clé retirée
store = createFileStore(dir);
const snap = fs.readFileSync(path.join(dir, 'kolapass.json'), 'utf8');
const encs = snap.match(/enc1:[A-Za-z0-9_-]+/g) || [];
check(encs.length > 3 && encs.every(v => !needsRekey(v)), `la photographie de la base ne contient plus que la nouvelle clé (${encs.length} valeurs)`);
check(store.read().users.find(u => u.id === orga.id).payoutInfo.accountNumber === ACCOUNT && verifyAudit(store.read()).ok, 'données lisibles avec la seule nouvelle clé ; journal d\'audit intact');
const bk3 = createBackupManager({ store, dir: bdir, piecesDir: pdir });
check(!bufferNeedsRekey(fs.readFileSync(path.join(bdir, bk.name))) && (await bk3.load(bk.name)).users.length > 0, 'ancienne sauvegarde chiffrée : ré-écrite et lisible avec la seule nouvelle clé');
const srv3 = await new Promise(rs => { const s = http.createServer(createApp({ store, setupCode: 'x', trustProxy: true, payment: createPaymentProvider({}), piecesDir: pdir })); s.listen(0, '127.0.0.1', () => rs(s)); });
const c3 = client(`http://127.0.0.1:${srv3.address().port}`);
await c3('POST', '/api/auth/login', { login: 'chef', password: 'Gombe-Kin-2026' });
const file3 = await fetch(`http://127.0.0.1:${srv3.address().port}/api/pieces/${pieceId}/file`, { headers: { Cookie: c3.cookie(), 'X-Requested-With': 'kolapass' } });
check(file3.status === 200 && Buffer.from(await file3.arrayBuffer()).equals(pdf), 'pièce justificative toujours lisible après la rotation (seule sa clé a été ré-écrite)');
srv3.close();

// =====================================================================
// 4. Sauvegarde des pièces : copie, export, restauration, nettoyage
// =====================================================================
setDataKey(KB);
const d4 = tmp('pcs'), b4 = path.join(d4, 'sauv'), p4 = path.join(d4, 'pieces');
const st4 = createFileStore(d4);
const bm4 = createBackupManager({ store: st4, dir: b4, piecesDir: p4 });
const c4 = await bootApp({ payment: createPaymentProvider({}), store: st4, backups: bm4, piecesDir: p4 });
const o4 = await verifiedOrganizer(c4);
r = await c4.admin('POST', `/api/pieces/for/${o4.id}`, { kind: 'nif', name: 'nif.pdf', data: pdf.toString('base64') });
const pid4 = r.json.piece.id;
r = await c4.admin('POST', '/api/backups', { note: 'avec pièces' });
const name4 = r.json.backup.name;
check(r.status === 201 && r.json.backup.pieces?.count === 1, 'sauvegarde manuelle : le nombre de pièces est noté', r.json.backup);
const list4 = (await c4.admin('GET', '/api/backups')).json.backups;
check(list4[0].pieces?.count === 1, 'la liste des sauvegardes indique les pièces');
const conf = await c4.admin('POST', '/api/auth/confirm', { password: 'Gombe-Kin-2026' });
const bundleRes = await fetch(`${c4.B}/api/backups/${name4}/pieces`, { headers: { Cookie: c4.admin.cookie(), 'X-Requested-With': 'kolapass' } });
const bundle = Buffer.from(await bundleRes.arrayBuffer());
check(bundleRes.status === 200 && bundle.subarray(0, 6).toString() === 'TNBPB1' && !bundle.includes('RCCM'), 'export hors serveur des pièces : fichier chiffré, sans contenu lisible', { status: bundleRes.status, conf: conf.status });
const dBundle = tmp('imp');
check(importPiecesBundle(bundle, dBundle) === 1 && fs.existsSync(path.join(dBundle, `${pid4}.bin`)), 'import de l\'export : la pièce est remise dans un coffre vide');
fs.rmSync(path.join(p4, `${pid4}.bin`));
r = await c4.admin('POST', `/api/backups/${name4}/restore`, {});
check(r.status === 200 && fs.existsSync(path.join(p4, `${pid4}.bin`)) && r.json.pieces?.restored === 1, 'restauration : le fichier de la pièce manquant dans le volume est remis depuis la copie', r.json);
await c4.admin('POST', '/api/auth/login', { login: 'chef', password: 'Gombe-Kin-2026' }); // la restauration ferme les sessions
await c4.admin('POST', '/api/auth/confirm', { password: 'Gombe-Kin-2026' });
r = await c4.admin('DELETE', `/api/backups/${name4}`);
check(r.status === 200, 'sauvegarde supprimée');
bm4.prune();
const keep4 = fs.readdirSync(path.join(b4, 'pieces'));
check(keep4.length === 0 || !keep4.includes(`${pid4}.bin`) || (await bm4.list()).some(b => b.pieces?.count), 'copies de pièces sans sauvegarde qui les référence : nettoyées');
c4.srv.close(); await st4.close();

// =====================================================================
// 5. Cookie « Secure » automatique, HSTS, proxy à plusieurs sauts
// =====================================================================
const c5 = await bootApp({ payment: createPaymentProvider({}), secureCookies: false, trustProxyHops: 2 });
const login = (hdrs = {}) => fetch(`${c5.B}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'kolapass', ...hdrs }, body: JSON.stringify({ login: 'chef', password: 'Gombe-Kin-2026' }) });
let lr = await login({ 'X-Forwarded-For': '9.9.9.1', 'X-Forwarded-Proto': 'https' });
check(/; Secure/.test(lr.headers.get('set-cookie') || '') && /max-age=31536000/.test(lr.headers.get('strict-transport-security') || ''), 'requête arrivée en HTTPS (en-tête du proxy) : cookie « Secure » + HSTS, sans COOKIE_SECURE');
lr = await login({ 'X-Forwarded-For': '9.9.9.2' });
check(!/; Secure/.test(lr.headers.get('set-cookie') || '') && !lr.headers.get('strict-transport-security'), 'requête en http simple (réseau local) : pas de « Secure » (la connexion resterait impossible)');
lr = await login({ 'X-Forwarded-For': '1.2.3.4, 5.6.7.8, 10.0.0.1' });
const aud = (await c5.admin('GET', '/api/audit?action=Connexion')).json;
check(aud.items?.[0]?.ip === '5.6.7.8', 'deux proxys de confiance : l\'adresse retenue est celle ajoutée par le premier proxy, pas celle écrite par le client', aud.items?.[0]?.ip);
c5.srv.close();

// =====================================================================
// 6. Démarrage réel : réglages sûrs par défaut
// =====================================================================
const startReal = (env, port) => new Promise((resolve, reject) => {
  const d = tmp('boot');
  const p = spawn(process.execPath, ['server/index.mjs', '--production'], { cwd: new URL('../..', import.meta.url).pathname, env: { PATH: process.env.PATH, PORT: String(port), HOST: '127.0.0.1', DATA_DIR: d, DIST_DIR: d, SETUP_CODE: 'code-qa-risques', PAYMENT_PROVIDER: 'simulation', VERIFICATION: 'off', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  let o = ''; p.stdout.on('data', x => { o += x; }); p.stderr.on('data', x => { o += x; }); p.log = () => o;
  const t0 = Date.now();
  const tick = async () => { try { const x = await fetch(`http://127.0.0.1:${port}/api/health`); if (x.ok) return resolve(p); } catch { /* pas prêt */ } if (p.exitCode !== null || Date.now() - t0 > 25000) return reject(new Error(o)); setTimeout(tick, 150); };
  tick();
});
const base = 4300 + Math.floor(Math.random() * 400);
let sp = await startReal({ PUBLIC_URL: 'https://billets.exemple.cd' }, base);
check(/2FA obligatoire/.test(sp.log()) && /cookie Secure/.test(sp.log()) && /proxy reconnu/.test(sp.log()), 'exploitation sans REQUIRE_2FA / COOKIE_SECURE / TRUST_PROXY : 2FA obligatoire, cookie Secure et proxy reconnus d\'office', sp.log());
const su = await fetch(`http://127.0.0.1:${base}/api/setup`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'kolapass' }, body: JSON.stringify({ setupCode: 'code-qa-risques', name: 'Admin', login: 'chef', password: 'Gombe-Kin-2026', team: TEAM }) });
const cookie = (su.headers.get('set-cookie') || '').split(';')[0];
check(/; Secure/.test(su.headers.get('set-cookie') || ''), 'cookie de session « Secure » (PUBLIC_URL en https)');
const me = await (await fetch(`http://127.0.0.1:${base}/api/auth/me`, { headers: { Cookie: cookie, 'X-Requested-With': 'kolapass' } })).json();
check(me.user?.mustSetup2fa === true, 'l\'administrateur doit activer la double authentification (obligatoire par défaut)', me);
sp.kill(); await new Promise(rs => sp.on('exit', rs));
sp = await startReal({ REQUIRE_2FA: 'false', RAILWAY_ENVIRONMENT: 'production' }, base + 1);
check(/2FA facultative/.test(sp.log()) && /Railway/.test(sp.log()) && /Secure si HTTPS détecté/.test(sp.log()), 'REQUIRE_2FA=false respecté ; Railway reconnu automatiquement (proxy)', sp.log());
sp.kill(); await new Promise(rs => sp.on('exit', rs));

// =====================================================================
// 7. Contrôle des PDF et des documents Office
// =====================================================================
const pdfWith = body => Buffer.from(`%PDF-1.5\n1 0 obj\n<< /Type /Catalog >>\nendobj\n${body}\ntrailer << /Root 1 0 R >>\n%%EOF\n`);
const objstm = text => { const z = zlib.deflateSync(Buffer.from(text)); return Buffer.concat([Buffer.from(`4 0 obj\n<< /Type /ObjStm /N 1 /First 4 /Filter /FlateDecode /Length ${z.length} >>\nstream\n`), z, Buffer.from('\nendstream\nendobj\n')]); };
check(detectPieceType(pdfWith('')).mime === 'application/pdf', 'PDF simple accepté');
check(detectPieceType(pdfWith('2 0 obj << /S /JavaScript /JS (app.alert(1)) >> endobj')).error, 'PDF avec /JavaScript refusé');
check(detectPieceType(pdfWith('2 0 obj << /S /Java#53cript /JS (x) >> endobj')).error, 'PDF avec nom codé (/Java#53cript) refusé');
check(detectPieceType(pdfWith('2 0 obj << /Type /Action /S /Launch /F (cmd.exe) >> endobj')).error, 'PDF /Launch refusé');
check(detectPieceType(pdfWith('2 0 obj << /Type /EmbeddedFile >> endobj')).error, 'PDF avec fichier incorporé refusé');
check(detectPieceType(Buffer.concat([pdfWith(''), objstm('1 0 << /S /JavaScript /JS (x) >>')])).error, 'PDF avec script caché dans un flux d\'objets COMPRESSÉ refusé');
check(detectPieceType(Buffer.concat([pdfWith(''), objstm('1 0 << /Type /Pages /Count 0 >>')])).mime === 'application/pdf', 'PDF moderne à flux d\'objets compressés, sans danger : accepté');
check(/protégé/.test(pdfProblem(pdfWith('5 0 obj << /Filter /Standard >> endobj\ntrailer << /Encrypt 5 0 R >>'))), 'PDF chiffré (non contrôlable) refusé');
const noise = crypto.randomBytes(4 * 1024 * 1024);
check(detectPieceType(Buffer.concat([pdfWith(''), Buffer.from('5 0 obj << /Length 9 >>\nstream\n'), noise, Buffer.from(' /JS x /AA y /Launc /JavaScrip\nendstream\n')])).mime === 'application/pdf', 'scan de 4 Mo de données d\'image : aucun faux positif (/JS et /AA sans valeur ignorés)');

const crc = b => zlib.crc32 ? zlib.crc32(b) : 0;
function zip(entries) { // entries : [nom, taille déclarée?]
  const parts = [], central = [];
  let off = 0;
  for (const [name, declared] of entries) {
    const nm = Buffer.from(name), data = Buffer.from('x');
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt32LE(crc(data), 14); lh.writeUInt32LE(1, 18); lh.writeUInt32LE(1, 22); lh.writeUInt16LE(nm.length, 26);
    parts.push(lh, nm, data);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt32LE(crc(data), 16); ch.writeUInt32LE(1, 20); ch.writeUInt32LE(declared ?? 1, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
    central.push(ch, nm);
    off += 30 + nm.length + 1;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, end]);
}
check(detectPieceType(zip([['[Content_Types].xml'], ['word/document.xml']])).ext === 'docx', 'Word (.docx) sans macros accepté');
check(detectPieceType(toXlsx('Essai', ['A'], [[1]])).ext === 'xlsx', 'Excel (.xlsx) généré accepté');
check(detectPieceType(zip([['[Content_Types].xml'], ['word/document.xml'], ['word/vbaProject.bin']])).error, 'Word avec macros (vbaProject.bin) refusé');
check(detectPieceType(zip([['[Content_Types].xml'], ['word/document.xml'], ['word/embeddings/oleObject1.bin']])).error, 'Word avec objet incorporé refusé');
check(detectPieceType(zip([['[Content_Types].xml'], ['word/document.xml'], ['word/../../evil.exe']])).error, 'archive Office avec chemin piégé ou programme refusée');
check(detectPieceType(zip([['[Content_Types].xml'], ['word/document.xml', 400 * 1024 * 1024]])).error, 'archive Office « bombe » (400 Mo décompressés) refusée');
check(detectPieceType(Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.from('_VBA_PROJECT', 'utf16le'), Buffer.alloc(64)])).error, 'ancien .doc avec macros refusé');

// =====================================================================
// 8. Antivirus (faux clamd) : infecté refusé, panne tolérée ou non
// =====================================================================
const clam = net.createServer(sock => {
  let buf = Buffer.alloc(0);
  sock.on('data', d => { buf = Buffer.concat([buf, d]); if (buf.subarray(-4).equals(Buffer.alloc(4)) && buf.length > 14) sock.end(buf.includes('EICAR-TEST') ? 'stream: Eicar-Signature FOUND\0' : 'stream: OK\0'); });
});
await new Promise(rs => clam.listen(0, '127.0.0.1', rs));
const clamPort = clam.address().port;
const mkApp = async av => { const x = await bootApp({ payment: createPaymentProvider({}), piecesDir: tmp('av'), antivirus: av }); x.o = await verifiedOrganizer(x); return x; };
const docx = extra => zip([['[Content_Types].xml'], ['word/document.xml'], ...(extra ? [[extra]] : [])]);
let a = await mkApp(createClamdScanner({ host: '127.0.0.1', port: clamPort }));
r = await a.admin('POST', `/api/pieces/for/${a.o.id}`, { kind: 'autre', name: 'ok.pdf', data: pdf.toString('base64') });
check(r.status === 201, 'antivirus : fichier sain accepté');
r = await a.admin('POST', `/api/pieces/for/${a.o.id}`, { kind: 'autre', name: 'virus.pdf', data: Buffer.concat([pdf, Buffer.from('EICAR-TEST')]).toString('base64') });
check(r.status === 422 && /malveillant/.test(r.json.error) && (await a.admin('GET', `/api/pieces/for/${a.o.id}`)).json.pieces.length === 1, 'antivirus : fichier infecté refusé, rien de conservé', r.json);
a.srv.close();
clam.close();
a = await mkApp(createClamdScanner({ host: '127.0.0.1', port: clamPort, required: true }));
r = await a.admin('POST', `/api/pieces/for/${a.o.id}`, { kind: 'autre', name: 'ok.pdf', data: pdf.toString('base64') });
check(r.status === 503, 'antivirus en panne + CLAMAV_REQUIRED : dépôt refusé', r.status);
a.srv.close();
a = await mkApp(createClamdScanner({ host: '127.0.0.1', port: clamPort, required: false }));
r = await a.admin('POST', `/api/pieces/for/${a.o.id}`, { kind: 'autre', name: 'ok.pdf', data: pdf.toString('base64') });
check(r.status === 201, 'antivirus en panne, non obligatoire : dépôt accepté (avertissement au journal)');
a.srv.close();

// =====================================================================
// 9. Anti-robots (preuve de travail) sur le contact et le chat
// =====================================================================
const cap = createCaptcha({ bits: 10 });
const c9 = await bootApp({ payment: createPaymentProvider({}), captcha: cap });
const V = client(c9.B, '203.0.113.50');
const solve = ch => { for (let n = 0; ; n++) if (leadingZeroBits(crypto.createHash('sha256').update(`${ch.token}:${n}`).digest()) >= ch.bits) return { token: ch.token, counter: n }; };
const msg = { name: 'Visiteur Test', email: 'v@example.cd', topic: 'Autre', message: 'Bonjour, une question sur un billet.' };
r = await V('POST', '/api/public/contact', msg);
check(r.status === 400 && /anti-robot/.test(r.json.error), 'contact sans vérification anti-robot : refusé');
let ch = (await V('GET', '/api/public/captcha')).json;
check(ch.required === true && ch.bits === 10 && ch.token.length < 120, 'défi remis (signé, court)');
const proof = solve(ch);
r = await V('POST', '/api/public/contact', { ...msg, captcha: proof });
check(r.status === 201, 'contact avec une preuve de travail valable : accepté', r.json);
r = await V('POST', '/api/public/contact', { ...msg, captcha: proof });
check(r.status === 400 && /déjà utilisée/.test(r.json.error), 'même preuve rejouée : refusée');
ch = (await V('GET', '/api/public/captcha')).json;
r = await V('POST', '/api/public/contact', { ...msg, captcha: { token: ch.token, counter: 0 === solve(ch).counter ? 1 : 0 } });
check(r.status === 400, 'preuve fausse : refusée');
r = await V('POST', '/api/public/contact', { ...msg, captcha: { token: ch.token.replace(/.$/, c => (c === 'a' ? 'b' : 'a')), counter: 1 } });
check(r.status === 400 && /invalide/.test(r.json.error), 'défi falsifié : refusé');
r = await V('POST', '/api/public/chat', { name: 'Marie Kasa', text: 'Bonjour' });
check(r.status === 400, 'chat sans vérification : refusé');
r = await V('POST', '/api/public/chat', { name: 'Marie Kasa', text: 'Bonjour', captcha: solve((await V('GET', '/api/public/captcha')).json) });
check(r.status === 201 && r.json.id, 'chat avec preuve valable : ouvert');
const off = await bootApp({ payment: createPaymentProvider({}) });
check((await client(off.B)('GET', '/api/public/captcha')).json.required === false, 'sans réglage : aucune vérification demandée (essais, développement)');
c9.srv.close(); off.srv.close();

// =====================================================================
// 10. Compteurs anti-abus conservés d'un redémarrage à l'autre
// =====================================================================
const lf = path.join(tmp('lim'), 'limites.json');
const m1 = new Map([['chef|1.2.3.4', { n: 4, until: Date.now() + 600_000, t: Date.now() }], ['vieux', { n: 9, until: 0, t: Date.now() - 7200_000 }]]);
const m2 = new Map([['5.6.7.8', { n: 3, t: Date.now() }]]);
const ls = createLimitStore(lf, { loginFails: m1, ipSignups: m2 });
check(ls.save() && fs.statSync(lf).mode % 512 === 0o600 && !fs.readFileSync(lf).includes('1.2.3.4'), 'compteurs enregistrés (droits 0600), adresses IP chiffrées sur le disque');
const n1 = new Map(), n2 = new Map();
const loaded = createLimitStore(lf, { loginFails: n1, ipSignups: n2 }).load();
check(loaded === 2 && n1.get('chef|1.2.3.4').n === 4 && n2.get('5.6.7.8').n === 3 && !n1.has('vieux'), 'après redémarrage : les compteurs récents sont repris, les périmés abandonnés');
const d10 = tmp('lim2'), lf2 = path.join(d10, 'limites.json');
const c10 = await bootApp({ payment: createPaymentProvider({}), limitsFile: lf2 });
for (let i = 0; i < 3; i++) await client(c10.B, '198.18.0.9')('POST', '/api/auth/login', { login: 'chef', password: 'mauvais-mot-de-passe-1' });
c10.srv.close();
const handlerCheck = createApp({ store: c10.store, setupCode: 'x', limitsFile: lf2 });
handlerCheck.flushLimits();
check(fs.existsSync(lf2), 'arrêt : les compteurs sont enregistrés (flushLimits)');
handlerCheck.flushLimits();

// =====================================================================
// 11. Politique de sécurité du contenu : plus de style « inline » en balise
// =====================================================================
const dist = tmp('dist'); fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html><html><head></head><body></body></html>');
const c11 = await bootApp({ payment: createPaymentProvider({}), distDir: dist });
const csp = (await fetch(`${c11.B}/`)).headers.get('content-security-policy') || '';
check(!/style-src(?:-elem)? [^;]*unsafe-inline/.test(csp) && /style-src-elem 'self'/.test(csp) && /style-src-attr 'unsafe-inline'/.test(csp) && !/script-src[^;]*unsafe/.test(csp), 'CSP : balises <style> refusées, attributs style permis, scripts toujours limités à \'self\'', csp);
c11.srv.close();
for (const f of ['src/components/FairePart.tsx', 'src/components/HostSpace.tsx']) check(!/<style>[{$]|<\/style>/.test(fs.readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8')), `${f} : plus de balise <style> dans le rendu`);
check(!/<style>[{$]|<\/style>/.test(fs.readFileSync(new URL('../../src/utils/print.ts', import.meta.url), 'utf8')), 'fenêtre d\'impression : feuille construite, plus de balise <style>');

finish();
