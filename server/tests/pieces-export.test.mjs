// 3.10.93 — Pièces justificatives chiffrées des établissements + export des données. Autonome :
// TNB_VERIFY_TRACKING=1 node server/tests/pieces-export.test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { setDataKey } from '../auth.mjs';
import { createPaymentProvider } from '../payments.mjs';
import { toXlsx, toCsv } from '../exports.mjs';
import { bootApp, check, finish, verifiedOrganizer, client } from './qa-outils.mjs';
import { DEFAULT_DOCUMENTS_VERSION } from '../kolapass.mjs';
import { createOrganizer } from './equipe.mjs';

setDataKey('cle-de-test-pieces-justificatives-3-10-93-assez-longue');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-pieces-test-'));
const ctx = await bootApp({ payment: createPaymentProvider({}), piecesDir: dir });
const { admin, team, store, B } = ctx;
const db = () => store.read();

// Fichiers d'essai : de vrais formats minimaux.
const MARK = 'CONFIDENTIEL-RCCM-0042';
const pdf = Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n% ${MARK}\ntrailer<</Root 1 0 R>>\n%%EOF\n`);
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`IHDR-${MARK}-`), crypto.randomBytes(40)]);
const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from(`JFIF-${MARK}-`), crypto.randomBytes(40)]);
const xlsx = toXlsx('Essai', ['A', 'B'], [[MARK, 1]]);
const up = (c, userId, name, buf, kind = 'registre') => c('POST', `/api/pieces/for/${userId}`, { kind, name, data: buf.toString('base64') });

// ----- Dépôt à l'ouverture du compte (par l'administrateur) -----
const orga = await createOrganizer(admin, () => client(B), { name: 'Marie Établissement', organizationName: 'Entreprise Kasa SARL', onboarding: true });
await orga.c('POST', '/api/organizer/documents', { version: DEFAULT_DOCUMENTS_VERSION, contract: true, partnership: true });
await orga.c('PUT', '/api/organizer/payout', { method: 'mobile', operator: 'M-Pesa', accountNumber: '0812345678', accountName: 'Marie Établissement' });
let r = await up(admin, orga.id, 'RCCM Kasa.pdf', pdf, 'registre');
check(r.status === 201 && r.json.piece.mime === 'application/pdf' && r.json.piece.name === 'RCCM Kasa.pdf' && r.json.piece.review.status === 'pending', 'PDF déposé : type reconnu par sa signature, état « à examiner »');
const pdfId = r.json.piece.id;
r = await up(admin, orga.id, 'carte.jpg', jpg, 'identite');
check(r.status === 201 && r.json.piece.mime === 'image/jpeg', 'JPG déposé (pièce d\'identité du représentant)');
const jpgId = r.json.piece.id;
r = await up(admin, orga.id, 'scan.png', png, 'nif');
check(r.status === 201 && r.json.piece.mime === 'image/png', 'PNG déposé');
r = await up(admin, orga.id, 'statuts.xlsx', xlsx, 'statuts');
check(r.status === 201 && r.json.piece.mime.includes('spreadsheetml'), 'Excel déposé (autre format accepté)');

// ----- Chiffrement sur le disque -----
const files = fs.readdirSync(dir).filter(f => f.endsWith('.bin'));
check(files.length === 4, '4 fichiers dans le coffre', files);
const onDisk = files.map(f => fs.readFileSync(path.join(dir, f)));
check(onDisk.every(b => !b.includes(MARK) && !b.includes('%PDF') && !b.includes('JFIF')), 'aucun fichier du disque ne contient le texte du document : tout est chiffré');
const rec = db().pieces.find(p => p.id === pdfId);
check(/^enc1:/.test(rec.key) && !JSON.stringify(rec).includes(MARK), 'la clé du fichier est elle-même chiffrée par TNB_DATA_KEY');
check(fs.statSync(path.join(dir, `${pdfId}.bin`)).mode % 512 === 0o600 || (fs.statSync(path.join(dir, `${pdfId}.bin`)).mode & 0o077) === 0, 'fichier protégé (droits 0600)');
const state = JSON.stringify((await admin('GET', '/api/state')).json);
check(!state.includes(MARK) && !state.includes('"key":"enc1'), 'l\'état envoyé à l\'écran ne contient ni contenu ni clé de pièce');

// ----- Formats refusés -----
r = await up(admin, orga.id, 'virus.exe', Buffer.concat([Buffer.from('MZ'), crypto.randomBytes(200)]));
check(r.status === 400, 'exécutable refusé');
r = await up(admin, orga.id, 'faux.jpg', Buffer.from('<html><script>alert(1)</script></html>'.padEnd(60, ' ')));
check(r.status === 400, 'HTML déguisé en .jpg refusé (la signature compte, pas l\'extension)');
r = await up(admin, orga.id, 'piege.pdf', Buffer.from('%PDF-1.4\n1 0 obj<</S/JavaScript/JS(app.alert(1))>>endobj\n%%EOF'.padEnd(60, ' ')));
check(r.status === 400, 'PDF avec JavaScript refusé');
r = await up(admin, orga.id, 'gros.pdf', Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(5 * 1024 * 1024 + 10, 1)]));
check(r.status === 413 || r.status === 400, 'fichier de plus de 5 Mo refusé', r.status);
r = await up(admin, orga.id, 'x.pdf', pdf, 'inconnu');
check(r.status === 400, 'type de document inconnu refusé');
check(fs.readdirSync(dir).filter(f => f.endsWith('.bin')).length === 4, 'aucun fichier refusé n\'a été écrit sur le disque');

// ----- Qui peut lire -----
const raw = async (c, id) => { const res = await fetch(`${B}/api/pieces/${id}/file`, { headers: { Cookie: c.cookie(), 'X-Requested-With': 'kolapass' } }); return { status: res.status, buf: Buffer.from(await res.arrayBuffer()), headers: res.headers }; };
let f = await raw(admin, pdfId);
check(f.status === 200 && f.buf.equals(pdf) && /attachment/.test(f.headers.get('content-disposition')) && f.headers.get('x-content-type-options') === 'nosniff', 'administrateur : lit le PDF à l\'identique (téléchargement, nosniff)');
f = await raw(admin, jpgId);
check(f.status === 200 && f.buf.equals(jpg) && /inline/.test(f.headers.get('content-disposition')), 'image : affichable dans l\'écran de validation');
for (const role of ['ceo', 'commercial', 'finance']) { f = await raw(team[role], pdfId); check(f.status === 200 && f.buf.equals(pdf), `${role} (équipe de validation) : lit la pièce`); }
f = await raw(orga.c, pdfId);
check(f.status === 403, 'le titulaire du compte ne peut pas lire le contenu de ses pièces');
const other = await verifiedOrganizer(ctx);
f = await raw(other.c, pdfId);
check(f.status === 403, 'un autre organisateur ne peut pas lire la pièce');
f = await raw(client(B), pdfId);
check(f.status === 401, 'visiteur sans compte : refusé');
r = await other.c('GET', `/api/pieces/for/${orga.id}`);
check(r.status === 403, 'un autre organisateur ne peut pas lister les pièces');
r = await orga.c('GET', `/api/pieces/for/${orga.id}`);
check(r.status === 200 && r.json.pieces.length === 4 && !JSON.stringify(r.json).includes('"key"') && !JSON.stringify(r.json).includes('sha256'), 'le titulaire voit la liste (nom, type, état) sans clé ni empreinte');
r = await other.c('POST', `/api/pieces/for/${orga.id}`, { kind: 'autre', name: 'x.pdf', data: pdf.toString('base64') });
check(r.status === 403, 'un autre organisateur ne peut pas déposer sur ce compte');
check(db().audit.filter(a => a.action === 'Pièce justificative consultée').length >= 5, 'chaque consultation est tracée dans le journal d\'audit');

// ----- Intégrité : fichier modifié sur le disque -----
const p2 = db().pieces.find(p => p.id === jpgId);
const tampered = fs.readFileSync(path.join(dir, `${jpgId}.bin`)); tampered[tampered.length - 3] ^= 0xff;
fs.writeFileSync(path.join(dir, `${jpgId}.bin`), tampered);
f = await raw(admin, jpgId);
check(f.status === 500, 'fichier altéré sur le disque : lecture refusée (chiffrement authentifié)');
check(!!p2, 'fiche toujours présente');

// ----- Examen des pièces et validation du compte -----
r = await team.ceo('POST', `/api/pieces/${pdfId}/review`, { status: 'refused' });
check(r.status === 400, 'refus sans motif : impossible');
r = await orga.c('POST', `/api/pieces/${pdfId}/review`, { status: 'ok' });
check(r.status === 403, 'le titulaire ne peut pas valider sa propre pièce');
r = await team.ceo('POST', `/api/pieces/${pdfId}/review`, { status: 'ok', note: 'RCCM conforme' });
check(r.status === 200 && r.json.piece.review.status === 'ok' && r.json.piece.review.by, 'équipe : pièce jugée conforme, avec nom et date');
let sum = (await admin('GET', '/api/state')).json.piecesSummary?.[orga.id];
check(sum?.n === 4 && sum.ok === 1 && sum.pending === 3 && sum.establishment === true && sum.identity === false, 'résumé par compte pour les écrans (nombre, conformes, à examiner)', sum);
check(((await team.ceo('GET', '/api/state')).json.piecesSummary || {})[orga.id]?.n === 4, 'l\'équipe de validation reçoit aussi le résumé');
check((await orga.c('GET', '/api/state')).json.piecesSummary === undefined, 'l\'organisateur ne reçoit pas le résumé');

await admin('PATCH', `/api/organizers/${orga.id}`, { status: 'pending' });
r = await admin('PUT', '/api/settings', { orgDocsRequired: true });
check(r.status === 200 && db().settings.orgDocsRequired === true, 'réglage « pièces obligatoires » activé');
r = await admin('PATCH', `/api/organizers/${orga.id}`, { status: 'approved', plan: 'online' });
check(r.status === 409, 'validation refusée : pièce d\'identité pas encore conforme', r.json);
await team.finance('POST', `/api/pieces/${jpgId}/review`, { status: 'ok' });
r = await admin('PATCH', `/api/organizers/${orga.id}`, { status: 'approved', plan: 'online' });
check(r.status === 200 && r.json.user.organizerStatus === 'approved', 'validation acceptée : pièce d\'établissement et pièce d\'identité conformes', r.json);
await admin('PUT', '/api/settings', { orgDocsRequired: false });

// ----- Suppression -----
r = await orga.c('DELETE', `/api/pieces/${pdfId}`);
check(r.status === 403, 'le titulaire ne peut pas retirer une pièce déjà jugée conforme');
r = await orga.c('DELETE', `/api/pieces/${jpgId}`);
check(r.status === 403, 'ni une pièce jugée conforme par l\'équipe');
const png1 = db().pieces.find(p => p.kind === 'nif');
r = await orga.c('DELETE', `/api/pieces/${png1.id}`);
check(r.status === 200 && !fs.existsSync(path.join(dir, `${png1.id}.bin`)) && !db().pieces.some(p => p.id === png1.id), 'le titulaire retire une pièce non jugée : fiche et fichier effacés');
r = await team.ceo('DELETE', `/api/pieces/${pdfId}`);
check(r.status === 403, 'la suppression d\'une pièce conforme est réservée à l\'administrateur');
r = await admin('DELETE', `/api/pieces/${pdfId}`);
check(r.status === 200 && !fs.existsSync(path.join(dir, `${pdfId}.bin`)), 'administrateur : suppression complète (fiche + fichier)');

// ----- Sans clé de chiffrement : aucun dépôt -----
setDataKey('');
r = await up(admin, orga.id, 'sans-cle.pdf', pdf);
check(r.status === 503, 'sans TNB_DATA_KEY le dépôt est refusé (jamais de document en clair)');
setDataKey('cle-de-test-pieces-justificatives-3-10-93-assez-longue');

// ----- Export des données -----
r = await admin('GET', '/api/export');
const ids = r.json.datasets.map(d => d.id);
check(r.status === 200 && ['evenements', 'billets', 'scans', 'reversements', 'tresorerie', 'organisateurs', 'messages', 'comptes'].every(x => ids.includes(x)), 'administrateur : tous les jeux de données proposés', ids);
r = await team.ceo('GET', '/api/export');
check(!r.json.datasets.some(d => ['billets', 'scans', 'comptes', 'messages'].includes(d.id)) && r.json.datasets.some(d => d.id === 'tresorerie'), 'équipe : ni billets, ni scans, ni comptes, ni messages');
r = await other.c('GET', '/api/export');
check(r.json.datasets.some(d => d.id === 'billets') && !r.json.datasets.some(d => ['comptes', 'organisateurs', 'tresorerie'].includes(d.id)), 'organisateur : ses jeux, pas ceux de l\'administration');
check((await client(B)('GET', '/api/export')).status === 401, 'visiteur : export refusé');
r = await team.ceo('GET', '/api/export/billets');
check(r.status === 403, 'l\'équipe ne peut pas exporter les billets (acheteurs)');
r = await other.c('GET', '/api/export/comptes');
check(r.status === 403, 'organisateur : export des comptes refusé');
r = await admin('GET', '/api/export/inconnu');
check(r.status === 404, 'jeu inconnu : 404');

// Événements et billets de l'organisateur « other » pour de vraies données.
const ev = await other.c('POST', '/api/events', { title: '=cmd|\'/c calc\'!A1 Concert', venue: 'Stade', eventDate: new Date(Date.now() + 5 * 86400_000).toISOString(), endsAt: new Date(Date.now() + 5 * 86400_000 + 6 * 3600_000).toISOString(), standardGates: ['Porte A'], city: 'Kinshasa', standardPriceUSD: 10, standardCap: 100 });
check(ev.status === 200 || ev.status === 201, 'événement créé pour l\'export', ev.status);
const cr = await fetch(`${B}/api/export/evenements?format=csv`, { headers: { Cookie: admin.cookie(), 'X-Requested-With': 'kolapass' } });
const cb = Buffer.from(await cr.arrayBuffer()); const ctext = cb.toString('utf8');
check(cr.status === 200 && cb[0] === 0xef && cb[1] === 0xbb && cb[2] === 0xbf && ctext.includes('Code;Événement;Début') && ctext.includes("'=cmd"), 'CSV : marque UTF-8, séparateur « ; », formule neutralisée par une apostrophe', ctext.slice(0, 300));
r = await other.c('GET', '/api/export/evenements');
check(r.status === 200 && r.text.includes('Concert') && !r.text.includes('Entreprise Kasa'), 'organisateur : ne reçoit que ses événements');
const xr = await fetch(`${B}/api/export/evenements?format=xlsx`, { headers: { Cookie: admin.cookie(), 'X-Requested-With': 'kolapass' } });
const xb = Buffer.from(await xr.arrayBuffer());
check(xr.status === 200 && xb[0] === 0x50 && xb[1] === 0x4b && /spreadsheetml/.test(xr.headers.get('content-type')) && /\.xlsx"/.test(xr.headers.get('content-disposition')), 'Excel : fichier .xlsx (zip) livré');
fs.writeFileSync(path.join(dir, 'essai.xlsx'), xb);
const unz = (await import('node:child_process')).spawnSync('python3', ['-c', `import zipfile,sys\nz=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; s=z.read('xl/worksheets/sheet1.xml').decode(); print('CONCERT' if 'Concert' in s else 'VIDE')`, path.join(dir, 'essai.xlsx')], { encoding: 'utf8' });
check(/CONCERT/.test(unz.stdout), 'Excel : archive valide, feuille lisible et contenant l\'événement', unz.stderr);
const py = (await import('node:child_process')).spawnSync('python3', ['-c', `import openpyxl,sys\nwb=openpyxl.load_workbook(sys.argv[1]); ws=wb.active; print(ws.max_row, ws.max_column, ws['A1'].value)`, path.join(dir, 'essai.xlsx')], { encoding: 'utf8' });
check(py.status === 0 && /Code/.test(py.stdout), 'Excel : s\'ouvre dans openpyxl (en-têtes présents)', py.stderr || py.stdout);
r = await admin('GET', '/api/export/organisateurs');
check(r.text.includes('Entreprise Kasa') && !r.text.includes(MARK) && /Pièces conformes/.test(r.text), 'export organisateurs : état des pièces, jamais leur contenu');
check(db().audit.some(a => a.action === 'Export de données' && /Événements/.test(a.details)), 'chaque export est tracé dans le journal d\'audit');
let n429 = 0; for (let i = 0; i < 14; i++) if ((await admin('GET', '/api/export/tresorerie')).status === 429) n429++;
check(n429 > 0, `plus de 10 exports par minute : limité (${n429} refusés)`);
check(toCsv(['a'], [['=1+1'], [-5], [12.5]]).toString().includes("'=1+1") && toCsv(['a'], [[12.5]]).toString().includes('12,5'), 'CSV : virgule décimale pour Excel français');

// ----- Interface -----
const read = f => fs.readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
const pcs = read('src/components/Pieces.tsx'), adm = read('src/components/AdminPanel.tsx'), rep = read('src/components/ReportsView.tsx'), exp = read('src/components/ExportCenter.tsx'), orgSp = read('src/components/OrganizerSpace.tsx'), app = read('src/KolaPassApp.tsx');
check(/\/api\/pieces\/for/.test(pcs) && /<PiecePicker/.test(adm) && /uploadDrafts/.test(adm), 'création de compte : pièces jointes et envoyées chiffrées après la création');
check(/DossiersView/.test(app) && /id: 'dossiers'/.test(app) && /roles: \['admin', 'ceo', 'commercial', 'finance'\]/.test(app.split("id: 'dossiers'")[1].slice(0, 120)), 'onglet « Dossiers établissements » réservé à l\'administrateur et à l\'équipe de validation');
check(/<OrgPieces/.test(orgSp) && !/\/file/.test(orgSp), 'organisateur : voit la liste de ses pièces, sans lien vers leur contenu');
check(/reviewer \&\&/.test(pcs) && /\/api\/pieces\/\$\{p\.id\}\/file/.test(pcs), 'téléchargement et aperçu proposés uniquement au relecteur');
check(/<ExportCenter/.test(rep) && /\/api\/export/.test(exp), 'écran Rapports : centre d\'export CSV / Excel');
fs.rmSync(dir, { recursive: true, force: true });
finish();
