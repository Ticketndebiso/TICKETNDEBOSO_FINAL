// Lance toutes les suites de tests autonomes (sans serveur ni base à préparer) l'une après l'autre et résume.
// Usage : npm run test:tout            (toutes les suites)
//         npm run test:tout -- prix    (seulement celles dont le nom contient « prix »)
// Exclues car elles demandent un serveur déjà lancé ou MySQL : api, android, mysql (voir le guide de test en local).
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dir = path.dirname(fileURLToPath(import.meta.url));
const EXCLUES = new Set(['api', 'android', 'mysql']);
const filtre = process.argv[2] ? process.argv[2].toLowerCase() : '';
const suites = readdirSync(dir).filter(f => f.endsWith('.test.mjs')).map(f => f.replace(/\.test\.mjs$/, ''))
  .filter(n => !EXCLUES.has(n) && n.toLowerCase().includes(filtre)).sort();
if (!suites.length) { console.error(`Aucune suite ne correspond à « ${filtre} ».`); process.exit(2); }

const echecs = [];
const t0 = Date.now();
console.log(`Ticket Nde Biso — ${suites.length} suite(s) de tests\n`);
for (const n of suites) {
  const t = Date.now();
  const r = spawnSync(process.execPath, [path.join(dir, `${n}.test.mjs`)], { env: { ...process.env, TNB_VERIFY_TRACKING: '1' }, encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024 });
  const ok = r.status === 0;
  const last = String(r.stdout || '').trim().split('\n').pop().slice(0, 90);
  console.log(`${ok ? '✓' : '✗'} ${n.padEnd(34)} ${String(Math.round((Date.now() - t) / 1000)).padStart(3)} s  ${last}`);
  if (!ok) { echecs.push(n); console.log(String(r.stdout || '').split('\n').filter(l => l.startsWith('✗')).slice(0, 5).join('\n') || String(r.stderr || '').slice(0, 400)); }
}
console.log(`\n${echecs.length ? `✗ ${echecs.length} suite(s) en échec : ${echecs.join(', ')}` : `CONFORME : ${suites.length} suites réussies, 0 échec`} (${Math.round((Date.now() - t0) / 1000)} s)`);
process.exit(echecs.length ? 1 : 0);
