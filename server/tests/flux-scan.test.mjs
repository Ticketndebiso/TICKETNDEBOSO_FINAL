// 3.10.93 : flux temps réel des entrées entre portiques + scans « confirmés » (résultat instantané au téléphone).
// Autonome : node server/tests/flux-scan.test.mjs
import http from 'node:http';
import { bootApp, check, finish, verifiedOrganizer, client, sleep } from './qa-outils.mjs';
import { activate } from './equipe.mjs';
import { createScanHub } from '../flux-scan.mjs';
import { offlineKeyOf } from '../kolapass.mjs';

const ctx = await bootApp();
const { admin, store, B } = ctx;
const A = await verifiedOrganizer(ctx);
const Z = await verifiedOrganizer(ctx);
const H = 3600_000, D = 24 * H;
const iso = ms => new Date(ms).toISOString();
const start = Date.now() + 5 * D;
const base = { venue: 'Stade', city: 'Kinshasa', standardPriceUSD: 10, standardCap: 200, vipPriceUSD: 40, vipCap: 50, gateCount: 1, eventDate: iso(start), endsAt: iso(start + 5 * H) };
const E = (await admin('POST', '/api/events', { ...base, title: 'Concert Flux', ownerId: A.id })).json.result;
const F = (await admin('POST', '/api/events', { ...base, title: 'Autre Flux', ownerId: Z.id })).json.result;
const sold = (await admin('POST', '/api/passes/sell', { eventId: E.id, tierName: 'Standard', holderName: 'Marie Kabila', quantity: 8 })).json.result.passes;
await admin('POST', '/api/passes/sell', { eventId: F.id, tierName: 'Standard', holderName: 'Autre', quantity: 2 });
const mkAgent = async n => {
  const r = await admin('POST', '/api/users', { name: `Agent Flux ${n}`, login: `agent.flux${n}`, role: 'agent' });
  return activate(() => client(B), `agent.flux${n}`, r.json.temporaryPassword, `Agent-Flux-${n}-2026x`);
};
const ag1 = await mkAgent(1), ag2 = await mkAgent(2);
const qr = i => sold[i].qrPayload;
const code = i => sold[i].passCode;

/** Ouvre le flux d'un client ; renvoie { events, status, closed, close() }. */
function openStream(c) {
  return new Promise((resolve, reject) => {
    const s = { events: [], status: 0, closed: false, buf: '', headers: {} };
    const u = new URL(B + '/api/scan/stream');
    const req = http.get({ hostname: u.hostname, port: u.port, path: u.pathname, headers: { Cookie: c.cookie(), 'X-Forwarded-For': '203.0.113.9', Accept: 'text/event-stream' } }, res => {
      s.status = res.statusCode; s.headers = res.headers;
      res.setEncoding('utf8');
      res.on('data', d => {
        s.buf += d;
        let i;
        while ((i = s.buf.indexOf('\n\n')) >= 0) {
          const blk = s.buf.slice(0, i); s.buf = s.buf.slice(i + 2);
          const line = blk.split('\n').find(l => l.startsWith('data: '));
          if (line) s.events.push({ ...JSON.parse(line.slice(6)), rx: performance.now() });
        }
      });
      res.on('end', () => { s.closed = true; });
      res.on('close', () => { s.closed = true; });
      s.close = () => req.destroy();
      if (res.statusCode !== 200) { res.resume(); return resolve(s); }
      const t = setInterval(() => { if (s.events.some(e => e.t === 'ready')) { clearInterval(t); resolve(s); } }, 5);
    });
    req.on('error', e => { if (!s?.closed) reject(e); });
  });
}
const waitFor = async (fn, ms = 1500) => { const t = Date.now(); while (Date.now() - t < ms) { if (fn()) return true; await sleep(5); } return false; };

// ---------------------------------------------------------------- accès au flux
const anon = await fetch(B + '/api/scan/stream', { headers: { 'X-Forwarded-For': '203.0.113.50' } });
check(anon.status === 401, 'flux sans session : refusé (401)', anon.status);
const cl = client(B);
await cl('POST', '/api/public/register', { name: 'Client Flux', phone: '099300999', email: 'flux@example.cd', password: 'Client-Flux-2026x', acceptPrivacy: true });
const sCl = await openStream(cl);
check(sCl.status === 403 || sCl.status === 401, `flux d'un client : refusé (${sCl.status})`);

