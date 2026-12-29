// Read-only check against current commerce and the existing nine-teacher editorial projection.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {getLaunchProductIds} from "../app/lib/paidAnalysisTopicConfig";
import {getPremiumProduct} from "../app/lib/premiumProductRegistry";
import {getTopicTeacher} from "../app/lib/topicTeachers";
import {resolveLaunchPurchasableProduct} from "../app/lib/purchases/products";
import {COMPATIBILITY_GUIDE_SLUGS,getCompatibilityPublicGuide,getCompatibilityPublicGuidePath} from "../app/lib/compatibilityPublicGuides";

const read=(path:string)=>JSON.parse(readFileSync(path,"utf8"));
const snapshot=read("automation/social/instagram-dm-pilot/teacher-campaign-catalog.json");
const prior=read("automation/social/saleable-product-catalog.json");
const teacherByCategory:Record<string,string>={money:"금운",period:"태운",compatibility:"화담"};
const keyword:Record<string,string>={money:"돈",relationship:"연애",career:"직장",social:"사람",health:"생활",growth:"공부",business:"사업",compatibility:"관계",period:"시기"};
const projection=(id:string,category:string,landingPath:string)=>{
  const sale=resolveLaunchPurchasableProduct(id);
  assert(sale.ok && sale.productId===id,"not currently saleable: "+id);
  const teacher=getTopicTeacher(category)?.name??teacherByCategory[category];
  assert(teacher && keyword[category],"unknown teacher: "+category);
  return {id,category,teacher,landingPath,keyword:id==="new-year-fortune"?"신년":keyword[category]};
};
const current=getLaunchProductIds().map(id=>{
  const p=getPremiumProduct(id);
  assert(p && p.id===id,"product missing: "+id);
  return projection(id,p.category,"/paid-analysis/"+id);
});
for(const slug of COMPATIBILITY_GUIDE_SLUGS){
  const guide=getCompatibilityPublicGuide(slug);
  assert(guide && guide.slug===slug,"guide missing: "+slug);
  current.push(projection(guide.product.id,"compatibility",getCompatibilityPublicGuidePath(slug)));
}
assert.equal(snapshot.schemaVersion,1);
assert.equal(snapshot.state,"NINE_TEACHER_CAMPAIGN_REVIEW_ONLY");
assert.equal(snapshot.publicationAllowed,false);
assert.deepEqual(snapshot.products,current,"approved editorial projection no longer matches current commerce");
assert.equal(new Set(current.map(p=>p.id)).size,65);
assert.equal(new Set(current.map(p=>p.landingPath)).size,65);
assert.equal(new Set(current.map(p=>p.teacher)).size,9);
assert.equal(prior.products.length,19);
assert(prior.products.every((p:{id:string})=>current.some(c=>c.id===p.id)),"legacy product missing");
console.log("Instagram teacher campaign catalog: 65/65 current launch products; 9 teachers, existing 19 preserved");
