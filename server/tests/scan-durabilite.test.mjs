// 3.10.93 : durabilité de la réponse du scan. Par défaut (strict) : le scan est sur disque AVANT la réponse (perte nulle si le processus
// est tué juste après). Avec TNB_SCAN_DURABILITY=fast : réponse dès la décision, enregistrement par lots juste derrière (arrêt normal :
// rien de perdu). Autonome : node server/tests/scan-durabilite.test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { bootApp, check, finish, verifiedOrganizer, client, sleep } from './qa-outils.mjs';
import { activate } from './equipe.mjs';
import { createFileStore, loadFileDb } from '../store.mjs';

async function run(mode) {
  if (mode) process.env.TNB_SCAN_DURABILITY = mode; else delete process.env.TNB_SCAN_DURABILITY;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-dur-'));
  const store = createFileStore(dir);
  const ctx = await bootApp({ store });
  const { admin, B } = ctx;
  const A = await verifiedOrganizer(ctx);
  const future = new Date(Date.now() + 5 * 86400_000).toISOString();
  const ev = (await admin('POST', '/api/events', { venue: 'Stade', city: 'Kinshasa', standardPriceUSD: 10, standardCap: 100, gateCount: 1, eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), title: 'Durabilité', ownerId: A.id })).json.result;
  const sold = (await admin('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'Lot', quantity: 40 })).json.result.passes;
  const r = await admin('POST', '/api/users', { name: 'Agent Dur', login: 'agent.dur', role: 'agent' });
  const ag = await activate(() => client(B), 'agent.dur', r.json.temporaryPassword, 'Agent-Dur-2026x');
  await store.drain();
  return { dir, store, ctx, sold, ag, ev };
}
const usedOnDisk = (dir, sold) => { const { db } = loadFileDb(dir); const ids = new Set(sold.map(s => s.id)); return db.passes.filter(p => ids.has(p.id) && p.status === 'used').length; };

// ---- strict (défaut)
{
  const { dir, store, ctx, sold, ag, ev } = await run(null);
  let ok = 0;
  for (let i = 0; i < 20; i++) { const x = await ag('POST', '/api/scan', { code: sold[i].qrPayload, gate: 'Porte 1', eventId: ev.id }); if (x.json?.result?.outcome === 'valid_entry') ok++; }
  const onDisk = usedOnDisk(dir, sold);   // sans flush, sans fermeture : comme si le processus était tué maintenant
  check(ok === 20 && onDisk === 20, `strict : 20 entrées confirmées = 20 déjà sur disque à la réponse (${onDisk})`, { ok, onDisk });
  ctx.srv.close(); await store.close(); fs.rmSync(dir, { recursive: true, force: true });
}
// ---- fast
{
  const { dir, store, ctx, sold, ag, ev } = await run('fast');
  let ok = 0;
  for (let i = 0; i < 20; i++) { const x = await ag('POST', '/api/scan', { code: sold[i].qrPayload, gate: 'Porte 1', eventId: ev.id }); if (x.json?.result?.outcome === 'valid_entry') ok++; }
  check(ok === 20, 'fast : 20 entrées confirmées');
  const dup = await ag('POST', '/api/scan', { code: sold[0].qrPayload, gate: 'Porte 1', eventId: ev.id });
  check(dup.json.result.outcome === 'fraud_duplicate', 'fast : un doublon est refusé tout de suite (la mémoire fait foi)');
  await store.drain();                      // arrêt normal : tout est enregistré
  check(usedOnDisk(dir, sold) === 20, 'fast : après l\'enregistrement du lot (ou arrêt normal), les 20 entrées sont sur disque');
  await sleep(20);
  ctx.srv.close(); await store.close();
  const again = createFileStore(dir);
  check(again.read().passes.filter(p => p.status === 'used').length >= 20, 'fast : après redémarrage, les entrées sont toujours là');
  await again.close(); fs.rmSync(dir, { recursive: true, force: true });
}
delete process.env.TNB_SCAN_DURABILITY;
finish('Durabilité de la réponse du scan');
