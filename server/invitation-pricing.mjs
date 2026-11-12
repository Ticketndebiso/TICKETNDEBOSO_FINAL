// server/invitation-pricing.mjs — prix des invitations des hôtes (3.0.8).
// Un prix de base réglable par l'administrateur (0,60 $ par défaut) et, au choix, des paliers dégressifs par commande
// (« à partir de N invitations dans une même commande, X $ chacune »). Le prix appliqué est écrit dans la commande.
export const DEFAULT_INVITATION_PRICE_USD = 0.6;
// 3.10.92 : publication d'un événement d'hôte = frais uniques (3 $ par défaut, 0 pour les supprimer), inclus dans la première commande d'invitations.
export const DEFAULT_PUBLISH_FEE_USD = 3;
export const MAX_PUBLISH_FEE_USD = 50;
export const MIN_INVITATION_PRICE_USD = 0.05;
export const MAX_INVITATION_PRICE_USD = 50;
export const MAX_PRICE_TIERS = 5;
const round2 = n => Math.round(n * 100) / 100;

/** Tarif en vigueur : { baseUSD, tiers: [{ min, priceUSD }] } (réglages invalides ou absents → valeurs par défaut). */
export function invitationPricing(settings = {}) {
  const p = Number(settings?.invitationPriceUSD);
  const baseUSD = p >= MIN_INVITATION_PRICE_USD && p <= MAX_INVITATION_PRICE_USD ? round2(p) : DEFAULT_INVITATION_PRICE_USD;
  const tiers = Array.isArray(settings?.invitationTiers)
    ? settings.invitationTiers.filter(t => t && Number.isInteger(t.min) && t.min >= 2 && t.priceUSD >= MIN_INVITATION_PRICE_USD && t.priceUSD < baseUSD)
      .map(t => ({ min: t.min, priceUSD: round2(t.priceUSD) })).sort((a, b) => a.min - b.min).slice(0, MAX_PRICE_TIERS)
    : [];
  const f = settings?.eventPublishFeeUSD;
  const publishFeeUSD = typeof f === 'number' && f >= 0 && f <= MAX_PUBLISH_FEE_USD ? round2(f) : DEFAULT_PUBLISH_FEE_USD;
  return { baseUSD, tiers, publishFeeUSD };
}

/** Prix unitaire d'une commande de `qty` invitations : le palier le plus élevé atteint, sinon le prix de base. */
export function unitPriceFor(pricing, qty) {
  let price = pricing.baseUSD;
  for (const t of pricing.tiers) if (qty >= t.min) price = t.priceUSD;
  return price;
}

/** Valide les réglages envoyés par l'administrateur ; `fail(msg)` doit lever une erreur 400. Renvoie { invitationPriceUSD, invitationTiers, eventPublishFeeUSD }. */
export function cleanInvitationPricing(body, current, fail) {
  const cur = invitationPricing(current);
  let base = cur.baseUSD;
  if (body.invitationPriceUSD !== undefined) {
    const v = typeof body.invitationPriceUSD === 'string' ? Number(body.invitationPriceUSD.replace(',', '.')) : body.invitationPriceUSD;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < MIN_INVITATION_PRICE_USD || v > MAX_INVITATION_PRICE_USD) fail(`Prix d'une invitation : entre ${MIN_INVITATION_PRICE_USD} et ${MAX_INVITATION_PRICE_USD} $.`);
    base = round2(v);
  }
  let publishFee = cur.publishFeeUSD;
  if (body.eventPublishFeeUSD !== undefined) {
    const v = typeof body.eventPublishFeeUSD === 'string' ? Number(body.eventPublishFeeUSD.replace(',', '.')) : body.eventPublishFeeUSD;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > MAX_PUBLISH_FEE_USD) fail(`Frais de publication d'un événement : entre 0 et ${MAX_PUBLISH_FEE_USD} $ (0 = gratuit).`);
    publishFee = round2(v);
  }
  let tiers = cur.tiers;
  if (body.invitationTiers !== undefined) {
    if (!Array.isArray(body.invitationTiers)) fail('Paliers : liste attendue.');
    if (body.invitationTiers.length > MAX_PRICE_TIERS) fail(`Paliers : ${MAX_PRICE_TIERS} au plus.`);
    tiers = body.invitationTiers.map(t => {
      const min = typeof t?.min === 'string' ? Number(t.min) : t?.min;
      const price = typeof t?.priceUSD === 'string' ? Number(t.priceUSD.replace(',', '.')) : t?.priceUSD;
      if (!Number.isInteger(min) || min < 2 || min > 5000) fail('Palier : le nombre d\'invitations doit être un entier entre 2 et 5 000.');
      if (typeof price !== 'number' || !Number.isFinite(price) || price < MIN_INVITATION_PRICE_USD) fail(`Palier : prix d'au moins ${MIN_INVITATION_PRICE_USD} $.`);
      return { min, priceUSD: round2(price) };
    }).sort((a, b) => a.min - b.min);
    for (let i = 0; i < tiers.length; i++) if (i && tiers[i].min === tiers[i - 1].min) fail('Paliers : deux paliers ne peuvent pas commencer au même nombre.');
  }
  // Un palier doit toujours être moins cher que le précédent (et que le prix de base) : jamais de remise « à l'envers ».
  let prev = base;
  for (const t of tiers) { if (!(t.priceUSD < prev)) fail('Paliers : chaque palier doit être moins cher que le précédent et que le prix de base.'); prev = t.priceUSD; }
  return { invitationPriceUSD: base, invitationTiers: tiers, eventPublishFeeUSD: publishFee };
}
