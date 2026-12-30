export type GachaRarity = "N" | "R" | "SR" | "SSR";

/** 重複獎品轉優惠券面額。 */
export const COUPON_BY_RARITY: Record<GachaRarity, number> = {
  N: 10,
  R: 20,
  SR: 50,
  SSR: 100,
};

/**
 * 兌換價：每件更衣室／Theme／特效按 id 固定分級，價錢同面額表一致
 * （N $10／R $20／SR $50／SSR $100），前後端共用同一函數，唔會改價。
 */
export function couponPriceFor(prizeId: string): { rarity: GachaRarity; price: number } {
  if (prizeId.startsWith("starter-n-")) return { rarity: "N", price: COUPON_BY_RARITY.N };
  let hash = 2166136261;
  for (let i = 0; i < prizeId.length; i++) {
    hash ^= prizeId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const roll = (hash >>> 0) % 100;
  let rarity: GachaRarity = roll < 60 ? "N" : roll < 88 ? "R" : roll < 97 ? "SR" : "SSR";
  // Theme 最少 SR $50、特效最少 R $20，更衣室照分級。
  if (prizeId.startsWith("theme:") && (rarity === "N" || rarity === "R")) rarity = "SR";
  if (prizeId.startsWith("fx:") && rarity === "N") rarity = "R";
  return { rarity, price: COUPON_BY_RARITY[rarity] };
}
