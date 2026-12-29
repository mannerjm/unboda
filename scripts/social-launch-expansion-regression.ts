import { readFileSync } from "node:fs";
import { getSpecialAnalysisProduct, isCompatibilityPairProductId, getCompatibilityPairEntryPath } from "../app/lib/specialAnalysisProducts";
import {
  groupTopicCatalogProductsByCategory,
  listTopicCatalogProducts,
} from "../app/lib/premiumCatalog";
import { getAnalysisEditionPolicy } from "../app/lib/analysisEditionPolicy";
import { getPaidAnalysisEngine } from "../app/lib/paidAnalysisEngine";
import {
  getLaunchProductIds,
  getPaidAnalysisTopicConfig,
} from "../app/lib/paidAnalysisTopicConfig";
import {
  getPaidGenerationCommercialBand,
  getPaidGenerationProductFamily,
} from "../app/lib/paidGenerationTelemetry";
import { getPremiumProduct } from "../app/lib/premiumProductRegistry";
import { getPremiumProductDisplayTitle } from "../app/lib/premiumPresentation";
import { getProductPricing } from "../app/lib/productPricing";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(`FAIL: ${message}`);
}

const activatedSocialIds = [
  "social-helper",
  "social-conflict",
  "social-network-expansion",
] as const;

const expectedSocialCatalogIds = new Set([
  "relationship-friendship",
  "relationship-family-role",
  ...activatedSocialIds,
]);

const launchIds = getLaunchProductIds();
assert(launchIds.length === 58, `launch catalog must contain 58 products, got ${launchIds.length}`);
assert(new Set(launchIds).size === 58, "launch product ids must stay unique");

const topicProducts = listTopicCatalogProducts();
assert(topicProducts.length === 50, `topic catalog must contain 50 products, got ${topicProducts.length}`);

const socialGroup = groupTopicCatalogProductsByCategory().find((group) => group.category === "social");
assert(Boolean(socialGroup), "social catalog group must exist");
const socialProducts = socialGroup?.products ?? [];
assert(socialGroup?.label === "대인관계운", "social category must remain 대인관계운");
assert(socialProducts.length === 5, `social catalog must expose 5 products, got ${socialProducts.length}`);
assert(
  socialProducts.every((product) => expectedSocialCatalogIds.has(product.id))
    && socialProducts.every((product) => product.category === "social"),
  "social catalog must expose only the approved five social products",
);
assert(
  expectedSocialCatalogIds.size === new Set(socialProducts.map((product) => product.id)).size,
  "social catalog must expose every approved social product exactly once",
);

const expectedPolicies: Record<(typeof activatedSocialIds)[number], "YEARLY" | "MONTHLY"> = {
  "social-helper": "YEARLY",
  "social-conflict": "MONTHLY",
  "social-network-expansion": "MONTHLY",
};

const expectedBands: Record<(typeof activatedSocialIds)[number], "T2_STANDARD" | "T3_DEEP"> = {
  "social-helper": "T2_STANDARD",
  "social-conflict": "T3_DEEP",
  "social-network-expansion": "T2_STANDARD",
};

