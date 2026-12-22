import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import CompatibilityGuideDiscoveryLinks from "../app/components/CompatibilityGuideDiscoveryLinks";
import sitemap from "../app/sitemap";
import { SITE_ORIGIN } from "../app/lib/seo";
import {
  COMPATIBILITY_GUIDE_SLUGS,
  getCompatibilityPublicGuide,
  getCompatibilityPublicGuidePath,
  getCompatibilityGuideEntryHref,
} from "../app/lib/compatibilityPublicGuides";
import { getSpecialAnalysisProduct } from "../app/lib/specialAnalysisProducts";

const urls = sitemap().map((item) => item.url);
assert.equal(COMPATIBILITY_GUIDE_SLUGS.length, 7, "seven distinct compatibility guides are required");
assert.equal(new Set(COMPATIBILITY_GUIDE_SLUGS).size, 7, "guide slugs must be unique");
const titles = new Set<string>();
const ids = new Set<string>();
const paths = new Set<string>();
let familyCount = 0;

for (const slug of COMPATIBILITY_GUIDE_SLUGS) {
  const guide = getCompatibilityPublicGuide(slug);
  assert(guide, `missing guide: ${slug}`);
  const { product } = guide;
  assert.equal(getSpecialAnalysisProduct(product.id), product, `use canonical product registry: ${slug}`);
  assert.equal(product.amount, 12_900, `canonical sale price: ${slug}`);
  assert.equal(product.previousAmount, 19_900, `previous listed price: ${slug}`);
  assert.equal(product.currency, "KRW");
  assert(!titles.has(product.title), `duplicate SEO title: ${product.title}`);
  assert(!ids.has(product.id), `duplicate product: ${product.id}`);
  assert(guide.questions.length >= 3 && guide.focus.length >= 3, `insufficient unique information: ${slug}`);
  assert(guide.questions.every((q) => q.trim().length > 15));
  assert(guide.focus.every((q) => q.trim().length > 3));
  assert(guide.audience.length > 20 && guide.distinction.length > 20);
  assert(guide.example.length > 35, `Missing relationship-specific fictional usage example: ${slug}`);
  if(guide.seoDescription)assert(guide.seoDescription.length<=80, `Naver description length: ${slug}`);
  const path = getCompatibilityPublicGuidePath(slug);
  assert(!paths.has(path), `duplicate URL: ${path}`);
  assert(urls.includes(`${SITE_ORIGIN}${path}`), `public guide not in sitemap: ${path}`);
  assert(path.startsWith("/special-analysis/compatibility/guide/"));
  assert(guide.entryPath.startsWith("/special-analysis/compatibility/"));
  assert(!guide.entryPath.includes("/guide/"), "purchase must use original authenticated flow");
  if (guide.isFamily) {
    familyCount++;
    assert.equal(guide.entryPath, "/special-analysis/compatibility/family/parent-child#family-relationship-selector");
  } else {
    assert.equal(guide.entryPath, `/special-analysis/compatibility/${slug}`);
  }
  const entryHref=getCompatibilityGuideEntryHref(guide);
  const expected=slug==="siblings"?"/special-analysis/compatibility/family/parent-child?relationship=siblings#family-relationship-selector"
    :slug==="other-family"?"/special-analysis/compatibility/family/parent-child?relationship=other_family#family-relationship-selector"
    :guide.entryPath;
  assert.equal(entryHref,expected,"preserve the selected relationship on the original authenticated form");
  assert.equal(new URL(entryHref,SITE_ORIGIN).pathname,new URL(guide.entryPath,SITE_ORIGIN).pathname);
  assert(!urls.includes(SITE_ORIGIN+entryHref),"private entry must not be indexed");
  titles.add(product.title);
  ids.add(product.id);
  paths.add(path);
}
assert.equal(familyCount, 3);
assert.equal(titles.size, 7);
assert.equal(urls.filter((url) => !new URL(url).pathname.startsWith("/blog")).length, 76,
  "76 canonical SEO URLs including Instagram deletion instructions must remain while public magazine pages are additive");
assert(urls.includes(`${SITE_ORIGIN}/instagram-data-deletion`), "Instagram deletion instructions must remain public");

