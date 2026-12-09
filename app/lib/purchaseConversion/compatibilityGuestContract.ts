import {validateConversionBirthDraft,type ConversionBirthDraft} from "./birthDraft";
import {buildConversionChart} from "./chartPreview";
import {buildPartnerCompatibilitySnapshot,validateCompatibilityPartnerInput,type CompatibilityPartnerInput} from "../compatibilityCustomerInput";
import {buildPairPersonalPreview} from "./personalPreview";
import {isCompatibilityPairProductId,isCompatibilityFamilyParentChildProductId,isCompatibilityFamilySiblingProductId,isCompatibilityFamilyOtherProductId,getCompatibilityPairSessionKey,COMPATIBILITY_FAMILY_PARENT_CHILD_SESSION_KEY,COMPATIBILITY_FAMILY_SIBLING_SESSION_KEY,COMPATIBILITY_FAMILY_OTHER_SESSION_KEY,COMPATIBILITY_WORKPLACE_PRODUCT_ID} from "../specialAnalysisProducts";
import {isWorkplaceRelation,WORKPLACE_RELATIONS} from "../workplaceCompatibilityRelation";
import {resolveFamilyOtherRolePair,getFamilyOtherRelationshipLabel,getFamilyOtherRoleLabel,FAMILY_OTHER_RELATIONSHIP_KINDS,type FamilyOtherRelationshipKind,type FamilyOtherRole} from "../familyCompatibilityExtended";
import type {ProfileInput} from "../profiles/types";

export type CompatibilityGuestDraft={draft:ConversionBirthDraft;confirmedSolarDate?:string};
export type CompatibilityGuestContext={workplaceRelation?:string;userRole?:string;relationshipKind?:string};
export type CompatibilityGuestRequest={productId:string;mine:CompatibilityGuestDraft;partner:CompatibilityGuestDraft;context:CompatibilityGuestContext};
export function isGuestCompatibilityProduct(id:string){return isCompatibilityPairProductId(id)||isCompatibilityFamilyParentChildProductId(id)||isCompatibilityFamilySiblingProductId(id)||isCompatibilityFamilyOtherProductId(id);}

export function validateGuestCompatibilityContext(productId:string,value:unknown):CompatibilityGuestContext|null{
 if(!value||typeof value!=="object"||Array.isArray(value)||!isGuestCompatibilityProduct(productId))return null;
 const c=value as CompatibilityGuestContext;
 if(Object.keys(c).some(k=>!["workplaceRelation","userRole","relationshipKind"].includes(k)))return null;
 if(productId===COMPATIBILITY_WORKPLACE_PRODUCT_ID)return isWorkplaceRelation(c.workplaceRelation)&&c.userRole===undefined&&c.relationshipKind===undefined?{workplaceRelation:c.workplaceRelation}:null;
 if(c.workplaceRelation!==undefined)return null;
 if(isCompatibilityFamilyParentChildProductId(productId))return (c.userRole==="parent"||c.userRole==="child")&&c.relationshipKind===undefined?{userRole:c.userRole}:null;
 if(isCompatibilityFamilyOtherProductId(productId)){
  if(typeof c.relationshipKind!=="string"||typeof c.userRole!=="string"||!FAMILY_OTHER_RELATIONSHIP_KINDS.includes(c.relationshipKind as FamilyOtherRelationshipKind)||!resolveFamilyOtherRolePair(c.relationshipKind as FamilyOtherRelationshipKind,c.userRole as FamilyOtherRole))return null;
  return {relationshipKind:c.relationshipKind,userRole:c.userRole};
 }
 return c.userRole===undefined&&c.relationshipKind===undefined?{}:null;
}
export function compatibilityGuestContextLabel(context:CompatibilityGuestContext):string|undefined{
 if(context.workplaceRelation)return WORKPLACE_RELATIONS.find(r=>r.id===context.workplaceRelation)?.label;
 if(context.relationshipKind&&context.userRole)return getFamilyOtherRelationshipLabel(context.relationshipKind as FamilyOtherRelationshipKind)+" · "+getFamilyOtherRoleLabel(context.userRole as FamilyOtherRole);
 if(context.userRole==="parent")return "내 역할: 부모";
 if(context.userRole==="child")return "내 역할: 자녀";
 return undefined;
}
function toPartner(birth:ProfileInput):CompatibilityPartnerInput{
 return {label:birth.label,birthDate:birth.birthDate,birthTimeKnown:birth.birthTimeKnown===true,birthTime:birth.birthTimeKnown?birth.birthTime:null,gender:birth.gender,calendarType:birth.calendarType,isLeapMonth:birth.isLeapMonth};
}
/** Uses the existing natal form and compatibility validators. "wealth" is only the
 * existing non-time-dependent natal calculation policy, never a purchase SKU. */
