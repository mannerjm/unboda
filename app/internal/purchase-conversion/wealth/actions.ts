"use server";
import { getCurrentUser } from "../../../lib/supabase/auth";
import { getAccountLifecycle,getEmailVerificationState } from "../../../lib/accounts/server";
import { getUserProfile } from "../../../lib/profiles/server";
import { isConversionMemberPilotEnvironment,isConversionMemberPilotAccount,isConversionProductionTestEnvironment } from "../../../lib/purchaseConversion/memberPilot";
import { confirmOwnedMemberPreview,type MemberPreviewRequest,type MemberPreviewResult } from "../../../lib/purchaseConversion/memberPreviewContract";

export async function confirmPilotMemberPreview(input:MemberPreviewRequest):Promise<MemberPreviewResult>{
 if(!isConversionMemberPilotEnvironment(process.env))return {ok:false,reason:"UNAVAILABLE"};
 try{
   const user=await getCurrentUser();
   if(!user||!isConversionMemberPilotAccount(process.env,user.id))return {ok:false,reason:"UNAVAILABLE"};
   if((await getAccountLifecycle(user.id))?.status!=="ACTIVE")return {ok:false,reason:"UNAVAILABLE"};
   const result=await confirmOwnedMemberPreview(input,async id=>{const active=await getActiveProfile(user.id);return active?.id===id?active:null;});
   const current=await getCurrentUser();
   if(current?.id!==user.id||(await getAccountLifecycle(user.id))?.status!=="ACTIVE")return {ok:false,reason:"UNAVAILABLE"};
   if(result.ok&&(await getActiveProfile(user.id))?.id!==input.profileId)return {ok:false,reason:"PROFILE_CHANGED"};
   return result;
 }catch{return {ok:false,reason:"UNAVAILABLE"};}
}

import { cookies } from "next/headers";
import { listUserProfiles } from "../../../lib/profiles/server";
import { isConversionGuestPilotEnvironment,isConversionPilotProduct,conversionPilotLoginHref,conversionPilotHref } from "../../../lib/purchaseConversion/memberPilot";
import { issuePurchaseContinuation,reviewClaimedPurchaseContinuation,PURCHASE_CONTINUATION_COOKIE,PURCHASE_CONTINUATION_COOKIE_OPTIONS } from "../../../lib/purchaseConversion/purchaseContinuation";
import { insertGuestPilotDraft,claimGuestPilotDraft,linkGuestPilotProfile,loadLinkedGuestPilotDraft } from "../../../lib/purchaseConversion/guestPilotStore";
import type { GuestSaveAction,GuestResumeResult,GuestLinkAction } from "../../../lib/purchaseConversion/guestPilotContract";
export async function savePilotGuestDraft(input:Parameters<GuestSaveAction>[0]):ReturnType<GuestSaveAction>{
 if(!isConversionGuestPilotEnvironment(process.env))return {ok:false};
 try{
   if(!input||input.consent!==true||!isConversionPilotProduct(input.productId)||await getCurrentUser())return {ok:false};
   const loginHref=conversionPilotLoginHref(input.productId,"resume");if(!loginHref)return {ok:false};
   const issued=issuePurchaseContinuation(input.draft,input.productId,new Date(),input.confirmedSolarDate);
   if(!issued.ok)return {ok:false};
   // Do not persist a converted lunar date until original-date durable provenance is ready.
   if(issued.row.birth.representation!=="as-entered")return {ok:false};
   await insertGuestPilotDraft(issued.row);
   (await cookies()).set(PURCHASE_CONTINUATION_COOKIE,issued.credential,PURCHASE_CONTINUATION_COOKIE_OPTIONS);
   return {ok:true,loginHref};
 }catch{return {ok:false};}
}
export async function resumePilotGuestDraft(productId:string):Promise<GuestResumeResult>{
 if(!isConversionGuestPilotEnvironment(process.env)||!isConversionPilotProduct(productId))return {ok:false};
 try{
   const user=await getCurrentUser();
   if(!user||!isConversionMemberPilotAccount(process.env,user.id)||(await getAccountLifecycle(user.id))?.status!=="ACTIVE")return {ok:false};
   const credential=(await cookies()).get(PURCHASE_CONTINUATION_COOKIE)?.value;
   const claimed=await claimGuestPilotDraft(credential,productId,user.id,new Date());
   const linked=!claimed&&process.env.PURCHASE_CONVERSION_GUEST_LINK_READY==="true"?await loadLinkedGuestPilotDraft(credential,productId,user.id,new Date()):null;
   const row=claimed??linked?.row;
   if(!row)return {ok:false};
   const profiles=await listUserProfiles(user.id);
   const review=linked?{ok:true as const,decision:planGuestProfileReview(profiles,row.birth.calculationInput,productId)}:reviewClaimedPurchaseContinuation(row,credential,productId,user.id,profiles,new Date());
   if(!review.ok||review.decision.kind==="selected")return {ok:false};
   if(linked&&(review.decision.kind!=="choose-existing"||!review.decision.profileIds.includes(linked.profileId)))return {ok:false};
   const current=await getCurrentUser();
   if(current?.id!==user.id||(await getAccountLifecycle(user.id))?.status!=="ACTIVE")return {ok:false};
   const {label,birthDate,birthTime,birthTimeKnown,calendarType,isLeapMonth}=row.birth.calculationInput;
   const matches=review.decision.kind==="choose-existing"?profiles.filter(p=>review.decision.kind==="choose-existing"&&review.decision.profileIds.includes(p.id)&&(!linked||p.id===linked.profileId)).map(p=>({id:p.id,label:p.label})):[];
   return {ok:true,birth:{label,birthDate,birthTime,birthTimeKnown,calendarType,isLeapMonth},decision:review.decision.kind,matches};
 }catch{return {ok:false};}
}

