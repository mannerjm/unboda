import { buildAnalysisInputSnapshot } from "../analysisInputSnapshot";
import { getServerAnchorDate, parseAnchorDate } from "../analysisReferencePeriod";
import { buildPartnerCompatibilitySnapshot, buildProfileCompatibilitySnapshot, validateCompatibilityPartnerInput } from "../compatibilityCustomerInput";
import { buildCompatibilityPaidEditionKey, buildCompatibilityPaidInputSnapshot, parseCompatibilityPaidInputSnapshot } from "../compatibilityPaidAnalysis";
import { buildFamilyParentChildPaidEditionKey, buildFamilyParentChildPaidInputSnapshot, parseFamilyParentChildPaidInputSnapshot } from "../familyCompatibilityPaidAnalysis";
import { buildFamilyOtherPaidEditionKey, buildFamilyOtherPaidInputSnapshot, buildFamilySiblingPaidEditionKey, buildFamilySiblingPaidInputSnapshot, parseFamilyOtherPaidInputSnapshot, parseFamilySiblingPaidInputSnapshot } from "../familyCompatibilityExtendedPaidAnalysis";
import { resolveFamilyOtherRolePair, type FamilyOtherRelationshipKind, type FamilyOtherRole } from "../familyCompatibilityExtended";
import { isProfileId, validateProfileInput, type ProfileDto } from "../profiles/types";
import { resolveLaunchPurchasableProduct } from "../purchases/products";
import { getSpecialAnalysisProduct, isCompatibilityPairProductId, isCompatibilityFamilyParentChildProductId, isCompatibilityFamilySiblingProductId, isCompatibilityFamilyOtherProductId } from "../specialAnalysisProducts";
import { isIsolatedEntryPreparationEnabled } from "./isolation";
import { EntryFoundationError } from "./foundation";