export function validateCompatibilityGuestRequest(input:CompatibilityGuestRequest,now=new Date()){
 try{
  if(!input||typeof input.productId!=="string"||!isGuestCompatibilityProduct(input.productId)||!input.mine?.draft||!input.partner?.draft)return null;
  const context=validateGuestCompatibilityContext(input.productId,input.context);if(!context)return null;
  if(input.mine.draft.relationshipType!=="self"||input.partner.draft.relationshipType!=="self")return null;
  const mine=validateConversionBirthDraft(input.mine.draft,"wealth",now,input.mine.confirmedSolarDate);
  const other=validateConversionBirthDraft(input.partner.draft,"wealth",now,input.partner.confirmedSolarDate);
  if(!mine.valid||!other.valid||mine.normalizedFrom||other.normalizedFrom)return null;
  const checked=validateCompatibilityPartnerInput({...toPartner(other.value),...(context.workplaceRelation?{workplaceRelation:context.workplaceRelation}:{})},isCompatibilityPairProductId(input.productId)?input.productId:undefined);
  if(!checked.valid)return null;
  const date=new Date(now.getTime()+9*60*60*1000).toISOString().slice(0,10);
  // Reject dates with an ambiguous unknown-time natal signature exactly as the paid compatibility path does.
  const a=buildPartnerCompatibilitySnapshot(toPartner(mine.value),date),b=buildPartnerCompatibilitySnapshot(checked.value,date);
  const myChart=buildConversionChart(mine.value,"wealth",now),partnerChart=buildConversionChart(other.value,"wealth",now);
  if(!myChart||!partnerChart||!Object.keys(myChart.pillars).every(k=>myChart.pillars[k as keyof typeof myChart.pillars]===a.person.pillars[k as keyof typeof myChart.pillars]&&partnerChart.pillars[k as keyof typeof partnerChart.pillars]===b.person.pillars[k as keyof typeof partnerChart.pillars]))return null;
  const reading=buildPairPersonalPreview(input.productId,myChart,partnerChart);if(!reading)return null;
  return {mine:mine.value,partner:checked.value,context,myChart,partnerChart,reading};
 }catch{return null;}
}
export function compatibilityGuestCheckoutPayload(productId:string,partner:CompatibilityPartnerInput,context:CompatibilityGuestContext){
 if(isCompatibilityPairProductId(productId))return {sessionKey:getCompatibilityPairSessionKey(productId),payload:partner};
 if(isCompatibilityFamilyParentChildProductId(productId))return {sessionKey:COMPATIBILITY_FAMILY_PARENT_CHILD_SESSION_KEY,payload:{userRole:context.userRole,familyMember:partner}};
 if(isCompatibilityFamilySiblingProductId(productId))return {sessionKey:COMPATIBILITY_FAMILY_SIBLING_SESSION_KEY,payload:{familyMember:partner}};
 if(isCompatibilityFamilyOtherProductId(productId))return {sessionKey:COMPATIBILITY_FAMILY_OTHER_SESSION_KEY,payload:{relationshipKind:context.relationshipKind,userRole:context.userRole,familyMember:partner}};
 return null;
}
export function sameCompatibilityGuestBirth(a:ProfileInput,b:ProfileInput|null){
 return !!b&&a.relationshipType==="self"&&b.relationshipType==="self"&&a.birthDate===b.birthDate&&a.gender===b.gender&&a.calendarType===b.calendarType&&a.isLeapMonth===b.isLeapMonth&&a.birthTimeKnown===b.birthTimeKnown&&(!a.birthTimeKnown||a.birthTime===b.birthTime);
}