import {isConversionCheckoutPilotEnabled,prepareMemberCheckoutHandoff,type CheckoutHandoffResult} from "../../../lib/purchaseConversion/memberCheckoutContract";
import {getProfileFreeAnalysisFoundationStatus,isFreeAnalysisFoundationReady} from "../../../lib/freeAnalysisEligibility";
import {getActiveProfile} from "../../../lib/profiles/activeServer";
import {prepareDirectProductInput} from "../../../lib/customerEntry/productPreparation";
import {getTossConfigForAccount,isTossCheckoutUserAllowed} from "../../../lib/toss/config";
import {createAdminClient} from "../../../lib/supabase/admin";
import {PAID_ANALYSIS_RESOURCE_TYPE} from "../../../lib/purchases/types";
export async function preparePilotCheckout(input:MemberPreviewRequest):Promise<CheckoutHandoffResult>{
 const unavailable={ok:false,reason:"UNAVAILABLE"} as const;
 if(!isConversionCheckoutPilotEnabled(process.env))return unavailable;
 try{
  const user=await getCurrentUser();
  if(!user||!isConversionMemberPilotAccount(process.env,user.id)||(await getAccountLifecycle(user.id))?.status!=="ACTIVE")return unavailable;
  if(getTossConfigForAccount(user.id).environment!=="sandbox"||!isTossCheckoutUserAllowed(user.id))return unavailable;
  const result=await prepareMemberCheckoutHandoff(input,process.env,user.id,{
   loadOwned:id=>getUserProfile(id,user.id),loadActive:()=>getActiveProfile(user.id),
   checkSale:async(profile,productId)=>{
    const prepared=await prepareDirectProductInput({userId:user.id,profile,productId});
    const {count,error}=await createAdminClient().from("entitlements").select("id",{head:true,count:"exact"}).eq("user_id",user.id).eq("profile_id",profile.id).eq("resource_id",productId).eq("resource_type",PAID_ANALYSIS_RESOURCE_TYPE).eq("analysis_edition_key",prepared.edition.editionKey).eq("is_active",true).or("service_expires_at.is.null,service_expires_at.gt."+new Date().toISOString());
    if(error||count===null)return "blocked";
    if(count>0)return {ownedEdition:prepared.edition.editionKey};
    if(isConversionProductionTestEnvironment(process.env)&&!isFreeAnalysisFoundationReady(await getProfileFreeAnalysisFoundationStatus(user.id,profile)))return "blocked";
    return "ready";
   }
  });
  const latest=await getCurrentUser();
  if(latest?.id!==user.id||(await getAccountLifecycle(user.id))?.status!=="ACTIVE")return unavailable;
  return result;
 }catch{return unavailable;}
}

