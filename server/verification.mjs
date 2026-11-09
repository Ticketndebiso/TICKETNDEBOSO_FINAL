// server/verification.mjs — vérification des comptes inscrits en ligne.
//   3.0.0 : deux preuves. (1) E-MAIL : lien à usage unique envoyé par e-mail (Gmail compris), ou « Vérifier avec
//   Google » (même adresse). (2) TÉLÉPHONE : code OTP à 6 chiffres envoyé par SMS (client) : il prouve que le numéro
//   appartient bien à la personne et permet d'identifier les numéros déjà inscrits (un numéro vérifié n'est jamais repris).
//   Les comptes clients inscrits sans preuve du numéro (période « e-mail seul ») doivent aussi le vérifier par SMS.
// Tant qu'il reste une vérification à faire, le compte peut se connecter mais rien d'autre (ni achat, ni contrat,
// ni événement). Les comptes créés avant cette fonction, et le personnel créé par l'administrateur, ne sont pas
// concernés (pas de champ verifyRequired).
//
// Lien e-mail : jeton aléatoire de 256 bits, empreinte seule conservée, à usage unique, 24 h.
// Code SMS : 6 chiffres, empreinte seule conservée, 10 min, 5 essais. Renvoi toutes les 60 s, 5 envois par heure.
import crypto from 'node:crypto';

export const CODE_TTL_MS = 24 * 3600_000; // durée de validité du lien e-mail (24 h)
export const OTP_TTL_MS = 10 * 60_000; // durée de validité du code SMS (10 min)
export const MAX_TRIES = 5;
export const RESEND_COOLDOWN_MS = 60_000;
export const MAX_SENDS_PER_HOUR = 5;
/** Un compte jamais vérifié peut être repris (même numéro ou même e-mail) après ce délai. */
export const UNVERIFIED_TAKEOVER_MS = 30 * 60_000;

const digest = (userId, channel, code) => crypto.createHash('sha256').update(`${userId}|${channel}|${code}`).digest('hex');

/**
 * Vérifications encore à faire, dans l'ordre : téléphone (SMS) puis e-mail.
 * Le téléphone est exigé si le compte l'a demandé, et aussi pour tout client inscrit avec un numéro mais sans
 * preuve (comptes créés pendant la période « e-mail seul » de la 3.0.0).
 */
export function pendingChannels(u) {
  const req = new Set(u?.verifyRequired || []);
  if (!req.size) return [];
  const out = [];
  const needPhone = req.has('phone') || (req.has('email') && u.role === 'client' && !!u.phone);
  if (needPhone && !u.phoneVerifiedAt) out.push('phone');
  if (req.has('email') && !u.emailVerifiedAt) out.push('email');
  return out;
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
  if (!u || !['email', 'phone'].includes(channel) || !pendingChannels(u).includes(channel)) return { error: 'Rien à vérifier : ce compte est déjà vérifié.', status: 400 };
  const v = (u.verifyCodes && u.verifyCodes[channel]) || {};
  const sends = (v.sends || []).filter(t => now - t < 3600_000);
  if (v.lastSent && now - v.lastSent < RESEND_COOLDOWN_MS) {
    return { error: channel === 'phone' ? 'Un code vient d\'être envoyé : patientez avant d\'en demander un autre.' : 'Un lien vient d\'être envoyé : patientez avant d\'en demander un autre.', status: 429, retryInS: Math.ceil((RESEND_COOLDOWN_MS - (now - v.lastSent)) / 1000) };
  }
  if (sends.length >= MAX_SENDS_PER_HOUR) return { error: `${MAX_SENDS_PER_HOUR} ${channel === 'phone' ? 'codes envoyés' : 'liens envoyés'} en une heure : réessayez plus tard.`, status: 429, retryInS: Math.ceil((3600_000 - (now - sends[0])) / 1000) };
  const code = channel === 'phone' ? String(crypto.randomInt(0, 1_000_000)).padStart(6, '0') : crypto.randomBytes(32).toString('base64url'); // OTP à 6 chiffres, ou jeton du lien (256 bits)
  u.verifyCodes = { ...(u.verifyCodes || {}), [channel]: { hash: digest(u.id, channel, code), exp: now + (channel === 'phone' ? OTP_TTL_MS : CODE_TTL_MS), tries: 0, lastSent: now, sends: [...sends, now] } };
  return { code };
}

/** Envoi raté : le délai avant renvoi est levé (l'utilisateur peut réessayer tout de suite). */
export function sendFailed(d, userId, channel) {
  const u = d.users.find(x => x.id === userId);
  const v = u?.verifyCodes?.[channel];
  if (v) u.verifyCodes = { ...u.verifyCodes, [channel]: { ...v, lastSent: 0, hash: null } };
}

