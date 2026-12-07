// src/lib/captcha.ts — preuve de travail anti-robots des formulaires publics (voir server/captcha.mjs).
// Le serveur remet un défi ; on cherche un nombre tel que SHA-256(« défi:nombre ») commence par N bits à zéro (≈ 1 s). Calcul
// fait ici, en JavaScript pur (aussi sur une adresse http de réseau local, où crypto.subtle n'existe pas), par petits lots pour ne
// jamais figer l'écran. Aucun service tiers : rien n'est envoyé à Google ou à Cloudflare.
import { api } from './api';

export interface CaptchaProof { token: string; counter: number }

// Constantes de SHA-256 (racines carrées et cubiques des premiers nombres premiers), calculées une fois.
const K = new Uint32Array(64);
const H0 = new Uint32Array(8);
(() => {
  let n = 0;
  for (let c = 2; n < 64; c++) {
    let prime = true;
    for (let d = 2; d * d <= c; d++) if (c % d === 0) { prime = false; break; }
    if (!prime) continue;
    if (n < 8) H0[n] = (Math.pow(c, 0.5) % 1) * 4294967296;
    K[n] = (Math.pow(c, 1 / 3) % 1) * 4294967296;
    n++;
  }
})();

const M = new Uint32Array(64); // 4 blocs au plus (défi signé de 120 caractères au plus + « :nombre »)
const W = new Uint32Array(64);
/** SHA-256 d'un texte ASCII de moins de 200 caractères : renvoie les 8 mots du condensé. */
export function sha256Words(text: string): Uint32Array {
  const len = text.length;
  const blocks = ((len + 8) >> 6) + 1;
  if (blocks > 4) throw new Error('texte trop long');
  M.fill(0, 0, blocks * 16);
  for (let i = 0; i < len; i++) M[i >> 2] |= (text.charCodeAt(i) & 0xff) << (24 - (i & 3) * 8);
  M[len >> 2] |= 0x80 << (24 - (len & 3) * 8);
  M[blocks * 16 - 1] = len * 8;
  let h0 = H0[0], h1 = H0[1], h2 = H0[2], h3 = H0[3], h4 = H0[4], h5 = H0[5], h6 = H0[6], h7 = H0[7];
  for (let blk = 0; blk < blocks; blk++) {
    for (let i = 0; i < 16; i++) W[i] = M[blk * 16 + i];
    for (let i = 16; i < 64; i++) {
      const x = W[i - 15], y = W[i - 2];
      const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
      const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) | 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + W[i]) | 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const mj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + mj) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0; h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
  }
  return Uint32Array.of(h0, h1, h2, h3, h4, h5, h6, h7);
}

const zeroBits = (words: Uint32Array) => {
  for (let i = 0; i < words.length; i++) {
    if (words[i] === 0) continue;
    return i * 32 + Math.clz32(words[i]);
  }
  return words.length * 32;
};

/** Cherche le nombre qui résout le défi. Rend la main au navigateur tous les ≈ 20 000 essais. */
export async function solveChallenge(token: string, bits: number): Promise<number> {
  if (token.length > 120) throw new Error('défi invalide');
  for (let counter = 0; counter < 50_000_000;) {
    const stop = counter + 20_000;
    for (; counter < stop; counter++) if (zeroBits(sha256Words(`${token}:${counter}`)) >= bits) return counter;
    await new Promise(r => setTimeout(r, 0));
  }
  throw new Error('défi non résolu');
}

/** Demande un défi au serveur et le résout ; null si le serveur n'exige pas de vérification. */
export async function getCaptchaProof(): Promise<CaptchaProof | null> {
  const ch = await api<{ required: boolean; token?: string; bits?: number }>('GET', '/api/public/captcha');
  if (!ch.required || !ch.token || !ch.bits) return null;
  return { token: ch.token, counter: await solveChallenge(ch.token, ch.bits) };
}
