import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { getEditorialProductCover } from "../app/lib/editorialProductCover";
import { getWealthStorefrontCopy } from "../app/lib/wealthStorefrontCopy";
import { getPublicProductPreview } from "../app/lib/publicProductPreview";
import { PREMIUM_PRODUCT_PHOTOS } from "../app/lib/premiumProductPhotos";
import { PERIOD_PREMIUM_PRODUCTS } from "../app/lib/premiumProductRegistry";
import { groupTopicCatalogProductsByCategory, listPeriodCatalogProducts } from "../app/lib/premiumCatalog";
import { getPaidAnalysisTopicConfig } from "../app/lib/paidAnalysisTopicConfig";

const page = readFileSync("app/deep-analysis/page.tsx", "utf8");
const catalog = readFileSync("app/components/PremiumCatalogSection.tsx", "utf8");
const storefront = readFileSync("app/components/PremiumCatalogMarketplace.tsx", "utf8");
const shell = readFileSync("app/components/AppShell.tsx", "utf8");

for (const preserved of [
  "getCurrentUser",
  "getActiveProfile",
  "AppShell",
  "PremiumCatalogSection",
]) {
  assert(page.includes(preserved), `phase 2 must preserve deep-analysis boundary: ${preserved}`);
}

for (const queryContract of ["searchParams", "initialMode", "initialCategory"]) {
  assert(page.includes(queryContract), `phase 2 must support discovery entry state: ${queryContract}`);
}

for (const customerCopy of [
  "원하는 분석 바로 찾기",
  "어떤 운이 궁금하세요?",
  "질문으로 찾는 심층 분석",
  "무엇이 궁금한지부터 선택하세요.",
  "어떤 영역이 마음에 걸리나요?",
  "지금 어떤 질문에 가장 가까우세요?",
  "어느 시간의 흐름이 궁금하세요?",
]) {
  assert(page.includes(customerCopy) || catalog.includes(customerCopy), `phase 2 customer discovery copy missing: ${customerCopy}`);
}

for (const category of ["relationship", "career", "money", "growth", "social", "business", "health"]) {
  assert(catalog.includes(`${category}: {`), `phase 2 must keep customer discovery metadata for ${category}`);
}

assert(catalog.includes('fetch(`/api/premium-catalog/status'), "phase 2 must preserve purchased-report status loading");
assert(catalog.includes("summary.profileId === profileId"), "phase 2 must preserve profile-scoped paid status");
assert(catalog.includes("currentOwnedProductIds.has(summary.productId)"), "phase 2 must preserve current-edition ownership gating");
assert(catalog.includes("PremiumProductDetail"), "phase 2 must preserve the existing purchase/detail surface");
assert(catalog.includes("decision.decisionQuestion"), "topic discovery must lead with the existing purchase-decision question");
assert(catalog.includes("decision.primaryQuestion"), "period discovery must lead with the existing period purchase question");
assert(catalog.includes("formatPrice(product.id)"), "question cards must keep exact configured product pricing visible");
assert(catalog.includes("주제로 찾기") && catalog.includes("시기로 찾기"), "phase 2 must expose topic and period discovery modes");

const topicGroups = groupTopicCatalogProductsByCategory();
assert(topicGroups.length >= 7, "launch topic catalog must keep all existing topic groups");
for (const group of topicGroups) {
  assert(group.products.length > 0, `topic group ${group.category} must remain populated`);
  for (const product of group.products) {
    const decision = getPaidAnalysisTopicConfig(product.id)?.purchaseDecision;
    assert(decision?.decisionQuestion, `topic ${product.id} must have a question-first purchase decision`);
  }
}

const periodProducts = listPeriodCatalogProducts();
assert(periodProducts.length >= 7, "launch period catalog must preserve the existing period range");
for (const product of periodProducts) {
  assert(product.purchaseDecision?.primaryQuestion, `period ${product.id} must have a question-first purchase decision`);
}

for (const forbidden of ["requestPayment", "markOrderPaid", "grantEntitlement", "generatePaidReport"]) {
  assert(!page.includes(forbidden) && !catalog.includes(forbidden), `phase 2 discovery must not embed commercial runtime logic: ${forbidden}`);
}


assert(catalog.includes("PremiumCatalogMarketplace") && catalog.includes('NEXT_PUBLIC_PREMIUM_STOREFRONT === "legacy"'),
  "the new storefront must render by default while preserving a reversible legacy layout");
assert(storefront.includes("topicGroups.map") && storefront.includes("periodProducts.map"),
  "storefront must present all seven topic categories and seven period navigation items");
assert(storefront.includes("currentGroup.products.map") && storefront.includes("onSelectProduct(product.id)"),
  "topic category must open its own thumbnail product list before detail");
assert(storefront.includes("choosePeriod(product.id)") && storefront.includes("<PremiumProductDetail"),
  "legacy period navigation still opens an existing detail");
assert(storefront.includes("getProductPricing(productId)") && storefront.includes("getPaidAnalysisTopicConfig"),
  "storefront must retain product-specific prices and original purchase questions");
assert(storefront.includes("/api/reviews?productId=") && storefront.includes("summary.count<=0"),
  "ratings must come only from published purchase-verified reviews and remain absent without reviews");
assert(storefront.includes("stateByProductId.get(selected.id)") && storefront.includes("savedProductIds.has(selected.id)"),
  "storefront details must preserve edition ownership, report state, and saved state");
assert(!storefront.includes("requestPayment") && !storefront.includes("grantEntitlement"),
  "storefront cannot implement its own financial or permission logic");


// Customer request: global sidebar is the only desktop category list.
// Topic selection goes directly to the selected topic's product cards;
// period selection goes directly to the existing product detail.
for (const category of ["growth", "business", "health", "money", "career", "social", "relationship"]) {
  assert(shell.includes(`category: "${category}"`), `global sidebar must retain topic category ${category}`);
}
for (const product of listPeriodCatalogProducts()) {
  if (product.id === "new-year-fortune") {
    const seasonal = readFileSync("app/new-year/page.tsx", "utf8");
    assert(shell.includes('href: "/new-year", label: "신년운세"') &&
      shell.includes('if (item.href === "/new-year") return profileId ?') &&
      seasonal.includes('"/paid-analysis/new-year-fortune"'),
      "seasonal product must have its dedicated profile-aware navigation and product link");
    continue;
  }
  assert(shell.includes(`productId: "${product.id}"`), `global sidebar must link directly to period product ${product.id}`);
}
assert(shell.includes('item.activeHref === "/deep-analysis" && isDeepCatalog')
  && shell.includes('href={deepCatalogHref("topic", category)}')
  && shell.includes('item.activeHref === "/period-analysis" && isPeriodCatalog')
  && shell.includes('href={deepCatalogHref("period", productId)}'),
  "global sidebar must expose independent topic and period navigation");
assert(shell.includes('profileId ? `&profileId=${encodeURIComponent(profileId)}`'),
  "category and period navigation must preserve the analysis profile context");
assert(!storefront.includes("<aside") && !storefront.includes('md:grid-cols-[166px_minmax(0,1fr)]'),
  "the deep-analysis body must not render a second desktop category menu");
assert(storefront.includes('grid-cols-[116px_minmax(0,1fr)]') && storefront.includes('currentGroup.products.map'),
  "topic selection should reveal compact illustrated product cards immediately");
assert(storefront.includes("lg:hidden") && storefront.includes("choosePeriod(product.id)"),
  "mobile users must still reach topic and period choices without a desktop sidebar");

const mobileCatalogNav = storefront.slice(storefront.indexOf('aria-label="모바일 심층분석 카테고리"'), storefront.indexOf('{selected ? ('));
assert(!mobileCatalogNav.includes("overflow-x-auto") && !mobileCatalogNav.includes("shrink-0") && !mobileCatalogNav.includes("기간별 분석 보기 →"),
  "mobile catalog choices must never require horizontal swiping and the switch must not have an arrow");
