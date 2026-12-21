import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { getLaunchProductIds, getPaidAnalysisTopicConfig } from "../app/lib/paidAnalysisTopicConfig";
import { getPremiumProduct } from "../app/lib/premiumProductRegistry";
import { resolveLaunchPurchasableProduct } from "../app/lib/purchases/products";
import { getPublicProductPreview } from "../app/lib/publicProductPreview";
import { buildPaidAnalysisV4PreviewModel } from "../app/lib/paidAnalysisV4PreviewModel";
import { getTopicTeacher } from "../app/lib/topicTeachers";
import { getAnalysisEditionPolicy } from "../app/lib/analysisEditionPolicy";
import { getPremiumAnalysisHref } from "../app/lib/premiumAnalysisNavigation";
import { COMPATIBILITY_GUIDE_SLUGS, getCompatibilityPublicGuide, getCompatibilityPublicGuidePath } from "../app/lib/compatibilityPublicGuides";
import { isCompatibilityPairProductId, getCompatibilityPairEntryPath, getCompatibilityPairReportPath, isCompatibilityFamilyProductId } from "../app/lib/specialAnalysisProducts";
import { newYearTargetYear, isNewYearSalePending } from "../app/lib/newYearFortune";

const profile = "123e4567-e89b-42d3-a456-426614174000";
const read = (path: string) => readFileSync(path, "utf8");
const baseline = new Map(read("docs/purchase-conversion-stage02-catalog-preflight.md").split("\n").filter(line => /^\| [a-z][a-z0-9-]* \| [a-z]+ \|/.test(line)).map(line => {
  const [id, category, title, amount, canonical] = line.split("|").slice(1,6).map(v=>v.trim());
  return [id, {category,title,amount:Number(amount),canonical}] as const;
}));
assert.equal(baseline.size,65);
const verifiedAssets = new Set<string>();
function checkAsset(path: string) {
  assert(/^\/(images|teachers)\/[a-zA-Z0-9._/-]+$/.test(path) && !path.includes(".."), path);
  const bytes = readFileSync("public"+path);
  if(path.endsWith(".webp")) assert(bytes.toString("ascii",0,4)==="RIFF" && bytes.toString("ascii",8,12)==="WEBP",path);
  else if(path.endsWith(".png")) assert(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),path);
  else if(/\.jpe?g$/.test(path)) assert(bytes[0]===255 && bytes[1]===216,path);
  else if(path.endsWith(".svg")) assert(bytes.toString("utf8").includes("<svg"),path);
  else assert.fail("unexpected artwork extension "+path);
  assert(bytes.length>100,path);
  verifiedAssets.add(path);
}
const teacherByCategory: Record<string,[string,string]> = {
  money:["금운","geumun"],career:["도현","dohyeon"],relationship:["연화","yeonhwa"],social:["온결","ongyeol"],
  health:["청온","cheongon"],growth:["문성","munseong"],business:["태산","taesan"],period:["태운","taeun"],
};
const seen = new Set<string>(); let topic=0,period=0,compat=0;
const prices: Record<number,number> = {};
function check(id:string,category:string,title:string,canonical:string,year?:number) {
  assert(!seen.has(id),id); seen.add(id);
  const expected=baseline.get(id); assert(expected,id);
  const resolved=resolveLaunchPurchasableProduct(id); assert(resolved.ok,id);
  assert.equal(resolved.productId,id); assert.equal(resolved.currency,"KRW");
  assert.deepEqual({category,title,amount:resolved.amount,canonical},expected,id);
  prices[resolved.amount]=(prices[resolved.amount]??0)+1;
  const image=getPublicProductPreview(id,year); assert(image && image.alt.trim(),id);
  checkAsset(image.url);
  return image.url;
}
for(const id of getLaunchProductIds()) {
  const product=getPremiumProduct(id); assert(product,id);
  const isPeriod=product.kind==="PERIOD"; const category=isPeriod?"period":product.category;
  const image=check(id,category,product.title,"/paid-analysis/"+id,id==="new-year-fortune"?2027:undefined);
  const teacher=teacherByCategory[category]; assert(teacher,id);
  if(category!=="money" && category!=="period") assert.equal(getTopicTeacher(category)?.name,teacher[0],id);
  checkAsset("/teachers/"+teacher[1]+"-full-v4.webp");
  const model=buildPaidAnalysisV4PreviewModel(product); assert(model,id);
  assert.equal(model.kind,isPeriod?"period":"topic",id);
  assert.equal(model.cards.length,6,id);
  assert(model.topics.length>0 && model.topics.every(v=>v.trim()),id);
  const edition=getAnalysisEditionPolicy(id); assert(edition,id);
  assert.equal(getPremiumAnalysisHref(id,"not_purchased"),"/checkout/"+id);
  assert.equal(getPremiumAnalysisHref(id,"not_purchased",profile),"/checkout/"+id+"?profileId="+profile);
  for(const state of ["none","generating","completed","failed"] as const) assert.equal(getPremiumAnalysisHref(id,state,profile),"/paid-analysis/"+id+"/report?profileId="+profile);
  if(isPeriod){period++; assert(product.purchaseDecision?.analysisScope.length,id);}
  else {topic++; assert(getPaidAnalysisTopicConfig(id)?.purchaseDecision.whatItAnalyzes.length,id);}
  console.log("CATALOG",id,category,teacher[0],edition,image,model.topics.length);
}
for(const slug of COMPATIBILITY_GUIDE_SLUGS) {
  const guide=getCompatibilityPublicGuide(slug); assert(guide,slug);
  const id=guide.product.id;
  const image=check(id,"compatibility",guide.product.title,getCompatibilityPublicGuidePath(slug));
  assert(guide.questions.length>0 && guide.focus.length>0,slug);
  checkAsset("/teachers/hwadam-rose-v2.webp");
  const path=guide.entryPath.split("#")[0];
  assert(existsSync("app"+path+"/page.tsx"),path);
  if(isCompatibilityPairProductId(id)) {
    assert.equal(guide.entryPath,getCompatibilityPairEntryPath(id));
    assert(existsSync("app"+getCompatibilityPairReportPath(id)+"/page.tsx"),id);
  } else assert(isCompatibilityFamilyProductId(id) && guide.isFamily && guide.entryPath.includes("#family-relationship-selector"),id);
  compat++;
  console.log("CATALOG",id,"compatibility","화담","separate relationship edition",image,guide.focus.length);
}
assert.deepEqual([topic,period,compat,seen.size],[50,8,7,65]);
assert.deepEqual(prices,{4900:4,6900:40,11900:8,12900:9,14900:1,19900:2,24900:1});
assert.equal(newYearTargetYear({year:2026,month:12}),2027);
assert.equal(newYearTargetYear({year:2027,month:11}),2028);
assert.notEqual(getPublicProductPreview("new-year-fortune",2027)?.url,getPublicProductPreview("new-year-fortune",2028)?.url);
checkAsset(getPublicProductPreview("new-year-fortune",2028)!.url);
assert(isNewYearSalePending("new-year-fortune")); assert(!isNewYearSalePending("new-year-fortune",true));
assert(!resolveLaunchPurchasableProduct("monthly-12months").ok);
assert(!resolveLaunchPurchasableProduct("unknown-product").ok);
assert(!resolveLaunchPurchasableProduct("").ok);
const detail=read("app/components/CustomerFirstPremiumDetail.tsx");
assert(detail.includes("<WealthTeacherCard")&&detail.includes("<NewYearTeacherCard")&&detail.includes("<TopicTeacherCard"));
assert(read("app/components/MoneySharedFinancePilotDetail.tsx").includes("<WealthTeacherCard"));
assert(read("app/special-analysis/compatibility/PairCompatibilityPage.tsx").includes("<HwadamCompatibilityTeacherCard"));
assert(read("app/special-analysis/compatibility/family/parent-child/page.tsx").includes("<HwadamCompatibilityTeacherCard"));
assert(read("app/components/TeacherPortrait.tsx").includes("${name}-full-v4.webp"));
console.log("purchase conversion catalog: PASS",seen.size,"products,",verifiedAssets.size,"unique artwork/portrait assets; no checkout, database or AI calls");