const breadcrumbSource = readFileSync("app/components/PublicBreadcrumbs.tsx", "utf8");
assert(breadcrumbSource.includes("<StructuredData data={buildBreadcrumbStructuredData(items)}"), "preserve product breadcrumb JSON-LD");
assert(!/<(?:nav|ol|li|Link)\b/.test(breadcrumbSource), "product details must not show a redundant breadcrumb navigation row");
const guidePage = readFileSync("app/special-analysis/compatibility/guide/[slug]/page.tsx", "utf8");
assert(!guidePage.includes("다른 궁합 분석") && !guidePage.includes("COMPATIBILITY_GUIDE_SLUGS.filter"), "keep other product link rows off all compatibility details");
const compatibilityStory = readFileSync("app/components/purchaseConversion/ConversionLegacyStory.tsx", "utf8");
for (const source of [guidePage, compatibilityStory]) assert(!source.includes("이 궁합 분석의 특징") && !source.includes("{guide.distinction}"), "remove redundant compatibility distinction card in both layouts");
assert(guidePage.includes("generateStaticParams"), "guide should be statically enumerated");
assert(guidePage.includes("dynamicParams = false"), "unknown guide URL must 404");
assert(guidePage.includes("buildPublicMetadata"), "public guide needs title, description, canonical and index");
assert(guidePage.includes("getCompatibilityPublicGuidePath(guide.slug)"), "canonical must use clean guide URL");
assert(guidePage.includes('href={getCompatibilityGuideEntryHref(guide)}'), "CTA must lead to original authenticated entry with exact selected relationship");
assert(guidePage.includes("실제 분석을 시작할 때는 로그인과 프로필이 필요합니다"), "login gating must be explained");
assert(guidePage.includes("!await getCurrentUser()") && guidePage.includes("guest?<CompatibilityGuestJourney") && !guidePage.includes("getActiveProfile"),
  "optional session detection selects anonymous preview without requiring account or profile");
assert(!guidePage.includes("redirect(") && !guidePage.includes("PaidCompatibilityAnalysisClient"),
  "public guide must not redirect to authentication or render the protected paid client");

for(const path of paths)assert(!urls.includes(SITE_ORIGIN+path+"/resume"),"private recovery must not be indexed");
const resumePage=readFileSync("app/special-analysis/compatibility/guide/[slug]/resume/page.tsx","utf8");
assert(resumePage.includes("getCurrentUser")&&resumePage.includes("readCompatibilityGuestForUser")&&resumePage.includes("index:false"),"private recovery stays protected and noindex");
const hub = readFileSync("app/special-analysis/compatibility/page.tsx", "utf8");
assert(!hub.includes("compatibility-public-guides-heading") && !hub.includes("로그인 전에 7가지 궁합을 비교해 보세요"), "keep the compact catalog without the redundant guide comparison panel");
assert(!hub.includes("CompatibilityGuideDiscoveryLinks") && !hub.includes("관계별 궁합 안내 보기"),
  "customer requested removal of the guide directory from the five-card catalog on all screen sizes");
const guideDirectoryHtml = renderToStaticMarkup(createElement(CompatibilityGuideDiscoveryLinks));
const guideHrefs = [...guideDirectoryHtml.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
assert.deepEqual(new Set(guideHrefs), paths, "server-rendered links must reach every sitemap guide without JavaScript or login");
assert.equal(guideHrefs.length, 7, "guide directory must link each guide once");
assert(guideDirectoryHtml.includes("<details") && guideDirectoryHtml.includes("<summary"), "guide discovery must stay compact and keyboard accessible");
for (const protectedRoute of [
  "/special-analysis/compatibility/romantic",
  "/special-analysis/compatibility/workplace",
  "/special-analysis/compatibility/friend",
  "/special-analysis/compatibility/business",
  "/special-analysis/compatibility/family/parent-child",
]) {
  assert(hub.includes(protectedRoute), `keep direct authenticated discovery route: ${protectedRoute}`);
  assert(!urls.includes(`${SITE_ORIGIN}${protectedRoute}`), `private analysis entry leaked to sitemap: ${protectedRoute}`);
}

const pair = readFileSync("app/special-analysis/compatibility/PairCompatibilityPage.tsx", "utf8");
const family = readFileSync("app/special-analysis/compatibility/family/parent-child/page.tsx", "utf8");
assert(pair.includes("redirect(`/auth/login?returnTo=${entryPath}`)"), "pair login gate must stay");
assert(family.includes('if (!user)') && family.includes('redirect("/auth/login?returnTo="+encodeURIComponent(entryPath))'),
  "family login gate must stay and preserve the selected subtype");
assert(family.includes('parseFamilyRelationshipSelection(relationship)??"parent_child"')&&family.includes('getFamilyRelationshipEntryPath(initialRelationship)'),
  "family login must derive only an allowlisted relationship path");
const config = readFileSync("next.config.ts", "utf8");
assert(!config.includes('"/special-analysis/compatibility/guide/'), "guide routes must not carry private X-Robots-Tag");
for (const slug of ["romantic", "workplace", "friend", "business"]) {
  assert(config.includes(`"/special-analysis/compatibility/${slug}"`),
    `original authenticated entry must remain noindex: ${slug}`);
}
for (const p of [
  "app/special-analysis/compatibility/romantic/page.tsx",
  "app/special-analysis/compatibility/workplace/page.tsx",
  "app/special-analysis/compatibility/friend/page.tsx",
  "app/special-analysis/compatibility/business/page.tsx",
]) {
  assert(readFileSync(p, "utf8").includes("NOINDEX_METADATA"), `original auth page still noindex: ${p}`);
}
console.log("seo-compatibility-public-guides-regression: PASS (7 linked public guides, 7 unique products, 76 canonical non-blog sitemap URLs, existing auth gates protected)");
