// QA : disque plein RÉEL (tmpfs de petite taille) sous le stockage fichier.
// Sous Linux, write(2) sur un disque presque plein écrit PARTIELLEMENT et renvoie le nombre d'octets écrits
// (sans erreur) ; fs.writeSync le renvoie sans lever d'exception. On vérifie qu'aucune opération confirmée
// (HTTP 200) n'est perdue, que le fichier de données reste lisible et que le serveur redémarre.
// Nécessite root (mount -t tmpfs) ; sinon le test est sauté.
// Autonome : TNB_VERIFY_TRACKING=1 node server/tests/qa-disque-plein.test.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { check, finish, client, startServer, kill9, sleep } from './qa-outils.mjs';
import { TEAM } from './equipe.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-qa-plein-'));
function mountTmpfs(dir, size) {
  fs.mkdirSync(dir, { recursive: true });
  try { execFileSync('mount', ['-t', 'tmpfs', '-o', `size=${size}`, 'tmpfs', dir], { stdio: 'pipe' }); return true; } catch { return false; }
}
const umount = dir => { try { execFileSync('umount', ['-l', dir], { stdio: 'pipe' }); } catch { /* déjà démonté */ } };
const freeBytes = dir => { const s = fs.statfsSync(dir); return s.bavail * s.bsize; };
/** Remplit le disque jusqu'à n'y laisser que `leave` octets. */
function fill(dir, leave, name = 'remplissage.bin') {
  const f = path.join(dir, name);
  const fd = fs.openSync(f, 'a');
  try {
    let free = freeBytes(dir);
    const chunk = Buffer.alloc(64 * 1024, 0x61);
    while (free > leave) {
      const n = Math.min(chunk.length, free - leave);
      try { fs.writeSync(fd, chunk, 0, n); } catch { break; }
      free = freeBytes(dir);
    }
  } finally { fs.closeSync(fd); }
  return f;
}