for (const productId of activatedSocialIds) {
  assert(launchIds.includes(productId), `${productId} must be launch-enabled`);
  assert(getPaidAnalysisEngine(productId) === "RELATIONSHIP", `${productId} must use the RELATIONSHIP engine`);
  assert(getPaidGenerationProductFamily(productId) === "TOPIC", `${productId} must be classified as a topic`);
  assert(getPaidGenerationCommercialBand(productId) === expectedBands[productId], `${productId} must use ${expectedBands[productId]}`);
  assert(getAnalysisEditionPolicy(productId) === expectedPolicies[productId], `${productId} must use ${expectedPolicies[productId]} edition policy`);

  const pricing = getProductPricing(productId);
  assert(pricing.family === "CORE", `${productId} must remain CORE-priced at launch`);
  assert(pricing.amount === 9900, `${productId} must remain 9,900 KRW at launch`);

  const product = getPremiumProduct(productId);
  if (!product) throw new Error(`FAIL: ${productId} must exist in the premium registry`);
  assert(product.category === "social", `${productId} must remain owned by the social category`);
  assert(Boolean(product.recommendationProfile), `${productId} must retain deterministic recommendation evidence`);

  const config = getPaidAnalysisTopicConfig(productId);
  if (!config) throw new Error(`FAIL: ${productId} must have a paid topic contract`);
  assert(config.engine === "RELATIONSHIP", `${productId} topic contract must use RELATIONSHIP`);
  assert(config.analysisFocus.length === 3, `${productId} must own three focused analysis axes`);
  assert(config.requiredInsights.length === 4, `${productId} must own four required insights`);
  assert(config.evidenceFocus.length === 4, `${productId} must prioritize four evidence axes`);
  assert((config.excludedFocus?.length ?? 0) >= 3, `${productId} must have at least three sibling boundaries`);
  assert(config.actionFocus.length === 3, `${productId} must own three concrete action responsibilities`);
  assert(config.prohibitedClaims.length >= 4, `${productId} must have four or more prohibited claims`);
}

assert(
  getPremiumProductDisplayTitle("social-helper", getPremiumProduct("social-helper")!.title) === "도움 관계와 신뢰 분석",
  "social-helper must avoid exact-person '귀인' prediction wording in customer-facing copy",
);

const socialConflictQuestion = getPaidAnalysisTopicConfig("social-conflict")?.userQuestion ?? "";
const romanticConflictQuestion = getPaidAnalysisTopicConfig("relationship-conflict")?.userQuestion ?? "";
assert(socialConflictQuestion !== romanticConflictQuestion, "general social conflict must remain distinct from romantic conflict");
assert(!socialConflictQuestion.includes("연애") && !socialConflictQuestion.includes("비연애"), "social conflict customer question must focus on interpersonal conflict without romantic contrast wording");

const networkQuestion = getPaidAnalysisTopicConfig("social-network-expansion")?.userQuestion ?? "";
const romanticConnectionQuestion = getPaidAnalysisTopicConfig("relationship-new-connection")?.userQuestion ?? "";
assert(networkQuestion !== romanticConnectionQuestion, "general network expansion must remain distinct from romantic new connection");
assert(networkQuestion.includes("인맥"), "network expansion must own general social-network scope");

const helperMetadata = [
  getPremiumProduct("social-helper")?.title,
  getPremiumProduct("social-helper")?.description,
  ...(getPremiumProduct("social-helper")?.details ?? []),
].join("\n");
for (const forbidden of ["귀인", "어떤 사람에게", "유리한 시기"]) {
  assert(!helperMetadata.includes(forbidden), `social-helper metadata must not promise ${forbidden}`);
}

const conflictMetadata = [
  getPremiumProduct("social-conflict")?.description,
  ...(getPremiumProduct("social-conflict")?.details ?? []),
].join("\n");
assert(conflictMetadata.includes("대인관계"), "social-conflict metadata must clearly own interpersonal scope");
assert(!conflictMetadata.includes("연애") && !conflictMetadata.includes("비연애"), "social-conflict customer metadata must not use romantic contrast wording");

const networkMetadata = [
  getPremiumProduct("social-network-expansion")?.description,
  ...(getPremiumProduct("social-network-expansion")?.details ?? []),
].join("\n");
for (const forbidden of ["인연", "시기와 환경", "연애", "비연애"]) {
  assert(!networkMetadata.includes(forbidden), `social-network-expansion metadata must not promise or contrast with ${forbidden}`);
}

for (const productId of activatedSocialIds) {
  const config = getPaidAnalysisTopicConfig(productId)!;
  const customerFacingContractText = [config.userQuestion, ...config.analysisFocus].join("\n");
  assert(!customerFacingContractText.includes("연애") && !customerFacingContractText.includes("비연애"), `${productId} customer-facing contract text must stay focused on 대인관계 itself`);
  const firstExcluded = config.excludedFocus?.[0]?.prompt ?? "";
  assert(!firstExcluded.includes("연애"), `${productId} first comparison shown to customers must not contrast against romance`);
  assert((config.excludedFocus ?? []).some((item) => item.id.startsWith("romantic-")), `${productId} must retain an internal romantic-scope exclusion`);
}

