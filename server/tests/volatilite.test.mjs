// Volatilité des données : coupures brutales, fichiers endommagés, stockage en panne, opérations interrompues.
// Chaque cas reproduit une vraie panne (processus tué, octets coupés, disque qui refuse d'écrire).
// Autonome : node server/tests/volatilite.test.mjs
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createFileStore, createMemoryStore, DataFileError } from '../store.mjs';
import { createStoreCore, StoreUnavailableError } from '../store-core.mjs';
import { TEAM } from './equipe.mjs';

let passed = 0;
const ok = (c, m, x) => { if (!c) { console.error(`✗ ${m}`, x !== undefined ? JSON.stringify(x).slice(0, 600) : ''); process.exit(1); } passed++; console.log(`✓ ${m}`); };
const tmp = name => fs.mkdtempSync(path.join(os.tmpdir(), name));
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------------------------------------------------------------------------
// Serveur réel (stockage fichier), tué sans prévenir
// ---------------------------------------------------------------------------
let port = 3450;
function start(dataDir, extra = {}) {
  const p = spawn(process.execPath, ['server/index.mjs', '--production'], { env: { PATH: process.env.PATH, PORT: String(++port), DATA_DIR: dataDir, DIST_DIR: dataDir, SETUP_CODE: 'code-panne', PAYMENT_PROVIDER: 'simulation', TNB_VERIFY_TRACKING: '1', REQUIRE_2FA: 'false', ...extra }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
  p.log = () => out;
  p.base = `http://127.0.0.1:${port}`;
  p.exited = new Promise(r => p.on('exit', code => r(code)));
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const tick = async () => {
      try { const r = await fetch(`${p.base}/api/health`); if (r.ok) return resolve(p); } catch { /* pas encore prêt */ }
      if (p.exitCode !== null) return resolve(p); // démarrage refusé : examiné par l'appelant
      if (Date.now() - t0 > 20000) return reject(new Error(`serveur non démarré :\n${out}`));
      setTimeout(tick, 150);
    };
    tick();
  });
}
const kill9 = async p => { p.kill('SIGKILL'); await p.exited; };
function api(base) {
  let cookie = '';
  return async (method, url, body) => {
    const res = await fetch(base + url, { method, headers: { 'X-Requested-With': 'kolapass', ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    return { status: res.status, json: await res.json().catch(() => null) };
  };
}
const login = async base => { const a = api(base); await a('POST', '/api/auth/login', { login: 'chef', password: 'Gombe-Kin-2026' }); return a; };

const dir = tmp('tnb-panne-');
let s = await start(dir);
let a = api(s.base);
await a('POST', '/api/setup', { setupCode: 'code-panne', name: 'Admin', login: 'chef', password: 'Gombe-Kin-2026' , team: TEAM });
const ev = (await a('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Coupure', venue: 'Salle', eventDate: new Date(Date.now() + 9e8).toISOString(), endsAt: new Date(Date.parse(new Date(Date.now() + 9e8).toISOString()) + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: 500 })).json.result;
const codes = [];
for (let i = 0; i < 25; i++) {
  const r = await a('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: `Client ${i}` });
  if (r.status === 200) codes.push(r.json.result.passes[0].passCode);
}
const p0 = (await a('GET', '/api/state')).json.passes.find(p => p.passCode === codes[0]);
const scanned = await a('POST', '/api/scan', { code: JSON.stringify({ code: p0.passCode, sig: p0.qrSignature.replace('HMAC-SHA256:', '') }), gate: 'Porte A' });
ok(codes.length === 25 && scanned.json.result.outcome === 'valid_entry', '25 ventes et 1 entrée confirmées par le serveur');
const before = (await a('GET', '/api/state')).json;
await kill9(s); // coupure de courant, plantage : aucune chance d'enregistrer « à l'arrêt »

s = await start(dir);
a = await login(s.base);
let st = (await a('GET', '/api/state')).json;
ok(st.passes.filter(p => p.eventId === ev.id).length === 25, `kill -9 juste après : ${st.passes.filter(p => p.eventId === ev.id).length}/25 billets retrouvés (aucune perte)`);
ok(st.passes.find(p => p.passCode === codes[0]).status === 'used', 'l\'entrée enregistrée avant la coupure est conservée : pas de seconde entrée possible');
const r = await a('POST', '/api/scan', { code: JSON.stringify({ code: p0.passCode, sig: p0.qrSignature.replace('HMAC-SHA256:', '') }), gate: 'Porte B' });
ok(r.json.result.outcome === 'fraud_duplicate', 'après la coupure : le billet déjà entré est refusé');
ok(JSON.stringify(st.passes.map(p => p.id)) === JSON.stringify(before.passes.map(p => p.id)) && st.events[0].tiers[0].sold === 25,
  'base reconstruite à l\'identique (même ordre, compteur de places cohérent)');
ok(/données : .*kolapass\.json/.test(s.log()), 'données rechargées depuis la photographie et le journal');

// Coupure PENDANT une écriture : dernière ligne du journal tronquée (lot jamais confirmé au poste).
await kill9(s);
const journal = path.join(dir, 'kolapass.journal');
fs.appendFileSync(journal, '{"meta":{"version":99999},"added":{"passes":[{"id":"fantome","passCo');
s = await start(dir);
ok(s.exitCode === null && /dernière ligne incomplète ignorée/.test(s.log()), 'journal coupé en pleine écriture : ligne incomplète ignorée, démarrage normal');
a = await login(s.base);
st = (await a('GET', '/api/state')).json;
ok(!st.passes.some(p => p.id === 'fantome') && st.passes.filter(p => p.eventId === ev.id).length === 25, 'le lot non confirmé n\'apparaît pas ; tout le reste est là');

// Arrêt normal (SIGTERM) : le journal est replié dans la photographie.
await a('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'Avant arrêt' });
s.kill('SIGTERM'); await s.exited;
ok(fs.statSync(journal).size === 0 && JSON.parse(fs.readFileSync(path.join(dir, 'kolapass.json'), 'utf8')).passes.length === 26, 'arrêt normal : tout est dans kolapass.json, journal vide');

// Journal endommagé AU MILIEU (disque défectueux) : démarrage refusé plutôt que de perdre la suite.
fs.writeFileSync(journal, '{"meta":{"version":1}}\nXXXX illisible XXXX\n{"meta":{"version":2}}\n');
s = await start(dir);
let code = await s.exited;
ok(code === 1 && /journal .* endommagé/i.test(s.log()), 'journal endommagé au milieu : démarrage refusé avec un message clair', s.log());
fs.writeFileSync(journal, '');

// Fichier de données illisible : démarrage refusé (rien n'est écrasé), message vers la copie du jour.
const dataFile = path.join(dir, 'kolapass.json');
const good = fs.readFileSync(dataFile);
fs.writeFileSync(dataFile, good.subarray(0, Math.floor(good.length / 2)));
s = await start(dir);
code = await s.exited;
ok(code === 1 && /illisible/.test(s.log()) && /sauvegardes/.test(s.log()), 'kolapass.json coupé : démarrage refusé, copie du jour indiquée', s.log());
ok(fs.readFileSync(dataFile).length === Math.floor(good.length / 2), 'le fichier endommagé n\'est pas écrasé (récupérable)');
fs.writeFileSync(dataFile, good);

// Fichier de données absent mais sauvegardes présentes (volume non monté, mauvais DATA_DIR).
fs.renameSync(dataFile, `${dataFile}.cache`);
s = await start(dir);
code = await s.exited;
ok(code === 1 && /sauvegarde\(s\)/.test(s.log()) && !fs.existsSync(dataFile), 'données absentes mais sauvegardes présentes : pas de base vide créée par erreur', s.log());
fs.renameSync(`${dataFile}.cache`, dataFile);
s = await start(dir);
a = await login(s.base);
ok((await a('GET', '/api/state')).json.passes.length === 26, 'fichier remis en place : redémarrage normal, données intactes');
await kill9(s);
fs.rmSync(dir, { recursive: true, force: true });

// ---------------------------------------------------------------------------
// Opération interrompue par une erreur : tout ou rien
// ---------------------------------------------------------------------------
const mem = createMemoryStore();
await mem.write(d => { d.events.unshift({ id: 'e1', title: 'A', tiers: [{ name: 'S', sold: 0, capacity: 10 }] }); });
const v0 = mem.read().version;
try {
  await mem.write(d => {
    const e = d.events.find(x => x.id === 'e1');
    e.tiers[0].sold += 3;
    d.passes.unshift({ id: 'p1' }, { id: 'p2' }, { id: 'p3' });
    d.audit.unshift({ id: 'a1', action: 'Vente' });
    d.sessions = [];
    throw new Error('panne au milieu de l\'opération');
  });
} catch { /* attendu */ }
const m = mem.read();
ok(m.events[0].tiers[0].sold === 0 && m.passes.length === 0 && m.audit.length === 0 && m.version === v0, 'erreur au milieu d\'une vente : places, billets et journal remis à l\'état d\'avant');

// ---------------------------------------------------------------------------
// Stockage en panne (disque plein, MySQL arrêté) : écritures refusées, rien de perdu, reprise automatique
// ---------------------------------------------------------------------------
let failing = true;
const saved = [];
const quietLog = { log() {}, error() {} };
const db = { version: 0, events: [], passes: [], users: [], sessions: [], batches: [], logs: [], payouts: [], orders: [], audit: [], media: [], messages: [] };
const core = createStoreCore(db, { label: 'test', log: quietLog, persist(delta) { if (failing) { const e = new Error('ENOSPC: no space left on device'); e.code = 'ENOSPC'; throw e; } saved.push(delta); } });
const pending = core.write(d => { d.passes.unshift({ id: 'vendu-pendant-la-panne' }); });
await sleep(50);
ok(core.healthy() === false && core.status().lastError === 'ENOSPC', 'disque plein : stockage signalé en panne (/api/health → 503)');
let refused = null;
try { await core.write(d => { d.passes.unshift({ id: 'refuse' }); }); } catch (e) { refused = e; }
ok(refused instanceof StoreUnavailableError && refused.status === 503 && !db.passes.some(p => p.id === 'refuse'), 'pendant la panne : nouvelles écritures refusées (503) au lieu d\'être gardées en mémoire seulement');
let settled = false; pending.then(() => { settled = true; }, () => { settled = true; });
await sleep(50);
ok(!settled, 'l\'opération en cours n\'est PAS confirmée tant qu\'elle n\'est pas enregistrée');
failing = false;
await pending;
ok(core.healthy() && saved.some(d => (d.added.passes || []).some(p => p.id === 'vendu-pendant-la-panne')), 'stockage revenu : nouvel essai automatique, l\'opération est enregistrée puis confirmée');
await core.write(d => { d.passes.unshift({ id: 'apres' }); });
ok(db.passes[0].id === 'apres', 'écritures de nouveau acceptées');

// ---------------------------------------------------------------------------
// Grosse base : enregistrement par lignes modifiées (plus de réécriture complète)
// ---------------------------------------------------------------------------
const bigDir = tmp('tnb-gros-');
const big = createFileStore(bigDir, { verify: false });
await big.write(d => {
  const ps = [];
  for (let i = 0; i < 60000; i++) ps.push({ id: `pass-${i}`, passCode: `E01-${crypto.randomBytes(5).toString('hex').toUpperCase()}`, eventId: 'evt-1', holderName: `Client ${i}`, status: 'valid', scanAttempts: 0 });
  for (let i = 0; i < ps.length; i += 5000) d.passes.unshift(...ps.slice(i, i + 5000));
  const ls = [];
  for (let i = 0; i < 100000; i++) ls.push({ id: `log-${i}`, result: 'granted' });
  for (let i = 0; i < ls.length; i += 5000) d.logs.unshift(...ls.slice(i, i + 5000));
});
big.flush();
const codesBig = big.read().passes.map(p => p.passCode);
const rowsBefore = big.status().rows;
const t0 = performance.now();
for (let i = 0; i < 40; i++) {
  const c = codesBig[(i * 1499) % codesBig.length];
  await big.write(d => {
    const p = d.passes.find(x => x.passCode === c);
    p.status = 'used'; p.scanAttempts++;
    d.logs.unshift({ id: `log-x${i}`, result: 'granted' });
    if (d.logs.length > 100000) d.logs.length = 100000; // même règle que le portique
  });
}
const perScan = (performance.now() - t0) / 40;
const rows = big.status().rows - rowsBefore;
ok(rows <= 40 * 5, `60 000 billets / 100 000 scans : ${rows} lignes enregistrées pour 40 scans (lignes modifiées seulement, pas toute la base)`, rows);
ok(perScan < 250, `scan enregistré durablement en ${perScan.toFixed(1)} ms en moyenne`);
const journalSize = fs.statSync(path.join(bigDir, 'kolapass.journal')).size;
ok(journalSize < 100_000, `journal : ${(journalSize / 1024).toFixed(0)} Ko pour 40 scans`);
await big.close();
const again = createFileStore(bigDir, { verify: false });
ok(again.read().passes.filter(p => p.status === 'used').length === 40 && again.read().logs.length === 100000 && again.read().logs[0].id === 'log-x39', 'relecture : les 40 entrées et le journal des scans plafonné sont exacts');
await again.close();
fs.rmSync(bigDir, { recursive: true, force: true });

// ---------------------------------------------------------------------------
// Copie externe faite pendant un repli du journal : une ancienne ligne ne recouvre jamais une version récente
// ---------------------------------------------------------------------------
const d4 = tmp('tnb-seq-');
const s4 = createFileStore(d4, { verify: true });
await s4.write(d => { d.events.unshift({ id: 'e1', title: 'Version 1', tiers: [] }); });
const oldJournal = fs.readFileSync(path.join(d4, 'kolapass.journal')); // copié en premier (sauvegarde.sh)
await s4.write(d => { d.events.find(e => e.id === 'e1').title = 'Version 2'; });
s4.flush(); // repli du journal dans la photographie entre les deux copies
await s4.close();
fs.writeFileSync(path.join(d4, 'kolapass.journal'), oldJournal); // la copie : photographie récente + ancien journal
const s5 = createFileStore(d4, { verify: true });
ok(s5.read().events[0].title === 'Version 2', 'photographie récente + ancien journal : l\'ancienne ligne (déjà repliée) n\'est pas rejouée');
await s5.close();
fs.rmSync(d4, { recursive: true, force: true });

// ---------------------------------------------------------------------------
// Erreur de configuration : base vide jamais créée par-dessus des sauvegardes
// ---------------------------------------------------------------------------
const d3 = tmp('tnb-vide-');
fs.mkdirSync(path.join(d3, 'sauvegardes'));
fs.writeFileSync(path.join(d3, 'sauvegardes', 'tnb-20261001-100000-auto.json.gz'), 'x');
let err = null;
try { createFileStore(d3); } catch (e) { err = e; }
ok(err instanceof DataFileError, 'createFileStore : refuse de créer une base vide à côté de sauvegardes existantes');
fs.rmSync(d3, { recursive: true, force: true });

console.log(`\n${passed} vérifications réussies (volatilité des données).`);
process.exit(0);
