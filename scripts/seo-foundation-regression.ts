import {getStoreCards} from "../app/lib/customerEntry/storeHome";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { FEATURED_SEARCH_PRODUCTS, getPublicProductPreview } from "../app/lib/publicProductPreview";
import { buildPublicMetadata } from "../app/lib/seo";
import robots from "../app/robots";
import sitemap from "../app/sitemap";
import { getLaunchProductIds } from "../app/lib/paidAnalysisTopicConfig";
import { groupTopicCatalogProductsByCategory, listPeriodCatalogProducts } from "../app/lib/premiumCatalog";
import { getPremiumProduct } from "../app/lib/premiumProductRegistry";
import { getPremiumProductDisplayTitle } from "../app/lib/premiumPresentation";
import { SITE_ORIGIN } from "../app/lib/seo";
import { buildBreadcrumbStructuredData, buildPublicProductListStructuredData, getSiteStructuredData, serializeStructuredData } from "../app/lib/structuredData";
import { COMPATIBILITY_GUIDE_SLUGS, getCompatibilityPublicGuidePath } from "../app/lib/compatibilityPublicGuides";
import { buildPublicTopicCatalogStructuredData } from "../app/lib/publicTopicCatalogStructuredData";
import { getWealthStorefrontCopy } from "../app/lib/wealthStorefrontCopy";
import { getEditorialProductCover } from "../app/lib/editorialProductCover";

const entries = sitemap();
const urls = new Set(entries.map((entry) => entry.url));
const launchIds = getLaunchProductIds();

assert.equal(launchIds.length, 58, "SEO sitemap must track all 57 launch paid-analysis products");
assert.equal(new Set(launchIds).size, 58, "launch product IDs must stay unique");

const productTitles = launchIds.map((productId) => {
  const product = getPremiumProduct(productId);
  assert(product, `missing premium product: ${productId}`);
  return getPremiumProductDisplayTitle(product.id, product.title);
});
assert.equal(new Set(productTitles).size, 58, "all 58 paid-product SEO titles must stay unique");

for (const productId of launchIds) {
  assert(
    urls.has(`${SITE_ORIGIN}/paid-analysis/${productId}`),
    `sitemap missing paid product: ${productId}`,
  );
}

for (const path of [
  "/",
  "/guest-saju",
  "/deep-analysis",
  "/special-analysis/compatibility",
  "/reviews",
  "/trust",
  "/privacy",
  "/instagram-data-deletion",
  "/terms",
  "/refund",
]) {
  assert(urls.has(`${SITE_ORIGIN}${path}`), `sitemap missing public route: ${path}`);
}
assert(!urls.has(`${SITE_ORIGIN}/special-analysis`), "redirect-only legacy hub must not be submitted for indexing");

for (const forbidden of [
  "/admin",
  "/auth",
  "/account",
  "/mypage",
  "/interests",
  "/purchased-analyses",
  "/ai-consulting",
  "/checkout",
  "/result",
  "/report",
  "/support",
]) {
  assert(
    !entries.some((entry) => new URL(entry.url).pathname.startsWith(forbidden)),
    `private/personalized route leaked into sitemap: ${forbidden}`,
  );
}

const robotsConfig = robots();
const rules = Array.isArray(robotsConfig.rules) ? robotsConfig.rules : [robotsConfig.rules];
assert(
  rules.some((rule) => rule.userAgent === "*" && rule.allow === "/"),
  "robots must allow public crawling",
);
assert(
  rules.some((rule) => Array.isArray(rule.disallow) && rule.disallow.includes("/admin") && rule.disallow.includes("/api")),
  "robots must exclude admin and API roots from crawling",
);
assert.equal(robotsConfig.sitemap, `${SITE_ORIGIN}/sitemap.xml`, "robots must advertise the canonical sitemap");
assert(!("host" in robotsConfig), "robots should avoid nonstandard Host directives");

