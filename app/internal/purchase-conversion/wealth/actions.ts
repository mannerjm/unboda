"use server";
import {isConversionNewTestAccount} from "../../../lib/toss/config";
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
   const result=await confirmOwnedMemberPreview(input,async id=>{const active=await getActiveProfile(user.id);return active?.id===id?active:null;},new Date(),id=>isConversionPilotProduct(id)||isConversionCatalogCheckoutReady(process.env,user.id,id));
   const current=await getCurrentUser();
   if(current?.id!==user.id||(await getAccountLifecycle(user.id))?.status!=="ACTIVE")return {ok:false,reason:"UNAVAILABLE"};
   if(result.ok&&(await getActiveProfile(user.id))?.id!==input.profileId)return {ok:false,reason:"PROFILE_CHANGED"};
   return result;
 }catch{return {ok:false,reason:"UNAVAILABLE"};}
}

import { cookies } from "next/headers";
import { listUserProfiles } from "../../../lib/profiles/server";
import { isConversionGuestPilotEnvironment,isConversionPilotProduct,conversionPilotLoginHref } from "../../../lib/purchaseConversion/memberPilot";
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
import {isConversionProductionDirectHandoffReady,isConversionFirstProfileReady,isConversionCatalogCheckoutReady} from "../../../lib/purchaseConversion/entryReadiness";
import {requireVerifiedEmailAccount} from "../../../lib/accounts/server";
import {toProfileDbGender,toProfileDbCalendarType} from "../../../lib/profiles/types";
import {getTossConfigForAccount,isTossCheckoutUserAllowed,isNewYearCheckoutAllowed} from "../../../lib/toss/config";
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
    if(productId==="new-year-fortune"&&!isNewYearCheckoutAllowed(user.id))return "blocked";
    const prepared=await prepareDirectProductInput({userId:user.id,profile,productId});
    const {count,error}=await createAdminClient().from("entitlements").select("id",{head:true,count:"exact"}).eq("user_id",user.id).eq("profile_id",profile.id).eq("resource_id",productId).eq("resource_type",PAID_ANALYSIS_RESOURCE_TYPE).eq("analysis_edition_key",prepared.edition.editionKey).eq("is_active",true).or("service_expires_at.is.null,service_expires_at.gt."+new Date().toISOString());
    if(error||count===null)return "blocked";
    if(count>0)return {ownedEdition:prepared.edition.editionKey};
    // Even if this new account has completed free analysis, do not offer
    // a new TEST checkout until its protected order rail is ready. Owned
    // reports remain readable and the original owner's path is unchanged.
    if(isConversionNewTestAccount(process.env,user.id)&&!isConversionProductionDirectHandoffReady(process.env,user.id,productId))return "blocked";
    if(isConversionProductionTestEnvironment(process.env)&&!isFreeAnalysisFoundationReady(await getProfileFreeAnalysisFoundationStatus(user.id,profile))&&!isConversionProductionDirectHandoffReady(process.env,user.id,productId)&&!isConversionCatalogCheckoutReady(process.env,user.id,productId))return "blocked";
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

import {GUEST_PREVIEW_COOKIE,GUEST_PREVIEW_COOKIE_OPTIONS,sealGuestPreview,openGuestPreview,guestPreviewRevision,planProductionFirstProfile} from "../../../lib/purchaseConversion/productionGuestContinuation";
import {conversionPilotHref} from "../../../lib/purchaseConversion/memberPilot";
import {resolveConversionSignupPreview,clearConversionSignupRecovery} from "../../../lib/purchaseConversion/signupRecoveryStore";
import {CONVERSION_SIGNUP_BOUND_COOKIE} from "../../../lib/purchaseConversion/signupRecovery";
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

/** Explicit first-profile registration for the new named TEST account only.
 * RPC must be separately verified and installed before enabling this flag.
 * Never creates a free result, order, entitlement or changes an existing profile. */
export async function registerProductionFirstProfile(input:{productId:string;revision:string;consent:boolean;exactTime?:string}):Promise<{ok:true;href:string}|{ok:false}>{
 const blocked={ok:false} as const;
 try{
  if(!input||!isConversionPilotProduct(input.productId)||input.consent!==true||typeof input.revision!=="string"||!/^[0-9a-f]{64}$/.test(input.revision))return blocked;
  // Check isolation before account bootstrap or any writes.
  if(!isConversionProductionTestEnvironment(process.env)||process.env.PURCHASE_CONVERSION_FIRST_PROFILE_READY!=="true")return blocked;
  const current=await getCurrentUser();
  if(!current||!isConversionFirstProfileReady(process.env,current.id,input.productId))return blocked;
  if(getTossConfigForAccount(current.id).environment!=="sandbox"||!isTossCheckoutUserAllowed(current.id))return blocked;
  const user=await requireVerifiedEmailAccount();
  if(user.id!==current.id)return blocked;
  const jar=await cookies(),token=await resolveConversionSignupPreview(user,input.productId);
  if(!token||guestPreviewRevision(token)!==input.revision)return blocked;
  const intent=openGuestPreview(process.env.SUPABASE_SERVICE_ROLE_KEY,token,input.productId);
  if(!intent)return blocked;
  const [owned,active]=await Promise.all([listUserProfiles(user.id),getActiveProfile(user.id)]);
  const plan=planProductionFirstProfile(intent,owned,active,input.consent,input.exactTime);
  if(!plan.ok)return blocked;
  const b=plan.input;
  const {data,error}=await createAdminClient().rpc("register_conversion_first_profile",{p_user:user.id,p_label:b.label,p_date:b.birthDate,p_time:b.birthTime,p_known:b.birthTimeKnown,p_gender:toProfileDbGender(b.gender),p_calendar:toProfileDbCalendarType(b.calendarType),p_leap:b.isLeapMonth});
  if(error||!isProfileId(data))return blocked;
  const latest=await getCurrentUser(),profile=await getUserProfile(data,user.id);
  if(latest?.id!==user.id||(await getAccountLifecycle(user.id))?.status!=="ACTIVE"||!profile||(await getActiveProfile(user.id))?.id!==data)return blocked;
  const review=planGuestProfileReview([profile],b,input.productId);
  if(review.kind!=="choose-existing"||!review.profileIds.includes(data))return blocked;
  const href=conversionPilotHref(input.productId,"preview");
  if(!href)return blocked;
  await clearConversionSignupRecovery(user.id,input.productId);
  jar.delete(CONVERSION_SIGNUP_BOUND_COOKIE);
  jar.delete(GUEST_PREVIEW_COOKIE);
  // The guest already chose to purchase after viewing the personalized preview.
  // Reuse the canonical ownership/edition/TEST handoff, never create an order
  // here. Checkout still enforces email, NICE, payment terms and confirmation.
  // If preparation is unavailable, keep the saved profile and safe preview.
  const next=await preparePilotCheckout({productId:input.productId,profileId:profile.id,updatedAt:profile.updatedAt});
  return {ok:true,href:next.ok?next.href:href};
 }catch{return blocked;}
}
