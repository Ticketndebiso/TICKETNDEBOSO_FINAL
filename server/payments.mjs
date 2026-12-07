// server/payments.mjs — passerelles de paiement en ligne.
//
// Deux fournisseurs :
//  - « simulation » : actif tant qu'aucune clé n'est configurée. Le client confirme ou refuse lui-même
//    un paiement fictif (phase de test, aucun argent réel). Signalé partout comme MODE TEST.
//  - « flexpay » : agrégateur RDC (Mobile Money : M-Pesa, Orange Money, Airtel Money). Paiement par carte retiré en 2.11.0.
//
// Règle de sécurité : un paiement n'est JAMAIS considéré comme réussi sur la seule foi d'un appel
// entrant (callback). Le serveur interroge toujours FlexPay (`check`) avant d'émettre les billets.
//
// Variables d'environnement (FlexPay) :
//   PAYMENT_PROVIDER=simulation (défaut, phase de test) | flexpay | off (vente en ligne fermée)
//   FLEXPAY_MERCHANT             code marchand
//   FLEXPAY_TOKEN                jeton d'API (Bearer)
//   FLEXPAY_ENV=sandbox|live     (défaut : sandbox)
//   FLEXPAY_API_URL              base de l'API mobile money (remplace la valeur par défaut)
//   FLEXPAY_CHECK_URL            base de l'API de vérification (défaut : FLEXPAY_API_URL)
//   PUBLIC_URL                   adresse publique du site (https://…), pour les retours FlexPay

import crypto from 'node:crypto';
import { integrityTag, integrityTagsAll } from './auth.mjs';

const FLEXPAY_DEFAULTS = {
  sandbox: { api: 'https://beta-backend.flexpay.cd/api/rest/v1' },
  live: { api: 'https://backend.flexpay.cd/api/rest/v1' },
};

export class PaymentError extends Error {}

/**
 * 2.12.0 : jeton propre à chaque commande, ajouté à l'adresse de rappel donnée à FlexPay (HMAC de la référence avec
 * une clé dérivée de TNB_DATA_KEY). Les références de commande se devinent (CMD-AAAA-00001) : sans ce jeton, n'importe qui
 * pouvait déclencher des vérifications chez FlexPay et saturer le serveur. Un rappel sans le bon jeton est ignoré ;
 * le balayage de fond vérifie de toute façon chaque paiement en attente. Sans clé (essais), le jeton est vide.
 */
export const callbackTokenOf = reference => integrityTag(`flexpay-callback|${reference}`)?.slice(0, 24) || '';
export function callbackTokenValid(reference, given) {
  const want = callbackTokenOf(reference);
  // Sans clé de chiffrement : accepté seulement hors exploitation (essais, développement). En exploitation
  // (APP_ENV ou NODE_ENV = production), un rappel sans jeton valable est refusé même si la clé a disparu.
  if (!want) return process.env.APP_ENV !== 'production' && process.env.NODE_ENV !== 'production';
  const b0 = Buffer.from(String(given || ''));
  // Rotation de clé : un rappel attendu par FlexPay avec le jeton d'AVANT la rotation reste accepté tant que l'ancienne clé est déclarée.
  return integrityTagsAll(`flexpay-callback|${reference}`).some(t => {
    const b = Buffer.from(t.slice(0, 24));
    return b0.length === b.length && crypto.timingSafeEqual(b0, b);
  });
}

/** Téléphone RDC → 243XXXXXXXXX (accepte 08…, +243 8…, 243…). null si invalide. */
export function normalizePhone(raw) {
  let d = String(raw ?? '').replace(/[^\d]/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('2430') && d.length === 13) d = `243${d.slice(4)}`; // +243 0812…
  if (d.startsWith('0') && d.length === 10) d = `243${d.slice(1)}`;
  if (d.length === 9 && /^[89]/.test(d)) d = `243${d}`;
  return /^243[89]\d{8}$/.test(d) ? d : null;
}

/** Montant à payer dans la devise choisie (CDF arrondi à l'unité, USD au centime). */
export function amountIn(currency, usd, rates) {
  if (currency === 'CDF') return Math.ceil(Math.round(usd * (Number(rates?.CDF) || 0) * 100) / 100);
  return Math.round(usd * 100) / 100;
}

/** 285000 → « 285 000 FC », 20 → « 20,00 $ » (messages affichés au client). */
const fmt = (amount, currency) => currency === 'CDF'
  ? `${String(Math.round(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} FC`
  : `${Number(amount).toFixed(2).replace('.', ',')} $`;

async function postJson(url, body, headers = {}, timeoutMs = 20000) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  let json = {};
  // Réponse illisible : on ne sait pas si la demande est partie → erreur « incertaine » (pas PaymentError).
  try { json = text ? JSON.parse(text) : {}; } catch { throw new Error(`Réponse illisible de la passerelle (HTTP ${res.status}).`); }
  if (res.status >= 500) throw new Error(`Passerelle en erreur (HTTP ${res.status}).`);
  return { status: res.status, json };
}

async function getJson(url, headers = {}, timeoutMs = 15000) {
  const res = await fetch(url, { headers: { Accept: 'application/json', ...headers }, signal: AbortSignal.timeout(timeoutMs) });
  const text = await res.text();
  try { return { status: res.status, json: text ? JSON.parse(text) : {} }; } catch { throw new Error(`Réponse illisible de la passerelle (HTTP ${res.status}).`); }
}

