/**
 * Read-only V3 expansion inventory. Derives saleable IDs from commerce,
 * not from a second hand-maintained product catalog. Existing social
 * catalog, rendering, publication and DM consumers remain unchanged.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { getLaunchProductIds } from "../../../app/lib/paidAnalysisTopicConfig";
import { getPremiumProduct } from "../../../app/lib/premiumProductRegistry";
import { getPremiumProductDisplayTitle } from "../../../app/lib/premiumPresentation";
import { resolveLaunchPurchasableProduct } from "../../../app/lib/purchases/products";
import { COMPATIBILITY_GUIDE_SLUGS, getCompatibilityPublicGuide, getCompatibilityPublicGuidePath } from "../../../app/lib/compatibilityPublicGuides";
import { getTopicTeacher } from "../../../app/lib/topicTeachers";

const root = new URL("../../../", import.meta.url);
type Teacher = { name: string; portrait: string; keyword: string };
type LegacyEntry = { id: string; title: string; category: string; productType: string; landingPath: string };
type ReviewEntry = {
  productId: string; category: string; title: string; registryTitle: string;
  productType: "premium" | "compatibility"; analysisValue: string;
  reviewLandingPath: string; teacher: string; portrait: string; commentKeyword: string;
  legacyCatalogEntry: LegacyEntry | null;
  needsPublicRouteE2E: true; needsPrivateRenderApproval: boolean;
};
const read = (url: URL) => JSON.parse(readFileSync(url, "utf8"));
const shortKeywords: Readonly<Record<string, string>> = {
  money: "돈", relationship: "연애", career: "직장", social: "사람",
  health: "건강", growth: "공부", business: "사업", compatibility: "궁합", period: "시기",
};
const initialCategories = new Set(["money", "relationship", "career", "social"]);

export function buildExpandedProductReview() {
  const legacy = read(new URL("../saleable-product-catalog.json", import.meta.url)) as { origin: string; products: LegacyEntry[] };
  assert.equal(legacy.origin, "https://unboda.kr");
  const existing = new Map(legacy.products.map(p => [p.id, p]));
  assert.equal(existing.size, legacy.products.length, "duplicate legacy product");
  const library = read(new URL("./library.json", import.meta.url)) as { teachers: Record<string, Teacher> };
  // The eight existing social portraits are reused; period has an existing website portrait.
  const teachers: Record<string, Teacher> = {
    ...library.teachers,
    period: { name: "태운", portrait: "public/teachers/taeun-full-v4.webp", keyword: "시기운" },
  };
  assert.equal(Object.keys(teachers).length, 9);
  assert.equal(new Set(Object.values(teachers).map(t => t.name)).size, 9);
  for (const [category, t] of Object.entries(teachers)) {
    assert(shortKeywords[category], "unknown teacher category: " + category);
    assert(existsSync(new URL(t.portrait, root)), "existing portrait missing: " + category);
    const website = getTopicTeacher(category);
    if (website) assert.equal(website.name, t.name, "website teacher mismatch: " + category);
  }
  const entries: ReviewEntry[] = [];
  const add = (p: Omit<ReviewEntry, "teacher" | "portrait" | "commentKeyword" | "legacyCatalogEntry" | "needsPublicRouteE2E" | "needsPrivateRenderApproval">) => {
    const teacher = teachers[p.category];
    assert(teacher, "unmapped saleable category: " + p.category);
    const resolved = resolveLaunchPurchasableProduct(p.productId);
    assert(resolved.ok && resolved.productId === p.productId, "not canonical launch saleable: " + p.productId);
    assert(p.title.trim() && p.analysisValue.trim());
    assert(/^\/(paid-analysis|special-analysis\/compatibility\/guide)\/[a-z0-9-]+$/.test(p.reviewLandingPath));
    const prior = existing.get(p.productId) ?? null;
    if (prior) {
      assert.equal(prior.category, p.category);
      assert.equal(prior.productType, p.productType);
      assert.equal(prior.title, p.registryTitle);
    }
    entries.push({ ...p, teacher: teacher.name, portrait: teacher.portrait,
      commentKeyword: p.productId === "new-year-fortune" ? "신년" : shortKeywords[p.category],
      legacyCatalogEntry: prior, needsPublicRouteE2E: true,
      needsPrivateRenderApproval: !initialCategories.has(p.category) });
  };
  const launchIds = getLaunchProductIds();
  assert.equal(new Set(launchIds).size, launchIds.length);
  assert(existsSync(new URL("app/paid-analysis/[productId]/page.tsx", root)));
  for (const id of launchIds) {
    const p = getPremiumProduct(id);
    assert(p && p.id === id, "registry missing: " + id);
    add({ productId: id, category: p.category, title: getPremiumProductDisplayTitle(id, p.title),
      registryTitle: p.title, productType: "premium", analysisValue: p.description,
      reviewLandingPath: "/paid-analysis/" + id });
  }
  assert(existsSync(new URL("app/special-analysis/compatibility/guide/[slug]/page.tsx", root)));
  for (const slug of COMPATIBILITY_GUIDE_SLUGS) {
    const guide = getCompatibilityPublicGuide(slug);
    assert(guide && guide.slug === slug);
    const p = guide.product;
    add({ productId: p.id, category: "compatibility", title: p.title, registryTitle: p.title,
      productType: "compatibility", analysisValue: p.description,
      reviewLandingPath: getCompatibilityPublicGuidePath(slug) });
  }
  assert.equal(new Set(entries.map(p => p.productId)).size, entries.length, "duplicate review SKU");
  assert.equal(new Set(entries.map(p => p.reviewLandingPath)).size, entries.length, "duplicate review route");
  assert.equal(entries.filter(p => p.legacyCatalogEntry !== null).length, existing.size, "lost legacy SKU");
  return { schemaVersion: 1, reviewOnly: true, renderAllowed: false, publicationAllowed: false,
    dmAllowed: false, paidGenerationAllowed: false, origin: legacy.origin, teachers,
    existingCount: existing.size, additionalCount: entries.length - existing.size, entries } as const;
}
