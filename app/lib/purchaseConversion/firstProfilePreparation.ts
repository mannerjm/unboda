import "server-only";
import {getCurrentUser} from "../supabase/auth";
import {getAccountLifecycle,requireVerifiedEmailAccount} from "../accounts/server";
import {createAdminClient} from "../supabase/admin";
import {createUserProfile,isProfilesSelfConflict,listUserProfiles,getUserProfile} from "../profiles/server";
import {getActiveProfile} from "../profiles/activeServer";
import {isNamedNewSignupTestAccount,getTossConfigForAccount,isTossCheckoutUserAllowed} from "../toss/config";
import {isConversionProductionTestEnvironment,isConversionPilotProduct} from "./memberPilot";
import {openGuestPreview,matchesActiveGuestBirth} from "./productionGuestContinuation";
import {planFirstConversionProfile} from "./firstProfilePlan";
import {buildConversionChart} from "./chartPreview";
import {getProfileFreeAnalysisFoundationStatus,isFreeAnalysisFoundationReady} from "../freeAnalysisEligibility";
import {claimFreeAnalysisResult,completeFreeAnalysisResult,failFreeAnalysisResult,toAnalyzeProfileMetadata} from "../freeAnalysisResults/server";
import {buildFreeAnalysisResponse} from "../freeAnalysisPipeline/server";
import {createEvaluationContext} from "../evaluationContext";
import type {ProfileDto} from "../profiles/types";

export type FirstProfilePreparationResult="ready"|"pending"|"exact-time-required"|"blocked"|"retry";

/** Only the separately designated fresh TEST account may use this explicit
 * registration action. It never edits a profile, overwrites an active
 * selection, grants an entitlement or marks email/NICE as verified. */
export async function prepareFirstConversionProfile(input:{productId:string;token:unknown;consent:boolean;exactTime?:string}):Promise<FirstProfilePreparationResult>{
 if(!input||input.consent!==true||!isConversionProductionTestEnvironment(process.env)||!isConversionPilotProduct(input.productId))return "blocked";
 try{
  const user=await requireVerifiedEmailAccount();
  if(!isNamedNewSignupTestAccount(process.env,user.id)||getTossConfigForAccount(user.id).environment!=="sandbox"||!isTossCheckoutUserAllowed(user.id))return "blocked";
  const intent=openGuestPreview(process.env.SUPABASE_SERVICE_ROLE_KEY,input.token,input.productId);
  if(!intent)return "blocked";
  const authorized=async()=>{
   const current=await getCurrentUser();
   const lifecycle=await getAccountLifecycle(user.id);
   return current?.id===user.id&&lifecycle?.status==="ACTIVE"&&lifecycle.generation===user.account.generation;
  };
  const readPlan=async()=>planFirstConversionProfile(intent,await listUserProfiles(user.id),(await getActiveProfile(user.id))?.id??null,input.exactTime);
  let plan=await readPlan();
  if(plan.kind==="blocked"||plan.kind==="exact-time-required")return plan.kind;
  if(!await authorized())return "blocked";
  if(plan.kind==="create"){
   if(!buildConversionChart(plan.input,input.productId))return "blocked";
   // Unique self constraint makes concurrent clicks converge. A collision
   // must be reviewed again, never resolved by an update.
   try{await createUserProfile(plan.input,user.id);}
   catch(error){if(!isProfilesSelfConflict(error as {code?:string;message?:string}))throw error;}
   plan=await readPlan();
   if(plan.kind!=="reuse")return "blocked";
  }
  const profile=plan.profile;
  if(plan.activate){
   if(!await authorized())return "blocked";
   const owned=await listUserProfiles(user.id);
   if(owned.length!==1||owned[0].id!==profile.id||!matchesActiveGuestBirth(intent,owned[0]))return "blocked";
   // Do not use setActiveProfile's replacing upsert.
   const {error}=await createAdminClient().from("active_profiles").upsert({user_id:user.id,profile_id:profile.id},{onConflict:"user_id",ignoreDuplicates:true});
   if(error)return "retry";
  }
  const currentProfile=async():Promise<ProfileDto|null>=>{
   if(!await authorized())return null;
   const current=await getUserProfile(profile.id,user.id);
   const active=await getActiveProfile(user.id);
   return current&&active?.id===current.id&&current.updatedAt===profile.updatedAt&&matchesActiveGuestBirth(intent,current)?current:null;
  };
  const current=await currentProfile();
  if(!current||!buildConversionChart(current,input.productId))return "blocked";
  if(isFreeAnalysisFoundationReady(await getProfileFreeAnalysisFoundationStatus(user.id,current)))return "ready";
  const evaluationContext=createEvaluationContext();
  const claim=await claimFreeAnalysisResult({userId:user.id,profile:current,evaluationContext});
  if(claim.state==="generating")return "pending";
  if(claim.state==="stale")return "retry";
  if(claim.state==="claimed"){
   try{
    const analysis=await buildFreeAnalysisResponse({profile:toAnalyzeProfileMetadata(current),evaluationDate:evaluationContext.evaluationDate});
    if(!await currentProfile()){
     await failFreeAnalysisResult({record:claim.record,errorCode:"conversion-profile-changed"});
     return "blocked";
    }
    await completeFreeAnalysisResult({record:claim.record,content:analysis});
   }catch{
    await failFreeAnalysisResult({record:claim.record,errorCode:"conversion-foundation-failed"}).catch(()=>{});
    return "retry";
   }
  }
  const fresh=await currentProfile();
  return fresh&&isFreeAnalysisFoundationReady(await getProfileFreeAnalysisFoundationStatus(user.id,fresh))?"ready":"retry";
 }catch{return "retry";}
}