const layout = readFileSync("app/layout.tsx", "utf8");
assert(layout.includes("metadataBase: SITE_URL"), "root metadata must set metadataBase");
assert(layout.includes('template: `%s | ${SITE_NAME}`'), "root metadata must keep the title template");
assert(layout.includes('images: ["/opengraph-image"]'), "root metadata must expose the OG image");
assert(!layout.includes("robots: {\n    index: true"), "root metadata must not force index on private descendants");
assert(layout.includes('"naver-site-verification": "9156c4832376625dfc22da771745d88f2612dfbe"'),
  "Naver Search Advisor ownership tag must remain in root HTML head");
assert(layout.includes("verification: {") && layout.includes("other: {"),
  "Naver ownership token must be provided through Next.js metadata, not rendered in the page body");
assert(readFileSync("public/google4255487660cdf7be.html", "utf8").includes("google-site-verification:"),
  "Existing Google Search Console ownership verification must remain in place");

const productPage = readFileSync("app/paid-analysis/[productId]/page.tsx", "utf8");
assert(productPage.includes("export async function generateMetadata"), "57 paid products need dynamic metadata");
assert(productPage.includes("getPremiumProductDisplayTitle"), "product metadata must use customer-facing titles");
assert(productPage.includes('description: `\${displayTitle}: \${product.description}`'), "product descriptions must stay distinct and topic-specific");
assert(productPage.includes('path: `/paid-analysis/${product.id}`'), "product canonical must drop profile/query variants");

const nextConfig = readFileSync("next.config.ts", "utf8");
for (const privateRoute of [
  '"/admin/:path*"',
  '"/auth/:path*"',
  '"/account/:path*"',
  '"/mypage/:path*"',
  '"/interests/:path*"',
  '"/purchased-analyses/:path*"',
  '"/ai-consulting/:path*"',
  '"/checkout/:path*"',
  '"/paid-analysis/:productId/report"',
]) {
  assert(nextConfig.includes(privateRoute), `noindex header missing private route: ${privateRoute}`);
}
assert(
  nextConfig.includes('{ key: "X-Robots-Tag", value: "noindex, nofollow" }'),
  "private routes must send X-Robots-Tag noindex",
);

for (const path of [
  "app/page.tsx",
  "app/deep-analysis/page.tsx",
  "app/special-analysis/page.tsx",
  "app/special-analysis/compatibility/page.tsx",
  "app/reviews/page.tsx",
  "app/trust/page.tsx",
]) {
  const source = readFileSync(path, "utf8");
  assert(source.includes("buildPublicMetadata"), `public metadata missing: ${path}`);
}

for (const [route, path] of [
  ["/special-analysis/compatibility/romantic", "app/special-analysis/compatibility/romantic/page.tsx"],
  ["/special-analysis/compatibility/workplace", "app/special-analysis/compatibility/workplace/page.tsx"],
  ["/special-analysis/compatibility/friend", "app/special-analysis/compatibility/friend/page.tsx"],
  ["/special-analysis/compatibility/business", "app/special-analysis/compatibility/business/page.tsx"],
] as const) {
  assert(!urls.has(`${SITE_ORIGIN}${route}`), `auth-gated compatibility route leaked into sitemap: ${route}`);
  assert(nextConfig.includes(`"${route}"`), `auth-gated compatibility route needs X-Robots noindex: ${route}`);
  const source = readFileSync(path, "utf8");
  assert(source.includes("NOINDEX_METADATA"), `auth-gated compatibility page must emit noindex metadata: ${path}`);
  assert(!source.includes("buildPublicMetadata"), `auth-gated compatibility page must not emit public canonical metadata: ${path}`);
}

assert(
  readFileSync("app/guest-saju/layout.tsx", "utf8").includes("buildPublicMetadata"),
  "guest free-analysis page needs public metadata",
);
const ogImageSource = readFileSync("app/opengraph-image.tsx", "utf8");
assert(
  ogImageSource.includes("1200") && ogImageSource.includes("630"),
  "default Open Graph image must remain 1200x630",
);
assert(!ogImageSource.includes("zIndex:"), "Open Graph image must avoid unsupported ImageResponse z-index styling");

