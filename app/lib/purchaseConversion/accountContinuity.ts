import { isProfileId, MAX_PROFILES_PER_USER, validateProfileInput, type ProfileDto, type ProfileInput } from "../profiles/types";
import { getAnalysisEditionPolicy } from "../analysisEditionPolicy";

type Decision =
  | { kind: "selected"; profileId: string }
  | { kind: "choose-existing"; profileIds: string[] }
  | { kind: "new-profile-review" }
  | { kind: "blocked"; reason: "PROFILE_REQUIRED" | "PROFILE_INPUT_INVALID" | "BIRTH_TIME_CONFIRMATION_REQUIRED" | "DAEUN_TIME_REQUIRED" | "SELF_PROFILE_CONFLICT" | "PROFILE_LIMIT_REACHED" | "LUNAR_PROVENANCE_UNRESOLVED" | "PRODUCT_UNSUPPORTED" };

/**
 * OFFLINE UX planning only. The owned list must eventually come from an
 * authenticated server session, never from browser-supplied owner IDs.
 * A decision is NOT authorization, a transfer token, or permission to write.
 * Do not mount this module until runtime isolation and recovery are verified.
 */
function usableList(profiles: readonly ProfileDto[]): boolean {
  return profiles.length <= MAX_PROFILES_PER_USER &&
    new Set(profiles.map(p => p.id)).size === profiles.length &&
    profiles.every(p => isProfileId(p.id));
}
function sameBirthAndRelationship(a: ProfileInput,b: ProfileInput): boolean {
  return a.relationshipType === b.relationshipType &&
    a.birthDate === b.birthDate && a.birthTime === b.birthTime &&
    a.birthTimeKnown === b.birthTimeKnown && a.gender === b.gender &&
    a.calendarType === b.calendarType && a.isLeapMonth === b.isLeapMonth;
}
function checkInput(input: ProfileInput,productId: string): Decision | null {
  const policy = getAnalysisEditionPolicy(productId);
  if (!policy) return {kind:"blocked",reason:"PRODUCT_UNSUPPORTED"};
  if (!validateProfileInput(input).valid) return {kind:"blocked",reason:"PROFILE_INPUT_INVALID"};
  if (typeof input.birthTimeKnown !== "boolean") return {kind:"blocked",reason:"BIRTH_TIME_CONFIRMATION_REQUIRED"};
  if (policy === "DAEUN" && !input.birthTimeKnown) return {kind:"blocked",reason:"DAEUN_TIME_REQUIRED"};
  return null;
}
export function planMemberProfileSelection(owned: readonly ProfileDto[], selectedId: string, productId: string): Decision {
  if (!usableList(owned) || !isProfileId(selectedId)) return {kind:"blocked",reason:"PROFILE_REQUIRED"};
  const profile = owned.find(p => p.id === selectedId);
  if (!profile) return {kind:"blocked",reason:"PROFILE_REQUIRED"};
  return checkInput(profile,productId) ?? {kind:"selected",profileId:profile.id};
}
/** Called only on a validated local draft. Even an exact match needs user review. */
export function planGuestProfileReview(owned: readonly ProfileDto[], draft: ProfileInput, productId: string, normalizedFrom?: {birthDate:string;isLeapMonth:boolean}): Decision {
  if (!usableList(owned)) return {kind:"blocked",reason:"PROFILE_REQUIRED"};
  const blocked = checkInput(draft,productId);
  if (blocked) return blocked;
  // The original lunar date is not yet durably represented. No automatic
  // conversion, transfer or reuse is permitted until that contract is resolved.
  if (normalizedFrom) return {kind:"blocked",reason:"LUNAR_PROVENANCE_UNRESOLVED"};
  const matches = owned.filter(p => validateProfileInput(p).valid && sameBirthAndRelationship(p,draft));
  if (matches.length) return {kind:"choose-existing",profileIds:matches.map(p=>p.id)};
  if (draft.relationshipType === "self" && owned.some(p=>p.relationshipType==="self")) return {kind:"blocked",reason:"SELF_PROFILE_CONFLICT"};
  if (owned.length >= MAX_PROFILES_PER_USER) return {kind:"blocked",reason:"PROFILE_LIMIT_REACHED"};
  return {kind:"new-profile-review"};
}