export function isDirectCompatibilityPilotEnabled(env:Record<string,string|undefined>,userId:string):boolean {
  return isIsolatedEntryPreparationEnabled(env) && env.DIRECT_COMPATIBILITY_ENTRY_ENABLED==="true" && isProfileId(userId) && (env.TOSS_REVIEW_ACCOUNT_IDS || "").split(",").some(id=>id.trim().toLowerCase()===userId.toLowerCase());
}
export class DirectCompatibilityInputError extends Error {
  constructor(readonly code: "DIRECT_COMPATIBILITY_UNSUPPORTED"|"DIRECT_COMPATIBILITY_PARTNER_INVALID"|"DIRECT_COMPATIBILITY_ROLE_INVALID"|"DIRECT_COMPATIBILITY_CONTEXT_INVALID", message: string) {
    super(message); this.name="DirectCompatibilityInputError";
  }
}
export type DirectCompatibilityInput = {
  productId: string;
  /** Trusted server-fetched profile only. Callers must check ownership and active selection. */
  profile: ProfileDto;
  partner: unknown;
  relationshipKind?: unknown;
  userRole?: unknown;
  /** Only server-provided clock or deterministic test fixture, never browser-provided. */
  evaluationDate?: string;
};
export function prepareDirectCompatibilityInput(input: DirectCompatibilityInput) {
  const { productId, profile } = input;
  const resolved = resolveLaunchPurchasableProduct(productId);
  if (!resolved.ok || resolved.productId !== productId || !getSpecialAnalysisProduct(productId)) throw new DirectCompatibilityInputError("DIRECT_COMPATIBILITY_UNSUPPORTED","지원하지 않는 궁합 상품입니다.");
  if (!isProfileId(profile.id) || !validateProfileInput(profile).valid) throw new EntryFoundationError("PROFILE_INPUT_INVALID");
  if (typeof profile.birthTimeKnown !== "boolean") throw new EntryFoundationError("BIRTH_TIME_CONFIRMATION_REQUIRED");
  const pair = isCompatibilityPairProductId(productId) ? productId : undefined;
  const validated = validateCompatibilityPartnerInput(input.partner,pair);
  if (!validated.valid) throw new DirectCompatibilityInputError("DIRECT_COMPATIBILITY_PARTNER_INVALID",validated.error);
  const partner = validated.value;
  if (!pair && partner.workplaceRelation !== undefined) throw new DirectCompatibilityInputError("DIRECT_COMPATIBILITY_CONTEXT_INVALID","가족 궁합에 직장 관계를 지정할 수 없습니다.");
  if ((pair || isCompatibilityFamilySiblingProductId(productId)) && (input.userRole !== undefined || input.relationshipKind !== undefined)) throw new DirectCompatibilityInputError("DIRECT_COMPATIBILITY_CONTEXT_INVALID","선택한 상품과 관계 정보가 맞지 않습니다.");
  const evaluationDate = input.evaluationDate ?? getServerAnchorDate();
  const evaluationYear = parseAnchorDate(evaluationDate).year;
  if(evaluationYear<1) throw new DirectCompatibilityInputError("DIRECT_COMPATIBILITY_CONTEXT_INVALID","분석 기준 날짜를 확인해 주세요.");
  const mine = buildProfileCompatibilitySnapshot(profile,evaluationDate);
  const other = buildPartnerCompatibilitySnapshot(partner,evaluationDate);
  if (mine.birthTimeKnown !== profile.birthTimeKnown || other.birthTimeKnown !== partner.birthTimeKnown || (!mine.birthTimeKnown && mine.person.pillars.hour !== null) || (!other.birthTimeKnown && other.person.pillars.hour !== null)) throw new EntryFoundationError("CHART_UNAVAILABLE");
  const base = {evaluationDate,evaluationYear,myProfileLabel:profile.label,mine};
  const family = {...base,familyMemberLabel:partner.label,familyMemberBirthTimeKnown:partner.birthTimeKnown,familyMember:other};
  const order = {productId,amount:resolved.amount,inputSnapshot:buildAnalysisInputSnapshot(profile)};
  if(pair) {
    const referenceSnapshot=parseCompatibilityPaidInputSnapshot(buildCompatibilityPaidInputSnapshot({...base,productId:pair,partnerLabel:partner.label,partnerBirthTimeKnown:partner.birthTimeKnown,partner:other,...(partner.workplaceRelation ? {workplaceRelation:partner.workplaceRelation} : {})}));
    return {...order,editionKey:buildCompatibilityPaidEditionKey(referenceSnapshot),referenceSnapshot};
  }
  if(isCompatibilityFamilyParentChildProductId(productId)) {
    if(input.relationshipKind !== undefined || (input.userRole !== "parent" && input.userRole !== "child")) throw new DirectCompatibilityInputError("DIRECT_COMPATIBILITY_ROLE_INVALID","부모·자녀 관계에서 내 역할을 확인해 주세요.");
    const referenceSnapshot=parseFamilyParentChildPaidInputSnapshot(buildFamilyParentChildPaidInputSnapshot({...family,userRole:input.userRole}));
    return {...order,editionKey:buildFamilyParentChildPaidEditionKey(referenceSnapshot),referenceSnapshot};
  }
  if(isCompatibilityFamilySiblingProductId(productId)) {
    const referenceSnapshot=parseFamilySiblingPaidInputSnapshot(buildFamilySiblingPaidInputSnapshot(family));
    return {...order,editionKey:buildFamilySiblingPaidEditionKey(referenceSnapshot),referenceSnapshot};
  }
  if(isCompatibilityFamilyOtherProductId(productId)) {
    if(typeof input.relationshipKind !== "string" || typeof input.userRole !== "string") throw new DirectCompatibilityInputError("DIRECT_COMPATIBILITY_ROLE_INVALID","가족 관계와 내 역할을 선택해 주세요.");
    const kind=input.relationshipKind as FamilyOtherRelationshipKind;
    const roles=resolveFamilyOtherRolePair(kind,input.userRole as FamilyOtherRole);
    if(!roles) throw new DirectCompatibilityInputError("DIRECT_COMPATIBILITY_ROLE_INVALID","선택한 가족 관계와 역할이 맞지 않습니다.");
    const referenceSnapshot=parseFamilyOtherPaidInputSnapshot(buildFamilyOtherPaidInputSnapshot({...family,relationshipKind:kind,userRole:roles.user,familyMemberRole:roles.familyMember}));
    return {...order,editionKey:buildFamilyOtherPaidEditionKey(referenceSnapshot),referenceSnapshot};
  }
  throw new DirectCompatibilityInputError("DIRECT_COMPATIBILITY_UNSUPPORTED","지원하지 않는 궁합 상품입니다.");
}
