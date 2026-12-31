import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getPremiumProduct } from "../app/lib/premiumProductRegistry";
import { getProductPricing } from "../app/lib/productPricing";
import { COMPATIBILITY_ROMANTIC_PRODUCT } from "../app/lib/specialAnalysisProducts";
import { HOME_SALE_CATEGORY_LINKS } from "../app/components/HomeMarketplaceContent";
import { getWealthStorefrontCopy } from "../app/lib/wealthStorefrontCopy";
import { getEditorialProductCover } from "../app/lib/editorialProductCover";
import { groupTopicCatalogProductsByCategory, listPeriodCatalogProducts, resolvePremiumCatalogEntry } from "../app/lib/premiumCatalog";

const page = readFileSync("app/page.tsx","utf8");
const home = readFileSync("app/components/HomeExperience.tsx","utf8");
const market = readFileSync("app/components/HomeMarketplaceContent.tsx","utf8");
const renderedHome = home.slice(home.indexOf("function HomeShell("), home.indexOf("function NewHome("));
assert(renderedHome.length > 200 && renderedHome.includes("<HomeMarketplaceContent copy={copy}"), "white storefront must be the actual rendered homepage");
assert(renderedHome.includes("bg-white") && !renderedHome.includes("<FlowVisual/>")
  && !renderedHome.includes("<QuickRoutes") && !renderedHome.includes("<HomeJourney/>")
  && !renderedHome.includes("home-premium-orbit.svg"), "no old orb, four wide service cards or dark hero on PC or mobile");
assert(home.includes('import HomeMarketplaceContent from "./HomeMarketplaceContent"'), "new storefront imported");
assert(renderedHome.includes("<Header state={state}/>") && renderedHome.includes("<PwaInstallGuide/>") && renderedHome.includes("<Footer/>"),
  "preserve magazine/weather/account/AI header, PWA controls and statutory footer");
assert(home.includes('href="/blog"') && home.includes("매거진"), "magazine must remain in top navigation");
assert(home.includes("<HomeWeatherLine />") && home.includes("<Link href={aiHref}") && home.includes("<Link href={accountHref}"), "preserve weather, AI and account");

for (const required of [
 "getCurrentUser","listUserProfiles","getActiveProfile","listUserFreeAnalysisResults",
 "resolveProfileFreeAnalysisStatus","createEvaluationContext","listUserPaidAnalysisSummaries","createAdminClient"
]) assert(page.includes(required), "keep profile-scoped server auth/customer-stage logic: "+required);
for (const state of ['kind: "guest"','kind: "no_profiles"','kind: "needs_profile_selection"',
 'kind: "analysis_ready"','kind: "analysis_in_progress"','kind: "analysis_stale"','kind: "analysis_complete"'])
 assert(page.includes(state),"member/guest result state missing: "+state);
for (const stage of ["free_only","paid_preparing","paid_failed","paid_ready","consulting_active"])
 assert(page.includes('"'+stage+'"'),"paid customer stage missing: "+stage);
for (const x of ['primaryHref: "/guest-saju"','primaryHref: "/saju"',
 'primaryHref: "/ai-consulting"','primaryHref: "/purchased-analyses"'])
 assert(page.includes(x),"state-aware destination missing: "+x);
assert(page.includes('.eq("role", "assistant")'), "consulting-active must verify persisted messages");
for (const field of ["{copy.eyebrow}","{copy.title}","{copy.description}","{copy.primary}","{copy.secondary}",
 "href={copy.primaryHref}","href={copy.secondaryHref}"])
 assert(market.includes(field),"original login-dependent label/link changed: "+field);
assert(renderedHome.includes("profileLabel={returning?.profileLabel}") && renderedHome.includes("statusLabel={statusLabel}"),
 "profile and analysis in-progress/stale badge preserved");
assert(market.includes('mt-3 break-keep text-[13px] leading-[1.8]') && !market.includes('line-clamp-3 text-xs leading-[1.65]'),
 "free-analysis description must wrap at Korean word boundaries without clipping at three lines");
assert(market.includes('relative hidden h-24 w-24') && market.includes('sm:grid sm:h-28'),
 "decorative calendar must not squeeze free-analysis copy on narrow mobile screens");
const readableFreeCopy = "무료로 내 사주를 먼저 확인해 보세요. 더 궁금한 내용은 심층 분석에서 살펴보고, 구매한 리포트를 바탕으로 AI 상담도 이어갈 수 있어요.";
assert.equal(page.split(readableFreeCopy).length - 1,2,
 "both guest and logged-in analysis-ready free-analysis states use the same readable copy");
