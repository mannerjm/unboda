/**
 * Read-only V3 expansion inventory. Derives saleable IDs from commerce,
 * not from a second hand-maintained product catalog. Existing social
 * catalog, rendering, publication and DM consumers remain unchanged.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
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

// Inspect the exact existing display asset bytes without decoding or resizing.
// This is not an identity/face/rights check or authorization for V3 rendering.
export function inspectWebsiteWebp(bytes: Buffer): [number, number] {
  assert(bytes.length >= 30 && bytes.toString("ascii",0,4)==="RIFF" && bytes.toString("ascii",8,12)==="WEBP", "invalid website WebP header");
  assert.equal(bytes.readUInt32LE(4)+8, bytes.length, "invalid RIFF size");
  for (let pos=12; pos+8<=bytes.length;) {
    const type=bytes.toString("ascii",pos,pos+4), size=bytes.readUInt32LE(pos+4), offset=pos+8;
    assert(offset+size<=bytes.length, "truncated WebP chunk");
    if(type==="VP8X") {
      assert(size>=10, "invalid VP8X");
      return [1+bytes.readUIntLE(offset+4,3),1+bytes.readUIntLE(offset+7,3)];
    }
    if(type==="VP8L") {
      assert(size>=5 && bytes[offset]===0x2f, "invalid VP8L");
      const bits=bytes.readUInt32LE(offset+1);
      return [1+(bits&0x3fff),1+((bits>>>14)&0x3fff)];
    }
    if(type==="VP8 ") {
      assert(size>=10 && bytes.subarray(offset+3,offset+6).equals(Buffer.from([0x9d,0x01,0x2a])), "invalid VP8 frame");
      return [bytes.readUInt16LE(offset+6)&0x3fff,bytes.readUInt16LE(offset+8)&0x3fff];
    }
    pos=offset+size+(size%2);
  }
  throw Error("WEBP_DIMENSIONS_MISSING");
}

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
  const additionalPortraitReadiness = Object.entries(teachers)
    .filter(([category]) => !initialCategories.has(category))
    .map(([category,t]) => {
      const bytes=readFileSync(new URL(t.portrait, root));
      const [width,height]=inspectWebsiteWebp(bytes);
      assert(width>0 && height>0, "invalid portrait dimensions");
      return { category, teacher:t.name, websitePortrait:t.portrait,
        websiteSha256:createHash("sha256").update(bytes).digest("hex"), websiteBytes:bytes.length,
        websiteDimensions:[width,height],
        targetDimensions:[1024,1536], targetFormat:"PNG",
        websiteMeetsTargetDimensions:width===1024 && height===1536,
        sourceStatus:"DISTINCT_HIGH_RES_SOURCE_UNVERIFIED", sourceSha256:null,
        faceVerified:false, identityVerified:false, rightsVerified:false, renderAllowed:false,
        publicationAllowed:false, dmAllowed:false } as const;
    });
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
    dmAllowed: false, paidGenerationAllowed: false, origin: legacy.origin, teachers, additionalPortraitReadiness,
    existingCount: existing.size, additionalCount: entries.length - existing.size, entries } as const;
}


/**
 * Undated editorial coverage preview, NOT a job/slot reservation.
 * Existing four-teacher runtime and its exact reserved jobs remain untouched.
 * The legacy nine-day review contains 36 distinct product proposals. The
 * optional rolling review uses the same teacher order, explicit usage counts
 * and a continuation cursor, but never grants eligibility or reuses media.
 * Actual history and editorial approval remain mandatory for any future runtime.
 */