// ---------------------------------------------------------------- diffusion entre portiques
const s2 = await openStream(ag2);
const s1 = await openStream(ag1);
const sAdmin = await openStream(admin);
const sA = await openStream(A.c);   // organisateur de l'événement
const sZ = await openStream(Z.c);   // autre organisateur
check(s2.status === 200 && /text\/event-stream/.test(s2.headers['content-type']), 'flux agent : text/event-stream', s2.headers['content-type']);
check(/no-transform/.test(s2.headers['cache-control'] || '') && s2.headers['x-accel-buffering'] === 'no', 'en-têtes anti-tampon proxy (no-transform, X-Accel-Buffering)');

const t0 = performance.now();
const r0 = await ag1('POST', '/api/scan', { code: qr(0), gate: 'Porte 1', eventId: E.id });
const tResp = performance.now() - t0;
check(r0.json.result.outcome === 'valid_entry', 'portique 1 : entrée acceptée', r0.json);
check(await waitFor(() => s2.events.some(e => e.t === 'in')), 'portique 2 : reçoit l\'entrée par le flux');
const ev2 = s2.events.find(e => e.t === 'in');
const lag = ev2 ? ev2.rx - t0 - tResp : 9999;
console.log(`  (réponse du scan : ${tResp.toFixed(1)} ms ; événement reçu par l'autre portique ${lag.toFixed(1)} ms après la réponse)`);
check(ev2 && ev2.k === offlineKeyOf(sold[0].qrSignature || qr(0).match(/"sig":"([^"]+)"/)?.[1]) , 'empreinte de signature fournie à l\'agent', ev2);
check(ev2 && ev2.e === E.id && ev2.g === 'Porte 1' && /^[0-9TZ:.\-]+$/.test(ev2.at), 'événement, portique et heure fournis', ev2);
check(ev2 && ev2.c !== code(0) && /•/.test(ev2.c), 'agent : code ABRÉGÉ seulement (jamais le code complet)', ev2?.c);
const raw2 = JSON.stringify(s2.events);
check(!raw2.includes(code(0)) && !/holderPhone|pricePaid|qrSignature|HMAC|Marie/.test(raw2), 'aucun téléphone, montant, signature ni nom dans le flux agent');
check(await waitFor(() => sAdmin.events.some(e => e.t === 'in')) && sAdmin.events.find(e => e.t === 'in').c === code(0), 'administrateur : reçoit le code complet (comme dans sa liste)');
check(await waitFor(() => sA.events.some(e => e.t === 'in')), 'organisateur de l\'événement : reçoit l\'entrée');
await sleep(80);
check(!sZ.events.some(e => e.t === 'in'), 'autre organisateur : ne reçoit rien (événement qui n\'est pas le sien)');
check(!s1.events.some(e => e.t === 'in'), 'le portique qui scanne ne reçoit pas l\'écho de son propre scan');

// Doublon : le serveur reste l'autorité
const dup = await ag2('POST', '/api/scan', { code: qr(0), gate: 'Porte 1', eventId: E.id });
check(dup.json.result.outcome === 'fraud_duplicate', 'même billet au portique 2 : refusé (DÉJÀ ENTRÉ)', dup.json);

// ---------------------------------------------------------------- scans confirmés (résultat instantané côté téléphone)
const at = () => new Date(Date.now() - 120).toISOString();
const n0 = s1.events.filter(e => e.t === 'in').length;
let sy = await ag2('POST', '/api/scan/sync', { scans: [{ qr: qr(1), gate: 'Porte 1', timestamp: at(), confirm: true }] });
let rs = sy.json.result.results[0];
check(sy.status === 200 && rs.outcome === 'valid_entry' && !rs.offlineUnauthorized, 'scan confirmé : accepté, sans alerte « hors ligne non autorisé »', sy.json);
check(await waitFor(() => s1.events.filter(e => e.t === 'in').length > n0), 'scan confirmé : diffusé aux autres portiques');
const lg = store.read().logs.find(l => l.passId === sold[1].id && l.result === 'granted');
check(lg && !lg.offlineSynced && !lg.offlineUnauthorized, 'journal : entrée normale (pas marquée « hors ligne »)', lg);
const ts = at();
await ag2('POST', '/api/scan/sync', { scans: [{ qr: qr(2), gate: 'Porte 1', timestamp: ts, confirm: true }] });
sy = await ag2('POST', '/api/scan/sync', { scans: [{ qr: qr(2), gate: 'Porte 1', timestamp: ts, confirm: true }] });
check(sy.json.result.results[0].outcome === 'already_synced', 'confirmation renvoyée (coupure réseau) : idempotente, pas de fausse fraude', sy.json);
// Sans « confirm » : toujours traité comme un scan hors ligne non autorisé (comportement inchangé)
sy = await ag2('POST', '/api/scan/sync', { scans: [{ qr: qr(3), gate: 'Porte 1', timestamp: at() }] });
check(sy.json.result.results[0].offlineUnauthorized === true, 'sans « confirm » : toujours signalé hors ligne non autorisé (inchangé)', sy.json);
// Course entre deux portiques : le 2e est informé avec les détails du 1er passage
await ag1('POST', '/api/scan', { code: qr(4), gate: 'Porte 1', eventId: E.id });
sy = await ag2('POST', '/api/scan/sync', { scans: [{ qr: qr(4), gate: 'Porte 1', timestamp: at(), confirm: true }] });
rs = sy.json.result.results[0];
check(rs.outcome === 'fraud_duplicate' && rs.reason === 'duplicate' && rs.previousGate === 'Porte 1' && !!rs.previousCheckIn && String(rs.holderName).startsWith('Marie Kabila'), 'doublon découvert à la confirmation : motif, 1er passage et nom renvoyés', rs);
check(!/qrSignature|holderPhone|pricePaid/.test(JSON.stringify(sy.json)), 'la réponse de synchronisation ne contient ni signature, ni téléphone, ni montant');
// Billet bloqué / inconnu / mauvais événement : motifs
await admin('POST', `/api/passes/${sold[5].id}/blacklist`, { reason: 'test' });
sy = await ag2('POST', '/api/scan/sync', { scans: [{ qr: qr(5), gate: 'Porte 1', timestamp: at(), confirm: true }, { passCode: 'E99-ZZZZZZZZZZ', gate: 'Porte 1', timestamp: at(), confirm: true }] });
check(sy.json.result.results[0].reason === 'blocked' && sy.json.result.results[1].reason === 'unknown', 'billet bloqué / code inconnu : motifs « blocked » / « unknown »', sy.json.result.results);

// ---------------------------------------------------------------- limites du flux
const many = [];
for (let i = 0; i < 7; i++) many.push(await openStream(ag1));
await sleep(100);
check(many[0].closed && !many[6].closed, 'plus de 6 flux pour un même compte : le plus ancien est fermé');
many.forEach(m => m.close());

// Battement + session fermée (module seul, battement rapide)
const hub = createScanHub({ heartbeatMs: 40 });
let valid = true;
const srv = http.createServer((req, res) => { hub.attach(req, res, { id: 'u1' }, { valid: () => valid }); });
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const raw = { chunks: '', ended: false };
await new Promise(r => http.get({ port: srv.address().port, host: '127.0.0.1' }, res => { res.setEncoding('utf8'); res.on('data', d => { raw.chunks += d; }); res.on('end', () => { raw.ended = true; }); r(); }));
await sleep(150);
check(/: \d+\n\n/.test(raw.chunks) && !raw.ended, 'battement régulier envoyé (connexion maintenue)');
valid = false;
check(await waitFor(() => raw.ended, 500) && hub.size === 0, 'session invalidée : le flux est fermé au battement suivant');
srv.close();
const full = createScanHub({ maxTotal: 1 });
const fake = () => ({ writeHead() {}, write() {}, end() {}, on() {}, writableLength: 0, destroyed: false });
const fakeReq = () => ({ socket: { setNoDelay() {}, setKeepAlive() {}, setTimeout() {} }, on() {} });
check(full.attach(fakeReq(), fake(), { id: 'a' }) === true && full.attach(fakeReq(), fake(), { id: 'b' }) === false, 'serveur plein : nouvelle connexion refusée (repli sur la synchronisation)');
full.closeAll();

[s1, s2, sAdmin, sA, sZ].forEach(s => s.close());
ctx.srv.close();
finish('Flux temps réel des entrées');