assert(page.includes('primaryHref: "/guest-saju"') && page.includes('primaryHref: "/saju"')
 && page.includes('secondaryHref: "/auth/login?returnTo=/"'),
 "responsive text improvements must not change guest, logged-in or existing-user routing");

const expected = [
 ["학업성장운","/deep-analysis?mode=topic&category=growth"],
 ["재물운","/deep-analysis?mode=topic&category=money"],
 ["사업운","/deep-analysis?mode=topic&category=business"],
 ["건강운","/deep-analysis?mode=topic&category=health"],
 ["직업운","/deep-analysis?mode=topic&category=career"],
 ["대인관계운","/deep-analysis?mode=topic&category=social"],
 ["연애운","/deep-analysis?mode=topic&category=relationship"],
 ["올해 운","/deep-analysis?mode=period&productId=yearly-current"],
 ["다음달 운","/deep-analysis?mode=period&productId=monthly-next"],
 ["두 사람 궁합","/special-analysis/compatibility"],
 ["신년운세","/paid-analysis/new-year-fortune"],
] as const;
assert.equal(HOME_SALE_CATEGORY_LINKS.length,11,"ten existing entries and one seasonal product preview");
assert.deepEqual(HOME_SALE_CATEGORY_LINKS.map(({label,href})=>[label,href]),
 expected.map(([label,href])=>[label,href]),"every category links to its real existing catalog or seasonal detail");
assert.equal(HOME_SALE_CATEGORY_LINKS[10].icon,"🎇","seasonal entry uses a distinct firework icon next to compatibility");
assert(!HOME_SALE_CATEGORY_LINKS.some(x=>(new Set<string>(["무료 분석","무료분석","심층분석"])).has(x.label)),
 "free hero and generic deep-analysis must not be paid topic grid cards");
assert(market.includes("grid-cols-4") && market.includes("max-w-[35rem] lg:max-w-[40rem]"), "centered mobile-first four-column storefront, slightly wider PC content for readability");
assert(market.includes("min-h-[94px]") && market.includes("text-[28px]"), "enlarge paid category icon cards and their labels");
assert(market.includes("sm:w-[116px]") && market.includes("sm:text-[15px]"), "enlarge featured photos and question-first typography");
assert(market.includes("getPremiumProduct(productId)") && market.includes("getProductPricing(productId)")
 && market.includes('<ProductPrice price={pricing}')
 && market.includes("price={COMPATIBILITY_ROMANTIC_PRODUCT}"), "prices must come from real checkout registries");
assert(!market.includes("PREMIUM_PRODUCT_PHOTOS") && !market.includes("object-cover"),
 "home featured cards must not render legacy or cropped product photos");
assert(market.includes('getWealthStorefrontCopy(productId)') && market.includes('src={wealthCover.coverSrc}')
 && market.includes('<EditorialProductCover productId={productId}/>'),
 "home reuses the wealth catalog cover and common editorial cover");
assert(market.includes('<FeaturedProductCover productId={productId}/>') && market.includes('<FeaturedProductCover productId="compatibility-romantic"/>'),
 "home topic, period and compatibility cards use the approved product IDs");
assert(market.includes('aspect-[4/3]') && market.includes('object-contain object-center'),"home shows the full approved image without cropping");
assert.equal(getWealthStorefrontCopy("money-shared-finance")?.coverSrc,"/images/generated-covers/approved-v2/money-shared-finance.webp");
for (const id of ["study-learning-strategy","yearly-current","compatibility-romantic"]) assert(getEditorialProductCover(id),"home approved cover missing "+id);
const sharedCover = readFileSync("app/components/EditorialProductCover.tsx","utf8");
assert(sharedCover.includes('/images/generated-covers/approved-v2/${productId}.webp') && sharedCover.includes('unoptimized={directApprovedCover}'),"home study image must inherit the approved direct path fix");
for (const path of ["public/images/generated-covers/approved-v2/study-learning-strategy.webp","public/images/generated-covers/approved-v2/money-shared-finance.webp","public/images/generated-covers/approved-v2/yearly-current.webp","public/images/generated-covers/approved-v2/compatibility-romantic.webp"]) {
 assert(readFileSync(path).length>50000,"home approved image file missing or empty: "+path);
}
for (const id of ["study-learning-strategy","money-shared-finance","yearly-current"]) {
 assert(getPremiumProduct(id),"featured premium product exists: "+id);
 assert(getProductPricing(id).amount>0,"featured product actually purchasable: "+id);
 assert(market.includes('"'+id+'"'),"featured product missing "+id);
}
assert(COMPATIBILITY_ROMANTIC_PRODUCT.amount===12_900 && COMPATIBILITY_ROMANTIC_PRODUCT.previousAmount===19_900,"romantic compatibility price matches existing purchase contract");
assert(market.includes('"/deep-analysis?mode=topic&category=" + encodeURIComponent(product.category) + "&productId=" + encodeURIComponent(product.id)'),
  "featured topic links must carry their actual category, not silently use money fallback");