console.log("social-launch-expansion-regression passed ✓");

// The Instagram mapping catalog must remain a subset of the actual saleable registry.
const igCatalog = JSON.parse(readFileSync("automation/social/saleable-product-catalog.json", "utf8")) as {origin:string;products:{id:string;productType:string;landingPath:string}[]};
assert(igCatalog.origin === "https://unboda.kr", "Instagram mapping origin is canonical");
assert(igCatalog.products.length === 19 && new Set(igCatalog.products.map(p=>p.id)).size===19, "reviewed social catalog contains 19 unique products");
for (const p of igCatalog.products) {
  if (p.productType === "premium") {
    assert(launchIds.includes(p.id) && Boolean(getPremiumProduct(p.id)) && p.landingPath === "/paid-analysis/"+p.id, "Instagram premium product must be launch-enabled with canonical route: "+p.id);
  } else {
    if (p.productType !== "compatibility" || !isCompatibilityPairProductId(p.id)) throw new Error("Invalid Instagram compatibility product: "+p.id);
    assert(Boolean(getSpecialAnalysisProduct(p.id)) && p.landingPath === getCompatibilityPairEntryPath(p.id), "Instagram compatibility product and route must be valid: "+p.id);
  }
}
console.log("Instagram campaign catalog: 19/19 verified against saleable registry");


// V3 expansion is deliberately separate from the 19-product legacy execution
// contract above. It is derived from the exact saleable registry, not a new
// manually duplicated product list. No media or provider calls.
import { buildExpandedProductReview } from "../automation/social/teacher-curiosity-pilot/expanded-product-review";
const expansion = buildExpandedProductReview();
// Private nine-runtime snapshot must stay in lockstep with canonical commerce,
// not a stale hand-written selling list. Preserve actual editorial keywords.
const nineRuntimeContract = JSON.parse(readFileSync("automation/social/teacher-curiosity-pilot/nine-recurring-runtime-contract.json","utf8")) as {products: Array<{id:string;category:string;teacher:string;landingPath:string;keyword:string}>};
const nineKeywords:Record<string,string> = {money:"돈",relationship:"연애",career:"직장",social:"사람",health:"생활",growth:"공부",business:"사업",compatibility:"관계",period:"시기"};
const canonicalNineProducts = expansion.entries.map(p=>({id:p.productId,category:p.category,teacher:p.teacher,landingPath:p.reviewLandingPath,keyword:p.productId==="new-year-fortune"?"신년":nineKeywords[p.category]}));
assert(JSON.stringify(nineRuntimeContract.products)===JSON.stringify(canonicalNineProducts),"private nine-runtime commerce snapshot drift");
assert(expansion.reviewOnly && !expansion.renderAllowed && !expansion.publicationAllowed && !expansion.dmAllowed && !expansion.paidGenerationAllowed, "expanded review must stay locked");
assert(expansion.entries.length === 65 && expansion.existingCount === 19 && expansion.additionalCount === 46, "expanded coverage must be 65, preserving 19 existing and adding 46 review candidates");
const expectedTeacherCounts: Record<string, number> = { "금운":10,"연화":11,"도현":10,"온결":5,"청온":6,"문성":4,"태산":4,"화담":7,"태운":8 };
for (const [teacher,count] of Object.entries(expectedTeacherCounts)) {
  assert(expansion.entries.filter(p=>p.teacher===teacher).length===count, "wrong teacher coverage: "+teacher);
}
assert(expansion.entries.every(p=>p.needsPublicRouteE2E), "static catalog must not claim browser E2E");
assert(expansion.entries.filter(p=>p.needsPrivateRenderApproval).length===29, "only five additional teachers need private input review");
assert(expansion.entries.find(p=>p.productId==="new-year-fortune")?.commentKeyword==="신년", "new year keyword must be scoped");
assert(expansion.entries.find(p=>p.productId==="compatibility-family-siblings")?.reviewLandingPath==="/special-analysis/compatibility/guide/siblings", "family subtype must link to exact public guide");
assert(expansion.entries.find(p=>p.productId==="compatibility-family-other")?.reviewLandingPath==="/special-analysis/compatibility/guide/other-family", "other family subtype must link to exact public guide");
assert(expansion.entries.filter(p=>p.legacyCatalogEntry).every(p=>JSON.stringify(p.legacyCatalogEntry)===JSON.stringify(igCatalog.products.find(x=>x.id===p.productId))), "legacy metadata must remain unchanged");
console.log("V3 expanded review: 65/65 saleable products, 9/9 existing teachers, 19 preserved + 46 additional candidates; no live activation");

