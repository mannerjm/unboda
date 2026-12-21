import React from "react";
import { PRICE_REFERENCE_DATE, type PriceComparison } from "../lib/priceComparison";
import { resolvePurchasableProduct } from "../lib/purchases/products";

/** Shared presentation for new purchases only. Historical payments must keep
 * their recorded order amount instead of resolving current catalogue pricing. */
export default function ProductPrice({ price, productId, amount, className = "", dark = false }: {
  price?: PriceComparison;
  productId?: string;
  amount?: number;
  className?: string;
  dark?: boolean;
}) {
  const resolved = productId ? resolvePurchasableProduct(productId) : undefined;
  const comparison = price ?? (resolved?.ok ? resolved : undefined);
  const saleAmount = amount ?? comparison?.amount;
  if (saleAmount == null) return null;
  const showComparison = comparison && comparison.amount === saleAmount && comparison.discountPercent > 0;
  return <span data-product-price="true" className={`inline-flex max-w-full min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5 ${className}`}>
    {showComparison ? <>
      <span data-price-reference="true" title={`${PRICE_REFERENCE_DATE} 기존 표시가 기준`} className={`inline-flex shrink-0 items-baseline whitespace-nowrap text-[length:max(12px,0.9em)] font-semibold ${dark ? "text-white/95" : "text-slate-800"}`}>
        <span className="sr-only">{PRICE_REFERENCE_DATE} </span><span className="mr-1">기존가</span><s className={`text-[length:max(14px,1.05em)] font-bold tabular-nums decoration-[1px] ${dark ? "decoration-white/70" : "decoration-slate-500"}`}>{comparison.previousAmount.toLocaleString("ko-KR")}원</s>
      </span>
    </> : null}
    <span className="inline-flex shrink-0 items-baseline gap-x-1.5 whitespace-nowrap">
      {showComparison ? <span data-price-discount={comparison.discountPercent} className={`whitespace-nowrap text-[0.85em] font-black ${dark ? "text-rose-200" : "text-rose-700"}`}>{comparison.discountPercent}%<span className="sr-only"> 인하</span></span> : null}
      <strong data-price-sale={saleAmount} className="whitespace-nowrap font-black tabular-nums"><span className="sr-only">판매가 </span>{saleAmount.toLocaleString("ko-KR")}원</strong>
    </span>
  </span>;
}
