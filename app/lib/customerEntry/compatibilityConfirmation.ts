import { isCustomerEntryPaymentEnvironmentAllowed } from "./isolation";
import { assertPaidPurchaseEligibility } from "../accounts/server";
import { getTossConfigForAccount, isTossCheckoutUserAllowed } from "../toss/config";
import { prepareProfileFoundation } from "./server";
import { isDirectCompatibilityPilotEnabled, prepareDirectCompatibilityInput } from "./compatibilityPreparation";
import { getDirectConfirmationSecret, issueDirectConfirmation, verifyDirectConfirmation, DirectOrderChangedError, type ConfirmedOrderExpectation } from "./directOrderContract";
import { isCompatibilityPairProductId, isCompatibilityFamilyParentChildProductId, isCompatibilityFamilySiblingProductId, isCompatibilityFamilyOtherProductId } from "../specialAnalysisProducts";
import { validateCompatibilityPartnerInput } from "../compatibilityCustomerInput";

export class CompatibilityPilotUnavailable extends Error {}
type Payload = {productId:string;profileId:string;compatibilityPartner?:unknown;familyParentChild?:unknown;familyPayload?:unknown};
function record(value:unknown):Record<string,unknown> {
  return value && typeof value==="object" && !Array.isArray(value) ? value as Record<string,unknown> : {};
}
export async function buildVerifiedCompatibilityExpectation(userId:string,input:Payload) {
  const secret=getDirectConfirmationSecret(process.env);
  if (!secret || !isDirectCompatibilityPilotEnabled(process.env,userId) || !isTossCheckoutUserAllowed(userId)) throw new CompatibilityPilotUnavailable();
  const config=getTossConfigForAccount(userId);
  if(!isCustomerEntryPaymentEnvironmentAllowed(process.env,config.environment)) throw new CompatibilityPilotUnavailable();
  await assertPaidPurchaseEligibility(userId);
  const foundation=await prepareProfileFoundation(input.profileId,"product");
  const productId=input.productId;
  const pair=isCompatibilityPairProductId(productId) ? productId : undefined;
  const family=isCompatibilityFamilyParentChildProductId(productId)?record(input.familyParentChild):record(input.familyPayload);
  if(!pair && !isCompatibilityFamilyParentChildProductId(productId) && !isCompatibilityFamilySiblingProductId(productId) && !isCompatibilityFamilyOtherProductId(productId)) throw new CompatibilityPilotUnavailable();
  const partnerValidation=validateCompatibilityPartnerInput(pair?input.compatibilityPartner:family.familyMember,pair);
  if(!partnerValidation.valid) throw new DirectOrderChangedError();
  const partner=partnerValidation.value;
  const prepared=prepareDirectCompatibilityInput({productId,profile:foundation.profile,partner,relationshipKind:pair?undefined:family.relationshipKind,userRole:pair?undefined:family.userRole});
  const expectation:ConfirmedOrderExpectation={userId,profileId:input.profileId,productId,amount:prepared.amount,edition:{editionKey:prepared.editionKey,inputSnapshot:prepared.inputSnapshot,referenceSnapshot:prepared.referenceSnapshot},context:{purpose:"compatibility-v1",partner,profileLabel:foundation.profile.label}};
  return {secret,expectation,profile:foundation.profile,partner,prepared};
}
export async function confirmCompatibilityPurchase(userId:string,input:Payload) {
  const {secret,expectation,profile,partner,prepared}=await buildVerifiedCompatibilityExpectation(userId,input);
  const ref=prepared.referenceSnapshot;
  // The confirmation response is private and ephemeral; no raw partner data in URL, token or DB.
  return {token:issueDirectConfirmation(secret,expectation),summary:{
    mine:{label:profile.label,birthDate:profile.birthDate,birthTimeKnown:profile.birthTimeKnown,birthTime:profile.birthTimeKnown?profile.birthTime:null,calendarType:profile.calendarType,isLeapMonth:profile.isLeapMonth,gender:profile.gender},
    partner,relationship:"relationshipKind" in ref?ref.relationshipKind:ref.relationshipType,userRole:"userRole" in ref?ref.userRole:undefined,familyMemberRole:"familyMemberRole" in ref?ref.familyMemberRole:undefined,amount:prepared.amount,evaluationYear:ref.evaluationYear
  }};
}
export async function verifyCompatibilityPurchase(userId:string,input:Payload,token:unknown) {
  const result=await buildVerifiedCompatibilityExpectation(userId,input);
  if(!verifyDirectConfirmation(result.secret,token,result.expectation)) throw new DirectOrderChangedError();
  return result.expectation;
}
