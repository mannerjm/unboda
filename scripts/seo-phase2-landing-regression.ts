import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getLaunchProductIds } from "../app/lib/paidAnalysisTopicConfig";
import { getPremiumProduct } from "../app/lib/premiumProductRegistry";
import { getPaidProductSeoGuide } from "../app/lib/paidProductSeo";

const ids = getLaunchProductIds();
assert.equal(ids.length, 58, "SEO phase 2 must cover all 57 launch products");

const titles = new Set<string>();
const examples = new Set<string>();
let topicCount = 0;
let periodCount = 0;

for (const id of ids) {
  const product = getPremiumProduct(id);
  assert(product, `Missing launch product: ${id}`);
  const guide = getPaidProductSeoGuide(product);
  assert(guide.searchTitle.trim().length > 1, `Missing SEO title: ${id}`);
  assert(guide.headline.trim().length > 1, `Missing public H1: ${id}`);
  assert(guide.description === product.description, `SEO guide must keep product meaning: ${id}`);
  assert(guide.question.trim().length > 8, `Missing product-specific search question: ${id}`);
  assert(guide.focus.length >= 2, `Insufficient product-specific focus: ${id}`);
  assert(guide.focus.every((item) => item.trim().length > 3), `Empty focus: ${id}`);
  assert(guide.distinction.trim().length > 10, `Missing scope distinction: ${id}`);
  assert(!/undefined|null/.test(JSON.stringify(guide)), `Incomplete guide: ${id}`);
  assert(guide.example, `Missing public reading example: ${id}`);
  assert(guide.example.situation.length >= 16 && guide.example.reading.length >= 35 && guide.example.nextStep.length >= 28, `Insufficient public reading example: ${id}`);
  assert(!examples.has(guide.example.situation), `Repeated example: ${id}`);
  examples.add(guide.example.situation);
  assert(!titles.has(guide.searchTitle), `Duplicate SEO title: ${guide.searchTitle}`);
  titles.add(guide.searchTitle);
  if (product.kind === "TOPIC") topicCount++;
  else periodCount++;
}

assert.equal(topicCount, 50);
assert.equal(periodCount, 8);
assert.equal(examples.size, ids.length);

const route = readFileSync("app/paid-analysis/[productId]/page.tsx", "utf8");
assert(route.includes("getPaidProductSeoGuide(product)"), "Metadata must use product search intent");
assert(route.includes(" : seoGuide.searchTitle,") && route.includes("newYearTargetYear(parseAnchorDate(getServerAnchorDate()))") && route.includes("년 신년운세 · 나의 새해 총운과 월별 운세"), "SEO title must reflect search intent, with current seasonal year on the seasonal detail");
assert(route.includes('path: `/paid-analysis/${product.id}`'), "Canonical must stay query-free");
assert(!route.includes("PaidProductSeoIntro"), "No standalone SEO-only introduction on any product detail");
assert(route.includes('!user && !profileId && from !== "guest-recommendation" ? <PublicProductReadingGuide') && route.split("publicReadingGuide={publicReadingGuide}").length === 3, "Reading guidance is public only, on both canonical paid detail variants");
const readingGuide = readFileSync("app/components/PublicProductReadingGuide.tsx", "utf8");
assert(readingGuide.includes("가상 사례") && readingGuide.includes("example.nextStep") && !readingGuide.includes("<h1"), "Do not invent a personalized report or duplicate product H1");
assert(route.includes("!profileId ? <StructuredData data={buildBreadcrumbStructuredData(["), "Keep clean public breadcrumb JSON-LD without an extra visual section");
assert(route.includes('state="not_purchased"\n            standaloneHeading') && route.includes('guestRecommendation={!user && from === "guest-recommendation"}'), "Guests see the original shared product detail and purchase path");
assert(route.includes('product.kind === "PERIOD" ? "/period-analysis" : "/deep-analysis"'), "Public breadcrumb must reflect the correct category");
assert(route.includes("<PaidAnalysisAccessPanel productId={product.id} profileId={profile?.id??profileId} />") && route.includes("await getUserProfile(profileId, user.id)") && route.includes("await getActiveProfile(user.id)") && route.includes("if (user && profileId && !profile)"),
  "Paid access panel must receive only the validated explicit or active profile; guest detail retains the public preview");
assert(route.includes("isProductSaved(user.id, product.id)"), "Saved product behavior must remain");

const shared = readFileSync("app/components/PremiumProductDetail.tsx", "utf8");
assert(shared.includes("{publicReadingGuide}") && shared.indexOf("{publicReadingGuide}") < shared.indexOf("return <ConversionGuestJourney"), "Render guidance in the public intro only, not checkout or selected guest preview");
const approved = readFileSync("app/components/purchaseConversion/ConversionDesign.tsx", "utf8");
assert(route.includes("publicConversionDesign") && shared.includes("if(publicConversionDesign && getLaunchProductIds().includes(product.id))") && approved.includes("<Heading className="), "public page must mount approved visible hero, not merely link to a preview");
const customer = readFileSync("app/components/CustomerFirstPremiumDetail.tsx", "utf8");
const pilot = readFileSync("app/components/MoneySharedFinancePilotDetail.tsx", "utf8");
assert.equal(shared.split("standaloneHeading={standaloneHeading}").length - 1, 2, "Both existing detail variants receive standalone semantics");
for (const detail of [shared, customer, pilot]) {
  assert(detail.includes('standaloneHeading = false'), "Embedded PWA design and semantics stay unchanged");
  assert(detail.includes('standaloneHeading ? "h1" : "h2"'), "Use the actual product heading as H1 for the public detail");
  assert(/<HeadlineTag\s+id="selected-product-title"/.test(detail), "H1 is the existing visible heading, not hidden SEO content");
}

console.log(`seo-phase2-landing-regression: PASS (${topicCount} topic + ${periodCount} period, ${titles.size} unique titles)`);