// Public trust and policy documents use the same standalone, crawler-readable
// legal page layout. The trust page must never inherit the paid-analysis sidebar.
const trustSource = readFileSync("app/trust/page.tsx", "utf8");
const legalPageSource = readFileSync("app/components/LegalDocumentPage.tsx", "utf8");
assert(trustSource.includes('import LegalDocumentPage from "@/app/components/LegalDocumentPage"'),
  "trust must reuse the same standalone layout as the terms page");
assert(trustSource.includes("<LegalDocumentPage") && trustSource.includes('title="운보다가 지키는 이용 원칙"'),
  "trust heading and independent legal page wrapper must remain intact");
assert(!trustSource.includes("AppShell"), "trust page must not render the analysis sidebar");
assert(trustSource.includes("{principles.map((item) => ("),
  "keep all original trust-principle copy through the shared document layout");
assert(trustSource.includes('href="/privacy"') && trustSource.includes('href="/terms"') &&
  trustSource.includes('href="/refund"') && trustSource.includes('href="/support"'),
  "trust policy links and customer support must remain accessible");
assert(legalPageSource.includes("<h1") && legalPageSource.includes('href="/"'),
  "shared document wrapper must provide a server-rendered H1 and home navigation");

const existingSeoPages = entries.filter((entry) => !new URL(entry.url).pathname.startsWith("/blog"));
const originalPhaseOneUrls = existingSeoPages.filter((entry) => !new URL(entry.url).pathname.startsWith("/special-analysis/compatibility/guide/"));
assert(!urls.has(`${SITE_ORIGIN}/new-year`) && urls.has(`${SITE_ORIGIN}/paid-analysis/new-year-fortune`), "only canonical seasonal detail may appear in sitemap");
assert.equal(originalPhaseOneUrls.length, 69, "58 paid products and 11 canonical public routes must remain intact, including Instagram deletion instructions");
for (const slug of COMPATIBILITY_GUIDE_SLUGS) {
  assert(urls.has(`${SITE_ORIGIN}${getCompatibilityPublicGuidePath(slug)}`), `public compatibility guide missing: ${slug}`);
}
assert.equal(existingSeoPages.length, 76, "58 paid products + 11 canonical public + 7 compatibility sitemap pages must remain intact");
 
// The public entry must provide crawlable product links without clicking client-only
// category buttons. Keep all 57 links scoped to the existing Launch registry.
const discoveryTopics = groupTopicCatalogProductsByCategory().flatMap((group) => group.products);
const discoveryPeriods = listPeriodCatalogProducts();
const discoveryIds = [...discoveryTopics, ...discoveryPeriods].map((product) => product.id);
assert.equal(discoveryTopics.length, 50, "public directory must use 50 Launch topic products");
assert.equal(discoveryPeriods.length, 8, "public directory must use 8 Launch period products");
assert.equal(discoveryIds.length, 58, "public product discovery links must contain exactly 58 products");
assert.equal(new Set(discoveryIds).size, 58, "public product discovery links must not repeat a product");
assert.deepEqual(new Set(discoveryIds), new Set(launchIds),
  "public product discovery directory and SEO sitemap must link to the same 58 products");
const directory = readFileSync("app/components/PaidProductDiscoveryLinks.tsx", "utf8");
assert(directory.includes("<details") && directory.includes("<summary"),
  "product directory should remain collapsible for customer experience");
assert(directory.includes('href={`/paid-analysis/${product.id}`}'),
  "all 58 public product links must use genuine crawlable Next Link hrefs");
assert(!directory.includes("profileId") && !directory.includes("getCurrentUser"),
  "public SEO directory must never access personal profiles or session data");
const deepPage = readFileSync("app/deep-analysis/page.tsx", "utf8");
assert(!deepPage.includes("PaidProductDiscoveryLinks"),
  "owner requested no duplicate text directory in the responsive deep-analysis hub");