assert(market.includes('getReadablePaidQuestion(productId, product.description)'),
  "featured listing must lead with the customer's real question instead of specialized product name");
const launchTopicGroups = groupTopicCatalogProductsByCategory();
const launchPeriodProducts = listPeriodCatalogProducts();
assert.equal(resolvePremiumCatalogEntry("topic",undefined,"study-learning-strategy").category,"growth",
  "previous bug: study strategy opened 재물운 because missing category defaulted to money");
assert.equal(resolvePremiumCatalogEntry("topic",undefined,"study-learning-strategy").productId,"study-learning-strategy",
  "study strategy must open directly on the correct product detail");
assert.equal(resolvePremiumCatalogEntry("topic","money","study-learning-strategy").category,"growth",
  "explicit stale category must not override the product's canonical launch category");
for (const group of launchTopicGroups) for (const product of group.products) {
 const selection = resolvePremiumCatalogEntry("topic",undefined,product.id);
 assert.equal(selection.category,group.category,"all launched deep links must resolve their canonical category: "+product.id);
 assert.equal(selection.productId,product.id,"all launched deep links must select their product: "+product.id);
}
for (const product of launchPeriodProducts) {
 const selection = resolvePremiumCatalogEntry("period",undefined,product.id);
 assert.equal(selection.category,null,"period detail must not select a topic category");
 assert.equal(selection.productId,product.id,"period detail must select requested product: "+product.id);
}
assert.equal(resolvePremiumCatalogEntry("topic","health","no-such-launch-product").productId,null,
  "invalid or non-launch product IDs cannot deep link to a made-up product");
assert.equal(resolvePremiumCatalogEntry("topic","health","no-such-launch-product").category,"health",
  "invalid product ID still keeps explicitly selected valid category");
assert(market.includes('COMPATIBILITY_ROMANTIC_PRODUCT.title'),"compatibility category and product remain unchanged");
assert(!/★\s*4\.9|이용자\s*[\d,]+\+|50%\s*할인|정가/.test(market),
 "no fabricated popularity, discounts or ratings copied from design artwork");
for (const forbidden of ["requestPayment(","grantEntitlement(","createAdminClient(","generatePaidReport("])
 assert(!market.includes(forbidden),"presentation must never change commercial permissions: "+forbidden);
assert(!home.includes("운보다 · 참고용 명리 분석 서비스") && home.includes("support@unboda.kr")
 && home.includes("사업자등록번호 201-28-96364"),"business legal identity and footer preserved");

const footerMarkup = home.slice(home.indexOf("function Footer()"),home.indexOf("function StarField()"));
assert(footerMarkup.includes('bg-[#f8f5fc]') && footerMarkup.includes('border-[#e7def2]')
 && footerMarkup.includes("w-full"), "PC/mobile footer must have full-width lavender-gray background and soft border");
assert(renderedHome.includes("</div>\n    <Footer/>\n  </main>"),
  "legal/footer band must render outside narrow content column, truly full width on desktop");
for (const requiredLegalPath of ['href="/terms"','href="/privacy"','href="/refund"']) {
 assert(footerMarkup.includes(requiredLegalPath), "footer must preserve legal/support destination "+requiredLegalPath);
}
assert(footerMarkup.includes("support@unboda.kr")&&footerMarkup.includes("070-4792-8900"),"retain customer support contact details");
assert(readFileSync("app/components/AppShell.tsx","utf8").includes('href: "/support"'),"customer support remains reachable through the app shell");
const studyPricing = getProductPricing("study-learning-strategy");
assert(studyPricing.amount===6900 && studyPricing.previousAmount===9900 && studyPricing.discountPercent===30,"comparison uses verified prior catalogue price");
assert(!market.includes("50%") && !market.includes("19,800원") && !market.includes("할인가"),"no hard-coded or invented comparisons in storefront");

console.log("Home mobile-first white topic storefront, canonical prices and login stages: PASS");