const portraitExpected: Record<string, [number,number,number]> = { "청온":[128,261,5838], "문성":[128,267,4028], "태산":[128,266,5152], "화담":[240,480,9094], "태운":[192,384,4860] };
assert(expansion.additionalPortraitReadiness.length===5, "five additional portrait reviews only");
for(const p of expansion.additionalPortraitReadiness) {
  const expected=portraitExpected[p.teacher];
  assert(Boolean(expected) && p.websiteDimensions[0]===expected[0] && p.websiteDimensions[1]===expected[1] && p.websiteBytes===expected[2], "website asset drift requires renewed review: "+p.teacher);
  assert(/^[a-f0-9]{64}$/.test(p.websiteSha256) && !p.websiteMeetsTargetDimensions && p.sourceSha256===null && !p.renderAllowed && !p.faceVerified && !p.identityVerified && !p.rightsVerified && !p.publicationAllowed && !p.dmAllowed, "unverified source must remain locked: "+p.teacher);
}
assert(new Set(expansion.additionalPortraitReadiness.map(p=>p.websiteSha256)).size===5, "distinct website assets required");
console.log("V3 additional portraits: five existing low-resolution website assets inspected; high-resolution source/identity/rights/face gates remain locked");


import { buildExpandedRotationReview } from "../automation/social/teacher-curiosity-pilot/expanded-product-review";
const weeklyRotation=buildExpandedRotationReview({days:7,prioritizeNewYear:true});
const weeklyEntries=weeklyRotation.days.flatMap(day=>day.proposals);
assert(weeklyRotation.reviewOnly && !weeklyRotation.historyVerified && !weeklyRotation.reservationAllowed && !weeklyRotation.renderAllowed && !weeklyRotation.publicationAllowed && !weeklyRotation.dmAllowed && !weeklyRotation.paidGenerationAllowed && weeklyRotation.launchDate===null,"rotation cannot authorize runtime");
assert(weeklyRotation.days.length===7 && weeklyEntries.length===28 && new Set(weeklyEntries.map(p=>p.productId)).size===28,"weekly distinct product coverage");
assert(weeklyRotation.days.every(d=>d.dateKst===null && d.proposals.length===4 && new Set(d.proposals.map(p=>p.teacher)).size===4 && d.proposals.map(p=>p.slotKst).join(",")==="00:00,08:00,12:00,20:00"),"four different teachers in existing time slots only");
assert(new Set(weeklyEntries.map(p=>p.teacher)).size===9,"weekly coverage of all nine teachers");
assert(weeklyEntries[0].productId==="new-year-fortune" && weeklyEntries[0].teacher==="태운","explicit seasonal priority");
assert(weeklyEntries.every(p=>p.requiresEditorialHistoryCheck && p.requiresPublicRouteE2E && !p.renderAllowed && !p.publicationAllowed && !p.dmAllowed),"proposal must remain locked");
const nineDayEntries=buildExpandedRotationReview({days:9}).days.flatMap(d=>d.proposals);
assert(nineDayEntries.length===36 && new Set(nineDayEntries.map(p=>p.productId)).size===36,"nine-day distinct product coverage");
for(const teacher of Object.keys(expectedTeacherCounts)) assert(nineDayEntries.filter(p=>p.teacher===teacher).length===4,"equal rotation: "+teacher);
const excluded=buildExpandedRotationReview({days:7,prioritizeNewYear:true,excludeProductIds:["new-year-fortune","money-saving-discipline"]}).days.flatMap(d=>d.proposals);
assert(!excluded.some(p=>p.productId==="new-year-fortune"||p.productId==="money-saving-discipline"),"exclusions must never be recycled");
let exhausted=false;
try { buildExpandedRotationReview({days:9,excludeProductIds:expansion.entries.filter(p=>p.category==="growth").map(p=>p.productId)}); } catch(e) { exhausted=String(e).includes("PRODUCT_REVIEW_POOL_EXHAUSTED:growth"); }
assert(exhausted,"exhausted category fails closed without silent duplicate or substitution");
console.log("V3 rotation review: 7 days/28 unique proposals, 9 days/36 unique proposals, all 9 teachers, no scheduling or rendering");