import {isProfileId} from "../../../lib/profiles/types";
import {planGuestProfileReview} from "../../../lib/purchaseConversion/accountContinuity";
export async function linkPilotGuestCheckout(input:Parameters<GuestLinkAction>[0]):ReturnType<GuestLinkAction>{
 if(!isConversionGuestPilotEnvironment(process.env)||!isConversionCheckoutPilotEnabled(process.env)||process.env.PURCHASE_CONVERSION_GUEST_LINK_READY!=="true")return {ok:false};
 try{
  if(!input||!isConversionPilotProduct(input.productId)||(input.profileId!==null&&!isProfileId(input.profileId)))return {ok:false};
  const user=await getCurrentUser();
  if(!user||!isConversionMemberPilotAccount(process.env,user.id)||(await getAccountLifecycle(user.id))?.status!=="ACTIVE"||!(await getEmailVerificationState())?.emailVerified)return {ok:false};
  if(getTossConfigForAccount(user.id).environment!=="sandbox"||!isTossCheckoutUserAllowed(user.id))return {ok:false};
  const credential=(await cookies()).get(PURCHASE_CONTINUATION_COOKIE)?.value;
  const selected=await linkGuestPilotProfile(credential,input.productId,user.id,input.profileId);
  if(!isProfileId(selected))return {ok:false};
  const profile=await getUserProfile(selected,user.id);
  if(!profile)return {ok:false};
  const checkout=await preparePilotCheckout({productId:input.productId,profileId:selected,updatedAt:profile.updatedAt});
  if(!checkout.ok)return {ok:false};
  (await cookies()).delete(PURCHASE_CONTINUATION_COOKIE);
  return {ok:true,href:checkout.href};
 }catch{return {ok:false};}
}

import {GUEST_PREVIEW_COOKIE,GUEST_PREVIEW_COOKIE_OPTIONS,sealGuestPreview} from "../../../lib/purchaseConversion/productionGuestContinuation";
/** Production TEST flow, encrypted cookie only; no profile creation or order. */
export async function saveProductionGuestPreview(input:Parameters<GuestSaveAction>[0]):ReturnType<GuestSaveAction>{
 if(!isConversionProductionTestEnvironment(process.env))return {ok:false};
 try{
  if(!input||input.consent!==true||!isConversionPilotProduct(input.productId)||await getCurrentUser())return {ok:false};
  const loginHref=conversionPilotLoginHref(input.productId,"resume");
  const token=sealGuestPreview(process.env.SUPABASE_SERVICE_ROLE_KEY,input.productId,input.draft,input.confirmedSolarDate);
  if(!loginHref||!token)return {ok:false};
  (await cookies()).set(GUEST_PREVIEW_COOKIE,token,GUEST_PREVIEW_COOKIE_OPTIONS);
  return {ok:true,loginHref};
 }catch{return {ok:false};}
}
export async function clearProductionGuestPreview():Promise<void>{
 if(isConversionProductionTestEnvironment(process.env))(await cookies()).delete(GUEST_PREVIEW_COOKIE);
}

import {prepareFirstConversionProfile,type FirstProfilePreparationResult} from "../../../lib/purchaseConversion/firstProfilePreparation";
export async function prepareProductionFirstProfile(input:{productId:string;consent:boolean;exactTime?:string}):Promise<FirstProfilePreparationResult>{
 if(!input||input.consent!==true||!isConversionPilotProduct(input.productId)||(input.exactTime!==undefined&&typeof input.exactTime!=="string"))return "blocked";
 const token=(await cookies()).get(GUEST_PREVIEW_COOKIE)?.value;
 return prepareFirstConversionProfile({...input,token});
}

import {requireVerifiedEmailAccount} from "../../../lib/accounts/server";
import {isNamedNewSignupTestAccount} from "../../../lib/toss/config";
/** A verified, explicitly designated fresh TEST member can re-enter a lost guest
 * preview in their own session, but may not replace any saved profile. */
export async function saveProductionFirstProfileRecovery(input:Parameters<GuestSaveAction>[0]):ReturnType<GuestSaveAction>{
 if(!isConversionProductionTestEnvironment(process.env)||!input||input.consent!==true||!isConversionPilotProduct(input.productId))return {ok:false};
 try{
  const user=await requireVerifiedEmailAccount();
  if(!isNamedNewSignupTestAccount(process.env,user.id)||getTossConfigForAccount(user.id).environment!=="sandbox"||!isTossCheckoutUserAllowed(user.id))return {ok:false};
  if((await listUserProfiles(user.id)).length!==0||await getActiveProfile(user.id))return {ok:false};
  const token=sealGuestPreview(process.env.SUPABASE_SERVICE_ROLE_KEY,input.productId,input.draft,input.confirmedSolarDate);
  const href=conversionPilotHref(input.productId,"resume");
  if(!token||!href)return {ok:false};
  const current=await requireVerifiedEmailAccount();
  if(current.id!==user.id||current.account.generation!==user.account.generation)return {ok:false};
  (await cookies()).set(GUEST_PREVIEW_COOKIE,token,GUEST_PREVIEW_COOKIE_OPTIONS);
  return {ok:true,loginHref:href};
 }catch{return {ok:false};}
}
