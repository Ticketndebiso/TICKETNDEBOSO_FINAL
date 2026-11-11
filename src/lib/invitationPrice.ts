// Prix d'une commande d'invitations (miroir de server/invitation-pricing.mjs : le serveur reste seul juge du montant payé).
export interface PriceTier { min: number; priceUSD: number }
export function unitPriceFor(baseUSD: number, tiers: PriceTier[] | undefined, qty: number): number {
  let price = baseUSD;
  for (const t of [...(tiers || [])].sort((a, b) => a.min - b.min)) if (qty >= t.min) price = t.priceUSD;
  return price;
}