// Rolling coverage extends the SAME review function, without a new catalog,
// scheduler or renderer. Test a year's worth of projections across bounded
// windows; synthetic projected counts must never be mistaken for real jobs.
const zeroUsage=Object.fromEntries(expansion.entries.map(p=>[p.productId,0]));
const initialRolling={usageByProduct:zeroUsage,totalAssignments:0,nextTeacherOffset:0,orderKey:"standard" as const};
const first25=buildExpandedRotationReview({days:25,rollingUsage:initialRolling});
assert(first25.days.length===25 && first25.rollingCoveragePreview?.state==="PROJECTED_REVIEW_ONLY" &&
  first25.rollingCoveragePreview.totalAssignments===100 &&
  new Set(first25.days.flatMap(d=>d.proposals.map(p=>p.productId))).size===65,
  "every canonical product gets coverage by 25 days with an empty starting count");
assert(Object.values(zeroUsage).every(n=>n===0),"rolling review cannot mutate input counts");
let rolling=initialRolling as NonNullable<Parameters<typeof buildExpandedRotationReview>[0]>["rollingUsage"];
const exposures:Record<string,number>={};
const proposedCounts:Record<string,number>={...zeroUsage};
let proposed=0;
for(let left=365;left>0;){
  const days=Math.min(31,left);
  const review=buildExpandedRotationReview({days,rollingUsage:rolling!});
  const next=review.rollingCoveragePreview;
  assert(Boolean(next) && review.reviewOnly && !review.historyVerified && !review.reservationAllowed &&
    !review.renderAllowed && !review.publicationAllowed && !review.dmAllowed && !review.paidGenerationAllowed,
    "rolling preview must never authorize an operation");
  for(const day of review.days){
    assert(day.dateKst===null && day.proposals.length===4 && new Set(day.proposals.map(p=>p.teacher)).size===4,
      "four distinct teachers in undated review only");
    for(const p of day.proposals){
      assert(p.requiresFreshEditorial===true && p.scriptOrMediaReuseAllowed===false &&
        p.requiresEditorialHistoryCheck && !p.renderAllowed && !p.publicationAllowed && !p.dmAllowed,
        "every proposal requires fresh history-checked editorial, never video reuse");
      const eligible=expansion.entries.filter(x=>x.category===p.category);
      const minimum=Math.min(...eligible.map(x=>proposedCounts[x.productId]));
      assert(p.reviewUseCountBefore===minimum && proposedCounts[p.productId]===minimum,
        "must select least-covered product for teacher: "+p.productId);
      proposedCounts[p.productId]++;exposures[p.teacher]=(exposures[p.teacher]??0)+1;proposed++;
    }
  }
  assert(next!.nextTeacherOffset===proposed%9 && next!.totalAssignments===proposed,
    "continuation cursor/count mismatch");
  rolling=next!;left-=days;
}
assert(proposed===1460 && Object.keys(exposures).length===9 &&
  Math.max(...Object.values(exposures))-Math.min(...Object.values(exposures))<=1,
  "365-day projection must preserve equal teacher exposure");
