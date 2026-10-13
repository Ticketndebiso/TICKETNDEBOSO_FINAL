// server/verification.mjs — vérification des comptes inscrits en ligne.
//   Client       : numéro de téléphone (code à 6 chiffres par SMS).
//   Organisateur : téléphone (SMS) ET adresse e-mail (code par e-mail).
// Tant qu'il reste une vérification à faire, le compte peut se connecter mais rien d'autre (ni achat, ni contrat,
// ni événement). Les comptes créés avant cette fonction, et le personnel créé par l'administrateur, ne sont pas
// concernés (pas de champ verifyRequired).
//
// Codes : 6 chiffres tirés au hasard, conservés sous forme d'empreinte (jamais en clair), valables 10 minutes,
// 5 essais par code ; un renvoi toutes les 60 s au plus, 5 envois par heure et par canal.
import crypto from 'node:crypto';

export const CODE_TTL_MS = 10 * 60_000;
export const MAX_TRIES = 5;
export const RESEND_COOLDOWN_MS = 60_000;
export const MAX_SENDS_PER_HOUR = 5;
/** Un compte jamais vérifié peut être repris (même numéro ou même e-mail) après ce délai. */
export const UNVERIFIED_TAKEOVER_MS = 30 * 60_000;

const digest = (userId, channel, code) => crypto.createHash('sha256').update(`${userId}|${channel}|${code}`).digest('hex');

/** Vérifications encore à faire (« phone », « email »). */
export function pendingChannels(u) {
  return (u?.verifyRequired || []).filter(c => !(c === 'phone' ? u.phoneVerifiedAt : u.emailVerifiedAt));
}

/** Destination masquée affichée à l'utilisateur (« +243 81•••••78 », « p•••@kinevents.cd »). */
export function maskedDestination(u, channel) {
  if (channel === 'phone') {
    const p = String(u.phone || '');
    return p.length > 8 ? `${p.slice(0, 6)}•••••${p.slice(-2)}` : p;
  }
  const [name, domain] = String(u.email || u.login || '').split('@');
  return domain ? `${name.slice(0, 1)}•••@${domain}` : '';
}

/**
 * Prépare un nouveau code (dans une transaction). Ne lève jamais d'erreur après une modification : renvoie
 * { code } ou { error, status, retryInS }.
 */
export function issueCode(d, userId, channel, now = Date.now()) {
  const u = d.users.find(x => x.id === userId);
  if (!u || !pendingChannels(u).includes(channel)) return { error: 'Rien à vérifier sur ce canal.', status: 400 };
  const v = (u.verifyCodes && u.verifyCodes[channel]) || {};
  const sends = (v.sends || []).filter(t => now - t < 3600_000);
  if (v.lastSent && now - v.lastSent < RESEND_COOLDOWN_MS) {
    return { error: 'Un code vient d\'être envoyé : patientez avant d\'en demander un autre.', status: 429, retryInS: Math.ceil((RESEND_COOLDOWN_MS - (now - v.lastSent)) / 1000) };
  }
  if (sends.length >= MAX_SENDS_PER_HOUR) return { error: `${MAX_SENDS_PER_HOUR} codes envoyés en une heure : réessayez plus tard.`, status: 429, retryInS: Math.ceil((3600_000 - (now - sends[0])) / 1000) };
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  u.verifyCodes = { ...(u.verifyCodes || {}), [channel]: { hash: digest(u.id, channel, code), exp: now + CODE_TTL_MS, tries: 0, lastSent: now, sends: [...sends, now] } };
  return { code };
}

/** Envoi raté : le délai avant renvoi est levé (l'utilisateur peut réessayer tout de suite). */
export function sendFailed(d, userId, channel) {
  const u = d.users.find(x => x.id === userId);
  const v = u?.verifyCodes?.[channel];
  if (v) u.verifyCodes = { ...u.verifyCodes, [channel]: { ...v, lastSent: 0, hash: null } };
}

/** Vérifie un code (dans une transaction) : renvoie { ok } ou { error, status } ; les essais ratés sont comptés. */
export function checkCode(d, userId, channel, code, now = Date.now()) {
  const u = d.users.find(x => x.id === userId);
  if (!u || !pendingChannels(u).includes(channel)) return { error: 'Rien à vérifier sur ce canal.', status: 400 };
  const v = u.verifyCodes?.[channel];
  if (!v?.hash) return { error: 'Demandez d\'abord un code.', status: 400 };
  if (now > v.exp) return { error: 'Code expiré : demandez-en un nouveau.', status: 400 };
  if (v.tries >= MAX_TRIES) return { error: 'Trop d\'essais : demandez un nouveau code.', status: 429 };
  const given = String(code ?? '').replace(/\D/g, '');
  const ok = given.length === 6 && crypto.timingSafeEqual(Buffer.from(digest(u.id, channel, given)), Buffer.from(v.hash));
  if (!ok) {
    u.verifyCodes = { ...u.verifyCodes, [channel]: { ...v, tries: v.tries + 1 } };
    const left = MAX_TRIES - v.tries - 1;
    return { error: left > 0 ? `Code incorrect (${left} essai${left > 1 ? 's' : ''} restant${left > 1 ? 's' : ''}).` : 'Code incorrect : demandez un nouveau code.', status: 400 };
  }
  const at = new Date(now).toISOString();
  if (channel === 'phone') u.phoneVerifiedAt = at; else u.emailVerifiedAt = at;
  const rest = { ...u.verifyCodes };
  delete rest[channel];
  u.verifyCodes = Object.keys(rest).length ? rest : undefined;
  return { ok: true };
}

/** Vérification manuelle par l'administrateur (SMS ou e-mail qui n'arrive pas, après contrôle par téléphone). */
export function markVerified(d, userId, channel, by, now = Date.now()) {
  const u = d.users.find(x => x.id === userId);
  if (!u) return false;
  const at = new Date(now).toISOString();
  if (channel === 'phone') u.phoneVerifiedAt = at; else u.emailVerifiedAt = at;
  if (u.verifyCodes?.[channel]) { const rest = { ...u.verifyCodes }; delete rest[channel]; u.verifyCodes = Object.keys(rest).length ? rest : undefined; }
  u.verifiedManuallyBy = by;
  return true;
}

/** Peut-on reprendre ce compte (jamais vérifié, assez ancien, sans achat) pour une nouvelle inscription ? */
export function canTakeOver(d, u, now = Date.now()) {
  if (!u || !pendingChannels(u).length) return false;
  if (u.phoneVerifiedAt || u.emailVerifiedAt) return false;
  if (now - Date.parse(u.createdAt) < UNVERIFIED_TAKEOVER_MS) return false;
  if ((d.orders || []).some(o => o.userId === u.id)) return false;
  if ((d.events || []).some(e => e.ownerId === u.id)) return false;
  return true;
}

/** Textes des messages. */
export function messageFor(channel, code, brand = 'Ticket Nde Biso') {
  if (channel === 'phone') return `${brand} : votre code de vérification est ${code} (valable 10 min). Ne le communiquez à personne.`;
  return {
    subject: `${brand} — votre code de vérification`,
    text: `Bonjour,\n\nVotre code de vérification ${brand} est : ${code}\n\nIl est valable 10 minutes. Saisissez-le sur le site pour confirmer votre adresse e-mail.\nSi vous n'êtes pas à l'origine de cette demande, ignorez ce message.\n\n${brand}`,
  };
}