assert(mobileCatalogNav.includes('data-mobile-catalog-choices="topic"') && mobileCatalogNav.includes('data-mobile-catalog-choices="period"')
  && (mobileCatalogNav.match(/className=\{MOBILE_CATALOG_CHOICES_CLASS\}/g) ?? []).length === 2,
  "topic and period selectors share compact wrapping rows without horizontal scrolling");
assert(storefront.includes('flex flex-wrap items-start gap-1.5 pb-2')
  && storefront.includes('inline-flex min-h-10 min-w-0 max-w-full items-center justify-center')
  && storefront.includes('whitespace-normal break-keep'), "mobile choices keep 40px touch targets and content-width chips without clipping");
assert(mobileCatalogNav.includes('className={MOBILE_CATALOG_SWITCH_CLASS}>{isPeriod ? "심층 분석 보기" : "기간별 분석 보기"}')
  && storefront.includes('min-h-10 w-36 max-w-full items-center justify-center'),
  "both catalog switch cards keep the same fixed width, touch height and centered label");
const paidProductDetailPath = /^\/paid-analysis\/[^/]+\/?$/;
assert(shell.includes(`const isPaidProductDetail = ${paidProductDetailPath}.test(pathname);`)
  && shell.includes('{!isDeepCatalog && !isPeriodCatalog && !isPaidProductDetail ? <div data-mobile-period-shortcut className=')
  && shell.includes('<Link href={periodAnalysisHref} className='),
  "hide the duplicate mobile period shortcut on both catalogs and individual paid product details; retain it on unrelated mobile pages");
for (const path of ["/paid-analysis/wealth", "/paid-analysis/monthly-current", "/paid-analysis/new-year-fortune", "/paid-analysis/yearly-current/"]) {
  assert(paidProductDetailPath.test(path), "a paid product detail must suppress the duplicate mobile shortcut: " + path);
}
for (const path of ["/", "/mypage", "/today", "/paid-analysis", "/paid-analysis/wealth/report", "/paid-analysis/wealth/preview", "/paid-analysis-extra/wealth"]) {
  assert(!paidProductDetailPath.test(path), "non-detail routes must retain their existing mobile header behavior: " + path);
}

assert(page.includes('initialProductId={initialProductId}') && page.includes('const initialProductId = getSingleParam(params.productId);')
  && page.includes('key={`${initialMode}:${initialCategory ?? ""}:${initialProductId ?? ""}`}'),
  "deep-link changes must remount the correct topic or period detail instead of retaining stale catalog state");
assert(catalog.includes("resolvePremiumCatalogEntry(initialMode, initialCategory, initialProductId, topicGroups, periodProducts)")
    && catalog.includes("initialSelection.productId"),
  "only launch-visible topic and period products can open directly from URL, including the correct category");


const photoRegistry = readFileSync("app/lib/premiumProductPhotos.ts", "utf8");
const growthPhotoProductIds = [
  "study-learning-strategy",
  "study-exam-preparation",
  "study-focus-routine",
  "study-credential-decision",
];
const growthCatalogIds = new Set(
  groupTopicCatalogProductsByCategory().find((group) => group.category === "growth")?.products.map((product) => product.id) ?? []
);
for (const id of growthPhotoProductIds) {
  assert(growthCatalogIds.has(id), `Photographic thumbnail must map to a real launched growth product: ${id}`);
  assert(photoRegistry.includes(`"${id}":`) && photoRegistry.includes(`src: "/images/premium/${id}.jpg"`),
    `Each growth product must have its own first-party photograph: ${id}`);
  const photo = statSync(`public/images/premium/${id}.jpg`);
  assert(photo.size > 7000 && photo.size < 160000,
    `Growth photo must be a real compressed thumbnail, not a missing or oversized asset: ${id}`);
}
assert(new Set(growthPhotoProductIds).size === 4, "Growth thumbnails must not reuse a product ID");
assert(storefront.includes("ProductArtwork") && storefront.includes("PREMIUM_PRODUCT_PHOTOS")
  && storefront.includes("onError={()=>setPhotoUnavailable(true)}")
  && storefront.includes("<CatalogArt category={category} seed={productId}"),
  "The list and detail must show product-specific images with safe first-party SVG fallback");
assert(shell.includes("rounded-lg px-2.5 py-2.5 text-sm font-semibold leading-5"),
  "Deep-analysis sidebar links must remain readable at 14px");
assert(storefront.includes('line-clamp-2 text-[16px] font-extrabold leading-[1.4]'),
  "Deep-analysis product questions must remain legible at 16px without changing card structure");
assert(photoRegistry.includes('sourcePage: "https://www.pexels.com/photo/close-up-photo-of-diploma-7942430/"'),
  "Credential product must retain the vetted certificate-focused photo source and attribution");
assert(photoRegistry.includes('alt: "빨간 리본으로 묶인 여러 장의 증서가 책상 위에 놓인 모습"'),
  "Credential photo needs meaningful alternative text");


// The four launched study product photos have their own short, high-contrast
// thumbnail titles. This is display-only; the official question and product
// detail continue to use canonical registry IDs and text.
assert(storefront.includes('<Link href={href} prefetch={false}') && storefront.includes('<button type="button" onClick={onSelect}'), "Public cards link to their canonical detail; embedded cards preserve selection");
const studyThumbnailLabels: Record<string, string> = {
  "study-learning-strategy": "공부법 찾기",
  "study-exam-preparation": "시험 준비",
  "study-focus-routine": "집중 루틴",
  "study-credential-decision": "자격증 도전",
};
for (const [id, title] of Object.entries(studyThumbnailLabels)) {
  assert(
    storefront.includes(`"${id}": "${title}"`),
    `The study thumbnail must show its distinct short title for ${id}`,
  );
}
assert(storefront.includes('thumbnailTitle=STUDY_THUMBNAIL_TITLES[product.id] ?? BUSINESS_THUMBNAIL_TITLES[product.id]'),
  "Product titles must be mapped by canonical study/business IDs instead of generic category art");
assert(storefront.includes('pointer-events-none absolute inset-0 z-10')
  && storefront.includes('bg-gradient-to-t from-black/85 via-black/20 to-transparent')
  && storefront.includes('line-clamp-2 text-[17px] font-extrabold'),
  "Overlay should show only a readable, click-through item title over the photograph");
assert(!storefront.includes('>학업·성장운</span>'),
  "Do not put the redundant category name on study or business thumbnails");
assert(storefront.includes('{getReadablePaidQuestion(product.id,question??product.title)}')
  && storefront.includes('href={separateCatalog?publicDetailHref(product.id):undefined} onSelect={()=>onSelectProduct(product.id)}')
  && storefront.includes('<PremiumProductDetail'),
  "Overlay must not replace official question text, product selection or purchase detail flow");
assert(storefront.includes('top-1.5 z-20') && storefront.includes('top-8 z-20'),
  "Recommendation/purchase badges should remain readable at the top, away from overlay titles");


const businessThumbnailLabels: Record<string,string> = {
  "business-startup-readiness": "창업 준비",
  "business-expansion-control": "사업 확장",
  "business-client-relationship": "고객 관계",
  "business-team-management": "팀 운영",
};
const launchBusinessProductIds = new Set(
  groupTopicCatalogProductsByCategory().find((group) => group.category === "business")?.products.map((product) => product.id) ?? []
);
assert(launchBusinessProductIds.size === 4, "Launch business category must keep its original four products");
for (const [id, label] of Object.entries(businessThumbnailLabels)) {
  assert(launchBusinessProductIds.has(id), `Business image target must be a real launched product: ${id}`);
  assert(storefront.includes(`"${id}": "${label}"`), `Business product must display distinct short title: ${id}`);
  assert(photoRegistry.includes(`"${id}":`) && photoRegistry.includes(`src: "/images/premium/${id}.jpg"`),
    `Business product must map to its own self-hosted licensed photo: ${id}`);
  const photo = statSync(`public/images/premium/${id}.jpg`);
  assert(photo.size > 7000 && photo.size < 180000,
    `Business photo must be real, compressed and present: ${id}`);
}
assert(storefront.includes('line-clamp-2 text-[16px] font-extrabold leading-[1.4]'),
  "Study and business question titles must use the same approved 16px size");
