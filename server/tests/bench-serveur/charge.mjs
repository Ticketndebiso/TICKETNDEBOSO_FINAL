// générateur de charge dans un processus séparé
import http from 'node:http';
import fs from 'node:fs';
const [dir, port] = [process.argv[2], process.argv[3]];
const { evId, qr } = JSON.parse(fs.readFileSync(dir + '/qr.json'));
const agent = new http.Agent({ keepAlive: true, maxSockets: 64 });
const req = (method, path, body, cookie) => new Promise((res, rej) => {
  const data = body ? Buffer.from(JSON.stringify(body)) : null;
  const t = performance.now();
  const r = http.request({ agent, host: '127.0.0.1', port, path, method, headers: { 'X-Requested-With': 'kolapass', 'Content-Type': 'application/json', ...(data ? { 'Content-Length': data.length } : {}), ...(cookie ? { Cookie: cookie } : {}) } }, resp => {
    const ch = []; resp.on('data', c => ch.push(c)); resp.on('end', () => { const txt = Buffer.concat(ch).toString(); res({ status: resp.statusCode, ms: performance.now() - t, st: parseFloat(/dur=([\d.]+)/.exec(resp.headers['server-timing']||'')?.[1]), json: txt ? JSON.parse(txt) : null, cookie: (resp.headers['set-cookie'] || [])[0]?.split(';')[0] }); });
  });
  r.on('error', rej); if (data) r.write(data); r.end();
});
const l = await req('POST', '/api/auth/login', { login: 'agent.bench', password: 'Gombe-Bench-2026x' });
const ck = l.cookie; if (!ck) throw new Error('login ' + JSON.stringify(l.json));
const scan = i => req('POST', '/api/scan', { code: qr[i], gate: 'Porte 1', eventId: evId }, ck);
const pct = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))];
const stat = (label, a) => { a.sort((x, y) => x - y); console.log(`${label.padEnd(30)} médiane ${pct(a, .5).toFixed(2)} ms · p95 ${pct(a, .95).toFixed(2)} ms · max ${a.at(-1).toFixed(2)} ms`); };
let k = 0;
for (let i = 0; i < 30; i++) await scan(k++);
const N = Number(process.env.N) || 500, lat = [], srv = [];
for (let i = 0; i < N; i++) { const r = await scan(k++); if (r.json.result.outcome !== 'valid_entry') throw new Error(JSON.stringify(r.json)); lat.push(r.ms); srv.push(r.st); }
stat(`séquentiel (${N}) — mesuré par le client`, lat);
if (srv.some(x => x > 0)) stat(`séquentiel (${N}) — dans le serveur`, srv.filter(x => x >= 0));
if (process.env.SEQ_ONLY) process.exit(0);
// 30 portiques : chacun envoie un scan, attend la réponse, en renvoie un (rafales continues)
const par = [], psrv = []; const t0 = performance.now(); let done = 0; const TOTAL = 3000;
await Promise.all(Array.from({ length: 30 }, async () => { while (k < 20 + N + TOTAL) { const i = k++; const r = await scan(i); par.push(r.ms); if (r.st >= 0) psrv.push(r.st); done++; } }));
stat('30 portiques en continu — client', par);
if (psrv.length) stat('30 portiques en continu — serveur', psrv);
console.log(`débit : ${Math.round(done / ((performance.now() - t0) / 1000))} scans/s`);
// 30 portiques, un scan chacun à la fois, espacés (réel : un scan toutes les 2 s par portique)
const real = [], rsrv = [];
for (let round = 0; round < 40; round++) { const rs = await Promise.all(Array.from({ length: 30 }, () => scan(k++))); rs.forEach(r => { real.push(r.ms); if (r.st >= 0) rsrv.push(r.st); }); await new Promise(r => setTimeout(r, 25)); }
stat('30 scans simultanés — client', real);
if (rsrv.length) stat('30 scans simultanés — serveur', rsrv);
process.exit(0);
