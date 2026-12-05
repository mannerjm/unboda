import { requireVerifiedEmailAccount } from "../accounts/server";
import { getUserProfile } from "../profiles/server";
import { getActiveProfile } from "../profiles/activeServer";
import { isProfileId, validateProfileInput } from "../profiles/types";
import { getProfileFingerprint } from "../freeAnalysisResults/server";
import { buildVerifiedConsultingChart } from "../aiConsulting/consultingFoundation";
import { EntryFoundationError, prepareFoundation, type EntryPurpose } from "./foundation";

/** Preparation only. Existing purchase, adult, entitlement and question-credit gates remain authoritative. */
export async function prepareProfileFoundation(profileId: string, purpose: EntryPurpose) {
  const user = await requireVerifiedEmailAccount();
  if (!isProfileId(profileId)) throw new EntryFoundationError("PROFILE_REQUIRED");
  return prepareFoundation({
    loadOwnedProfile: id => getUserProfile(id, user.id),
    loadActiveProfile: () => getActiveProfile(user.id),
    validate: profile => validateProfileInput(profile).valid,
    calculate: buildVerifiedConsultingChart,
    fingerprint: getProfileFingerprint,
  }, profileId, purpose);
}