assert(storefront.includes('href={separateCatalog?publicDetailHref(product.id):undefined} onSelect={()=>onSelectProduct(product.id)}') && storefront.includes('<PremiumProductDetail'),
  "Business photo and overlay must never replace existing product detail, report or checkout entry");


const healthThumbnailLabels: Readonly<Record<string,string>> = {
  "health-energy-recovery": "에너지 회복",
  "health-sleep-rhythm": "수면 리듬",
  "health-stress-regulation": "스트레스 조절",
  "health-burnout-risk": "과부하 점검",
  "health-habit-continuity": "생활 습관",
  "health-body-signal-review": "몸의 신호",
};
const launchedHealthIds = new Set(
  groupTopicCatalogProductsByCategory().find((group) => group.category === "health")?.products.map((product) => product.id) ?? []
);
assert(launchedHealthIds.size === 6, "Health category must retain exactly six launched products");
for(const [id,label] of Object.entries(healthThumbnailLabels)) {
  assert(launchedHealthIds.has(id), `Health thumbnail must target an actual product: ${id}`);
  assert(storefront.includes(`"${id}": "${label}"`), `Health photo must have its own short label: ${id}`);
  assert(photoRegistry.includes(`"${id}":`) && photoRegistry.includes(`src: "/images/premium/${id}.jpg"`),
    `Health photo must be self-hosted and associated with its actual product ID: ${id}`);
  const f = statSync(`public/images/premium/${id}.jpg`);
  assert(f.size > 7000 && f.size < 180000, `Health photo missing or abnormally sized: ${id}`);
}
assert(storefront.includes('HEALTH_THUMBNAIL_TITLES[product.id]'),
  "Health product must reuse short overlaid titles rather than shared category art");
assert(storefront.includes('line-clamp-2 text-[16px] font-extrabold leading-[1.4]'),
  "Study, business and health product question text must share the approved 16px size");
assert(storefront.includes('href={separateCatalog?publicDetailHref(product.id):undefined} onSelect={()=>onSelectProduct(product.id)}') && storefront.includes('<PremiumProductDetail'),
  "Health thumbnails may not modify purchase, report or AI consultation navigation");


const moneyThumbnailLabels: Readonly<Record<string,string>> = {
  "wealth": "재물 흐름",
  "money-wealth-accumulation": "돈 모으기",
  "money-leak-risk": "새는 돈 점검",
  "money-saving-discipline": "저축 습관",
  "money-income-stability": "수입 안정",
  "money-debt-repayment": "상환 부담",
  "money-emergency-buffer": "비상자금",
  "money-shared-finance": "공동 재정",
  "money-contract-commitment": "계약 전 점검",
  "money-spending-decision": "큰 지출 판단",
};
const launchedMoneyIds = new Set(
  groupTopicCatalogProductsByCategory().find((group) => group.category === "money")?.products.map((product) => product.id) ?? []
);
assert(launchedMoneyIds.size === 10, "Money category must retain all ten launched products, including legacy wealth");
for(const [id,label] of Object.entries(moneyThumbnailLabels)) {
  assert(launchedMoneyIds.has(id), `Money thumbnail must target a launched product: ${id}`);
  assert(storefront.includes(`"${id}": "${label}"`), `Money card must show its distinct short thumbnail title: ${id}`);
  assert(photoRegistry.includes(`"${id}":`) && photoRegistry.includes(`src: "/images/premium/${id}.jpg"`),
    `Money product photo must be hosted and keyed by exact product ID: ${id}`);
  const picture = statSync(`public/images/premium/${id}.jpg`);
  assert(picture.size > 7000 && picture.size < 180000, `Money photo missing or abnormally sized: ${id}`);
}
assert(storefront.includes('MONEY_THUMBNAIL_TITLES[product.id]'),
  "Money category must use the existing short photo title overlay, not generic category artwork");
assert(storefront.includes('line-clamp-2 text-[16px] font-extrabold leading-[1.4]'),
  "All money question titles must retain the 16px approved readable text size");
assert(storefront.includes('href={separateCatalog?publicDetailHref(product.id):undefined} onSelect={()=>onSelectProduct(product.id)}') && storefront.includes('<PremiumProductDetail'),
  "Money thumbnail changes must not replace existing exact product detail, entitlement or purchase routes");
assert(!storefront.includes('>재물운</span>'), "Money thumbnails should not add redundant top category text");


const careerThumbnailLabels: Readonly<Record<string,string>> = {
  "career": "직업 방향",
  "career-job-change": "이직 고민",
  "career-job-fit": "업무 적성",
  "career-specialization": "전문성 강화",
  "career-promotion-readiness": "승진 준비",
  "career-workplace-adaptation": "직장 적응",
  "career-leadership-readiness": "리더십 역량",
  "career-freelance-transition": "프리랜서 전환",
  "career-workload-recovery": "업무 과부하",
  "career-workplace-relationships": "직장 관계",
};
const launchedCareerIds = new Set(
  groupTopicCatalogProductsByCategory().find((group) => group.category === "career")?.products.map((product) => product.id) ?? []
);
assert(launchedCareerIds.size === 10, "Career must retain ten launched products including legacy career");
for (const [id,label] of Object.entries(careerThumbnailLabels)) {
  assert(launchedCareerIds.has(id), `Career image must target a real launched product: ${id}`);
  assert(storefront.includes(`"${id}": "${label}"`), `Career card needs its own title: ${id}`);
  assert(photoRegistry.includes(`"${id}":`) && photoRegistry.includes(`src: "/images/premium/${id}.jpg"`),
    `Career card must serve a separate first-party photo for ${id}`);
  const file = statSync(`public/images/premium/${id}.jpg`);
  assert(file.size > 7000 && file.size < 180000, `Career JPEG is missing, empty, or too large: ${id}`);
}
assert(storefront.includes('CAREER_THUMBNAIL_TITLES[product.id]'),
  "Career labels must use original product IDs and existing product-specific photo overlay");
assert(storefront.includes('line-clamp-2 text-[16px] font-extrabold leading-[1.4]'),
  "Do not change approved 16px question-style product title typography");
assert(storefront.includes('href={separateCatalog?publicDetailHref(product.id):undefined} onSelect={()=>onSelectProduct(product.id)}') && storefront.includes('<PremiumProductDetail'),
  "Do not change canonical product selection, paid report or AI consultation navigation");
assert(!storefront.includes('>직업운</span>'), "Career photo must not show a redundant category chip");


const socialThumbnailLabels: Readonly<Record<string,string>> = {
  "relationship-friendship": "친구 관계",
  "relationship-family-role": "가족 역할",
  "social-helper": "도움과 신뢰",
  "social-conflict": "대인 갈등",
  "social-network-expansion": "새 인맥 만들기",
};
const launchedSocialIds = new Set(
  groupTopicCatalogProductsByCategory().find((group) => group.category === "social")?.products.map((p) => p.id) ?? [],
);
assert(launchedSocialIds.size === 5, "Social category must keep its five existing launched products");
for (const [id,title] of Object.entries(socialThumbnailLabels)) {
  assert(launchedSocialIds.has(id), `Photo must map to actual launched social product: ${id}`);
  assert(storefront.includes(`"${id}": "${title}"`),
    `Social card must show an individual short Korean photo label: ${id}`);
  assert(photoRegistry.includes(`"${id}":`) && photoRegistry.includes(`src: "/images/premium/${id}.jpg"`),
    `Social photo must use its own first-party JPEG: ${id}`);
  const photo = statSync(`public/images/premium/${id}.jpg`);
  assert(photo.size > 7000 && photo.size < 180000, `Social photo must exist and remain optimized: ${id}`);
}
assert(storefront.includes('SOCIAL_THUMBNAIL_TITLES[product.id]'),
  "Social labels must reuse the existing clickable photo overlay, not a generic icon");