// ---------------------------------------------------------------------------
// A. Serveur réel : ventes au guichet pendant que le disque se remplit, puis kill -9 et redémarrage
// ---------------------------------------------------------------------------
const mnt = path.join(root, 'disque');
if (!mountTmpfs(mnt, '6m')) {
  console.log('⚠ montage tmpfs impossible (root requis) : test du disque plein RÉEL sauté.');
  process.exit(0);
}
process.on('exit', () => { umount(mnt); umount(path.join(root, 'disque2')); });
const dataDir = path.join(mnt, 'data');
let s = await startServer(dataDir, { BACKUP_DIR: path.join(root, 'sauvegardes-ailleurs') });
let a = client(s.base, '192.0.2.10');
let r = await a('POST', '/api/setup', { setupCode: 'code-qa-crash', name: 'Admin', login: 'chef', password: 'Gombe-Kin-2026', team: TEAM });
check(r.status === 201, 'installation sur le petit disque', r.json);
const ev = (await a('POST', '/api/events', { standardGates: ['Porte 0', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4', 'Porte 5', 'Porte 6', 'Porte 7', 'Porte 8', 'Porte 9', 'Porte 10', 'Porte 11', 'Porte 12', 'Porte 13', 'Porte 14', 'Porte A', 'Porte B', 'Porte H'], title: 'Disque plein', venue: 'Salle', eventDate: new Date(Date.now() + 9e8).toISOString(), endsAt: new Date(Date.parse(new Date(Date.now() + 9e8).toISOString()) + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: 5000 })).json.result;
const filler = fill(mnt, 24 * 1024); // il reste ~24 Ko
const acked = [];
let refused = 0, other = 0;
const longName = 'Client avec un nom suffisamment long pour remplir vite le journal '.repeat(2).slice(0, 100);
for (let i = 0; i < 400; i++) {
  r = await a('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: `${longName} ${i}`, quantity: 3 });
  if (r.status === 200) acked.push(...r.json.result.passes.map(p => p.passCode));
  else if (r.status === 503) { refused++; if (refused > 3) break; }
  else { other++; console.log("  statut", r.status, JSON.stringify(r.json).slice(0, 200)); if (other > 3) break; }
}
const health = await fetch(`${s.base}/api/health`).then(x => x.status).catch(() => 'injoignable');
console.log(`  ${acked.length} billets confirmés, ${refused} refus 503, ${other} autres ; /api/health → ${health} ; libre : ${freeBytes(mnt)} o`);
check(acked.length > 0 && refused > 0, 'disque plein : le serveur finit par refuser les ventes (503) au lieu de tout confirmer');
await kill9(s);
fs.rmSync(filler, { force: true }); // l'administrateur libère de la place
s = await startServer(dataDir, { BACKUP_DIR: path.join(root, 'sauvegardes-ailleurs') });
const started = s.exitCode === null;
check(started, 'après le disque plein + coupure : le serveur redémarre', s.log().slice(-800));
if (started) {
  a = client(s.base, '192.0.2.11');
  await a('POST', '/api/auth/login', { login: 'chef', password: 'Gombe-Kin-2026' });
  const st = (await a('GET', '/api/state')).json;
  const have = new Set((st?.passes || []).map(p => p.passCode));
  const lost = acked.filter(c => !have.has(c));
  check(lost.length === 0, `aucune vente confirmée perdue (${lost.length} billet(s) confirmé(s) introuvable(s) sur ${acked.length})`, lost.slice(0, 5));
  const tier = st?.events?.find(e => e.id === ev.id)?.tiers[0];
  check(tier && tier.sold === (st.passes || []).filter(p => p.eventId === ev.id).length, `compteur de places cohérent après redémarrage (sold ${tier?.sold})`);
  if (/dernière ligne incomplète ignorée/.test(s.log())) console.log('  (journal : dernière ligne incomplète ignorée au démarrage)');
  await kill9(s);
} else {
  console.log(`  journal :\n${s.log().slice(-600)}`);
}
// Le journal ne doit contenir que des lignes JSON complètes (une écriture partielle confirmée = ligne coupée).
const jf = path.join(dataDir, 'kolapass.journal');
if (fs.existsSync(jf) && !started) {
  const lines = fs.readFileSync(jf, 'utf8').split('\n').filter(Boolean);
  const bad = lines.filter(l => { try { JSON.parse(l); return false; } catch { return true; } });
  check(bad.length === 0, `journal : ${bad.length} ligne(s) illisible(s) sur ${lines.length}`, bad.map(l => l.slice(0, 80) + '…' + l.slice(-60)));
}

// ---------------------------------------------------------------------------
// A2. Même chose, mais la place est libérée SANS redémarrer : les ventes reprennent, puis coupure (kill -9)
// ---------------------------------------------------------------------------
{
  const mntA2 = path.join(root, 'disqueA2');
  mountTmpfs(mntA2, '6m');
  process.on('exit', () => umount(mntA2));
  const dA2 = path.join(mntA2, 'data');
  let sA = await startServer(dA2, { BACKUP_DIR: path.join(root, 'sauvegardes-a2') });
  let cA = client(sA.base, '192.0.2.20');
  await cA('POST', '/api/setup', { setupCode: 'code-qa-crash', name: 'Admin', login: 'chef', password: 'Gombe-Kin-2026', team: TEAM });
  const eA = (await cA('POST', '/api/events', { standardGates: ['Porte 0', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4', 'Porte 5', 'Porte 6', 'Porte 7', 'Porte 8', 'Porte 9', 'Porte 10', 'Porte 11', 'Porte 12', 'Porte 13', 'Porte 14', 'Porte A', 'Porte B', 'Porte H'], title: 'Disque plein 2', venue: 'Salle', eventDate: new Date(Date.now() + 9e8).toISOString(), endsAt: new Date(Date.parse(new Date(Date.now() + 9e8).toISOString()) + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: 5000 })).json.result;
  const fA = fill(mntA2, 24 * 1024);
  const ackA = [];
  let n503 = 0;
  for (let i = 0; i < 400 && n503 < 2; i++) {
    r = await cA('POST', '/api/passes/sell', { eventId: eA.id, tierName: 'Standard', holderName: `${longName} ${i}`, quantity: 3 });
    if (r.status === 200) ackA.push(...r.json.result.passes.map(p => p.passCode)); else if (r.status === 503) n503++;
  }
  fs.rmSync(fA, { force: true }); // place libérée : le stockage se rétablit tout seul (nouvel essai)
  for (let i = 0; i < 40; i++) { if ((await fetch(`${sA.base}/api/health`)).status === 200) break; await sleep(500); }
  for (let i = 0; i < 5; i++) {
    r = await cA('POST', '/api/passes/sell', { eventId: eA.id, tierName: 'Standard', holderName: `Après rétablissement ${i}` });
    if (r.status === 200) ackA.push(...r.json.result.passes.map(p => p.passCode));
  }
  await kill9(sA);
  sA = await startServer(dA2, { BACKUP_DIR: path.join(root, 'sauvegardes-a2') });
  const up = sA.exitCode === null;
  check(up, 'disque plein puis place libérée sans redémarrage, puis coupure : le serveur redémarre', sA.log().slice(-400));
  if (up) {
    cA = client(sA.base, '192.0.2.21');
    await cA('POST', '/api/auth/login', { login: 'chef', password: 'Gombe-Kin-2026' });
    const have = new Set(((await cA('GET', '/api/state')).json?.passes || []).map(p => p.passCode));
    const lostA = ackA.filter(c => !have.has(c));
    check(lostA.length === 0, `… et aucune vente confirmée n'est perdue (${lostA.length}/${ackA.length} perdue(s))`, lostA.slice(0, 5));
    await kill9(sA);
  }
}

// ---------------------------------------------------------------------------
// B. Repli du journal (photographie kolapass.json) sur un disque plein : la photographie précédente doit survivre
// ---------------------------------------------------------------------------
const mnt2 = path.join(root, 'disque2');
mountTmpfs(mnt2, '4m');
const d2 = path.join(mnt2, 'data');
const { createFileStore, loadFileDb } = await import('../store.mjs');
const st2 = createFileStore(d2, { verify: false });
await st2.write(d => {
  for (let i = 0; i < 3000; i++) d.passes.unshift({ id: `p${i}`, passCode: `E01-${String(i).padStart(8, '0')}`, eventId: 'e1', holderName: `Participant numéro ${i} avec un nom assez long`, status: 'valid' });
});
st2.flush(); // photographie complète (≈ 400 Ko) + copie du jour
const snapSize = fs.statSync(path.join(d2, 'kolapass.json')).size;
await st2.write(d => { d.passes[0].status = 'used'; d.passes[0].checkedInAt = new Date().toISOString(); }); // ligne de journal confirmée
const f2 = fill(mnt2, Math.floor(snapSize / 3)); // pas assez de place pour une nouvelle photographie complète
let compactErr = null;
try { st2.flush(); } catch (e) { compactErr = e; } // repli (arrêt du serveur, repli périodique, journal > 16 Mo)
console.log(`  repli sur disque plein : ${compactErr ? `erreur levée (${compactErr.code || compactErr.message})` : 'AUCUNE erreur levée'} ; kolapass.json = ${fs.statSync(path.join(d2, 'kolapass.json')).size} o (avant : ${snapSize} o) ; journal = ${fs.statSync(path.join(d2, 'kolapass.journal')).size} o`);
fs.rmSync(f2, { force: true });
let reload = null, reloadErr = null;
try { reload = loadFileDb(d2); } catch (e) { reloadErr = e; }
check(!reloadErr, 'repli du journal interrompu par le disque plein : kolapass.json reste lisible (démarrage possible)', reloadErr?.message?.slice(0, 200));
check(reload?.db?.passes?.length === 3000 && reload.db.passes[0].status === 'used', 'repli interrompu : aucune donnée confirmée perdue (3000 billets, entrée confirmée conservée)', reload ? { n: reload.db.passes.length, s0: reload.db.passes[0]?.status } : null);
check(!!compactErr, 'repli sur disque plein : l\'échec est signalé (exception) au lieu d\'être ignoré');

// ---------------------------------------------------------------------------
// C. Erreur d'écriture franche (EROFS / EIO levée par write) sur le stockage fichier : refus, puis reprise sans perte
// ---------------------------------------------------------------------------
{
  const d3 = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-qa-ro-'));
  const st3 = createFileStore(d3, { verify: true });
  await st3.write(d => { d.passes.unshift({ id: 'avant', passCode: 'E01-AVANT', status: 'valid' }); });
  const realWrite = fs.writeSync;
  let broken = true;
  fs.writeSync = function (fd, ...rest) { if (broken) { const e = new Error('EROFS: read-only file system, write'); e.code = 'EROFS'; throw e; } return realWrite.call(fs, fd, ...rest); };
  const quiet = console.error; console.error = () => {};
  const pending = st3.write(d => { d.passes.unshift({ id: 'pendant', passCode: 'E01-PENDANT', status: 'valid' }); });
  let settled = false; pending.then(() => { settled = true; }, () => { settled = true; });
  await sleep(100);
  let refusedErr = null;
  try { await st3.write(d => { d.passes.unshift({ id: 'refusee', status: 'valid' }); }); } catch (e) { refusedErr = e; }
  check(!settled && refusedErr?.status === 503, 'écriture impossible (EROFS) : opération en cours non confirmée, suivantes refusées en 503');
  broken = false; fs.writeSync = realWrite;
  await pending; console.error = quiet;
  await st3.close();
  const back = loadFileDb(d3).db;
  check(back.passes.some(p => p.id === 'pendant') && !back.passes.some(p => p.id === 'refusee'), 'stockage revenu : l\'opération en attente est enregistrée, la refusée n\'existe pas');
  fs.rmSync(d3, { recursive: true, force: true });
}

// ---------------------------------------------------------------------------
// D. Archivage d'un événement sur un disque presque plein : le fichier d'archive doit être complet AVANT que les
//    billets, commandes et reversements soient retirés de la base (sinon perte définitive).
// ---------------------------------------------------------------------------
{
  const mnt4 = path.join(root, 'disque4');
  mountTmpfs(mnt4, '2m');
  process.on('exit', () => umount(mnt4));
  const { writeArchiveFile, readArchiveFile } = await import('../archives.mjs');
  const content = { schema: 'tnb-archive-1', event: { id: 'evt-x', code: 'EVT-2026-01' }, passes: Array.from({ length: 20000 }, (_, i) => ({ id: `p${i}`, passCode: `E01-${Math.random().toString(36).slice(2)}${i}`, eventId: 'evt-x', pricePaidUSD: 10 })) };
  const f4 = fill(mnt4, 64 * 1024);
  let file = null, wErr = null;
  try { file = writeArchiveFile(path.join(mnt4, 'archives'), content); } catch (e) { wErr = e; }
  let rErr = null;
  if (file) { try { readArchiveFile(path.join(mnt4, 'archives'), file.name, file.sha256); } catch (e) { rErr = e; } }
  console.log(`  archive sur disque plein : ${wErr ? `écriture refusée (${wErr.code})` : `écriture « réussie » (${file.bytes} o annoncés, ${fs.statSync(path.join(mnt4, 'archives', file.name)).size} o sur le disque)`}${rErr ? ` ; relecture : ${rErr.message.slice(0, 80)}` : ''}`);
  check(!!wErr || !rErr, 'archivage sur disque plein : soit l\'écriture échoue (rien n\'est retiré de la base), soit le fichier d\'archive est relisible');
  fs.rmSync(f4, { force: true });
}

await st2.close().catch(() => {});
await sleep(100);
finish('QA disque plein');
