import assert from "node:assert/strict";
import { prepareDirectCompatibilityInput } from "../app/lib/customerEntry/compatibilityPreparation";
import { resolveAnalysisInputProfileVersion } from "../app/lib/analysisInputSnapshot";
import { type ProfileDto } from "../app/lib/profiles/types";
import { type CompatibilityPartnerInput } from "../app/lib/compatibilityCustomerInput";
import { COMPATIBILITY_ROMANTIC_PRODUCT_ID,COMPATIBILITY_WORKPLACE_PRODUCT_ID,COMPATIBILITY_FRIEND_PRODUCT_ID,COMPATIBILITY_BUSINESS_PRODUCT_ID,COMPATIBILITY_FAMILY_PARENT_CHILD_PRODUCT_ID,COMPATIBILITY_FAMILY_SIBLING_PRODUCT_ID,COMPATIBILITY_FAMILY_OTHER_PRODUCT_ID } from "../app/lib/specialAnalysisProducts";
const profile:ProfileDto={id:"123e4567-e89b-42d3-a456-426614174000",label:"fixture-owner",relationshipType:"self",birthDate:"1990-01-15",birthTime:"12:00",birthTimeKnown:true,gender:"남성",calendarType:"양력",isLeapMonth:false,createdAt:"2026-01-01",updatedAt:"2026-01-01"};
const partner:CompatibilityPartnerInput={label:"fixture-partner",birthDate:"1992-02-11",birthTime:"10:00",birthTimeKnown:true,gender:"여성",calendarType:"음력",isLeapMonth:false};
const cases=[
  {productId:COMPATIBILITY_ROMANTIC_PRODUCT_ID},{productId:COMPATIBILITY_WORKPLACE_PRODUCT_ID},
  {productId:COMPATIBILITY_FRIEND_PRODUCT_ID},{productId:COMPATIBILITY_BUSINESS_PRODUCT_ID},
  {productId:COMPATIBILITY_FAMILY_PARENT_CHILD_PRODUCT_ID,userRole:"parent"},
  {productId:COMPATIBILITY_FAMILY_SIBLING_PRODUCT_ID},
  {productId:COMPATIBILITY_FAMILY_OTHER_PRODUCT_ID,relationshipKind:"grandparent_grandchild",userRole:"grandparent"}
];
let count=0;
for(const item of cases) for(const mine of [true,false]) for(const known of [true,false]) {
  const current={...profile,birthTimeKnown:mine};
  const other={...partner,birthTimeKnown:known,birthTime:known?partner.birthTime:null,...(item.productId===COMPATIBILITY_WORKPLACE_PRODUCT_ID?{workplaceRelation:"peer" as const}:{})};
  const input={...item,profile:current,partner:other,evaluationDate:"2026-12-05"};
  const result=prepareDirectCompatibilityInput(input);
  assert(result.amount>0);
  assert.equal(result.productId,item.productId);
  assert.equal(result.referenceSnapshot.evaluationYear,2026);
  assert.equal(result.referenceSnapshot.mine.birthTimeKnown,mine);
  const target="partner" in result.referenceSnapshot?result.referenceSnapshot.partner:result.referenceSnapshot.familyMember;
  assert.equal(target.birthTimeKnown,known);
  if(!known) assert.equal(target.person.pillars.hour,null);
  if(!mine) assert.equal(result.referenceSnapshot.mine.person.pillars.hour,null);
  assert.equal(resolveAnalysisInputProfileVersion(result.inputSnapshot,current),"current");
  assert.deepEqual(prepareDirectCompatibilityInput(input),result);
  assert.equal(JSON.stringify(result.referenceSnapshot).includes(other.birthDate),false,"raw partner birth date must not be stored in derived compatibility snapshot");
  count++;
}
const base={profile,partner,evaluationDate:"2026-12-05",productId:COMPATIBILITY_ROMANTIC_PRODUCT_ID};
assert.throws(()=>prepareDirectCompatibilityInput({...base,productId:"wealth"}),{name:"DirectCompatibilityInputError"});
assert.throws(()=>prepareDirectCompatibilityInput({...base,profile:{...profile,birthTimeKnown:null}}),/BIRTH_TIME_CONFIRMATION_REQUIRED/);
assert.throws(()=>prepareDirectCompatibilityInput({...base,partner:{...partner,birthDate:"not-a-date"}}),{name:"DirectCompatibilityInputError"});
assert.throws(()=>prepareDirectCompatibilityInput({...base,productId:COMPATIBILITY_WORKPLACE_PRODUCT_ID}),{name:"DirectCompatibilityInputError"});
assert.throws(()=>prepareDirectCompatibilityInput({...base,productId:COMPATIBILITY_FAMILY_PARENT_CHILD_PRODUCT_ID,userRole:"invalid"}),{name:"DirectCompatibilityInputError"});
assert.throws(()=>prepareDirectCompatibilityInput({...base,productId:COMPATIBILITY_FAMILY_OTHER_PRODUCT_ID,relationshipKind:"cousins",userRole:"grandparent"}),{name:"DirectCompatibilityInputError"});
assert.throws(()=>prepareDirectCompatibilityInput({...base,evaluationDate:"2026-02-30"}));
const parent=prepareDirectCompatibilityInput({...base,productId:COMPATIBILITY_FAMILY_PARENT_CHILD_PRODUCT_ID,userRole:"parent"});
const child=prepareDirectCompatibilityInput({...base,productId:COMPATIBILITY_FAMILY_PARENT_CHILD_PRODUCT_ID,userRole:"child"});
assert.notEqual(parent.editionKey,child.editionKey);
const peer=prepareDirectCompatibilityInput({...base,productId:COMPATIBILITY_WORKPLACE_PRODUCT_ID,partner:{...partner,workplaceRelation:"peer"}});
const manager=prepareDirectCompatibilityInput({...base,productId:COMPATIBILITY_WORKPLACE_PRODUCT_ID,partner:{...partner,workplaceRelation:"my_manager"}});
assert.notEqual(peer.editionKey,manager.editionKey);
assert.notEqual(prepareDirectCompatibilityInput(base).editionKey,prepareDirectCompatibilityInput({...base,partner:{...partner,birthDate:"1992-02-12"}}).editionKey);
assert.equal(count,28);
console.log("direct compatibility preparation regression: PASS "+count+" product/profile combinations plus negative and identity cases");
