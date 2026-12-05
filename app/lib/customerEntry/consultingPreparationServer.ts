import { requireVerifiedEmailAccount } from "../accounts/server";
import { requireConsultingAdult } from "../aiConsulting/consultingFoundation";
import { getUserProfile } from "../profiles/server";
import { getActiveProfile } from "../profiles/activeServer";
import { getFreeAnalysisResult } from "../freeAnalysisResults/server";
import { isDirectConsultingPilotEnabled,prepareDirectConsultingContext,directConsultingProfileEngine } from "./consultingPreparation";

/** Preparation only; no live callers yet. No AI calls, credit reservation or order creation. */
export async function prepareAuthenticatedDirectConsulting(userId:string,profileId:string) {
  if(!isDirectConsultingPilotEnabled(process.env,userId))throw new Error("AI_CONSULTING_DIRECT_ENTRY_DISABLED");
  const user=await requireVerifiedEmailAccount();
  if(user.id!==userId)throw new Error("AI_CONSULTING_PROFILE_BOUNDARY_MISMATCH");
  await requireConsultingAdult(userId);
  return prepareDirectConsultingContext(userId,profileId,{
    ...directConsultingProfileEngine,
    loadOwnedProfile:id=>getUserProfile(id,userId),
    loadActiveProfile:()=>getActiveProfile(userId),
    loadFreeResult:id=>getFreeAnalysisResult(userId,id),
  });
}
