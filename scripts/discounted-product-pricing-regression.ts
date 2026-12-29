import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ProductPrice from "../app/components/ProductPrice";
import { getLaunchProductIds } from "../app/lib/paidAnalysisTopicConfig";
import { getProductPricing } from "../app/lib/productPricing";
import { resolveLaunchPurchasableProduct } from "../app/lib/purchases/products";
import { getSpecialAnalysisProduct } from "../app/lib/specialAnalysisProducts";
import { buildPriceComparison } from "../app/lib/priceComparison";

const entry = ["career-job-change","money-saving-discipline","monthly-current","monthly-next"];
const deep = ["relationship-current","business-startup-readiness","business-team-management","health-stress-regulation","money-leak-risk","relationship-boundary","health-burnout-risk","career-leadership-readiness"];
const long = ["annual-3years","daeun-current"];
const annual = ["yearly-current","annual-next"];
const compatibility = ["compatibility-romantic","compatibility-workplace","compatibility-friend","compatibility-business","compatibility-family-parent-child","compatibility-family-siblings","compatibility-family-other"];
const counts: Record<number,number> = {};
const ids = [...getLaunchProductIds(),...compatibility];
assert.equal(ids.length,65);
assert.equal(new Set(ids).size,65);
for (const productId of ids) {
  const [oldPrice,newPrice] =
    compatibility.includes(productId) ? [19900,12900] :
    entry.includes(productId) ? [9900,4900] :
    deep.includes(productId) ? [16900,11900] :
    annual.includes(productId) ? [29900,12900] :
    productId === "new-year-fortune" ? [29900,14900] :
    long.includes(productId) ? [29900,19900] :
    productId === "lifetime-overview" ? [39900,24900] :
    [9900,6900];
  const display = getSpecialAnalysisProduct(productId) ?? getProductPricing(productId);
  const server = resolveLaunchPurchasableProduct(productId);
  assert(server.ok, productId);
  for (const price of [display,server]) {
    assert.equal(price.amount,newPrice,productId);
    assert.equal(price.previousAmount,oldPrice,productId);
    assert.equal(price.discountPercent,Math.floor(100*(oldPrice-newPrice)/oldPrice),productId);
    assert.equal(price.currency,"KRW",productId);
  }
  for (const dark of [false,true]) {
    const html = renderToStaticMarkup(React.createElement(ProductPrice,{price:display,dark}));
    assert(html.includes('data-price-reference="true"'),productId+" comparison visible");
    assert(html.includes(dark?"text-white/95":"text-slate-800"),productId+" high contrast previous price");
    assert(html.includes("text-[length:max(12px,0.9em)]") && html.includes("text-[length:max(14px,1.05em)]"),productId+" readable reference label and price");
    assert(html.includes("font-bold tabular-nums decoration-[1px]"),productId+" legible struck-through previous price");
    assert(html.includes(oldPrice.toLocaleString("ko-KR")+"원") && html.includes(newPrice.toLocaleString("ko-KR")+"원"),productId+" exact original and sale values");
    assert(html.includes('data-price-discount="'+display.discountPercent+'"') && html.includes('data-price-sale="'+newPrice+'"'),productId+" unchanged discount and sale");
    assert(html.includes("inline-flex shrink-0 items-baseline gap-x-1.5 whitespace-nowrap"),productId+" discount and sale stay together on narrow cards");
  }
  counts[newPrice] = (counts[newPrice] ?? 0) + 1;
}
assert.deepEqual(counts,{4900:4,6900:40,11900:8,12900:9,14900:1,19900:2,24900:1});
assert(!resolveLaunchPurchasableProduct("unknown-product").ok);
assert(!resolveLaunchPurchasableProduct("monthly-12months").ok);
assert.deepEqual(buildPriceComparison(9900,9900),{amount:9900,previousAmount:9900,discountPercent:0});
assert.throws(()=>buildPriceComparison(9900,19900));
assert.throws(()=>buildPriceComparison(9900,0));
for (const path of [
  "app/components/HomeStorefrontV2.tsx","app/components/HomeMarketplaceContent.tsx",
  "app/components/PremiumCatalogMarketplace.tsx","app/components/PremiumCatalogSection.tsx",
  "app/components/CustomerFirstPremiumDetail.tsx","app/components/MoneySharedFinancePilotDetail.tsx",
  "app/components/PremiumProductDetail.tsx","app/components/InterestedAnalysesList.tsx",
  "app/components/RecommendationTop3.tsx","app/components/purchaseConversion/ConversionDesign.tsx",
  "app/special-analysis/compatibility/page.tsx","app/special-analysis/compatibility/guide/[slug]/page.tsx",
  "app/checkout/[productId]/page.tsx","app/checkout/[productId]/CheckoutAccessPanel.tsx",
  "app/checkout/[productId]/FamilyExtendedCheckoutAccessPanel.tsx",
]) assert(readFileSync(path,"utf8").includes("ProductPrice"),path+" must use shared comparison display");
for (const path of ["app/lib/purchases/server.ts","app/lib/compatibilityPurchases.ts","app/lib/familyCompatibilityPurchases.ts","app/lib/familyCompatibilityExtendedPurchases.ts"]) {
  const source = readFileSync(path,"utf8");
  assert(source.includes("existing.amount !== resolved.amount"),path+" stale pending order must be rejected");
  assert(/amount:\s*resolved\.amount/.test(source),path+" server amount");
}
console.log("discounted catalogue and authoritative new order amounts: 65/65 PASS", counts);
console.log("reference-price typography and unchanged sale/discount: 65/65 products, light and dark PASS");