assert(storefront.includes('line-clamp-2 text-[16px] font-extrabold leading-[1.4]'),
  "Keep the approved 16px official question title separate from the photo label");
assert(storefront.includes('href={separateCatalog?publicDetailHref(product.id):undefined} onSelect={()=>onSelectProduct(product.id)}') && storefront.includes('<PremiumProductDetail'),
  "Photo-only update must not alter product selection, checkout or report detail routes");
assert(!storefront.includes('>대인관계운</span>'), "No redundant social category word inside photographs");


const relationshipThumbnailLabels: Readonly<Record<string,string>> = {
  "relationship": "연애·관계",
  "relationship-long-distance": "장거리 연애",
  "relationship-unrequited": "짝사랑 고민",
  "relationship-current": "현재 관계",
  "relationship-new-connection": "새 인연 만나기",
  "relationship-marriage": "결혼 준비",
  "relationship-partner-pattern": "상대 선택",
  "relationship-conflict": "연애 갈등",
  "relationship-boundary": "거리 조절",
  "relationship-reunion": "재회 판단",
  "relationship-intimacy": "친밀감 속도",
};
const launchedRelationshipIds = new Set(
  groupTopicCatalogProductsByCategory()
    .find((group) => group.category === "relationship")?.products.map((p) => p.id) ?? [],
);
assert(launchedRelationshipIds.size === 11,
  "Relationship category must retain eleven launched products including legacy relationship");
for (const [id,title] of Object.entries(relationshipThumbnailLabels)) {
  assert(launchedRelationshipIds.has(id), `Relationship photo must target launched product: ${id}`);
  assert(storefront.includes(`"${id}": "${title}"`),
    `Each relationship thumbnail must show its own short Korean title: ${id}`);
  const imageStem = id === "relationship-long-distance" ? "relationship-long-distance-v2" : id;
  assert(photoRegistry.includes(`"${id}":`)
    && photoRegistry.includes(`src: "/images/premium/${imageStem}.jpg"`),
    `Relationship photo must use a distinct first-party image tied to product ID: ${id}`);
  const photo = statSync(`public/images/premium/${imageStem}.jpg`);
  assert(photo.size > 7000 && photo.size < 180000,
    `Relationship photo must be present, optimized and non-empty: ${id}`);
}
assert(storefront.includes("RELATIONSHIP_THUMBNAIL_TITLES[product.id]"),
  "Relationship images must reuse the approved photo title overlay");
assert(storefront.includes('line-clamp-2 text-[16px] font-extrabold leading-[1.4]'),
  "Keep the existing canonical 16px question title outside the image");
assert(storefront.includes('href={separateCatalog?publicDetailHref(product.id):undefined} onSelect={()=>onSelectProduct(product.id)}') && storefront.includes('<PremiumProductDetail'),
  "Keep exact product selection, payment, report and AI consultation entry paths");
assert(!storefront.includes('>연애운</span>'), "No redundant category label inside relationship photos");

console.log("Deep-analysis phase 2 discovery regression passed ✓");


// Original UNBODA period artwork must cover all eight canonical sales products.

const periodThumbnailLabels = {"monthly-current":"이번달 운","monthly-next":"다음달 운","yearly-current":"올해 흐름","annual-next":"내년 운","annual-3years":"향후 3년","monthly-12months":"앞으로 12개월","daeun-current":"10년 흐름","lifetime-overview":"평생운"};


const imageFingerprints = new Set<string>();
for (const [productId, shortTitle] of Object.entries(periodThumbnailLabels)) {
  const item = PERIOD_PREMIUM_PRODUCTS.find((product) => product.id === productId);
  assert(Boolean(item), `Period thumbnail missing canonical product: ${productId}`);
  const photo = PREMIUM_PRODUCT_PHOTOS[productId];
  assert(photo?.src === `/images/premium/period-${productId}-v2.webp`,
    `Missing first-party period artwork for ${productId}`);
  assert(Boolean(photo.alt) && photo.sourcePage.includes("UNBODA original"),
    `Period illustration requires accessible alt text and origin for ${productId}`);
  const data = readFileSync(`public/images/premium/period-${productId}-v2.webp`);
  assert(data.length >= 7000 && data.length <= 50000 && data.toString("ascii",0,4)==="RIFF"
    && data.toString("ascii",8,12)==="WEBP", `Bad period WebP image ${productId}`);
  imageFingerprints.add(createHash("sha256").update(data).digest("hex"));
  assert(storefront.includes(`"${productId}": "${shortTitle}"`),
    `Period thumbnail must use correct matching short title: ${productId}`);
}
assert(periodProducts.every((product) => Boolean(PREMIUM_PRODUCT_PHOTOS[product.id])),
  "Every exposed period product must have a thumbnail without changing Launch availability");
assert(Object.keys(periodThumbnailLabels).length === 8 && imageFingerprints.size === 8,
  "All eight period artworks must be distinct assets");
assert(storefront.includes("PERIOD_THUMBNAIL_TITLES[selected.id]")
  && storefront.includes('bg-gradient-to-t from-black/80 via-black/10 to-transparent')
  && storefront.includes('category={isPeriod?"period":(currentGroup?.category??"period")}'),
  "Existing detailed period card must show readable selected-product artwork without changing purchase flow");

// Period thumbnails are complete, non-cropped calendar scenes (not the older pre-cropped 300x225 variants).
// The dynamic next-year overlay keeps annual-next accurate past New Year without changing product copy.
for (const id of Object.keys(periodThumbnailLabels)) {
  const path = `public/images/premium/period-${id}-v2.webp`;
  const bytes = readFileSync(path);
  const magic = bytes.indexOf(Buffer.from([0x9d,0x01,0x2a]));
  assert(magic>=0, `Period WebP must contain a VP8 image frame: ${id}`);
  const w = bytes.readUInt16LE(magic+3)&0x3fff;
  const h = bytes.readUInt16LE(magic+5)&0x3fff;
  assert(w===600 && h===450, `Period product ${id} must use a fully framed 4:3 artwork, not a pre-cropped small thumbnail; got ${w}x${h}`);
}
assert(storefront.includes('category==="period" ? "object-contain object-center" : "object-cover object-center"'),
  "Period scenes must preserve full artwork without cropping; topic photos must keep existing cover crop");
assert(storefront.includes('sm:grid-cols-[216px_1fr]') && storefront.includes('sm:grid-cols-[180px_1fr]'),
  "Period details need a more legible thumbnail without changing topic card layout");
assert(storefront.includes('new Intl.DateTimeFormat("en-US",{timeZone:"Asia/Seoul",year:"numeric"})')
  && storefront.includes('selected.id==="annual-next"') && storefront.includes('{nextYear}년'),
  "Annual-next art must prominently show next KST calendar year (2027 in November 2026) and keep future year rollover correct");

const periodPage = readFileSync("app/period-analysis/page.tsx", "utf8");
assert(periodPage.includes('initialMode="period"') && periodPage.includes('separateCatalog') && periodPage.includes('getUserProfile(profileId,user.id)'), "period catalog must validate the requested profile and render existing period products");
assert(storefront.includes('data-period-product-list') && storefront.includes('<NewYearTeacherCard variant="list" scope="period" />'), "period product grid must use Taeun");
assert(catalog.includes('p.id !== "new-year-fortune"'), "seasonal product must remain independently navigable");
assert(page.includes('redirect(`/period-analysis') && page.includes('getUserProfile(requestedProfileId,user.id)'), "legacy route must preserve validated profile");
assert(shell.indexOf('>SERVICE</p>') < shell.indexOf('data-sidebar-active-profile') && !page.includes('현재 분석 대상'), "ordinary profile name belongs under SERVICE only");

