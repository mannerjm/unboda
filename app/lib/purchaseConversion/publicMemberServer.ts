import {getActiveProfile} from "../profiles/activeServer";
import {getAccountLifecycle} from "../accounts/server";
import {getTossConfigForAccount,isTossCheckoutUserAllowed,isNewYearCheckoutAllowed} from "../toss/config";
import {isPublicConversionMemberReady} from "./entryReadiness";

/** Server-only context. No payment, database write or new eligibility grant. */
export async function getPublicConversionMemberProfile(userId:string,productId:string){
 if(!isPublicConversionMemberReady(process.env,userId,productId))return null;
 try{
  if(getTossConfigForAccount(userId).environment!=="production"||!isTossCheckoutUserAllowed(userId))return null;
  if(productId==="new-year-fortune"&&!isNewYearCheckoutAllowed(userId))return null;
  if((await getAccountLifecycle(userId))?.status!=="ACTIVE")return null;
  return await getActiveProfile(userId);
 }catch{return null;}
}
export async function getPublicConversionMemberPreviewHref(userId:string,productId:string,requestedProfileId?:string):Promise<string|undefined>{
 const active=await getPublicConversionMemberProfile(userId,productId);
 if(!active||(requestedProfileId&&requestedProfileId!==active.id))return undefined;
 return "/paid-analysis/"+encodeURIComponent(productId)+"/preview";
}
