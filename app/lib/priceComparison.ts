/** New selling prices are compared against the previous publicly listed prices,
 * not an asserted historic transaction price or a time-limited promotion.
 * The reference is the catalogue displayed on 2026-12-21.
 */
export const PRICE_REFERENCE_DATE = "2026-12-21";

export type PriceComparison = {
  amount: number;
  previousAmount: number;
  discountPercent: number;
};

export function buildPriceComparison(previousAmount: number, amount: number): PriceComparison {
  if (!Number.isSafeInteger(previousAmount) || !Number.isSafeInteger(amount) || amount <= 0 || previousAmount < amount) {
    throw new Error("Invalid product price comparison");
  }
  // Round down so we never advertise more savings than the exact difference.
  return { amount, previousAmount, discountPercent: Math.floor((previousAmount - amount) * 100 / previousAmount) };
}
