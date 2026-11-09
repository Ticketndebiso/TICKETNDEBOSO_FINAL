// 2.13.0 : le script de contrôle après déploiement (deploy/verifier-deploiement.sh) est lui-même testé : il valide un
// serveur sain et détecte un site absent. Autonome : node server/tests/deploiement.test.mjs
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createPaymentProvider } from '../payments.mjs';
import { bootApp, check, finish } from './qa-outils.mjs';

const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-dist-'));
fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html><title>t</title>');
const notifier = { mode: 'console', mailReady: false, sms: async () => {}, mail: async () => {} };
const { srv, B } = await bootApp({ payment: createPaymentProvider({}), notifier, distDir: dist });
const script = new URL('../../deploy/verifier-deploiement.sh', import.meta.url).pathname;
// Asynchrone : le serveur de test tourne dans CE processus, il doit pouvoir répondre pendant que le script l'interroge.
const run = (url, ...a) => new Promise(res => { const c = spawn('bash', [script, url, ...a]); let stdout = ''; c.stdout.on('data', d => { stdout += d; }); c.on('close', status => res({ status, stdout })); });

let r = await run(B, '--local');
check(r.status === 0 && /CONFORME/.test(r.stdout), 'serveur sain : tous les contrôles réussissent', r.stdout.slice(-400));
check(/Invitations numériques/.test(r.stdout) && /administration refusée/.test(r.stdout), 'le contrôle couvre les invitations et les zones protégées');
r = await run('http://127.0.0.1:9', '--local');
check(r.status === 1 && /point\(s\) à corriger/.test(r.stdout), 'site absent : échec franc (code 1)');
r = await run('http://exemple.invalid');
check(r.status === 1 && /https:\/\//.test(r.stdout), 'adresse http:// en exploitation : signalée');
check(spawnSync('bash', ['-n', new URL('../../deploy/mettre-a-jour.sh', import.meta.url).pathname]).status === 0, 'mettre-a-jour.sh : syntaxe valide');
const mj = fs.readFileSync(new URL('../../deploy/mettre-a-jour.sh', import.meta.url), 'utf8');
check(/mysqldump/.test(mj) && /avant-maj/.test(mj) && /Retour arrière effectué/.test(mj) && mj.indexOf('mysqldump') < mj.indexOf('up -d --build'), 'mise à jour : sauvegarde AVANT la construction, retour arrière prévu');
srv.close(); fs.rmSync(dist, { recursive: true, force: true });
finish('Déploiement : contrôle après installation et mise à jour');
process.exit(0);