assert(deepPage.includes("<PremiumCatalogSection"),"interactive catalog must remain accessible");
const market = readFileSync("app/components/PremiumCatalogMarketplace.tsx", "utf8");
assert(market.includes('<Link href={href} prefetch={false}') && market.includes('<button type="button" onClick={onSelect}'), "Public cards use crawlable canonical links; embedded selection stays interactive");
assert.equal(market.split("href={separateCatalog?publicDetailHref(product.id):undefined}").length-1,3,"All three topic-card variants link directly to canonical product detail");
assert(market.includes('<h1 className="mt-1 text-xl font-black text-[#2b1646]">어느 시기의 운이 궁금하세요?</h1>'), "Period list uses the existing visible H1 without adding another heading");
assert(market.includes('href={`/deep-analysis?category=${encodeURIComponent(group.category)}'), "Existing category controls are genuine links in the public catalog");
assert(!deepPage.includes("seoFallback="),
  "deep-analysis must not duplicate the H1 and public links through a streamed Suspense fallback");
assert(deepPage.includes("initialMode={initialMode}") && deepPage.includes("initialCategory={initialCategory}"),
  "original interactive discovery flow must remain intact");

const siteData = getSiteStructuredData();
const graph = siteData["@graph"] as Array<Record<string, unknown>>;
assert.deepEqual(graph.map((item) => item["@type"]), ["Organization", "WebSite"]);
assert(graph.every((item) => item.name === "운보다" && item.url === `${SITE_ORIGIN}/`));
assert(!/AggregateRating|Review|FAQPage|Article|SearchAction/.test(JSON.stringify(siteData)),
  "site identity must not invent reviews, articles, FAQ eligibility or a search feature");
for (const productId of launchIds) {
  const product = getPremiumProduct(productId)!;
  const crumbs = buildBreadcrumbStructuredData([
    { name: "홈", path: "/" },
    { name: "심층 분석", path: "/deep-analysis" },
    { name: getPremiumProductDisplayTitle(product.id, product.title), path: `/paid-analysis/${product.id}` },
  ]).itemListElement as Array<Record<string, unknown>>;
  assert.deepEqual(crumbs.map((item) => item.position), [1, 2, 3]);
  assert.equal(crumbs[2].item, `${SITE_ORIGIN}/paid-analysis/${productId}`);
  assert.equal(crumbs[2].name, getPremiumProductDisplayTitle(product.id, product.title));
}
for (const path of ["https://external.example/", "//external.example/", "/\\external.example/", "/paid-analysis/career?profileId=fixture", "/path#personal"]) {
  assert.throws(() => buildBreadcrumbStructuredData([{ name: "test", path }]));
}
const hostileLabel = { name: "</script><script>fixture</script>" };
const encoded = serializeStructuredData(hostileLabel);
assert(!encoded.includes("<"), "JSON-LD must not close the script element");
assert.deepEqual(JSON.parse(encoded), hostileLabel);
assert(readFileSync("app/layout.tsx", "utf8").includes("data={getSiteStructuredData()}"));
const homeFooter=readFileSync("app/components/HomeExperience.tsx","utf8").split("function Footer()")[1].split("function StarField()")[0];
for(const path of ["/blog","/support","/reviews","/trust"])assert(!homeFooter.includes(`href="${path}"`),"owner requested removal from home footer: "+path);
for(const path of ["/terms","/privacy","/refund"])assert(homeFooter.includes(`href="${path}"`),"preserve legal links");
assert(urls.has(SITE_ORIGIN+"/reviews")&&urls.has(SITE_ORIGIN+"/trust"),"public review and trust routes remain in sitemap");
// Preview deployments intentionally lack privileged DB credentials. The review page
// must stay renderable for public SEO markup tests without claiming to have queried
// actual customer reviews, while production must continue to require the real backend.
const reviewPageSource = readFileSync("app/reviews/page.tsx", "utf8");
assert(reviewPageSource.includes('process.env.VERCEL_ENV === "preview" && !process.env.SUPABASE_SERVICE_ROLE_KEY'),
  "only a preview missing its service key may show the explicit testing fixture");
