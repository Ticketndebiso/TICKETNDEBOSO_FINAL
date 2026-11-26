// Stockage MySQL : persistance réelle, redémarrage, import d'une base JSON de la phase de test.
// Nécessite un MySQL 8 et deux bases vides :
//   MYSQL_URL=mysql://u:p@127.0.0.1:3306/tnb  MYSQL_URL_IMPORT=mysql://u:p@127.0.0.1:3306/tnb2  node server/tests/mysql.test.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const URL1 = process.env.MYSQL_URL;
const URL2 = process.env.MYSQL_URL_IMPORT;
if (!URL1 || !URL2) { console.error('MYSQL_URL et MYSQL_URL_IMPORT requis'); process.exit(2); }
let passed = 0;
const ok = (c, m, x) => { if (!c) { console.error(`✗ ${m}`, x !== undefined ? JSON.stringify(x).slice(0, 400) : ''); process.exit(1); } passed++; console.log(`✓ ${m}`); };
const tmp = name => fs.mkdtempSync(path.join(os.tmpdir(), name));

function start(port, extraEnv) {
  const p = spawn(process.execPath, ['server/index.mjs', '--production'], { env: { ...process.env, PORT: String(port), SETUP_CODE: 'code-mysql', ...extraEnv }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
  p.log = () => out;
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const tick = async () => {
      try { const r = await fetch(`http://127.0.0.1:${port}/api/health`); if (r.ok) return resolve(p); } catch { /* pas encore prêt */ }
      if (p.exitCode !== null || Date.now() - t0 > 60000) return reject(new Error(`serveur non démarré :\n${out}`));
      setTimeout(tick, 300);
    };
    tick();
  });
}
const stop = p => new Promise(r => { p.on('exit', r); p.kill('SIGTERM'); });
const run = (script, port) => new Promise((resolve, reject) => {
  const c = spawn(process.execPath, [script], { env: { ...process.env, BASE_URL: `http://127.0.0.1:${port}`, SETUP_CODE: 'code-mysql' }, stdio: ['ignore', 'pipe', 'inherit'] });
  let out = ''; c.stdout.on('data', d => { out += d; });
  c.on('exit', code => (code === 0 ? resolve(out) : reject(new Error(`${script} a échoué :\n${out}`))));
});
async function login(port) {
  const r = await fetch(`http://127.0.0.1:${port}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'kolapass' }, body: JSON.stringify({ login: 'chef', password: 'Gombe-Kin-2026' }) });
  const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
  return async (method, url, body) => {
    const res = await fetch(`http://127.0.0.1:${port}${url}`, { method, headers: { Cookie: cookie, 'X-Requested-With': 'kolapass', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, json: await res.json().catch(() => null) };
  };
}

