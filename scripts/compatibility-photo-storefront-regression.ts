import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { getEditorialProductCover } from "../app/lib/editorialProductCover";
import { PREMIUM_PRODUCT_PHOTOS } from "../app/lib/premiumProductPhotos";
import {
  COMPATIBILITY_BUSINESS_PRODUCT,
  COMPATIBILITY_FAMILY_PARENT_CHILD_PRODUCT,
  COMPATIBILITY_FRIEND_PRODUCT,
  COMPATIBILITY_ROMANTIC_PRODUCT,
  COMPATIBILITY_WORKPLACE_PRODUCT,
} from "../app/lib/specialAnalysisProducts";

const shell = readFileSync("app/components/AppShell.tsx", "utf8");
const listing = readFileSync("app/special-analysis/compatibility/page.tsx", "utf8");
const detailHero = readFileSync("app/components/CompatibilityDetailHero.tsx", "utf8");
const reportPreview = readFileSync("app/components/CompatibilityReportValuePreview.tsx", "utf8");

assert(shell.includes('item.activeHref === "/special-analysis" && pathname.startsWith("/special-analysis")'), "Professional analysis must expose the submenu on index and child routes");
assert(shell.includes('href="/special-analysis/compatibility"') && shell.includes("궁합"), "Sidebar must link to the two-character 궁합 submenu");
assert(shell.includes('pathname.startsWith("/special-analysis/compatibility") ? "page"'), "Submenu must highlight on compatibility list and details");
assert(shell.includes('item.activeHref === "/deep-analysis" && isDeepCatalog'), "Existing deep-analysis sub-navigation must remain");

const expected = [
  { route: "/special-analysis/compatibility/romantic", photoId: "relationship-current", label: "연인 궁합", title: "연인·배우자 궁합", amount: COMPATIBILITY_ROMANTIC_PRODUCT.amount },
  { route: "/special-analysis/compatibility/family/parent-child#family-relationship-selector", photoId: "relationship-family-role", label: "가족 궁합", title: "가족 궁합", amount: COMPATIBILITY_FAMILY_PARENT_CHILD_PRODUCT.amount },
  { route: "/special-analysis/compatibility/workplace", photoId: "career-workplace-relationships", label: "직장 궁합", title: "직장·동료 궁합", amount: COMPATIBILITY_WORKPLACE_PRODUCT.amount },
  { route: "/special-analysis/compatibility/friend", photoId: "relationship-friendship", label: "친구 궁합", title: "친구·지인 궁합", amount: COMPATIBILITY_FRIEND_PRODUCT.amount },
  { route: "/special-analysis/compatibility/business", photoId: "business-team-management", label: "동업 궁합", title: "사업·동업 궁합", amount: COMPATIBILITY_BUSINESS_PRODUCT.amount },
];
assert.equal(expected.length, 5);
assert.equal(new Set(expected.map(x => x.photoId)).size, 5, "Five products must have distinct licensed photos");
for (const product of expected) {
  assert(listing.includes('href: "' + product.route + '"'), "Existing buyer entry path lost: " + product.route);
  assert(listing.includes('photoId: "' + product.photoId + '"'), "Photo missing from catalogue: " + product.photoId);
  assert(listing.includes('photoLabel: "' + product.label + '"') && listing.includes('title: "' + product.title + '"'), "Card does not use exact product name");
  const photo = PREMIUM_PRODUCT_PHOTOS[product.photoId];
  assert(photo?.src.startsWith("/images/premium/") && photo.sourcePage.includes("pexels.com"), "Photo must use the already licensed self-hosted storefront source");
  assert(statSync("public" + photo.src).size > 7500, "Existing photo file missing / low quality");
  assert.equal(product.amount, 12900, "Compatibility checkout price unexpectedly changed");
}
assert(listing.includes("compatibilityCards.map(") && listing.includes("<Image") && listing.includes("className=\"object-cover object-center\""), "All products must show a visible topical thumbnail");
assert(listing.includes("md:grid-cols-2") && listing.includes('text-[16px] font-extrabold leading-[1.4]'), "Keep compact two-column, deep-analysis style cards");
assert(listing.includes('getActiveProfile(') && listing.includes('getCurrentUser('), "Existing auth/profile context must remain");
assert(listing.includes('href={product.href}') && listing.includes('ProductPrice productId={product.productId} amount={product.amount}'), "Actual checkout entry and canonical price must be shown");
assert(!listing.includes("CompatibilityGuideDiscoveryLinks") && !listing.includes("관계별 궁합 안내 보기"),
  "remove guide directory from compatibility catalog for both desktop and mobile");
for (const [surface, source] of [["detail hero", detailHero], ["report preview", reportPreview]] as const) {
  assert(source.includes('src: PREMIUM_PRODUCT_PHOTOS["relationship-current"].src')
    && source.includes('alt: PREMIUM_PRODUCT_PHOTOS["relationship-current"].alt'),
    surface + " must use the same canonical photo and alt as the romantic catalog card");
  assert(!source.includes('src: "/images/premium/relationship-marriage.jpg"'),
    surface + " must not show a different wedding-ring photo for the romantic product");
}
assert(listing.includes('photoId: "relationship-current"')
  && PREMIUM_PRODUCT_PHOTOS["relationship-current"].src === "/images/premium/relationship-current.jpg",
  "romantic catalog, detail hero and preview must resolve to one canonical first-party image");
console.log("compatibility photo storefront regression passed: no catalog guide accordion, same romantic image in catalog/hero/preview, 5 canonical entry routes");

const coverIds=["compatibility-romantic","compatibility-workplace","compatibility-friend","compatibility-business","compatibility-family-parent-child","compatibility-family-siblings","compatibility-family-other","compatibility-family"];
for(const id of coverIds){ const cover=getEditorialProductCover(id); assert(cover?.category==="compatibility" && cover.title && cover.hook); assert(statSync("public"+cover.photo.src).size>1000); }
assert.equal(new Set(coverIds.map(id=>getEditorialProductCover(id)?.title)).size,8);
assert(listing.includes("<EditorialProductCover productId={coverId}") && listing.includes("aspect-[4/3]"));
for(const name of ["CompatibilityDetailHero","CompatibilityReportValuePreview","FamilyCompatibilityAnalysisClient"]){ assert(readFileSync(`app/components/${name}.tsx`,"utf8").includes("<EditorialProductCover")); }
