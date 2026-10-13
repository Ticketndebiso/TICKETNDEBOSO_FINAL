// deploy/xampp/preparer.mjs — préparation et diagnostic avant le démarrage avec XAMPP (appelé par demarrer-xampp.bat).
//   node deploy/xampp/preparer.mjs local       → local.env   (créé depuis local.env.exemple si absent)
//   node deploy/xampp/preparer.mjs en-ligne    → en-ligne.env (doit avoir été rempli à la main)
// 1. Remplit SETUP_CODE et TNB_DATA_KEY s'ils sont vides (ou A_REMPLACER) et affiche ce qu'il faut noter.
// 2. Vérifie la version de Node.js, la connexion à MariaDB (XAMPP), la base, l'utilisateur et max_allowed_packet.
// Code de sortie 0 = prêt ; 1 = problème expliqué à l'écran.
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const mode = process.argv[2] === 'en-ligne' ? 'en-ligne' : 'local';
const file = path.join(here, `${mode}.env`);
const example = path.join(here, `${mode}.env.exemple`);
const fail = msg => { console.error(`\n✗ ${msg}\n`); process.exit(1); };
const ok = msg => console.log(`✓ ${msg}`);

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 20 || (major === 20 && minor < 6)) fail(`Node.js ${process.versions.node} est trop ancien : installez Node.js 22 LTS (https://nodejs.org), puis relancez.`);
ok(`Node.js ${process.versions.node}`);

if (!fs.existsSync(file)) {
  if (mode === 'en-ligne') fail(`Fichier ${file} absent : copiez en-ligne.env.exemple en en-ligne.env, remplissez-le (guide XAMPP, étape 6), puis relancez.`);
  fs.copyFileSync(example, file);
  ok(`Configuration de test créée : ${file}`);
}

// --- Lecture et compléments automatiques ---
let text = fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
const get = k => (new RegExp(`^${k}=(.*)$`, 'm').exec(text)?.[1] ?? '').trim();
const empty = v => !v || /A_REMPLACER/i.test(v);
const set = (k, v) => { text = new RegExp(`^${k}=.*$`, 'm').test(text) ? text.replace(new RegExp(`^${k}=.*$`, 'm'), `${k}=${v}`) : `${text.trimEnd()}\n${k}=${v}\n`; };
let changed = false;
if (empty(get('SETUP_CODE'))) { set('SETUP_CODE', crypto.randomBytes(9).toString('base64url')); changed = true; }
let newKey = false;
if (empty(get('TNB_DATA_KEY'))) { set('TNB_DATA_KEY', crypto.randomBytes(32).toString('hex')); changed = true; newKey = true; }
if (changed) fs.writeFileSync(file, text);
for (const k of ['PUBLIC_URL', 'MYSQL_PASSWORD']) if (mode === 'en-ligne' && empty(get(k))) fail(`${k} contient encore A_REMPLACER dans ${file}.`);
if (/#/.test(get('MYSQL_PASSWORD'))) fail('MYSQL_PASSWORD contient « # » : choisissez un mot de passe avec seulement des lettres et des chiffres (et changez-le aussi dans MariaDB).');

console.log(`\n  Code d'installation (premier démarrage) : ${get('SETUP_CODE')}`);
if (newKey) {
  console.log('  ► Nouvelle clé TNB_DATA_KEY créée dans', file);
  console.log('    Copiez ce fichier (ou la ligne TNB_DATA_KEY) hors du PC : sans elle, les sauvegardes sont illisibles.');
}
console.log('');

// --- MariaDB de XAMPP ---
const host = get('MYSQL_HOST') || '127.0.0.1';
const port = Number(get('MYSQL_PORT')) || 3306;
await new Promise(resolve => {
  const s = net.connect({ host, port, timeout: 3000 }, () => { s.destroy(); resolve(); });
  const ko = () => { s.destroy(); fail(`MariaDB ne répond pas sur ${host}:${port}. Ouvrez le panneau XAMPP et cliquez « Start » sur la ligne MySQL, puis relancez.`); };
  s.on('error', ko); s.on('timeout', ko);
});
ok(`MariaDB répond sur ${host}:${port}`);

let mysql;
try { mysql = createRequire(path.join(here, '..', '..', 'server', 'index.mjs'))('mysql2/promise'); } catch {
  fail('Module mysql2 introuvable : utilisez le paquet « TicketNdeBiso-serveur-vX.Y.Z.zip » des Releases (il le contient), ou lancez « npm install » dans le dossier du code source.');
}
let conn;
try {
  conn = await mysql.createConnection({ host, port, user: get('MYSQL_USER') || 'tnb', password: get('MYSQL_PASSWORD'), database: get('MYSQL_DATABASE') || 'ticketndebiso', connectTimeout: 5000 });
} catch (e) {
  if (e.code === 'ER_BAD_DB_ERROR') fail(`La base « ${get('MYSQL_DATABASE')} » n'existe pas : phpMyAdmin → Importer → deploy\\xampp\\creer-base.sql.`);
  if (e.code === 'ER_ACCESS_DENIED_ERROR' || e.code === 'ER_DBACCESS_DENIED_ERROR') fail(`Connexion refusée pour l'utilisateur « ${get('MYSQL_USER')} » : importez deploy\\xampp\\creer-base.sql, et vérifiez que MYSQL_PASSWORD est le même que dans ce fichier.`);
  fail(`Connexion à MariaDB impossible : ${e.message}`);
}
const [[v]] = await conn.query('SELECT VERSION() AS version, @@max_allowed_packet AS packet');
ok(`Base « ${get('MYSQL_DATABASE')} » accessible (${v.version})`);
const mb = Number(v.packet) / 1024 / 1024;
if (mb < 16) {
  console.log(`⚠ max_allowed_packet = ${mb.toFixed(0)} Mo. Conseillé : 64 Mo (photos d'événements, restaurations).`);
  console.log('  Panneau XAMPP → MySQL → Config → my.ini : dans [mysqld], mettez  max_allowed_packet=64M');
  console.log('  Enregistrez, puis Stop / Start sur MySQL. (Le serveur fonctionne quand même : ses écritures sont découpées.)');
} else ok(`max_allowed_packet = ${mb.toFixed(0)} Mo`);
await conn.end();
console.log('');
process.exit(0);