/** Vérifie le code SMS ou le lien e-mail dans une transaction : { ok } ou { error, status }. À usage unique. */
export function checkCode(d, userId, channel, token, now = Date.now()) {
  const phone = channel === 'phone';
  const what = phone ? 'code' : 'lien';
  const u = d.users.find(x => x.id === userId);
  if (!u || !['email', 'phone'].includes(channel) || !pendingChannels(u).includes(channel)) return { error: `Ce ${what} n'est plus valable : le compte est peut-être déjà vérifié.`, status: 400 };
  const v = u.verifyCodes?.[channel];
  if (!v?.hash) return { error: `Ce ${what} n'est plus valable : demandez-en un nouveau.`, status: 400 };
  if (now > v.exp) return { error: phone ? 'Code expiré : demandez-en un nouveau.' : 'Lien expiré : demandez-en un nouveau.', status: 400 };
  if (v.tries >= MAX_TRIES) return { error: `Trop d'essais : demandez un nouveau ${what}.`, status: 429 };
  const given = String(token ?? '');
  const shape = phone ? /^\d{6}$/.test(given) : /^[A-Za-z0-9_-]{43}$/.test(given);
  const ok = shape && crypto.timingSafeEqual(Buffer.from(digest(u.id, channel, given)), Buffer.from(v.hash));
  if (!ok) {
    u.verifyCodes = { ...u.verifyCodes, [channel]: { ...v, tries: v.tries + 1 } };
    const left = MAX_TRIES - (v.tries + 1);
    return { error: `${phone ? 'Code incorrect' : 'Lien invalide : utilisez le dernier lien reçu ou demandez-en un nouveau'} (${left} essai${left > 1 ? 's' : ''} restant${left > 1 ? 's' : ''}).`, status: 400 };
  }
  const at = new Date(now).toISOString();
  if (phone) u.phoneVerifiedAt = at; else { u.emailVerifiedAt = at; u.emailVerifiedBy = 'lien'; }
  u.verifyCodes = { ...u.verifyCodes, [channel]: undefined }; // consommé : à usage unique
  return { ok: true };
}

/** Vérification par Google : le compte Google doit avoir la MÊME adresse e-mail (déjà vérifiée par Google). */
export function verifyWithGoogle(d, userId, google, now = Date.now()) {
  const u = d.users.find(x => x.id === userId);
  if (!u) return { error: 'Compte introuvable.', status: 404 };
  if (!pendingChannels(u).includes('email')) return { error: 'Ce compte est déjà vérifié.', status: 400 };
  const mine = String(u.email || '').trim().toLowerCase();
  if (!mine) return { error: 'Ajoutez d\'abord votre adresse e-mail.', status: 400 };
  if (String(google.email || '').toLowerCase() !== mine) return { error: 'Ce compte Google n\'a pas la même adresse e-mail que votre compte Ticket Nde Biso. Utilisez le lien reçu par e-mail ou changez d\'adresse.', status: 409 };
  if (d.users.some(x => x.id !== u.id && x.googleSub && x.googleSub === google.sub)) return { error: 'Ce compte Google est déjà lié à un autre compte.', status: 409 };
  u.emailVerifiedAt = new Date(now).toISOString();
  u.emailVerifiedBy = 'google';
  u.googleSub = google.sub;
  u.verifyCodes = { ...(u.verifyCodes || {}), email: undefined };
  return { ok: true };
}

/** Vérification manuelle par l'administrateur (SMS ou e-mail qui n'arrive pas, après contrôle par téléphone). */
export function markVerified(d, userId, channel, by, now = Date.now()) {
  const u = d.users.find(x => x.id === userId);
  if (!u) return false;
  const at = new Date(now).toISOString();
  if (channel === 'phone') u.phoneVerifiedAt = at; else u.emailVerifiedAt = at;
  u.verifyCodes = { ...(u.verifyCodes || {}), [channel === 'phone' ? 'phone' : 'email']: undefined };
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

/** Texte du SMS (code à 6 chiffres) ou de l'e-mail (lien à ouvrir ; le jeton n'est jamais affiché seul). */
export function messageFor(channel, linkOrCode, brand = 'Ticket Nde Biso') {
  if (channel === 'phone') return `${brand} : votre code de vérification est ${linkOrCode} (valable 10 min). Ne le communiquez à personne.`;
  const link = linkOrCode;
  return {
    subject: `${brand} — confirmez votre adresse e-mail`,
    text: `Bonjour,\n\nPour valider votre compte ${brand}, ouvrez ce lien puis appuyez sur « Confirmer » :\n\n${link}\n\nLe lien est valable 24 heures et ne sert qu'une fois.\nSi vous n'êtes pas à l'origine de cette demande, ignorez ce message : aucun compte ne sera validé.\n\n${brand}`,
  };
}