assert(Object.values(proposedCounts).every(n=>n>0),"no canonical product may starve");
for(const teacher of Object.keys(expectedTeacherCounts)){
  const usage=expansion.entries.filter(p=>p.teacher===teacher).map(p=>proposedCounts[p.productId]);
  assert(Math.max(...usage)-Math.min(...usage)<=1,"per-teacher product use must stay balanced: "+teacher);
}
// Earlier uses and hard exclusions cannot be erased, including seasonal ties.
const seasonalUsage={...zeroUsage,"new-year-fortune":3};
const seasonal=buildExpandedRotationReview({days:2,prioritizeNewYear:true,excludeProductIds:["money-saving-discipline"],
  rollingUsage:{usageByProduct:seasonalUsage,totalAssignments:3,nextTeacherOffset:0,orderKey:"new-year-first"}});
assert(seasonal.days[0].proposals[0].teacher==="태운" &&
  seasonal.days[0].proposals[0].productId!=="new-year-fortune" &&
  !seasonal.days.flatMap(d=>d.proposals).some(p=>p.productId==="money-saving-discipline"),
  "seasonal preference and prior product counts cannot bypass exclusion/fairness");
const incompleteUsage={...zeroUsage};delete incompleteUsage["new-year-fortune"];
const rejectedRolling=[
  {...initialRolling,usageByProduct:incompleteUsage},
  {...initialRolling,totalAssignments:1},
  {...initialRolling,usageByProduct:{...zeroUsage,"new-year-fortune":-1}},
  {...initialRolling,nextTeacherOffset:9},
  {...initialRolling,orderKey:"new-year-first" as const},
];
for(const invalid of rejectedRolling){
  let rejected=false;try{buildExpandedRotationReview({days:1,rollingUsage:invalid});}catch{rejected=true;}
  assert(rejected,"malformed, incomplete or wrong-order usage must fail closed");
}
let rollingExhausted=false;
try{buildExpandedRotationReview({days:9,rollingUsage:initialRolling,excludeProductIds:expansion.entries.filter(p=>p.category==="growth").map(p=>p.productId)});}
catch(e){rollingExhausted=String(e).includes("PRODUCT_REVIEW_POOL_EXHAUSTED:growth");}
assert(rollingExhausted,"hard exclusions for a whole teacher remain fail-closed in rolling coverage");
console.log("V3 rolling coverage review: 365 days/1460 projections, all 65 SKUs, 9 balanced teachers, no scheduling or script/media reuse");



// Exact remote byte receipt is not identity, rights or render authorization.
const candidateReceipt = JSON.parse(readFileSync("automation/social/teacher-curiosity-pilot/portrait-candidate-receipt.json","utf8"));
assert(candidateReceipt.schemaVersion===1 && candidateReceipt.source==="ai-generated-resemblance-candidates" && candidateReceipt.reviewOnly===true && candidateReceipt.localBytesVerified===true && candidateReceipt.remoteBytesVerified===true && candidateReceipt.remoteReadback?.storage==="staging-private-portrait-chunks" && candidateReceipt.remoteReadback?.verifiedCount===5 && candidateReceipt.remoteReadback?.chunksPerPortrait===4 && candidateReceipt.remoteReadback?.productionDBChanged===false && candidateReceipt.identityVerified===false && candidateReceipt.rightsVerified===false && candidateReceipt.motionVerified===false && candidateReceipt.renderAllowed===false && candidateReceipt.publicationAllowed===false && candidateReceipt.dmAllowed===false,"candidate acquisition must not authorize rendering");
const candidateRows = candidateReceipt.candidates as {category:string;teacher:string;websitePortrait:string;websiteGitBlobSha:string;filename:string;sha256:string;bytes:number;dimensions:number[];format:string;storageEpisodeId:string;remoteBytesVerified:boolean}[];
assert(candidateRows.length===5 && new Set(candidateRows.map(p=>p.category)).size===5 && new Set(candidateRows.map(p=>p.sha256)).size===5 && new Set(candidateRows.map(p=>p.filename)).size===5,"exactly five distinct additional candidates");
for(const p of candidateRows) {
  assert(p.remoteBytesVerified===true && /^teacher-v3-0[5-9]$/.test(p.storageEpisodeId),"candidate remote storage proof required");
  const expected=expansion.additionalPortraitReadiness.find(x=>x.category===p.category);
  assert(Boolean(expected && expected.teacher===p.teacher && expected.websitePortrait===p.websitePortrait && !expected.renderAllowed && expected.sourceSha256===null),"candidate receipt may not replace existing input or lift the gate");
  assert(/^[a-f0-9]{40}$/.test(p.websiteGitBlobSha) && /^[a-f0-9]{64}$/.test(p.sha256) && /^[a-z]+-v3-review-candidate\.png$/.test(p.filename) && p.format==="PNG" && p.dimensions.join(",")==="1024,1536" && Number.isSafeInteger(p.bytes) && p.bytes>20000 && p.bytes<=15000000,"invalid candidate receipt");
}
assert(new Set(candidateRows.map(p=>p.storageEpisodeId)).size===5,"unique remote candidate IDs");
console.log("V3 five remote portrait byte receipts recorded; identity, rights and motion checks still required");