const taeunCard = readFileSync("app/components/NewYearTeacherCard.tsx", "utf8");
assert(!shell.includes(">주제별 분석</p>"), "remove redundant visible sidebar heading only");
assert(taeunCard.includes('scope === "period" ? "기간별 분석 전문 선생님" : "신년운세 전문 선생님"'), "both teacher visible subtitles are concise; AI disclosure remains in accessible labels");

// The finance-only cover pilot must include ten distinct valid PNG assets.
const wealthCoverHashes = new Set<string>();
for (const id of launchedMoneyIds) {
  const path = `public/images/wealth-covers/${id}.png`;
  const bytes = readFileSync(path);
  assert(bytes.length > 10000 && bytes.length < 8000000, `Unexpected cover size: ${id}`);
  assert.equal(bytes.subarray(0,8).toString("hex"),"89504e470d0a1a0a", `Invalid PNG signature: ${id}`);
  assert.equal(bytes.subarray(12,16).toString("ascii"),"IHDR");
  assert(bytes.readUInt32BE(16)>0 && bytes.readUInt32BE(20)>0, `Invalid cover dimensions: ${id}`);
  const hash = createHash("sha256").update(bytes).digest("hex");
  assert(!wealthCoverHashes.has(hash), `Duplicate cover: ${id}`);
  wealthCoverHashes.add(hash);
}
assert.equal(wealthCoverHashes.size,10);
assert(storefront.includes('currentGroup.category==="money" && Object.prototype.hasOwnProperty.call(MONEY_THUMBNAIL_TITLES,product.id)'));
assert(storefront.includes("data-wealth-cover={product.id}") && storefront.includes("function WealthCover"));
assert(storefront.includes('src={`/images/generated-covers/approved-v2/${productId}.webp`}') && storefront.includes('quality={75} className="object-contain object-center"'));

// Wealth pilot: list and both detail renderers share the same approved covers and display-only names.
const wealthNames = new Set<string>();
const wealthIntros = new Set<string>();
for (const id of launchedMoneyIds) {
  const copy = getWealthStorefrontCopy(id);
  assert(copy, "missing wealth display copy: " + id);
  assert.equal(copy.coverSrc, `/images/generated-covers/approved-v2/${id}.webp`);
  assert(copy.title.length > 2 && copy.intro.length >= 12);
  wealthNames.add(copy.title); wealthIntros.add(copy.intro);
}
assert.equal(wealthNames.size,10);
assert.equal(wealthIntros.size,10);
for(const group of topicGroups.filter(group=>group.category!=="money")) for(const product of group.products) assert.equal(getWealthStorefrontCopy(product.id),undefined);
for(const product of periodProducts) assert.equal(getWealthStorefrontCopy(product.id),undefined);
assert(storefront.includes("data-wealth-intro") && storefront.includes("{wealthCopy.title}") && storefront.includes("{wealthCopy.intro}"));
for (const name of ["CustomerFirstPremiumDetail","MoneySharedFinancePilotDetail"]) {
  const detail = readFileSync(`app/components/${name}.tsx`,"utf8");
  assert(detail.includes("getWealthStorefrontCopy(product.id)") && detail.includes("data-wealth-detail-cover src={wealthCopy.coverSrc}"));
  assert(detail.includes("wealthCopy && !photoFallback") && detail.includes('quality={75} className="object-contain object-center"'));
  assert(detail.includes('getPremiumAnalysisHref(product.id, state, profileId)') && detail.includes('getProductPricing(product.id)'));
}

// All launched non-money topics and ordinary periods get the same list/detail cover mapping.
const standardCoverIds = [...topicGroups.filter(group=>group.category!=="money").flatMap(group=>group.products.map(p=>p.id)), ...periodProducts.filter(p=>p.id!=="new-year-fortune").map(p=>p.id)];
assert.equal(new Set(standardCoverIds).size,47);
for(const id of standardCoverIds){
  const cover=getEditorialProductCover(id);
  assert(cover && cover.title && cover.hook && cover.intro, "missing approved layout metadata for "+id);
  assert(statSync("public"+cover.photo.src).size>1000, "missing existing photo for "+id);
}
assert.equal(new Set(standardCoverIds.map(id=>getEditorialProductCover(id)?.title)).size,47);
assert.equal(getEditorialProductCover("new-year-fortune"),undefined);
for(const id of launchedMoneyIds) assert.equal(getEditorialProductCover(id),undefined);
assert.equal(getEditorialProductCover("not-a-product"),undefined);
const editorialComponent=readFileSync("app/components/EditorialProductCover.tsx","utf8");
assert(editorialComponent.includes("aspect-[4/3]") && editorialComponent.includes("onError") && editorialComponent.includes("containerType"));
assert(storefront.includes('editorial.category===currentGroup.category') && storefront.includes('editorial.category==="period"') && storefront.includes("{editorial.intro}"));
assert(readFileSync("app/components/CustomerFirstPremiumDetail.tsx","utf8").includes('!seasonalYear ? getEditorialProductCover(product.id) : undefined'));

