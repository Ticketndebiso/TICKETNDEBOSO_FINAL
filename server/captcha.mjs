// server/captcha.mjs — anti-robots des formulaires publics (« Nous contacter », chat en direct), 3.10.93.
//
// Sans service tiers (aucune donnée envoyée à Google ou à Cloudflare, pas d'image à déchiffrer pour le visiteur) : « preuve de travail ».
// Le serveur remet un défi signé ; le navigateur du visiteur cherche, en une seconde environ, un nombre tel que
// SHA-256(« défi:nombre ») commence par N bits à zéro. Le serveur vérifie en UN calcul. Un défi ne sert qu'une fois, pendant 10 minutes.
// Effet : un robot qui envoie des milliers de messages doit faire des milliers de fois ce travail (en plus des limites par adresse et
// du champ piège invisible) ; un visiteur ordinaire n'envoie qu'un message de temps en temps et ne remarque rien.
import crypto from 'node:crypto';

const sha = text => crypto.createHash('sha256').update(text).digest();
export function leadingZeroBits(buf) {
  let n = 0;
  for (const b of buf) {
    if (b === 0) { n += 8; continue; }
    n += Math.clz32(b) - 24;
    break;
  }
  return n;
}

export function createCaptcha({ bits = 16, ttlMs = 10 * 60_000, now = Date.now, secret = crypto.randomBytes(32) } = {}) {
  const used = new Map(); // identifiant du défi → fin de validité
  const mac = payload => crypto.createHmac('sha256', secret).update(payload).digest('base64url').slice(0, 22);
  const purge = () => { const t = now(); for (const [k, v] of used) if (v < t) used.delete(k); };
  return {
    bits,
    issue() {
      const id = crypto.randomBytes(9).toString('base64url');
      const exp = now() + ttlMs;
      const payload = `${id}.${exp}.${bits}`;
      return { required: true, token: `${payload}.${mac(payload)}`, bits, expiresAt: exp };
    },
    /** @returns {null | string} null si la preuve est valable (et la consomme), sinon la raison du refus. */
    check(proof) {
      const token = typeof proof?.token === 'string' ? proof.token : '';
      const counter = proof?.counter;
      if (token.length > 120 || !Number.isSafeInteger(counter) || counter < 0) return 'Vérification anti-robot manquante : rechargez la page et réessayez.';
      const parts = token.split('.');
      if (parts.length !== 4) return 'Vérification anti-robot invalide : rechargez la page et réessayez.';
      const [id, exp, b, sig] = parts;
      const want = Buffer.from(mac(`${id}.${exp}.${b}`)), got = Buffer.from(sig);
      if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return 'Vérification anti-robot invalide : rechargez la page et réessayez.';
      if (Number(exp) < now()) return 'Vérification anti-robot expirée : rechargez la page et réessayez.';
      if (used.has(id)) return 'Vérification anti-robot déjà utilisée : rechargez la page et réessayez.';
      if (leadingZeroBits(sha(`${token}:${counter}`)) < Number(b)) return 'Vérification anti-robot incorrecte : rechargez la page et réessayez.';
      if (used.size > 50_000) purge();
      used.set(id, Number(exp));
      return null;
    },
  };
}

/** Réglage au démarrage : CAPTCHA=off pour couper, CAPTCHA_BITS (12 à 22, défaut 16) pour la difficulté. Actif par défaut en exploitation. */
export function captchaFromEnv(env = process.env, production = env.NODE_ENV === 'production') {
  const on = env.CAPTCHA === 'on' || (env.CAPTCHA !== 'off' && production);
  if (!on) return null;
  const bits = Math.min(22, Math.max(12, Number.parseInt(env.CAPTCHA_BITS, 10) || 16));
  return createCaptcha({ bits });
}
