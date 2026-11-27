// 3.10.93 : latence réelle du scan, serveur et générateur de charge dans deux processus séparés (stockage fichier, 20 000 billets,
// 100 000 lignes de journal). Autonome : node server/tests/bench-serveur.mjs [strict|fast]   (strict : défaut ; fast : TNB_SCAN_DURABILITY=fast)
// Affiche la durée mesurée par le client ET la durée de traitement dans le serveur (en-tête Server-Timing, TNB_SERVER_TIMING=1).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const mode = process.argv[2] === 'fast' ? 'fast' : 'strict';
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-bench-srv-'));
const prep = path.join(base, 'prep'), run = path.join(base, 'run');
fs.mkdirSync(prep);
let r = spawnSync(process.execPath, [path.join(here, 'bench-serveur/preparer.mjs'), prep], { stdio: 'inherit', timeout: 600_000 });
if (r.status !== 0) process.exit(1);
fs.cpSync(prep, run, { recursive: true });
const port = 3800 + Math.floor(Math.random() * 100);
const srv = spawn(process.execPath, ['server/index.mjs', '--production'], {
  cwd: root, stdio: 'ignore',
  env: { PATH: process.env.PATH, PORT: String(port), HOST: '127.0.0.1', DATA_DIR: run, DIST_DIR: run, SETUP_CODE: 'bench', PAYMENT_PROVIDER: 'simulation', VERIFICATION: 'off', TNB_AUTO_CLOSE: 'off', TNB_SERVER_TIMING: '1', TNB_SCAN_DURABILITY: mode },
});
await new Promise(res => setTimeout(res, 4000));
console.log(`Mode ${mode} (${mode === 'fast' ? 'réponse dès la décision' : 'réponse après enregistrement sur disque'}), ${os.cpus().length} cœur(s) partagés avec le générateur de charge`);
r = spawnSync(process.execPath, [path.join(here, 'bench-serveur/charge.mjs'), run, String(port)], { stdio: 'inherit', timeout: 600_000 });
srv.kill();
fs.rmSync(base, { recursive: true, force: true });
process.exit(r.status || 0);
