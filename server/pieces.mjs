// server/pieces.mjs — pièces justificatives des établissements (organisateurs et partenaires), 3.10.93.
//
// À l'ouverture d'un compte organisateur ou partenaire, l'administrateur joint les documents de
// l'établissement (registre de commerce, identification nationale, NIF, statuts, agrément, pièce d'identité du
// représentant…) en PDF, image (JPG, PNG, WebP), Word ou Excel. Chaque fichier est :
//   - reconnu par sa SIGNATURE (le type annoncé par le navigateur et l'extension ne comptent pas) ;
//   - CHIFFRÉ AVANT d'être écrit sur le disque (AES-256-GCM, clé unique par fichier, elle-même chiffrée par
//     TNB_DATA_KEY). Sans TNB_DATA_KEY, le dépôt est refusé : jamais de pièce en clair sur le disque ;
//   - stocké à part (dossier « pieces » du volume de données), jamais dans l'état envoyé aux écrans ni dans MySQL ;
//   - lisible UNIQUEMENT par l'équipe de validation (administrateur, Chef d'entreprise, Responsable commercial,
//     Admin financier). L'organisateur voit la liste de ses pièces (nom, type, état), jamais leur contenu.
// Chaque consultation, chaque décision et chaque suppression est tracée dans le journal d'audit.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { HttpError, audit, isTeam, internals, piecesSummary, assertPiecesForApproval, ESTABLISHMENT_KINDS, IDENTITY_KINDS } from './kolapass.mjs';

export { piecesSummary, assertPiecesForApproval, ESTABLISHMENT_KINDS, IDENTITY_KINDS };
import { hasDataKey, openSecret, sealSecret } from './auth.mjs';

const { nowIso, str } = internals;

export const PIECE_KINDS = {
  registre: 'Registre de commerce (RCCM)',
  idnat: 'Identification nationale (Id. Nat.)',
  nif: 'Numéro d\'impôt (NIF)',
  statuts: 'Statuts de l\'établissement',
  attestation: 'Agrément, autorisation ou attestation',
  identite: 'Pièce d\'identité du représentant',
  autre: 'Autre document',
};
export const MAX_PIECE_BYTES = 5 * 1024 * 1024;
export const MAX_PIECES_PER_ACCOUNT = 12;
export const PIECE_REVIEW = ['pending', 'ok', 'refused'];
const MAGIC = Buffer.from('TNBP1');