assert(reviewPageSource.includes('previewReviewDataUnavailable ? [] : await getPublicVerifiedReviewFeed(40)'),
  "production and fully configured previews must still load the actual verified review feed");
assert(reviewPageSource.includes("운영 환경에서의 후기 조회 동작은 이 화면으로 검증할 수 없습니다."),
  "preview must not pretend the lack of customer data means there are no reviews");
console.log(`seo-foundation-regression: PASS (58 paid products, ${entries.length} sitemap URLs, site identity + safe breadcrumbs + preview review guard)`);

/* Public search preview contract: canonical discovery only, never private report routes. */
const featuredSource = readFileSync("app/components/PublicFeaturedSearchProducts.tsx","utf8");
assert(featuredSource.includes("href={product.path}") && featuredSource.includes("alt={product.image.alt}"));
assert(readFileSync("app/components/HomeExperience.tsx","utf8").includes('!storeHomeEnabled && state.kind === "guest" ? <PublicFeaturedSearchProducts /> : null'));
const storeSource=readFileSync("app/components/HomeStorefrontV2.tsx","utf8");
assert(storeSource.includes('ul id="featured-products"') && storeSource.includes("<li key={card.id}") && storeSource.includes("buildPublicProductListStructuredData") && storeSource.includes("path:card.canonicalPath"));
assert(featuredSource.includes('ul id="featured-products"') && featuredSource.includes("buildPublicProductListStructuredData"), "both mutually exclusive public home layouts must publish one visible product carousel");
type CarouselList = { "@type": string; "@id": string; numberOfItems: number; itemListElement: { "@type": string; position: number; item: { "@type": string; name: string; image: string; url: string } }[] };
for (const month of Array.from({length:12},(_,i)=>i+1)) {
  const publicCards=getStoreCards(undefined,`2027-${String(month).padStart(2,"0")}-16`);
  const list=buildPublicProductListStructuredData("지금 주목할 사주",publicCards.map(card=>({name:card.title,path:card.canonicalPath,imagePath:card.image.url}))) as CarouselList;
  assert.equal(list["@type"],"ItemList");
  assert.equal(list["@id"],SITE_ORIGIN+"/#featured-products");
  assert.equal(list.numberOfItems,8);
  assert.equal(list.itemListElement.length,8);
  assert.equal(new Set(list.itemListElement.map(entry=>entry.item.url)).size,8);
  assert.equal(new Set(list.itemListElement.map(entry=>entry.item.image)).size,8);
  list.itemListElement.forEach((entry,i)=>{
    const card=publicCards[i];
    assert.equal(entry["@type"],"ListItem");
    assert.equal(entry.position,i+1);
    assert.deepEqual(entry.item,{"@type":"Service",name:card.title,image:SITE_ORIGIN+card.image.url,url:SITE_ORIGIN+card.canonicalPath});
    assert(urls.has(entry.item.url) && existsSync("public"+card.image.url));
  });
}
assert.throws(()=>buildPublicProductListStructuredData("invalid",[{name:"x",path:"/mypage",imagePath:"/images/x.webp"}]));
assert.throws(()=>buildPublicProductListStructuredData("invalid",[{name:"x",path:"/paid-analysis/wealth?profileId=x",imagePath:"/images/x.webp"}]));
assert.throws(()=>buildPublicProductListStructuredData("invalid",[{name:"x",path:"/paid-analysis/wealth",imagePath:"//external.example/x.jpg"}]));
const seasonalPublicCards=Array.from({length:12},(_,i)=>getStoreCards(undefined,"2027-"+String(i+1).padStart(2,"0")+"-16")).flat();
for(const card of seasonalPublicCards)assert(urls.has(SITE_ORIGIN+card.canonicalPath),"seasonal card must retain a canonical sitemap URL: "+card.canonicalPath);