// Expansion reuses exact existing V2 drafts and duplicate rules, not a second runtime.
import { inspectExpandedEditorialReview, readExpansionEditorialBatches } from "../automation/social/teacher-curiosity-pilot/expanded-editorial-review.mjs";
const emptyExpansionSnapshot = {source:"isolated-staging-review-snapshot",truncated:false,editorial_count:0,job_count:0,editorial_rows:[],job_rows:[]};
type ExpansionStockRow = { category:string; available:number; candidates?:{productId:string;commentKeywordFuture:string;keywordMatchesPreview:boolean}[] };
const expansionStock=inspectExpandedEditorialReview({snapshot:emptyExpansionSnapshot,products:expansion.entries}) as unknown as {categories:ExpansionStockRow[];newDraftCount:number;renderAllowed:boolean;reservationAllowed:boolean;publicationAllowed:boolean;dmAllowed:boolean};
assert(expansionStock.categories.length===9 && expansionStock.newDraftCount===9 && !expansionStock.renderAllowed && !expansionStock.reservationAllowed && !expansionStock.publicationAllowed && !expansionStock.dmAllowed,"expanded supply must be review-only");
const additionalCounts: Record<string, number> = {compatibility:4,health:4,business:4,growth:4,period:4};
for(const [category,count] of Object.entries(additionalCounts)) {
 const c=expansionStock.categories.find(x=>x.category===category);
 assert(c?.available===count,"incorrect additional stock: "+category+" actual="+String(c?.available));
}
const periodStock=expansionStock.categories.find(x=>x.category==="period");
assert(periodStock?.candidates?.[0]?.productId==="new-year-fortune" && periodStock?.candidates?.[0]?.commentKeywordFuture==="신년","seasonal SKU and keyword");
const legacyHealth=expansionStock.categories.find(x=>x.category==="health");
assert(legacyHealth?.candidates?.every(p=>p.commentKeywordFuture==="생활" && !p.keywordMatchesPreview)===true,"preserve existing CTA and flag campaign mismatch");
const b=readExpansionEditorialBatches()[0],firstDraft=b.candidates[0];
const usedExpansionSnapshot={...emptyExpansionSnapshot,editorial_count:1,editorial_rows:[{topic_key:"teacher-v3-recurring:"+firstDraft.id,hook:firstDraft.hook,narration_draft:JSON.stringify([firstDraft.hook,firstDraft.answer,firstDraft.example,firstDraft.cta]),source:"teacher-v3-private-plan-only"}]};
assert(inspectExpandedEditorialReview({snapshot:usedExpansionSnapshot,products:expansion.entries}).categories.find(x=>x.category==="period")?.available===3,"used expansion draft must not become available again");
for(const bad of [{...emptyExpansionSnapshot,truncated:true},{...emptyExpansionSnapshot,editorial_count:1}]) {
 let blocked=false;try{inspectExpandedEditorialReview({snapshot:bad,products:expansion.entries})}catch{blocked=true}assert(blocked,"incomplete history must stop");
}
console.log("V3 nine-category editorial review stock: existing five-category originals reused, nine new drafts, exact duplicate history gate; no activation");
