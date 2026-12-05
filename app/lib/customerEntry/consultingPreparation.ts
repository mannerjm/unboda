import { hasVerifiedConsultingFoundation, buildVerifiedConsultingChart } from "../aiConsulting/consultingFoundation";
import { getProfileFingerprint, type FreeAnalysisResultRecord } from "../freeAnalysisResults/server";
import { isProfileId, validateProfileInput, type ProfileDto } from "../profiles/types";
import { prepareFoundation, type FoundationDependencies } from "./foundation";
import { isIsolatedEntryPreparationEnabled } from "./isolation";

type CurrentChart = ReturnType<typeof buildVerifiedConsultingChart>;
type Dependencies = FoundationDependencies<ProfileDto,CurrentChart> & {
  loadFreeResult: (profileId:string)=>Promise<FreeAnalysisResultRecord|null>;
};
/** Stage 6 pilot only: cannot enable in production, and not a credit checkout permission. */
export function isDirectConsultingPilotEnabled(env:Record<string,string|undefined>,userId:string):boolean {
  return isIsolatedEntryPreparationEnabled(env) && env.DIRECT_AI_ENTRY_ENABLED==="true"
    && isProfileId(userId)
    && (env.TOSS_REVIEW_ACCOUNT_IDS||"").split(",").some(id=>id.trim().toLowerCase()===userId.toLowerCase());
}
/** Read-only context preparation; callers independently authorize adult, ownership and pilot access.
 * Missing or stale free content is not synthesized and never counts as completed free analysis.
 * Direct consultation uses the canonical current chart, not a stored free or historical chart.
 */
export async function prepareDirectConsultingContext(userId:string,profileId:string,deps:Dependencies) {
  if(!isProfileId(userId)||!isProfileId(profileId))throw new Error("AI_CONSULTING_PROFILE_BOUNDARY_MISMATCH");
  const foundation=await prepareFoundation(deps,profileId,"consulting");
  const free=await deps.loadFreeResult(profileId);
  if(free && (free.userId!==userId||free.profileId!==profileId))throw new Error("AI_CONSULTING_PROFILE_BOUNDARY_MISMATCH");
  const verifiedFree=hasVerifiedConsultingFoundation(foundation.profile,free)?free:null;
  const latest=await deps.loadOwnedProfile(profileId);
  if(!latest||latest.id!==profileId||deps.fingerprint(latest)!==foundation.fingerprint||(await deps.loadActiveProfile())?.id!==profileId)throw new Error("AI_CONSULTING_PROFILE_BOUNDARY_MISMATCH");
  const profile=foundation.profile;
  const context={
    foundationSource:verifiedFree?"current_chart_with_verified_free":"current_chart_only",
    birthInputs:{birthDate:profile.birthDate,birthTime:profile.birthTimeKnown===true?profile.birthTime:null,birthTimeKnown:profile.birthTimeKnown,gender:profile.gender,calendarType:profile.calendarType,isLeapMonth:profile.isLeapMonth},
    evaluationDate:foundation.chart.evaluationContext,
    calculatedSaju:foundation.chart,
    freeAnalysis:verifiedFree?.content.freeAnalysis??null,
    storedAnalysisPeriod:verifiedFree?.content.saju.evaluationContext??null,
  };
  return {profile,fingerprint:foundation.fingerprint,chart:foundation.chart,free:verifiedFree,context};
}
export const directConsultingProfileEngine={
  validate:(profile:ProfileDto)=>validateProfileInput(profile).valid,
  calculate:buildVerifiedConsultingChart,
  fingerprint:getProfileFingerprint,
};

/** No fallback on ownership, auth, infrastructure, or any other exception. */
export async function resolveConsultingFoundation<L,D>(pilot:boolean,legacy:()=>Promise<L>,direct:()=>Promise<D>){
  try{return {mode:"legacy" as const,value:await legacy()};}
  catch(error){
    if(!pilot || !(error instanceof Error) || error.message!=="AI_CONSULTING_FREE_ANALYSIS_REQUIRED")throw error;
    return {mode:"direct" as const,value:await direct()};
  }
}