for (const item of FEATURED_SEARCH_PRODUCTS) {
  assert(seasonalPublicCards.some(card=>card.id===item.id && card.href===item.path), "seasonal storefront retains featured public links across the annual schedule: "+item.path);
  assert(urls.has(SITE_ORIGIN + item.path), "featured preview must be a canonical sitemap URL: " + item.path);
  const preview = getPublicProductPreview(item.id,2027);
  assert(preview && preview.alt && preview.url.startsWith("/images/"), "missing approved cover: " + item.id);
  assert(existsSync("public" + preview.url), "missing public asset: " + preview.url);
}
for (const id of launchIds) {
  const preview = getPublicProductPreview(id,2027);
  if (preview) {
    assert(preview.alt && existsSync("public" + preview.url), "missing preview asset: " + id);
    const meta = buildPublicMetadata({title:id,description:"fixture",path:"/paid-analysis/"+id,image:preview});
    assert.deepEqual(meta.openGraph?.images,[{url:preview.url,alt:preview.alt}]);
    assert.deepEqual(meta.alternates?.canonical,"/paid-analysis/"+id);
  }
}

/* Public topic catalog: one list for the displayed category, current artwork,
 * no personalized paths, no duplicate, private or incomplete product lists. */
const publicTopicGroups = groupTopicCatalogProductsByCategory();
assert.equal(publicTopicGroups.length,7);
const catalogListIds = new Set<string>();
for (const group of publicTopicGroups) {
  const data = buildPublicTopicCatalogStructuredData(group) as CarouselList | null;
  assert(data, "missing public topic carousel for "+group.category);
  assert.equal(data["@type"],"ItemList");
  assert.equal(data["@id"],SITE_ORIGIN+"/deep-analysis#catalog-products-"+group.category);
  assert(!catalogListIds.has(data["@id"]));
  catalogListIds.add(data["@id"]);
  assert.equal(data.numberOfItems,group.products.length);
  assert.equal(data.itemListElement.length,group.products.length);
  assert.equal(new Set(data.itemListElement.map(x=>x.item.image)).size,group.products.length);
  assert.equal(new Set(data.itemListElement.map(x=>x.item.url)).size,group.products.length);
  for (const [index,product] of group.products.entries()) {
    const entry: CarouselList["itemListElement"][number] = data.itemListElement[index];
    const name=getWealthStorefrontCopy(product.id)?.title ?? getEditorialProductCover(product.id)?.title;
    const image=getPublicProductPreview(product.id);
    assert(name && image && image.url.startsWith("/images/generated-covers/approved-v2/"));
    assert(existsSync("public"+image.url),"missing approved topic image: "+image.url);
    assert.deepEqual(entry,{"@type":"ListItem",position:index+1,item:{"@type":"Service",name,image:SITE_ORIGIN+image.url,url:SITE_ORIGIN+"/paid-analysis/"+product.id}});
    assert(urls.has(entry.item.url),"topic carousel detail must be a canonical sitemap URL");
  }
}
const moneyGroup = publicTopicGroups.find(g=>g.category==="money")!;
assert.equal(moneyGroup.products.length,10);
assert.equal(buildPublicTopicCatalogStructuredData({...moneyGroup,products:[]}),null);
assert.equal(buildPublicTopicCatalogStructuredData({...moneyGroup,products:[moneyGroup.products[0],moneyGroup.products[0]]}),null);
assert.equal(buildPublicTopicCatalogStructuredData({...moneyGroup,products:[{...moneyGroup.products[0],id:"not-a-launch-product"},moneyGroup.products[1]]}),null);
assert.equal((buildPublicTopicCatalogStructuredData(moneyGroup) as CarouselList).numberOfItems,10);
const catalogMarketplaceSource = readFileSync("app/components/PremiumCatalogMarketplace.tsx","utf8");
assert(catalogMarketplaceSource.includes("separateCatalog&&!profileId&&!isPeriod&&!selected&&currentGroup"), "structured data must only describe the public topic list, never the embedded detail or a personalized list");
assert.equal(catalogMarketplaceSource.split("<StructuredData data={publicTopicList}/>").length-1,1,"one visible catalogue must emit one ItemList");
console.log("public-topic-catalog-carousel: PASS (7 categories, current approved covers, canonical public URLs, exact visible list and no duplicate)");