/** Valeur d'un champ quelle que soit la casse (FlexPay renvoie « Code » ou « code »). */
const pick = (o, ...keys) => {
  if (!o || typeof o !== 'object') return undefined;
  for (const k of keys) for (const key of Object.keys(o)) if (key.toLowerCase() === k.toLowerCase()) return o[key];
  return undefined;
};

function createFlexPay(env) {
  const mode = env.FLEXPAY_ENV === 'live' ? 'live' : 'sandbox';
  const apiUrl = (env.FLEXPAY_API_URL || FLEXPAY_DEFAULTS[mode].api).replace(/\/$/, '');
  const checkUrl = (env.FLEXPAY_CHECK_URL || apiUrl).replace(/\/$/, '');
  const merchant = env.FLEXPAY_MERCHANT;
  const token = env.FLEXPAY_TOKEN;
  const publicUrl = (env.PUBLIC_URL || '').replace(/\/$/, '');
  const auth = { Authorization: `Bearer ${token}` };

  return {
    name: 'flexpay',
    label: mode === 'live' ? 'FlexPay' : 'FlexPay (sandbox)',
    testMode: mode !== 'live',
    methods: ['mobile'],
    configProblem: !merchant || !token ? 'FLEXPAY_MERCHANT et FLEXPAY_TOKEN sont obligatoires.'
      : !publicUrl ? 'PUBLIC_URL (adresse https du site) est obligatoire pour les retours FlexPay.' : null,

    /** Démarre le paiement. → { providerOrderNumber, action } */
    async initiate(order) {
      const token = callbackTokenOf(order.reference);
      const callbackUrl = `${publicUrl}/api/payments/flexpay/callback${token ? `?t=${token}` : ''}`;
      if (order.method !== 'mobile') throw new PaymentError('Seul le paiement par Mobile Money est accepté.');
      const { json } = await postJson(`${apiUrl}/paymentService`, {
        merchant, type: '1', phone: order.payPhone, reference: order.reference,
        amount: String(order.amount), currency: order.currency, callbackUrl,
      }, auth);
      if (String(pick(json, 'code')) !== '0') throw new PaymentError(pick(json, 'message') || 'Demande de paiement refusée par la passerelle.');
      return {
        providerOrderNumber: pick(json, 'orderNumber') || null,
        action: { type: 'wait', message: `Une demande de paiement de ${fmt(order.amount, order.currency)} a été envoyée au +${order.payPhone}. Validez-la sur votre téléphone avec votre code secret Mobile Money.` },
      };
    },

    /** État réel du paiement, demandé à FlexPay. → 'paid' | 'failed' | 'pending' | 'mismatch' (reçu, montant ou devise différents) */
    async check(order) {
      if (!order.providerOrderNumber) return 'pending';
      const { status, json } = await getJson(`${checkUrl}/check/${encodeURIComponent(order.providerOrderNumber)}`, auth);
      if (status >= 500) return 'pending';
      const tx = pick(json, 'transaction');
      if (String(pick(json, 'code')) !== '0' || !tx) return 'pending';
      // Contrôles croisés obligatoires : cette transaction doit être celle de CETTE commande
      // (sinon on l'ignore : un numéro fourni par un tiers ne doit ni payer ni annuler la commande).
      if (pick(tx, 'reference') !== order.reference) return 'pending';
      const st = String(pick(tx, 'status'));
      if (st === '0') {
        const amount = Number(pick(tx, 'amount'));
        const currency = String(pick(tx, 'currency') || '').toUpperCase();
        if (!Number.isFinite(amount) || !currency) return 'pending';
        // 2.10.0 : argent reçu mais montant ou devise différents → à rembourser (jamais « échoué » : il a été débité).
        if (currency !== order.currency || amount + 0.001 < Number(order.amount)) return 'mismatch';
        return 'paid';
      }
      if (st === '1') return 'failed';
      return 'pending';
    },
  };
}

function createSimulation() {
  return {
    name: 'simulation',
    label: 'Paiement simulé (MODE TEST)',
    testMode: true,
    methods: ['mobile'],
    configProblem: null,
    async initiate(order) {
      return {
        providerOrderNumber: `SIM-${order.reference}`,
        action: { type: 'simulate', message: `MODE TEST : aucun argent n'est débité. Confirmez ou refusez le paiement fictif de ${fmt(order.amount, order.currency)}.` },
      };
    },
    async check(order) { return order.simulatedOutcome || 'pending'; },
  };
}

export function createPaymentProvider(env = process.env) {
  if (env.PAYMENT_PROVIDER === 'off') {
    return { name: 'off', label: 'Vente en ligne désactivée', testMode: false, methods: [], configProblem: 'Vente en ligne désactivée (PAYMENT_PROVIDER=off).', async initiate() { throw new PaymentError('Vente en ligne désactivée.'); }, async check() { return 'pending'; } };
  }
  if (env.PAYMENT_PROVIDER === 'flexpay') {
    const p = createFlexPay(env);
    if (p.configProblem) console.error(`Paiement FlexPay mal configuré : ${p.configProblem}`);
    return p;
  }
  return createSimulation();
}
