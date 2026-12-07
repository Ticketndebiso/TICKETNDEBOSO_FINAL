// Outils communs des tests QA (volatilité / pertes financières). Pas un test en soi.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { createApp } from '../app.mjs';
import { createMemoryStore } from '../store.mjs';
import { DEFAULT_DOCUMENTS_VERSION } from '../kolapass.mjs';
import { TEAM, createOrganizer, teamClients } from './equipe.mjs';

export const results = { passed: 0, failed: 0, defects: [] };
/** Vérification non bloquante : un échec est noté (défaut), le test continue ; code de sortie ≠ 0 à la fin. */
export function check(cond, msg, extra) {
  if (cond) { results.passed++; console.log(`✓ ${msg}`); return true; }
  results.failed++; results.defects.push(msg);
  console.error(`✗ ${msg}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 700)}` : ''}`);
  return false;
}
export function finish(label = String(process.argv[1] || 'suite').split('/').pop().replace(/\.test\.mjs$/, '')) {
  console.log(`\n${label} : ${results.passed} réussie(s), ${results.failed} échec(s).`);
  if (results.failed) { console.log('Défauts :'); for (const d of results.defects) console.log(`  - ${d}`); }
  process.exit(results.failed ? 1 : 0);
}
// 3.10.92 : la clôture automatique des événements ne tourne pas pendant les tests (sauf demande explicite : TNB_AUTO_CLOSE=on).
process.env.TNB_AUTO_CLOSE ??= 'off';
export const sleep = ms => new Promise(r => setTimeout(r, ms));

let ipN = 1;
export function client(base, ip = `198.51.100.${(ipN++ % 250) + 1}`) {
  let cookie = '';
  const c = async (method, url, body) => {
    const res = await fetch(base + url, { method, headers: { 'X-Requested-With': 'kolapass', 'X-Forwarded-For': ip, ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get('set-cookie'); if (set) cookie = /Max-Age=0/.test(set) ? '' : set.split(';')[0];
    const text = await res.text();
    let json = null; try { json = JSON.parse(text); } catch { /* texte brut (CSV…) */ }
    return { status: res.status, json, text };
  };
  c.cookie = () => cookie; // 3.10.93 : flux temps réel (SSE) ouvert avec la session du client
  return c;
}

/** Faux FlexPay (en mémoire) : l'état de chaque paiement est fixé par le test. */
export function fakeFlexPay() {
  const outcome = new Map(); // référence → 'paid' | 'failed' | 'pending'
  let checks = 0;
  return {
    outcome, get checks() { return checks; },
    name: 'flexpay', label: 'FlexPay (faux, test)', testMode: false, methods: ['mobile', 'card'], configProblem: null,
    async initiate(o) { return { providerOrderNumber: `FP-${o.reference}`, action: { type: 'wait', message: 'test' } }; },
    async check(o) { checks++; await sleep(5); return outcome.get(o.reference) || 'pending'; },
  };
}

/** Application en mémoire + administrateur + équipe + un organisateur validé (coordonnées vérifiées). */
/**
 * pricing : 'legacy' (défaut) fixe les tarifs d'avant la 3.10.92 (0,62 $ l'invitation, publication gratuite) pour que les anciennes
 * suites gardent leurs montants ; 'default' garde les vrais tarifs par défaut (0,60 $ + 3 $ de publication).
 */
export async function bootApp({ payment, store = createMemoryStore(), backups, notifier, pricing = 'legacy', ...extra } = {}) {
  const srv = await new Promise(r => { const s = http.createServer(createApp({ store, setupCode: 'code-qa', trustProxy: true, payment, backups, notifier, ...extra })); s.listen(0, '127.0.0.1', () => r(s)); });
  const B = `http://127.0.0.1:${srv.address().port}`;
  const admin = client(B);
  const setup = await admin('POST', '/api/setup', { setupCode: 'code-qa', name: 'Admin', login: 'chef', password: 'Gombe-Kin-2026', team: TEAM });
  if (setup.status !== 201) throw new Error(`setup ${setup.status} ${JSON.stringify(setup.json)}`);
  const team = await teamClients(() => client(B), setup.json, admin);
  if (pricing === 'legacy') await store.write(d => { d.settings.invitationPriceUSD = 0.62; d.settings.eventPublishFeeUSD = 0; });
  return { srv, B, admin, team, store };
}
let orgSeq = 0;
export async function verifiedOrganizer(ctx) {
  orgSeq++;
  const { c, id } = await createOrganizer(ctx.admin, () => client(ctx.B), { name: `Orga QA ${orgSeq}`, organizationName: `Structure QA ${orgSeq}`, phone: `08130000${10 + orgSeq}`, email: `qa${orgSeq}.${Date.now().toString(36)}@ex.cd` });
  await c('POST', '/api/organizer/documents', { version: DEFAULT_DOCUMENTS_VERSION, contract: true, partnership: true });
  await c('PUT', '/api/organizer/payout', { method: 'mobile', operator: 'M-Pesa', accountNumber: `08130000${10 + orgSeq}`, accountName: `Orga QA ${orgSeq}` });
  const v = await ctx.team.finance('POST', `/api/organizers/${id}/verify-payout`, {});
  if (v.status !== 200) throw new Error(`verify-payout ${v.status} ${JSON.stringify(v.json)}`);
  return { c, id };
}
let cliSeq = 0;
export async function newClient(B) {
  cliSeq++;
  const c = client(B);
  const n = String(cliSeq).padStart(4, '0');
  const r = await c('POST', '/api/public/register', { name: `Client QA ${n}`, phone: `09930${n.padStart(5, '0')}`, email: `qa${n}@example.cd`, password: `Client-QA-${n}-x`, acceptPrivacy: true });
  if (r.status !== 201) throw new Error(`register ${r.status} ${JSON.stringify(r.json)}`);
  return c;
}

/** Serveur réel (processus séparé, stockage fichier). */
let port = 3900 + Math.floor(Math.random() * 500);
export function startServer(dataDir, extra = {}) {
  const p = spawn(process.execPath, ['server/index.mjs', '--production'], {
    cwd: new URL('../..', import.meta.url).pathname,
    env: { PATH: process.env.PATH, PORT: String(++port), HOST: '127.0.0.1', DATA_DIR: dataDir, DIST_DIR: dataDir, SETUP_CODE: 'code-qa-crash', PAYMENT_PROVIDER: 'simulation', VERIFICATION: 'off', TNB_VERIFY_TRACKING: '1', TRUST_PROXY: 'true', REQUIRE_2FA: 'false', ...extra },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
  p.log = () => out;
  p.base = `http://127.0.0.1:${port}`;
  p.exited = new Promise(r => p.on('exit', (code, sig) => r(code ?? sig)));
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const tick = async () => {
      try { const r = await fetch(`${p.base}/api/health`); if (r.status) return resolve(p); } catch { /* pas prêt */ }
      if (p.exitCode !== null) return resolve(p);
      if (Date.now() - t0 > 25000) return reject(new Error(`serveur non démarré :\n${out}`));
      setTimeout(tick, 100);
    };
    tick();
  });
}
export const kill9 = async p => { if (p.exitCode === null && p.signalCode === null) { p.kill('SIGKILL'); await p.exited; } };