// Verify the actual generated files, not just the existing photo fallback.
const generatedCoverBlobs = [["study-learning-strategy","740d7434e60445a61b31f5355617714484b0c428"],["study-exam-preparation","62937cb19bb430892921e407ef4e24d2fd9fca44"],["study-focus-routine","3c9e29c78d26e3cab0dcbaef965f73e1cb4eedf3"],["study-credential-decision","a094c6633a943b2be8b7159c9f99ee1b3e406578"],["business-startup-readiness","705f77cdec640a1cf67353cb695c372482709c51"],["business-expansion-control","8f2aa97c5546afa1ff96e4143a0c4bd724922485"],["business-client-relationship","d2516d46a5d8fe9d1133ea3673b1a846fce8e17b"],["business-team-management","72db47438fae5b47e022c2afc1656e2cac7fe1d3"]] as const;
for (const [id, expectedHash] of generatedCoverBlobs) {
  const bytes=readFileSync(`public/images/generated-covers/approved-4x3/${id}.webp`);
  assert(bytes.equals(readFileSync(`public/images/generated-covers/${id}.webp`)),id+" approved bytes differ");
  assert(bytes.length>50000 && bytes.length<200000, "invalid optimized size "+id);
  // Pillow exports these lossy WebP files as VP8; verify actual 4:3 dimensions.
  assert.equal(bytes.subarray(12,16).toString("ascii"),"VP8 ");
  assert.equal(bytes.readUIntLE(23,3),0x2a019d);
  assert.equal(bytes.readUInt16LE(26)&0x3fff,1120,id+" width");
  assert.equal(bytes.readUInt16LE(28)&0x3fff,840,id+" height");
  assert.equal(bytes.subarray(0,4).toString("ascii"),"RIFF");
  assert.equal(bytes.subarray(8,12).toString("ascii"),"WEBP");
  assert.equal(createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex"), expectedHash, id);
  assert(editorialComponent.includes(JSON.stringify(id)));
  assert(getEditorialProductCover(id));
}
assert(editorialComponent.includes("data-generated-cover") && editorialComponent.includes("object-contain object-center") && editorialComponent.includes("failedSrc!==generatedSrc"));

// All editorial generated artwork uses 4:3, including the regenerated study/business covers.
assert(editorialComponent.includes('const GENERATED_COVER_RATIO = "4 / 3"'));
assert(!editorialComponent.includes("1100 / 619"));
assert(editorialComponent.includes('const directApprovedCover = hasGeneratedProductCover(productId);'));
assert(editorialComponent.includes('/images/generated-covers/approved-v2/${productId}.webp'));
assert(editorialComponent.includes('unoptimized={directApprovedCover}'));
assert(!editorialComponent.includes('?v=4x3-20261130'));
assert(editorialComponent.includes('aspectRatio:generatedRatio') && editorialComponent.includes('generatedSrc ? {aspectRatio:generatedRatio}'));
assert(editorialComponent.includes('hasGeneratedProductCover(productId)'));
const nativeRatioDetail=readFileSync("app/components/CustomerFirstPremiumDetail.tsx","utf8");
assert(nativeRatioDetail.includes('editorialCover && hasGeneratedProductCover(product.id)') && nativeRatioDetail.includes('generatedCover ? "aspect-auto" : "aspect-[4/3]"'));
assert(storefront.includes('className="relative w-full overflow-hidden rounded-xl"><EditorialProductCover productId={product.id}/>'));

// Health covers retain their original 4:3 artwork.
const healthCoverBlobs = [["health-energy-recovery","c097b3d82349f9d26eaca4b445e8d3a632de7448"],["health-sleep-rhythm","3d0268e2e776ad9eff3a5e8aad6b3a40367c3810"],["health-stress-regulation","a178a476ebd69e1114ed4f6c3886677ce6d8090f"],["health-burnout-risk","b369ca0d65ff9c4c908ace524360b91f431ab169"],["health-habit-continuity","98c1f73db4b9cceacb42db37b922e13b35693506"],["health-body-signal-review","e7e6b975e461aa3865ba2e5accf051bbee813ef5"]] as const;
assert.deepEqual(healthCoverBlobs.map(([id])=>id).sort(),topicGroups.find(group=>group.category==="health")!.products.map(p=>p.id).sort());
for (const [id, expectedHash] of healthCoverBlobs) {
  const bytes=readFileSync(`public/images/generated-covers/${id}.webp`);
  assert(bytes.length>50000 && bytes.length<200000, "invalid optimized health cover size "+id);
  assert.equal(bytes.subarray(0,4).toString("ascii"),"RIFF");
  assert.equal(bytes.subarray(8,12).toString("ascii"),"WEBP");
  assert.equal(createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex"),expectedHash,id);
  assert.equal(getEditorialProductCover(id)?.category,"health");
  assert(editorialComponent.includes(JSON.stringify(id)));
}
assert(editorialComponent.includes('const generatedRatio = GENERATED_COVER_RATIO;'));
assert(editorialComponent.includes('|| HEALTH_GENERATED_COVER_IDS.has(productId)'));

// Career: exactly the ten launched product IDs, independent 1120×840 WebP files.
const careerCoverBlobs = [["career","1c1bddb1e0fbc8e58055ba49d10ffb2b287b6247"],["career-job-change","5574541de5ceaebb004aaaa5c2056f7769ae9c54"],["career-job-fit","aa3d07e73e31684dbfe92d1ccab6fde0ba526752"],["career-specialization","2304593b1fb40c5068bf80e0323406a423c640a7"],["career-promotion-readiness","510c1384314aa233c91efc60436f7b94e4de8009"],["career-workplace-adaptation","c6fa338443ba9969fb0a10da7afd15b2c7bb51ec"],["career-leadership-readiness","67b4e7743b9a4a2185883b137c69b5e7231abbf5"],["career-freelance-transition","a602ab7cbf746d44ec0a40aabc77f9f62dc88988"],["career-workload-recovery","ca1b1ac26f244112a300ab28f9f0b26b98f89ca8"],["career-workplace-relationships","5f0d171245ac2df5d2ac318fd3aa177d059c85c5"]] as const;
assert.deepEqual(careerCoverBlobs.map(([id])=>id).sort(),topicGroups.find(group=>group.category==="career")!.products.map(p=>p.id).sort());
for (const [id, expectedHash] of careerCoverBlobs) {
  const bytes=readFileSync(`public/images/generated-covers/${id}.webp`);
  assert(bytes.length>50000 && bytes.length<200000, "invalid optimized career cover size "+id);
  assert.equal(bytes.subarray(0,4).toString("ascii"),"RIFF");
  assert.equal(bytes.subarray(8,12).toString("ascii"),"WEBP");
  assert.equal(createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex"),expectedHash,id);
  assert.equal(getEditorialProductCover(id)?.category,"career");
  assert(editorialComponent.includes(JSON.stringify(id)));
}
assert(editorialComponent.includes('|| CAREER_GENERATED_COVER_IDS.has(productId)'));

// Social: exact five launched IDs, independent 4:3 WebP assets, unchanged original hashes.
const socialCoverBlobs = [["relationship-friendship","15b6de9658a12e4f514c3732e5a285a15901bfee"],["relationship-family-role","213ce956150f68d3f6b217c3a8b1eb087a487c4d"],["social-helper","5fe3483e7b60b266ed12b3092ab4c7fac1327a1b"],["social-conflict","553813f047f37d5b064b82325379eae4c67d41a6"],["social-network-expansion","dd050753747d09a08f056d6ace0bb621779f7d32"]] as const;
assert.deepEqual(socialCoverBlobs.map(([id])=>id).sort(),topicGroups.find(group=>group.category==="social")!.products.map(p=>p.id).sort());
for (const [id, expectedHash] of socialCoverBlobs) {
  const bytes=readFileSync(`public/images/generated-covers/${id}.webp`);
  assert(bytes.length>50000 && bytes.length<200000, "invalid optimized social cover size "+id);
  assert.equal(bytes.subarray(0,4).toString("ascii"),"RIFF");
  assert.equal(bytes.subarray(8,12).toString("ascii"),"WEBP");
  assert.equal(createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex"),expectedHash,id);
  assert.equal(getEditorialProductCover(id)?.category,"social");
  assert(editorialComponent.includes(JSON.stringify(id)));
}
assert(editorialComponent.includes('|| SOCIAL_GENERATED_COVER_IDS.has(productId)'));

// Relationship: all eleven approved original 4:3 WebP assets.
const relationshipCoverBlobs = [["relationship","db42ef6a717d3665dbad25b89b6dbe83405ac7f3"],["relationship-long-distance","0dd777bd345a162c071eefa307c874c5bc092cc4"],["relationship-unrequited","a7d9e7b39b51ea7dc3a76f4021a44ab04e6cabdb"],["relationship-current","8d20d8a25056c9d152029ecabb088a174bd37f6b"],["relationship-new-connection","5754dde6765f52ac9324767c0a5a17409364d83d"],["relationship-marriage","3e93f6812ed0e031b521c12af7aceb4b50654c50"],["relationship-partner-pattern","b01dd5e316cd632f9c13ce176d3e4a53fdd93fe4"],["relationship-conflict","bfb97995890eb3c7221f6fdca3867852a3f7607b"],["relationship-boundary","863d43006a294fe7ec52639d3b331919c3bb4ab8"],["relationship-reunion","b2ec9721e31cde7a9eaccedecdcdeb13587b49fa"],["relationship-intimacy","8f237001af2ae578c7daf6cab5712e30582fd9e1"]] as const;
assert.deepEqual(relationshipCoverBlobs.map(([id])=>id).sort(),topicGroups.find(group=>group.category==="relationship")!.products.map(p=>p.id).sort());
for (const [id, expectedHash] of relationshipCoverBlobs) {
  const bytes=readFileSync(`public/images/generated-covers/${id}.webp`);
  assert(bytes.length>50000 && bytes.length<200000, "invalid optimized relationship cover size "+id);
  assert.equal(bytes.subarray(0,4).toString("ascii"),"RIFF");
  assert.equal(bytes.subarray(8,12).toString("ascii"),"WEBP");
  assert.equal(createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex"),expectedHash,id);
  assert.equal(getEditorialProductCover(id)?.category,"relationship");
  assert(editorialComponent.includes(JSON.stringify(id)));
}
assert(editorialComponent.includes('|| RELATIONSHIP_GENERATED_COVER_IDS.has(productId)'));
assert(editorialComponent.includes('"relationship-intimacy"'));
assert.equal(getEditorialProductCover("relationship-intimacy")?.title,"마음을 여는 속도");
assert.equal(getEditorialProductCover("relationship-intimacy")?.hook,"가까워지는 나만의 방식");

// Period: seven launched ordinary period products, excluding the separate seasonal new-year product.
const periodCoverBlobs = [["monthly-current","d825309044a5279852deb6dc5dd063a616214cd8"],["monthly-next","3bffd32a27050ac945934c8805764a37cc678b70"],["yearly-current","bae28bcb1b91b6b8057e2428b218487aadea1703"],["annual-next","c53f2dd9844877e23cdcdc950e2fca95ba667119"],["annual-3years","c7ee359fbd3227660b187980ad551f4fb343f789"],["daeun-current","3d25843e184495ed95ba7e02a7cf1ab5dbc552b5"],["lifetime-overview","1ea8fe94ea984db72b8011bc9c9b7d24acaccb95"]] as const;
assert.deepEqual(periodCoverBlobs.map(([id])=>id).sort(),periodProducts.filter(p=>p.id!=="new-year-fortune").map(p=>p.id).sort());
for (const [id, expectedHash] of periodCoverBlobs) {
  const bytes=readFileSync(`public/images/generated-covers/${id}.webp`);
  assert(bytes.length>50000 && bytes.length<200000, "invalid optimized period cover size "+id);
  assert.equal(bytes.subarray(0,4).toString("ascii"),"RIFF");
  assert.equal(bytes.subarray(8,12).toString("ascii"),"WEBP");
  assert.equal(createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex"),expectedHash,id);
  assert.equal(getEditorialProductCover(id)?.category,"period");
  assert(editorialComponent.includes(JSON.stringify(id)));
}
assert(editorialComponent.includes('|| PERIOD_GENERATED_COVER_IDS.has(productId)'));
assert(!editorialComponent.includes('"new-year-fortune"'));

// Compatibility: seven actual paid products, excluding the family navigation group.
const compatibilityCoverBlobs = [["compatibility-romantic","a01f026883b1ab6e947c15dfd09bf47e6479ad7f"],["compatibility-workplace","1a4242fdadb9e9bce10033804f2ee198efa549ad"],["compatibility-friend","15494ca1fc5f6a389db26569b0ea9a0952926279"],["compatibility-business","5e4f6dd9598e5c51428bd3094972107fb71df6c8"],["compatibility-family-parent-child","310bc04cab029ddd5bd01ac3ca7693202f008c26"],["compatibility-family-siblings","7469b3a7478ccf0bcb2c74f7e7f0b12489362a4e"],["compatibility-family-other","7dea679f52b9104c6ec13aa41b149d5859185844"]] as const;
assert.equal(new Set(compatibilityCoverBlobs.map(([id])=>id)).size,7);
assert.equal(new Set(compatibilityCoverBlobs.map(([,hash])=>hash)).size,7);
for (const [id, expectedHash] of compatibilityCoverBlobs) {
  const bytes=readFileSync(`public/images/generated-covers/${id}.webp`);
  assert(bytes.length>50000 && bytes.length<200000, "invalid optimized compatibility cover size "+id);
  assert.equal(bytes.subarray(0,4).toString("ascii"),"RIFF");
  assert.equal(bytes.subarray(8,12).toString("ascii"),"WEBP");
  assert.equal(createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex"),expectedHash,id);
  assert.equal(getEditorialProductCover(id)?.category,"compatibility");
  assert(editorialComponent.includes(JSON.stringify(id)));
}
assert(editorialComponent.includes('|| COMPATIBILITY_GENERATED_COVER_IDS.has(productId)'));
// Family entry cover is navigation artwork, not an eighth paid product.
assert(editorialComponent.includes('"compatibility-family"'));
const familyEntryCover = readFileSync("public/images/generated-covers/compatibility-family.webp");
assert(familyEntryCover.length>50000 && familyEntryCover.length<200000);
assert.equal(familyEntryCover.subarray(0,4).toString("ascii"),"RIFF");
assert.equal(familyEntryCover.subarray(8,12).toString("ascii"),"WEBP");
assert.equal(createHash("sha1").update("blob "+familyEntryCover.length+"\0").update(familyEntryCover).digest("hex"),"b41c11b4510632231e0d90fb1c1b90f4bbea4f98");
assert.equal(getEditorialProductCover("compatibility-family")?.title,"가족 궁합");
assert.equal(getEditorialProductCover("compatibility-family")?.hook,"가족의 마음을 알아보는 시간");
assert(!compatibilityCoverBlobs.some(([id])=>String(id)==="compatibility-family"));
const compatibilityListing = readFileSync("app/special-analysis/compatibility/page.tsx","utf8");
assert(compatibilityListing.includes("<EditorialProductCover productId={coverId}") && compatibilityListing.includes('product.photoId==="relationship-family-role" ? "family"'));
for(const name of ["CompatibilityDetailHero","CompatibilityReportValuePreview","FamilyCompatibilityAnalysisClient"]) assert(readFileSync(`app/components/${name}.tsx`,"utf8").includes("<EditorialProductCover"));

// The public topic list must actually render the original compact cards, not just retain a fallback.
const topicListSource=storefront.split(") : !isPeriod && currentGroup ? (")[1]?.split(") : separateCatalog && isPeriod ? (")[0]??"";
assert(topicListSource.includes("grid gap-3 sm:grid-cols-2") && topicListSource.includes("grid-cols-[minmax(0,42%)_minmax(0,1fr)]") && topicListSource.includes("sm:grid-cols-[minmax(0,44%)_minmax(0,1fr)]") && !topicListSource.includes("ConversionPilotCatalog"), "public topic list must render original horizontal cards");
assert.equal((topicListSource.match(/href=\{separateCatalog\?publicDetailHref\(product\.id\):undefined\}/g)||[]).length,3,"each topic card variant must preserve the canonical public detail route");

// Active v2 image-only rollout: every topic and compatibility card must resolve
// to its own approved, immutable WebP; the seven ordinary period products are included.
const approvedV2Hashes: Readonly<Record<string, string>> = {
  "annual-3years": "d06b3a14ed2473878f4dd90f1133755cf531708e5dc4e47d10e5202c865d224f",
  "annual-next": "3a2f53f69226ab293bdb9b30627bbe685f706ac932173774d1e62d82b1cafe78",
  "daeun-current": "85542039ec09c91dd79b8be9ffec698a193a0b9aca855a3a410e362070c46601",
  "lifetime-overview": "9ae946539d3f9def0189c6ff5b85d64272ff0bbeea8aa7078430216cbecbb0fe",
  "monthly-current": "7f06dce4ac764e3664727b29caf8bf45de3f6197ebf884de85f6ac6869052dd4",
  "monthly-next": "8a139908ab0f0211399a68272768c2ddc009f015e252202544d8bda0db70150f",
  "yearly-current": "f408dbe557d749b48e01b4b49176cea89ef96cd4a9d2c1a3a38f0eddea6149de",
  "business-startup-readiness": "1144f69b7ad455cdcc085148047121c4316b00d1bb77b42ce5a30c4b9f48a194",
  "business-expansion-control": "b403fc821524096e8ffeacf2c0d977c7025731f5379b03f96a296f14afb8319d",
  "business-client-relationship": "cda954c8a2e2d5b8b1117a1384d7a04b5464101ca6e754ae19f3e53cdb369464",
  "business-team-management": "1728896ea6557ca560e2ce0f4bb0affa9ef854b1cd4f8965b1a816cd14055295",
  "study-learning-strategy": "0900f3be3807bf6802d3a6e24e57facae12d05e87acdbdf4d08ae1d1bc2f7b4d",
  "study-exam-preparation": "a1d0773406ad4fa526aee20bd734cde16012c76c29708ce60aeea9edf354a061",
  "study-focus-routine": "917a900dc3d2952c051d3a3325dabb41e1de29d3b7177ed711dff13975a81995",
  "study-credential-decision": "7be4b57ac6e9f17eee3255271c11ac1d888d11c32ec8f1116e413bb9b9fb3d3b",
  "health-energy-recovery": "8cdfbf09cd68a676598f472ce92fdf5428a017af80cb9b9fb5e784ab0eb4c964",
  "health-sleep-rhythm": "18749ec695144cf5c2dd9271aa56441409340aa6f93aad61881e0fabf8dec26a",
  "health-stress-regulation": "cc2f3bb2217d0001dfb78b28e98dcd6a0b172ef7870c67f0cb05f8c49274590e",
  "health-burnout-risk": "a2ea6d866ce9508b7739122338111cdba1c0ce36f923dde4f6a5773fc6f4bbbe",
  "health-habit-continuity": "e02ce4c689bc63df99be9a610a01b7ae8c0f8c07f79650fe5037144b34ab756e",
  "health-body-signal-review": "10a136aee6acf740f43d4acb55891e73e1ebda8c24e1dcf7fdf57f32f12cb020",
  "relationship-friendship": "45ac02f6847b82357c673e6b5c5233ff47796c9206e152593f4731ace8966abd",
  "relationship-family-role": "77c03e54eff69b48714995512bd75d7fc487fc01599c53b4fa3f1d406566140e",
  "social-helper": "86013177d3c13ee7cf0e89c436fcc1e57de70ef7bb2cd7762d4cad5321f78c73",
  "social-conflict": "817f3beaf689637516cce6f5aa620371387edec989c972c6a2ce2e7300a49c28",
  "social-network-expansion": "95f46e3fe1d495a6b5d486f678a7e15404d090c7c348f251984ccd9e02b7df15",
  "career": "2e94d38e7f0b865d17ae91de1170825be9733f04b42b46855d133fd667d21435",
  "career-job-change": "84bafc0f2e38759e05e5952b270685f817d875fd378ea2851856ff51c6d53013",
  "career-job-fit": "b773975e42d7e1b188b27ef03514a3283d592a839c5352ddbcf04c0df65ae6cc",
  "career-specialization": "8835f3fa680aa91c8fa3e56a5f22855b4329e78111dd317621b0e0d8e9249bad",
  "career-promotion-readiness": "bd99eb96f5f934ab0f530f9b2db6d513baa59ed7eef911455d8ab4ee0b4f2f60",
  "career-workplace-adaptation": "0ae812885e059b6982ba7b751467854b07eb4eae715fd7e207a3688b9c0cc77c",
  "career-leadership-readiness": "c65d93f92d1498de5d88fa85a626e4549c806700370f1eb2e078a6adbd4d00c8",
  "career-freelance-transition": "88baf31d7170b3fdc10c739effe49c55484231483fbb5e69e2538d13779ecc1f",
  "career-workload-recovery": "14049d4066713c092926423073a7e5cbfe1b9cf4e91a1fee77b0526779a7ec4a",
  "career-workplace-relationships": "a53a18be702fc366abc6d7ddb4b5fe395a0b2a050da3f524c4af03270cd0b215",
  "relationship": "fcb38862a736f62910520fdb68be0cfa503bc7bc3844148ca5d457d030864a3a",
  "relationship-long-distance": "76389d674dd64c8090e8d3cc9189b0ce584cd4ec65453393d3fc9e7c276a2092",
  "relationship-unrequited": "ea789d258a16ce4f5479b3c5c3f24330a20fa19b15b0e6d2b6157d05cf23e2a2",
  "relationship-current": "52e247f84111a98a84deb63c6093917c45ee04c8a8a9ea710fe16a84f17c0e04",
  "relationship-new-connection": "06862e2ebcdce834beef7792a8952e77225cce8caf164ba4aa9a863ca410ea63",
  "relationship-marriage": "1e8f0af34329776ddccc6de208d8ee818e43b4543a0facd227fabcfe71fc8b99",
  "relationship-partner-pattern": "eee9bf33dce9b6b3fe7ec5544908959fbbf827c9b1e3041b9b3b00453476e59b",
  "relationship-conflict": "4c6ef68a2b38e799810d32a63a114b28ff718819a0919f33b357b2f7aad39595",
  "relationship-boundary": "6c22b531f4f98430e67456168d764df01878b91c923676498b8fff99b770a999",
  "relationship-reunion": "5b80db8883ce70c7a5bcfd96fb6051d412e15b26cbf2ec5b0161f9718d19d92f",
  "relationship-intimacy": "fa0d68f2fa3e40425413ceb101a0cb8be3a8e13f6ed97aa388bda793d14ff491",
  "wealth": "499afbe8e1a35917f15d8e0e3e6dad5bb0011d5a2564a5cff951c5b41dccb8ef",
  "money-wealth-accumulation": "354e46d8eb5b2000d450107d4a622c28912b6d9d502220bc6d6cf8a518d78efa",
  "money-leak-risk": "222904a678099b6a7e2365b57c260467ae36d5e842399e4b23546e6279187ca7",
  "money-saving-discipline": "2ede6f5e339cdcc3223f7abce248b62c110fe5ae3bc6fb2981d8fb14fff6206d",
  "money-income-stability": "07a39c603be131c7d0e15c6594be51455f5a36bba65c6ad46038cc217e37cf42",
  "money-debt-repayment": "972f9b5cf31cb1a36308ceb5eb7809ff008ecd90a1a55be178de651ce0fa1abe",
  "money-emergency-buffer": "69d792c20c1e8f5ec241b6c3b9e7d075303b6cebf267279596776cc7a98641f6",
  "money-shared-finance": "d0fd78387dff5ea91781d8533638d607ba47a8c600674692e0fd6cfaee306340",
  "money-contract-commitment": "fbe3c4394fc533294941c77402a7c7217cc96ff60fbdbf977f87d10d424a1209",
  "money-spending-decision": "4e49f1b411bf0c10defc3d82df630e1f9d286490eda4d73e57b4d802152c4f0b",
  "compatibility-romantic": "5d277bb27f753edb31ff9cc5b5cf10276844948556418176ad12f38f2e908199",
  "compatibility-workplace": "5fefd75e73834c1b33f4ff6ffd4f3b2365921d570faa42933d6bf9f603c46ed8",
  "compatibility-friend": "0ee396b47fbbf06785332553e094fcfe8c0bc20683df6ce32ec908a037089729",
  "compatibility-business": "835dba4f4f397fc2c8cbd7a704eb0135d590a119ef4e13d96364768b7ff4304b",
  "compatibility-family-parent-child": "1594165cd054988d92303948caa247932037db9bb3bec1cdad770e0b5684e1f2",
  "compatibility-family-siblings": "c696fa45391807a1cf84c46cd71a304081763fb904869b9dc128878803c01377",
  "compatibility-family-other": "323adfe72a2b88fdb42bfef300f2c497d9db62885666f459e4ec5a56a3c08f0d",
  "compatibility-family": "1f52903dc79df6acf70162dbfe6600a8ff81e892be32eb4020f3d4de79721ea0",
};
const expectedV2Ids = [...topicGroups.flatMap(group=>group.products.map(product=>product.id)), ...compatibilityCoverBlobs.map(([id])=>id), ...periodCoverBlobs.map(([id])=>id), "compatibility-family"];
assert.deepEqual(Object.keys(approvedV2Hashes).sort(), expectedV2Ids.sort());
assert.equal(new Set(Object.values(approvedV2Hashes)).size, 65);
for (const [id, hash] of Object.entries(approvedV2Hashes)) {
  const path = id === "relationship-current" ? "/images/generated-covers/approved-v2/relationship-current-v3.webp" : `/images/generated-covers/approved-v2/${id}.webp`;
  assert.equal(getPublicProductPreview(id)?.url, path, id + " active preview mapping");
  const bytes = readFileSync("public" + path);
  assert.equal(bytes.subarray(0,4).toString("ascii"), "RIFF");
  assert.equal(bytes.subarray(8,12).toString("ascii"), "WEBP");
  assert.equal(createHash("sha256").update(bytes).digest("hex"), hash, id + " approved image bytes");
}
for (const period of periodCoverBlobs) assert.equal(getPublicProductPreview(period[0])?.url, `/images/generated-covers/approved-v2/${period[0]}.webp`);
