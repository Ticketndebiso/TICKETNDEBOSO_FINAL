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

/** Type réel d'un fichier d'après sa signature ; null si le format n'est pas accepté. */
export function detectPieceType(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  if (buf.subarray(0, 5).toString('latin1') === '%PDF-') {
    // Un PDF qui lance des actions (scripts, programmes) n'est pas un document justificatif.
    const head = buf.toString('latin1');
    if (/\/(JavaScript|JS|Launch)\b/.test(head)) return { error: 'PDF contenant des scripts ou des actions : non accepté. Enregistrez-le de nouveau en PDF simple.' };
    return { mime: 'application/pdf', ext: 'pdf', inline: false };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg', inline: true };
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: 'png', inline: true };
  if (buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return { mime: 'image/webp', ext: 'webp', inline: true };
  if (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) {
    const s = buf.toString('latin1');
    if (s.includes('word/')) return { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', ext: 'docx', inline: false };
    if (s.includes('xl/')) return { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ext: 'xlsx', inline: false };
    return null;
  }
  if (buf.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))) return { mime: 'application/msword', ext: 'doc', inline: false };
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