export function buildExpandedRotationReview(options: {
  days?: number;
  prioritizeNewYear?: boolean;
  excludeProductIds?: readonly string[];
  // Optional long-running coverage REVIEW, never a reservation. The caller
  // must supply an exact count vector from all previous assignments (including
  // zero-use SKUs), and a deliberate teacher-order cursor. Reusing a product
  // after its peers have caught up does not permit reuse of a script or video.
  rollingUsage?: {
    readonly usageByProduct: Readonly<Record<string, number>>;
    readonly totalAssignments: number;
    readonly nextTeacherOffset: number;
    readonly orderKey: "standard" | "new-year-first";
  };
} = {}) {
  const { days=7, prioritizeNewYear=false, excludeProductIds=[], rollingUsage }=options;
  assert(Number.isSafeInteger(days)&&days>=1&&days<=(rollingUsage?31:9),
    "review window must be 1–9 days, or 1–31 for rolling coverage");
  assert(Array.isArray(excludeProductIds) && new Set(excludeProductIds).size===excludeProductIds.length,"invalid product exclusions");
  const inventory=buildExpandedProductReview();
  const known=new Set(inventory.entries.map(p=>p.productId));
  for(const id of excludeProductIds) assert(known.has(id),"unknown excluded product: "+id);
  const order=prioritizeNewYear
    ? ["period","compatibility","health","growth","business","money","relationship","career","social"]
    : ["money","relationship","career","social","health","growth","business","compatibility","period"];
  assert.equal(new Set(order).size,Object.keys(inventory.teachers).length);
  assert(order.every(category=>inventory.teachers[category]));
  const used=new Set(excludeProductIds);
  const orderKey: NonNullable<typeof rollingUsage>["orderKey"]=prioritizeNewYear?"new-year-first":"standard";
  let counts: Map<string,number> | null=null;
  let offset=0;
  if(rollingUsage!==undefined) {
    assert(rollingUsage && typeof rollingUsage==="object" &&
      rollingUsage.orderKey===orderKey && Number.isSafeInteger(rollingUsage.nextTeacherOffset) &&
      rollingUsage.nextTeacherOffset>=0 && rollingUsage.nextTeacherOffset<order.length,
      "ROLLING_REVIEW_CURSOR_REQUIRED");
    assert(rollingUsage.usageByProduct && typeof rollingUsage.usageByProduct==="object" &&
      !Array.isArray(rollingUsage.usageByProduct) &&
      Object.keys(rollingUsage.usageByProduct).length===known.size &&
      Object.keys(rollingUsage.usageByProduct).every(id=>known.has(id)) &&
      Number.isSafeInteger(rollingUsage.totalAssignments) && rollingUsage.totalAssignments>=0 &&
      rollingUsage.totalAssignments<=Number.MAX_SAFE_INTEGER-4*days,
      "ROLLING_REVIEW_COMPLETE_USAGE_REQUIRED");
    counts=new Map();
    let sum=0;
    for(const id of known) {
      const count=rollingUsage.usageByProduct[id];
      assert(Number.isSafeInteger(count)&&count>=0,"ROLLING_REVIEW_INVALID_PRODUCT_COUNT:"+id);
      sum+=count;
      assert(Number.isSafeInteger(sum),"ROLLING_REVIEW_USAGE_OVERFLOW");
      counts.set(id,count);
    }
    assert(sum===rollingUsage.totalAssignments,"ROLLING_REVIEW_COUNT_MISMATCH");
    offset=rollingUsage.nextTeacherOffset;
  }
  const slots=["00:00","08:00","12:00","20:00"] as const;
  const reviewDays=Array.from({length:days},(_,dayIndex)=>{
    const proposals=slots.map((slotKst,slotIndex)=>{
      const category=order[(offset+dayIndex*slots.length+slotIndex)%order.length];
      const available=inventory.entries.filter(p=>p.category===category&&!used.has(p.productId));
      assert(available.length>0,"PRODUCT_REVIEW_POOL_EXHAUSTED:"+category);
      // In rolling mode the permanent exclusions stay enforced, and only
      // products with the lowest count within this teacher's eligible pool
      // can be proposed. In legacy mode, a product still appears at most once.
      const minimum=counts?Math.min(...available.map(p=>counts!.get(p.productId)!)):null;
      const eligible=counts?available.filter(p=>counts!.get(p.productId)===minimum):available;
      // Explicit seasonal priority only breaks a tie; never override coverage.
      const product=(prioritizeNewYear&&category==="period"
        ? eligible.find(p=>p.productId==="new-year-fortune") : undefined) ?? eligible[0];
      assert(product,"PRODUCT_REVIEW_POOL_EXHAUSTED:"+category);
      const useCountBefore=counts?.get(product.productId);
      if(counts) counts.set(product.productId,useCountBefore!+1);
      else used.add(product.productId);
      return { slotKst, productId:product.productId, title:product.title, teacher:product.teacher,
        category, commentKeyword:product.commentKeyword, reviewLandingPath:product.reviewLandingPath,
        portraitSourceState:product.needsPrivateRenderApproval?"HIGH_RES_SOURCE_UNVERIFIED":"EXISTING_ENGINE_REQUIRES_NORMAL_CLAIM",
        requiresEditorialHistoryCheck:true, requiresPublicRouteE2E:true,
        ...(counts?{reviewUseCountBefore:useCountBefore,requiresFreshEditorial:true,scriptOrMediaReuseAllowed:false}:{}),
        renderAllowed:false, publicationAllowed:false, dmAllowed:false } as const;
    });
    return { dayIndex:dayIndex+1, dateKst:null, proposals };
  });
  return { state:"UNDATED_EXPANSION_COVERAGE_REVIEW", reviewOnly:true, launchDate:null,
    historyVerified:false, reservationAllowed:false, renderAllowed:false, publicationAllowed:false,
    dmAllowed:false, paidGenerationAllowed:false, days:reviewDays,
    // Projected counts and cursor are only for extending a simulation. Runtime
    // must instead re-read actual durable assignments and approval evidence.
    ...(counts&&rollingUsage?{rollingCoveragePreview:{
      state:"PROJECTED_REVIEW_ONLY" as const,
      totalAssignments:rollingUsage.totalAssignments+days*slots.length,
      usageByProduct:Object.fromEntries(counts),
      nextTeacherOffset:(offset+days*slots.length)%order.length,orderKey,
    }}:{}) } as const;
}
