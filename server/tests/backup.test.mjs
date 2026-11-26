// Module Sauvegardes : création, liste, téléchargement, restauration (avec sauvegarde de sécurité),
// planification, durée de conservation, contrôle d'intégrité, droits.
// Autonome : node server/tests/backup.test.mjs
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { createApp } from '../app.mjs';
import { createBackupManager } from '../backups.mjs';
import { createFileStore, createMemoryStore } from '../store.mjs';
import { createPaymentProvider } from '../payments.mjs';
import { TEAM } from './equipe.mjs';

let passed = 0;
const ok = (c, m, x) => { if (!c) { console.error(`✗ ${m}`, x !== undefined ? JSON.stringify(x).slice(0, 400) : ''); process.exit(1); } passed++; console.log(`✓ ${m}`); };
const listen = h => new Promise(r => { const s = http.createServer(h); s.listen(0, '127.0.0.1', () => r(s)); });
function client(base) {
  let cookie = '';
  const call = async (method, url, body, raw) => {
    const res = await fetch(base + url, {
      method,
      headers: { 'X-Requested-With': 'kolapass', ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = /Max-Age=0/.test(set) ? '' : set.split(';')[0];
    if (raw) return { status: res.status, headers: res.headers, buf: Buffer.from(await res.arrayBuffer()) };
    return { status: res.status, headers: res.headers, json: await res.json().catch(() => null) };
  };
  call.login = (login, password) => call('POST', '/api/auth/login', { login, password });
  return call;
}

async function suite(label, store, dataDirForStore) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-bk-'));
  const mirror = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-bk-mirror-'));
  let clock = Date.parse('2026-10-08T10:00:00Z');
  const backups = createBackupManager({ store, dir, mirrorDir: mirror, log: () => {}, now: () => clock });
  const srv = await listen(createApp({ store, setupCode: 'code', payment: createPaymentProvider({}), backups }));
  const B = `http://127.0.0.1:${srv.address().port}`;
  const admin = client(B);
  let r = await admin('POST', '/api/setup', { setupCode: 'code', name: 'Admin', login: 'chef', password: 'Gombe-Kin-2026' , team: TEAM });
  ok(r.status === 201, `[${label}] administrateur créé`);

  r = await admin('POST', '/api/users', { name: 'Orga', login: 'orga', role: 'organizer' , documents: ['RCCM'] });
  const orga = client(B);
  await orga.login('orga', r.json.temporaryPassword);
  await orga('POST', '/api/auth/password', { currentPassword: r.json.temporaryPassword, newPassword: 'Lingwala-77-ok' });
  r = await orga('GET', '/api/backups');
  ok(r.status === 403, `[${label}] organisateur : pas d'accès aux sauvegardes`);
  r = await client(B)('GET', '/api/backups');
  ok(r.status === 401, `[${label}] visiteur : pas d'accès aux sauvegardes`);

  // Sauvegarde manuelle
  await orga('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Concert A', venue: 'Stade', city: 'Kinshasa', eventDate: '2026-12-20T18:00:00Z', endsAt: new Date(Date.parse('2026-12-20T18:00:00Z') + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: 50 });
  r = await admin('POST', '/api/backups', { note: 'avant la saison' });
  ok(r.status === 201 && /^tnb-20261008-100000-manuel\.json\.gz$/.test(r.json.backup.name), `[${label}] sauvegarde manuelle créée`, r.json);
  const first = r.json.backup;
  ok(first.counts.events === 1 && first.counts.users === 5 && /^[0-9a-f]{64}$/.test(first.sha256), `[${label}] description : nombre d'éléments (admin, équipe de 3, organisateur) et empreinte SHA-256`);
  ok(fs.existsSync(path.join(mirror, first.name)), `[${label}] copie dans le second dossier (BACKUP_MIRROR_DIR)`);
  r = await admin('GET', '/api/backups');
  ok(r.json.backups.length === 1 && r.json.backups[0].note === 'avant la saison' && r.json.backups[0].by === 'chef', `[${label}] liste avec auteur et commentaire`);
  ok(r.json.status.enabled === true && r.json.status.intervalHours === 24 && r.json.status.keep === 30, `[${label}] réglages par défaut : toutes les 24 h, 30 conservées`);

  // Téléchargement : JSON compressé, sans sessions, conforme à l'empreinte
  r = await admin('GET', `/api/backups/${first.name}`, null, true);
  ok(r.status === 200 && r.headers.get('content-type') === 'application/gzip', `[${label}] téléchargement du fichier .json.gz`);
  const dl = JSON.parse(zlib.gunzipSync(r.buf).toString('utf8'));
  ok(dl.events.length === 1 && !('sessions' in dl) && dl.schema === 1, `[${label}] contenu complet, sans les sessions de connexion`);

  // Noms piégés
  for (const bad of ['..%2Fkolapass.json', 'kolapass.json', 'tnb-20261008-100000-manuel.json.gz%2F..%2F..%2Fx', '%2Fetc%2Fpasswd']) {
    r = await admin('GET', `/api/backups/${bad}`);
    ok(r.status === 400 || r.status === 404, `[${label}] nom refusé : ${decodeURIComponent(bad)}`, r.status);
  }

  // Modification puis restauration
  await orga('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Concert B', venue: 'Salle', city: 'Matadi', eventDate: '2026-12-21T18:00:00Z', endsAt: new Date(Date.parse('2026-12-21T18:00:00Z') + 4 * 3600_000).toISOString(), standardPriceUSD: 5, standardCap: 10 });
  const versionBefore = (await admin('GET', '/api/state')).json.version;
  clock += 60_000;
  r = await admin('POST', `/api/backups/${first.name}/restore`);
  ok(r.status === 200 && /avant-restauration/.test(r.json.safety), `[${label}] restauration : état actuel sauvegardé avant`, r.json);
  const safety = r.json.safety;
  r = await admin('GET', '/api/state');
  ok(r.status === 401, `[${label}] après restauration : reconnexion demandée`);
  await admin.login('chef', 'Gombe-Kin-2026');
  r = await admin('GET', '/api/state');
  ok(r.json.events.map(e => e.title).join() === 'Concert A', `[${label}] données revenues à l'état de la sauvegarde`);
  ok(r.json.version > versionBefore, `[${label}] version des données supérieure : tous les postes rechargent`);
  ok(r.json.audit.some(a => a.action === 'Sauvegarde restaurée'), `[${label}] restauration inscrite au journal d'audit`);
  r = await orga('GET', '/api/state');
  ok(r.status === 401, `[${label}] sessions des autres comptes fermées`);

  // Annuler la restauration : revenir à la sauvegarde de sécurité
  clock += 60_000;
  r = await admin('POST', `/api/backups/${safety}/restore`);
  ok(r.status === 200, `[${label}] annulation : restauration de la sauvegarde de sécurité`);
  await admin.login('chef', 'Gombe-Kin-2026');
  r = await admin('GET', '/api/state');
  ok(r.json.events.length === 2, `[${label}] annulation réussie : les 2 événements sont de retour`);


  // Fichier endommagé
  const bad = path.join(dir, first.name);
  const tampered = JSON.parse(zlib.gunzipSync(fs.readFileSync(bad)).toString()); tampered.events = [];
  fs.writeFileSync(bad, zlib.gzipSync(JSON.stringify(tampered)));
  r = await admin('POST', `/api/backups/${first.name}/restore`);
  ok(r.status === 422 && /endommagée/.test(r.json.error), `[${label}] fichier modifié (empreinte différente) : restauration refusée`);
  r = await admin('GET', '/api/state');
  ok(r.status === 200 && r.json.events.length === 2, `[${label}] base intacte après le refus`);

  // Suppression
  r = await admin('DELETE', `/api/backups/${first.name}`);
  ok(r.status === 200 && !fs.existsSync(bad) && !fs.existsSync(`${bad}.meta`), `[${label}] suppression d'une sauvegarde`);
  r = await admin('DELETE', `/api/backups/${first.name}`);
  ok(r.status === 404, `[${label}] sauvegarde déjà supprimée : 404`);

  // Réglages et planification
  r = await admin('PUT', '/api/settings', { backup: { intervalHours: 0 } });
  ok(r.status === 400, `[${label}] fréquence invalide refusée`);
  r = await admin('PUT', '/api/settings', { backup: { intervalHours: 6, keep: 3, enabled: true } });
  ok(r.status === 200 && r.json.result.backup.intervalHours === 6, `[${label}] réglages enregistrés : toutes les 6 h, 3 conservées`);
  const autos = [];
  for (let i = 0; i < 5; i++) {
    clock += 6 * 3600_000;
    autos.push(await backups.tick());
    ok((await backups.tick()) === null, `[${label}] planification : pas de doublon dans l'intervalle (${i + 1})`);
  }
  ok(autos.every(Boolean), `[${label}] sauvegarde automatique toutes les 6 h`);
  r = await admin('GET', '/api/backups');
  const kinds = r.json.backups.map(b => b.kind);
  ok(kinds.filter(k => k === 'auto').length === 3, `[${label}] conservation : seules les 3 dernières automatiques restent`, kinds);
  ok(kinds.filter(k => k === 'avant-restauration').length === 2, `[${label}] les sauvegardes de sécurité ne sont pas effacées par la rotation`, kinds);
  ok(r.json.status.lastAutoAt === r.json.backups.find(b => b.kind === 'auto').createdAt && Date.parse(r.json.status.nextAt) - Date.parse(r.json.status.lastAutoAt) === 6 * 3600_000, `[${label}] prochaine sauvegarde annoncée`);
  await admin('PUT', '/api/settings', { backup: { enabled: false } });
  clock += 48 * 3600_000;
  ok((await backups.tick()) === null, `[${label}] planification désactivée : aucune sauvegarde`);

  // Import d'un fichier (ancienne route) : sauvegarde de sécurité aussi
  const exported = (await admin('GET', '/api/backup')).json;
  const before = backups.list().length;
  r = await admin('POST', '/api/restore', { ...exported, events: [] });
  ok(r.status === 200 && backups.list().length === before + 1 && backups.list()[0].kind === 'avant-restauration', `[${label}] import d'un fichier : sauvegarde de sécurité créée d'abord`);
  await admin.login('chef', 'Gombe-Kin-2026');
  r = await admin('POST', '/api/restore', { schema: 1, users: [], events: [], passes: [] });
  ok(r.status === 400, `[${label}] fichier sans administrateur refusé`);

  if (dataDirForStore) {
    await store.flush();
    const onDisk = JSON.parse(fs.readFileSync(path.join(dataDirForStore, 'kolapass.json'), 'utf8'));
    ok(onDisk.events.length === 0, `[${label}] restauration écrite immédiatement sur le disque`);
  }
  // 2.9.0 : une sauvegarde contenant une demande de reversement ouverte ne la ramène pas « à payer »
  await store.write(d => { d.payouts.unshift({ id: 'pay-bk-1', eventId: 'evt-bk', amountUSD: 10, status: 'admin_approved', approvals: [], requestedAt: new Date().toISOString(), reference: 'REV-2026-09999' }); });
  clock += 60_000;
  r = await admin('POST', '/api/backups', { note: 'avec une demande ouverte' });
  const withOpen = r.json.backup?.name || r.json.name || (await admin('GET', '/api/backups')).json.backups[0].name;
  clock += 60_000;
  r = await admin('POST', `/api/backups/${withOpen}/restore`);
  ok(r.status === 200, `[${label}] restauration d'une sauvegarde contenant une demande ouverte`, r.json);
  await admin.login('chef', 'Gombe-Kin-2026');
  const pk = store.read().payouts.find(p => p.id === 'pay-bk-1');
  ok(pk && pk.status === 'rejected' && /double paiement/.test(pk.rejectReason), `[${label}] demande ouverte refusée après restauration (pas de double paiement)`, pk);
  srv.close();
}

await suite('mémoire', createMemoryStore());
const dd = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-file-'));
await suite('fichier', createFileStore(dd), dd);

console.log(`\n${passed} vérifications réussies (sauvegardes).`);
process.exit(0);
