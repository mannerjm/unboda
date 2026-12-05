import { requireVerifiedEmailAccount } from "../accounts/server";
import { requireConsultingAdult, requireConsultingFoundation } from "../aiConsulting/consultingFoundation";
import { getUserProfile } from "../profiles/server";
import { getActiveProfile } from "../profiles/activeServer";
import { getFreeAnalysisResult } from "../freeAnalysisResults/server";
import { isDirectConsultingPilotEnabled,prepareDirectConsultingContext,directConsultingProfileEngine,resolveConsultingFoundation } from "./consultingPreparation";

/** Authenticated preparation. No model calls, credit reservation or order creation. */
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

/** Legacy path stays authoritative; only missing free-result eligibility can use the isolated pilot. */
export async function requireCustomerConsultingFoundation(userId:string,profileId:string){
  return resolveConsultingFoundation(
    isDirectConsultingPilotEnabled(process.env,userId),
    ()=>requireConsultingFoundation(userId,profileId),
    ()=>prepareAuthenticatedDirectConsulting(userId,profileId),
  );
}