// ---------------------------------------------------------------------------
// Contrôle du contenu (3.10.93) : un justificatif est un DOCUMENT, jamais un programme.
// ---------------------------------------------------------------------------
// Noms PDF qui lancent une action ou emportent un programme : scripts, lancement, fichiers incorporés, formulaires qui
// envoient des données, ouverture d'un autre fichier, actions déclenchées à l'ouverture, médias actifs.
// « /JS » et « /AA » ne comptent que suivis de leur valeur (texte, chaîne hexadécimale ou renvoi « 12 0 R ») : dans les données d'une
// image de 5 Mo, ces 3 octets apparaissent par hasard. Les autres noms sont assez longs pour ne jamais apparaître par hasard.
const PDF_ACTIVE = /\/(?:JavaScript|Launch|EmbeddedFiles?|RichMedia|XFA|SubmitForm|ImportData|GoToR|GoToE|Movie|Sound|Rendition)(?![\w#])|\/(?:JS|AA)(?=\s*(?:\(|<|\d+\s+\d+\s+R))/;
const MAX_INFLATED = 60 * 1024 * 1024;
/** Les noms PDF peuvent s'écrire avec des codes « #4A » (/Java#53cript) : on les remet en clair avant de chercher. */
const unhashName = t => t.replace(/#([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));

/** Analyse d'un PDF : texte brut ET flux d'objets compressés (où les PDF modernes cachent leurs dictionnaires). Renvoie un message ou null. */
export function pdfProblem(buf) {
  const refuse = 'PDF contenant des scripts, des actions ou des fichiers incorporés : non accepté. Enregistrez-le de nouveau en PDF simple (Imprimer → « Enregistrer au format PDF »).';
  const text = buf.toString('latin1');
  const bad = t => PDF_ACTIVE.test(unhashName(t));
  if (/\/Encrypt(?![\w#])/.test(unhashName(text))) return 'PDF protégé par un mot de passe ou chiffré : il ne peut pas être contrôlé. Enregistrez-le sans protection.';
  if (bad(text)) return refuse;
  let i = 0, streams = 0, inflated = 0;
  while (streams < 4000) {
    const s = text.indexOf('stream', i);
    if (s < 0) break;
    i = s + 6;
    if (s >= 3 && text.startsWith('end', s - 3)) continue; // « endstream »
    let b = s + 6;
    if (text[b] === '\r') b++;
    if (text[b] !== '\n') continue;
    b++;
    const e = text.indexOf('endstream', b);
    if (e < 0) break;
    i = e + 9;
    streams++;
    const o = text.lastIndexOf('obj', s);
    const dict = unhashName(text.slice(Math.max(o, s - 3000), s));
    if (!/\/Type\s*\/ObjStm(?![\w#])/.test(dict)) continue; // images, polices, pages : sans dictionnaires à contrôler
    if (!/\/FlateDecode|\/Fl(?![\w#])/.test(dict) || /\/Predictor/.test(dict)) return 'PDF dont les objets sont compressés d\'une façon non contrôlable : enregistrez-le de nouveau en PDF simple.';
    let raw;
    try { raw = zlib.inflateSync(buf.subarray(b, e), { maxOutputLength: MAX_INFLATED }); } catch { return 'PDF illisible ou piégé (flux d\'objets invalide).'; }
    inflated += raw.length;
    if (inflated > MAX_INFLATED * 2) return 'PDF trop volumineux une fois décompressé.';
    if (bad(raw.toString('latin1'))) return refuse;
  }
  return null;
}

/** Lecture de l'index (répertoire central) d'une archive Office : noms et tailles, sans rien décompresser. */
function zipEntries(buf) {
  const from = Math.max(0, buf.length - 66_000);
  let eocd = -1;
  for (let i = buf.length - 22; i >= from; i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) return null;
  const count = buf.readUInt16LE(eocd + 10);
  let pos = buf.readUInt32LE(eocd + 16);
  const out = [];
  for (let n = 0; n < count && out.length <= 6000; n++) {
    if (pos + 46 > buf.length || buf.readUInt32LE(pos) !== 0x02014b50) return null;
    const nameLen = buf.readUInt16LE(pos + 28), extra = buf.readUInt16LE(pos + 30), comment = buf.readUInt16LE(pos + 32);
    out.push({ name: buf.toString('utf8', pos + 46, pos + 46 + nameLen), size: buf.readUInt32LE(pos + 24), packed: buf.readUInt32LE(pos + 20) });
    pos += 46 + nameLen + extra + comment;
  }
  return out;
}

/** Word (.docx) et Excel (.xlsx) : ni macros, ni objets ou composants incorporés, ni archive piégée. Renvoie { ext, mime } ou { error }. */
export function officeZipType(buf) {
  const entries = zipEntries(buf);
  if (!entries || entries.length > 5000) return { error: 'Document Office illisible ou piégé.' };
  const names = entries.map(e => e.name.toLowerCase());
  if (names.some(n => n.includes('..') || n.startsWith('/') || n.includes('\\'))) return { error: 'Document Office piégé (chemins interdits dans l\'archive).' };
  if (names.some(n => /(^|\/)vbaproject\.bin$|\/embeddings\/|\/activex\/|\.(exe|dll|bat|cmd|ps1|js|vbs|jar|scr|msi)$/.test(n))) return { error: 'Document contenant des macros, des objets incorporés ou des programmes : non accepté. Enregistrez-le sans macros (.docx, .xlsx).' };
  const total = entries.reduce((sum, e) => sum + e.size, 0), packed = entries.reduce((sum, e) => sum + e.packed, 0);
  if (total > 300 * 1024 * 1024 || (total > 20 * 1024 * 1024 && total > packed * 200)) return { error: 'Document Office piégé (taille décompressée excessive).' };
  if (!names.includes('[content_types].xml')) return null;
  if (names.some(n => n.startsWith('word/'))) return { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', ext: 'docx', inline: false };
  if (names.some(n => n.startsWith('xl/'))) return { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ext: 'xlsx', inline: false };
  return null;
}

/** Type réel d'un fichier d'après sa signature ; null si le format n'est pas accepté ; { error } s'il est refusé pour son contenu. */
export function detectPieceType(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  if (buf.subarray(0, 5).toString('latin1') === '%PDF-') {
    // Un PDF qui lance des actions (scripts, programmes) n'est pas un document justificatif.
    const problem = pdfProblem(buf);
    if (problem) return { error: problem };
    return { mime: 'application/pdf', ext: 'pdf', inline: false };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg', inline: true };
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: 'png', inline: true };
  if (buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return { mime: 'image/webp', ext: 'webp', inline: true };
  if (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) return officeZipType(buf);
  if (buf.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))) {
    // Ancien format Word : les macros y sont stockées dans « Macros » / « _VBA_PROJECT » (noms en UTF-16).
    if (['_VBA_PROJECT', 'Macros', 'VBA'].some(n => buf.includes(Buffer.from(n, 'utf16le')))) return { error: 'Document Word contenant des macros : non accepté. Enregistrez-le en .docx sans macros, ou en PDF.' };
    return { mime: 'application/msword', ext: 'doc', inline: false };
  }
  return null;
}

/** Nom de fichier sûr : ni chemin, ni caractères de contrôle, ni balises ; extension imposée par le type réel. */
export function safePieceName(name, ext) {
  const base = String(name ?? '').replace(/^.*[\\/]/, '').replace(/\.[^.]*$/, '').replace(/[\u0000-\u001f<>:"|?*]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'document';
  return `${base}.${ext}`;
}

// ---------------------------------------------------------------------------
// Coffre : fichiers chiffrés sur le disque
// ---------------------------------------------------------------------------
/** Chiffre un fichier : « TNBP1 | iv | étiquette | contenu » avec une clé aléatoire propre au fichier. Rend aussi cette clé, chiffrée par TNB_DATA_KEY. */
export function sealBuffer(buf) {
  if (!hasDataKey()) throw new HttpError(503, 'Chiffrement non configuré (TNB_DATA_KEY) : le dépôt de pièces est désactivé pour ne jamais écrire un document en clair.');
  const dek = crypto.randomBytes(32), iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', dek, iv);
  c.setAAD(MAGIC);
  const ct = Buffer.concat([c.update(buf), c.final()]);
  return { blob: Buffer.concat([MAGIC, iv, c.getAuthTag(), ct]), key: sealSecret(dek.toString('base64')) };
}
export function openBuffer(blob, wrappedKey) {
  if (!Buffer.isBuffer(blob) || blob.length < 33 || !blob.subarray(0, 5).equals(MAGIC)) throw new HttpError(500, 'Pièce illisible (format inconnu).');
  const dek = Buffer.from(openSecret(wrappedKey), 'base64');
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', dek, blob.subarray(5, 17));
    d.setAAD(MAGIC); d.setAuthTag(blob.subarray(17, 33));
    return Buffer.concat([d.update(blob.subarray(33)), d.final()]);
  } catch { throw new HttpError(500, 'Pièce corrompue ou clé de chiffrement différente : elle ne peut pas être lue.'); }
}

/** Dossier des fichiers chiffrés (écriture atomique, droits 0600). */
export function createPiecesVault(dir) {
  const file = id => path.join(dir, `${String(id).replace(/[^\w-]/g, '')}.bin`);
  return {
    dir,
    put(id, blob) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      const tmp = `${file(id)}.tmp-${process.pid}`;
      fs.writeFileSync(tmp, blob, { mode: 0o600 });
      fs.renameSync(tmp, file(id));
    },
    get(id) { try { return fs.readFileSync(file(id)); } catch { throw new HttpError(404, 'Fichier de la pièce introuvable sur le serveur.'); } },
    remove(id) { try { fs.unlinkSync(file(id)); } catch { /* déjà absent */ } },
    exists: id => fs.existsSync(file(id)),
  };
}

// ---------------------------------------------------------------------------
// Règles d'accès (dans la transaction de la base)
// ---------------------------------------------------------------------------
export const canReviewPieces = u => !!u && u.active !== false && (u.role === 'admin' || isTeam(u));
function targetOrganizer(db, userId) {
  const x = db.users.find(y => y.id === userId && y.role === 'organizer');
  if (!x) throw new HttpError(404, 'Compte organisateur ou partenaire introuvable.');
  return x;
}
/** Qui peut déposer : l'équipe de validation pour tout compte, l'organisateur pour le sien. */
function requireUploader(u, target) {
  if (canReviewPieces(u) || (u?.role === 'organizer' && u.id === target.id && u.active !== false)) return;
  throw new HttpError(403, 'Dépôt de pièces réservé à l\'équipe de validation et au titulaire du compte.');
}
function requireReviewer(u) { if (!canReviewPieces(u)) throw new HttpError(403, 'Pièces justificatives réservées à l\'équipe de validation.'); }

const pub = p => ({ id: p.id, kind: p.kind, kindLabel: PIECE_KINDS[p.kind], name: p.name, mime: p.mime, size: p.size, createdAt: p.createdAt, uploadedBy: p.uploadedBy, review: p.review || { status: 'pending' } });

/** Dépôt : le fichier est déjà chiffré par l'appelant ; ici seulement l'enregistrement. Renvoie la fiche. */
export function addPieceRecord(db, u, userId, rec) {
  const target = targetOrganizer(db, userId);
  requireUploader(u, target);
  if (!PIECE_KINDS[rec.kind]) throw new HttpError(400, 'Type de document inconnu.');
  db.pieces ||= [];
  if (db.pieces.filter(p => p.userId === target.id).length >= MAX_PIECES_PER_ACCOUNT) throw new HttpError(409, `Au plus ${MAX_PIECES_PER_ACCOUNT} documents par compte : supprimez-en un avant d'en ajouter.`);
  const piece = { id: rec.id, userId: target.id, kind: rec.kind, name: rec.name, mime: rec.mime, size: rec.size, sha256: rec.sha256, key: rec.key, createdAt: nowIso(), uploadedBy: u.name, uploadedById: u.id, review: { status: 'pending' } };
  db.pieces.unshift(piece);
  audit(db, u, 'Pièce justificative déposée', `compte ${target.login} — ${PIECE_KINDS[rec.kind]} — ${rec.name} (${Math.round(rec.size / 1024)} Ko)`);
  return pub(piece);
}
/** Liste des pièces d'un compte : l'équipe de validation, ou le titulaire (sans le contenu). */
export function listPieces(db, u, userId) {
  const target = targetOrganizer(db, userId);
  if (!canReviewPieces(u) && !(u?.role === 'organizer' && u.id === target.id)) throw new HttpError(403, 'Accès refusé.');
  return (db.pieces || []).filter(p => p.userId === target.id).map(pub);
}
/** Lecture du contenu : équipe de validation seulement. Tracée. */
export function pieceForReading(db, u, pieceId) {
  requireReviewer(u);
  const p = (db.pieces || []).find(x => x.id === pieceId);
  if (!p) throw new HttpError(404, 'Pièce introuvable.');
  const owner = db.users.find(x => x.id === p.userId);
  audit(db, u, 'Pièce justificative consultée', `compte ${owner?.login || p.userId} — ${PIECE_KINDS[p.kind]} — ${p.name}`);
  return { ...p };
}
/** Décision de l'équipe sur une pièce : conforme ou refusée (motif obligatoire). */
export function reviewPiece(db, u, pieceId, body = {}) {
  requireReviewer(u);
  const p = (db.pieces || []).find(x => x.id === pieceId);
  if (!p) throw new HttpError(404, 'Pièce introuvable.');
  if (!['ok', 'refused', 'pending'].includes(body.status)) throw new HttpError(400, 'Décision invalide.');
  const note = str(body.note, 200);
  if (body.status === 'refused' && !note) throw new HttpError(400, 'Indiquez le motif du refus (document illisible, périmé, ne correspond pas à l\'établissement…).');
  p.review = { status: body.status, by: u.name, byId: u.id, at: nowIso(), ...(note ? { note } : {}) };
  const owner = db.users.find(x => x.id === p.userId);
  audit(db, u, 'Pièce justificative examinée', `compte ${owner?.login || p.userId} — ${PIECE_KINDS[p.kind]} → ${{ ok: 'conforme', refused: 'refusée', pending: 'à revoir' }[body.status]}${note ? ` — ${note}` : ''}`);
  return pub(p);
}
/** Suppression : l'administrateur, ou le titulaire tant que la pièce n'a pas été jugée conforme. Rend l'identifiant du fichier à effacer. */
export function removePieceRecord(db, u, pieceId) {
  const p = (db.pieces || []).find(x => x.id === pieceId);
  if (!p) throw new HttpError(404, 'Pièce introuvable.');
  const own = u?.role === 'organizer' && u.id === p.userId && p.review?.status !== 'ok';
  if (u?.role !== 'admin' && !own) throw new HttpError(403, 'Suppression réservée à l\'administrateur (ou au titulaire tant que la pièce n\'est pas validée).');
  db.pieces = db.pieces.filter(x => x.id !== pieceId);
  const owner = db.users.find(x => x.id === p.userId);
  audit(db, u, 'Pièce justificative supprimée', `compte ${owner?.login || p.userId} — ${PIECE_KINDS[p.kind]} — ${p.name}`);
  return p.id;
}
/** Suppression d'un compte (effacement des données) : toutes ses pièces. Rend les identifiants de fichiers à effacer. */
export function purgePieces(db, userId) {
  const ids = (db.pieces || []).filter(p => p.userId === userId).map(p => p.id);
  if (ids.length) db.pieces = db.pieces.filter(p => p.userId !== userId);
  return ids;
}