try {
  // 1. Données réelles dans MySQL, puis redémarrage
  let s = await start(3301, { MYSQL_URL: URL1, DATA_DIR: tmp('tnb-a') });
  ok(/données : MySQL/.test(s.log()), 'serveur démarré sur MySQL');
  // Un second serveur sur la même base : refusé (il écraserait les données du premier).
  let second = null;
  try { await start(3311, { MYSQL_URL: URL1, DATA_DIR: tmp('tnb-2e'), MYSQL_LOCK_WAIT_S: '3' }); } catch (e) { second = e.message; }
  ok(second && /Un autre serveur Ticket Nde Biso utilise déjà la base MySQL/.test(second), 'second serveur sur la même base MySQL : démarrage refusé', second);
  await run('server/tests/android.test.mjs', 3301);
  ok(true, 'contrat complet (connexion, scans, synchro hors ligne) exécuté sur MySQL');
  let api = await login(3301);
  let st = (await api('GET', '/api/state')).json;
  const before = { passes: st.passes.length, logs: st.logs.length, events: st.events.length, users: st.users.length, used: st.passes.filter(p => p.status === 'used').length };
  const sample = st.passes.find(p => p.status === 'used');
  await stop(s);

  s = await start(3301, { MYSQL_URL: URL1, DATA_DIR: tmp('tnb-b') });
  api = await login(3301);
  st = (await api('GET', '/api/state')).json;
  const after = { passes: st.passes.length, logs: st.logs.length, events: st.events.length, users: st.users.length, used: st.passes.filter(p => p.status === 'used').length };
  ok(JSON.stringify(after) === JSON.stringify(before), 'après redémarrage : toutes les données relues depuis MySQL', { before, after });
  const r = await api('POST', '/api/scan', { code: sample.passCode, gate: 'Quai 1' });
  ok(r.json.result.outcome === 'fraud_duplicate', 'après redémarrage : un billet déjà entré reste refusé');
  const sig = JSON.stringify({ v: 2, code: st.passes.find(p => p.status === 'valid').passCode, sig: st.passes.find(p => p.status === 'valid').qrSignature.replace('HMAC-SHA256:', '') });
  const r2 = await api('POST', '/api/scan', { code: sig, gate: 'Quai 1' });
  ok(r2.json.result.outcome === 'valid_entry', 'après redémarrage : la clé de signature des billets est conservée');

  // Coupure brutale (kill -9) juste après des ventes confirmées : rien n'est perdu (écriture durable).
  const evK = (await api('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Coupure MySQL', venue: 'Salle', eventDate: new Date(Date.now() + 9e8).toISOString(), endsAt: new Date(Date.parse(new Date(Date.now() + 9e8).toISOString()) + 4 * 3600_000).toISOString(), standardPriceUSD: 5, standardCap: 100 })).json.result;
  let soldK = 0;
  for (let i = 0; i < 15; i++) { const x = await api('POST', '/api/passes/sell', { eventId: evK.id, tierName: 'Standard', holderName: `Coupure ${i}` }); if (x.status === 200) soldK++; }
  const orderBefore = (await api('GET', '/api/state')).json.passes.slice(0, 40).map(p => p.id).join();
  await new Promise(res => { s.on('exit', res); s.kill('SIGKILL'); });
  s = await start(3301, { MYSQL_URL: URL1, DATA_DIR: tmp('tnb-k') });
  api = await login(3301);
  st = (await api('GET', '/api/state')).json;
  ok(soldK === 15 && st.passes.filter(p => p.eventId === evK.id).length === 15, `kill -9 après 15 ventes confirmées : ${st.passes.filter(p => p.eventId === evK.id).length} billets retrouvés dans MySQL`);
  ok(st.passes.slice(0, 40).map(p => p.id).join() === orderBefore, 'ordre des billets identique après la coupure (numéros d\'ordre MySQL)');
  ok(st.events.find(e => e.id === evK.id).tiers[0].sold === 15, 'compteur de places vendues cohérent avec les billets');

  // Lecture SQL directe : vraies tables et colonnes indexées
  const mysql = await import('mysql2/promise');
  const conn = await mysql.createConnection(URL1);
  const [[{ n }]] = await conn.query('SELECT COUNT(*) AS n FROM tnb_passes');
  ok(Number(n) === st.passes.length, `table tnb_passes : ${n} billets`, { n, attendu: st.passes.length });
  const [[row]] = await conn.query("SELECT pass_code, status FROM tnb_passes WHERE pass_code = ?", [sample.passCode]);
  ok(row && row.status === 'used', 'colonnes SQL indexées (code du billet, statut) renseignées');
  const [[{ k }]] = await conn.query("SELECT COUNT(*) AS k FROM tnb_logs WHERE result = 'granted'");
  ok(Number(k) >= 2, 'journal des scans interrogeable en SQL');
  await conn.end();

  // Module Sauvegardes sur MySQL : sauvegarde, modification, restauration, puis redémarrage
  const orgBefore = st.settings.organizationName;
  let b = await api('POST', '/api/backups', { note: 'test MySQL' });
  ok(b.status === 201 && b.json.backup.storage === 'MySQL', 'sauvegarde créée depuis MySQL', b.json);
  const changed = await api('PUT', '/api/settings', { organizationName: 'Modifié après sauvegarde' });
  ok(changed.status === 200, 'modification après la sauvegarde', changed.json);
  b = await api('POST', `/api/backups/${b.json.backup.name}/restore`);
  ok(b.status === 200, 'restauration d\'une sauvegarde dans MySQL', b.json);
  await stop(s);
  s = await start(3301, { MYSQL_URL: URL1, DATA_DIR: tmp('tnb-c') });
  api = await login(3301);
  st = (await api('GET', '/api/state')).json;
  ok(st.settings.organizationName === orgBefore, 'après restauration et redémarrage : MySQL contient bien l\'état restauré', st.settings.organizationName);
  await stop(s);

  // 2. Import automatique d'une base JSON (phase de test) dans une base MySQL vide
  const dataDir = tmp('tnb-json');
  s = await start(3302, { DATA_DIR: dataDir, MYSQL_URL: '' });
  await run('server/tests/android.test.mjs', 3302);
  api = await login(3302);
  const jsonPasses = (await api('GET', '/api/state')).json.passes.length;
  await stop(s);
  ok(fs.existsSync(path.join(dataDir, 'kolapass.json')), 'base JSON de test enregistrée');
  s = await start(3303, { DATA_DIR: dataDir, MYSQL_URL: URL2 });
  ok(/import des données existantes/.test(s.log()), 'MySQL vide : import automatique annoncé');
  api = await login(3303);
  st = (await api('GET', '/api/state')).json;
  ok(st.passes.length === jsonPasses, `import : ${jsonPasses} billets et les comptes repris (connexion admin OK)`);
  await stop(s);
  // Commande de secours pendant que le serveur tourne (Synology : terminal du conteneur en marche) :
  // demande enregistrée, appliquée au redémarrage.
  const dRes = tmp('tnb-secours');
  s = await start(3304, { MYSQL_URL: URL1, DATA_DIR: dRes });
  const { spawnSync } = await import('node:child_process');
  const out = spawnSync(process.execPath, ['server/index.mjs', '--reset-password', 'chef'], { env: { ...process.env, MYSQL_URL: URL1, DATA_DIR: dRes }, encoding: 'utf8', timeout: 20000 });
  const temp = /valable après le redémarrage : (\S+)/.exec(out.stdout)?.[1];
  ok(out.status === 0 && /Demande enregistrée/.test(out.stdout) && temp, 'secours avec MySQL, serveur en marche : demande enregistrée (pas de blocage par le verrou)', out.stdout + out.stderr);
  await stop(s);
  s = await start(3304, { MYSQL_URL: URL1, DATA_DIR: dRes });
  ok(/Commande de secours appliquée : reset-password/.test(s.log()), 'au redémarrage : la demande de secours est appliquée');
  const lr = await fetch('http://127.0.0.1:3304/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'kolapass' }, body: JSON.stringify({ login: 'chef', password: temp }) });
  ok(lr.status === 200 && (await lr.json()).user.mustChangePassword === true, 'connexion avec le mot de passe provisoire (à changer)');
  ok(fs.readdirSync(path.join(dRes, 'secours')).length === 0, 'demande supprimée une fois appliquée');
  await stop(s);
  // 2.5.0 — Chiffrement au repos dans MySQL : base existante en clair migrée au premier démarrage avec la clé.
  const KEY = 'cle-ci-mysql-chiffrement-au-repos-2026';
  const dKey = tmp('tnb-cle');
  s = await start(3305, { MYSQL_URL: URL1, DATA_DIR: dKey, TNB_DATA_KEY: KEY });
  ok(/Chiffrement au repos : \d+ donnée/.test(s.log()), 'MySQL : données personnelles existantes chiffrées au démarrage avec la clé', s.log().slice(-600));
  await stop(s);
  const mysqlKey = (await import('mysql2/promise')).default;
  const connKey = await mysqlKey.createConnection(URL1);
  const [usersRows] = await connKey.query("SELECT `data` FROM `tnb_users`");
  await connKey.end();
  const rawUsers = usersRows.map(r => (typeof r.data === 'string' ? r.data : JSON.stringify(r.data))).join('\n');
  ok(usersRows.length > 0 && !rawUsers.includes('"chef"') && rawUsers.includes('enc1:'), 'MySQL : identifiants et téléphones illisibles dans la table des comptes');
  s = await start(3305, { MYSQL_URL: URL1, DATA_DIR: dKey, TNB_DATA_KEY: KEY });
  const lk = await fetch('http://127.0.0.1:3305/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'kolapass' }, body: JSON.stringify({ login: 'chef', password: temp }) });
  ok(lk.status === 200, 'MySQL chiffrée : redémarrage et connexion normaux (déchiffrement en mémoire)');
  ok(!/Chiffrement au repos : \d+/.test(s.log()), 'MySQL chiffrée : pas de seconde migration');
  await stop(s);
  let refused = false;
  try { const bad = await start(3306, { MYSQL_URL: URL1, DATA_DIR: dKey, TNB_DATA_KEY: 'mauvaise-cle-ci-2026-xxxxxxxx' }); await stop(bad); } catch (e) { refused = /TNB_DATA_KEY/.test(e.message); }
  ok(refused, 'MySQL chiffrée : démarrage refusé avec une mauvaise clé (message clair)');
  // 2.9.0 — virements des commissions et dépôts d'espèces conservés dans MySQL (table tnb_transfers)
  const { createMysqlStore } = await import('../store-mysql.mjs');
  let st2 = await createMysqlStore(URL2);
  await st2.write(d => { d.transfers = d.transfers || []; d.transfers.unshift({ id: 'trf-ci-1', kind: 'deposit', eventId: 'evt-ci', amountUSD: 12.5, at: new Date().toISOString(), reference: 'BORD-CI' }); });
  await st2.close();
  st2 = await createMysqlStore(URL2);
  ok((st2.read().transfers || []).some(t => t.id === 'trf-ci-1' && t.amountUSD === 12.5), 'MySQL : virements et dépôts d\'espèces conservés après redémarrage');
  await st2.close();
} catch (e) {
  console.error(`✗ Erreur : ${e.stack || e.message}`);
  process.exit(1);
}
console.log(`\n${passed} vérifications réussies (MySQL).`);
