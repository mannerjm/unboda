"use server";
import {cookies} from "next/headers";
import {getCurrentUser} from "../../../../lib/supabase/auth";
import {requireVerifiedEmailAccount,getAccountLifecycle} from "../../../../lib/accounts/server";
import {getTossConfigForAccount,isTossCheckoutUserAllowed,isNewYearCheckoutAllowed} from "../../../../lib/toss/config";
import {getUserProfile,listUserProfiles} from "../../../../lib/profiles/server";
import {getActiveProfile} from "../../../../lib/profiles/activeServer";
import {isProfileId,toProfileDbGender,toProfileDbCalendarType} from "../../../../lib/profiles/types";
import {createAdminClient} from "../../../../lib/supabase/admin";
import {isPublicConversionGuestJourneyReady,isPublicConversionMemberReady,buildPublicConversionMemberPreviewHref} from "../../../../lib/purchaseConversion/entryReadiness";
import {resolvePublicSignupPreview,clearPublicSignupRecovery} from "../../../../lib/purchaseConversion/publicGuestRecoveryStore";
import {openPublicGuestPreview,PUBLIC_CONVERSION_GUEST_COOKIE,PUBLIC_CONVERSION_BOUND_COOKIE} from "../../../../lib/purchaseConversion/publicGuestRecovery";
import {guestPreviewRevision,planProductionFirstProfile,matchesActiveGuestBirth} from "../../../../lib/purchaseConversion/productionGuestContinuation";
import {preparePublicConversionMemberCheckout} from "../actions";
/** Reuse existing transactional first-profile RPC. Never write without separate
 * readiness proof, verified account, scoped recovery, explicit consent and no owned profiles. */
export async function registerPublicFirstProfile(input:{productId:string;revision:string;consent:boolean;exactTime?:string}):Promise<{ok:true;href:string}|{ok:false}>{
 const blocked={ok:false} as const;
 try{
  if(!input||typeof input.productId!=="string"||input.consent!==true||typeof input.revision!=="string"||!/^[0-9a-f]{64}$/.test(input.revision)||!isPublicConversionGuestJourneyReady(process.env,input.productId))return blocked;
  const current=await getCurrentUser();
  if(!current||!isPublicConversionMemberReady(process.env,current.id,input.productId)||getTossConfigForAccount(current.id).environment!=="production"||!isTossCheckoutUserAllowed(current.id))return blocked;
  if(input.productId==="new-year-fortune"&&!isNewYearCheckoutAllowed(current.id))return blocked;
  const user=await requireVerifiedEmailAccount();if(user.id!==current.id)return blocked;
  const token=await resolvePublicSignupPreview(input.productId);
  if(!token||guestPreviewRevision(token)!==input.revision)return blocked;
  const intent=openPublicGuestPreview(process.env,input.productId,token);if(!intent)return blocked;
  const [owned,active]=await Promise.all([listUserProfiles(user.id),getActiveProfile(user.id)]);
  const plan=planProductionFirstProfile(intent,owned,active,input.consent,input.exactTime,new Date(),"public");
  if(!plan.ok||(await getCurrentUser())?.id!==user.id||!isPublicConversionGuestJourneyReady(process.env,input.productId))return blocked;
  const b=plan.input;
  const {data,error}=await createAdminClient().rpc("register_conversion_first_profile",{p_user:user.id,p_label:b.label,p_date:b.birthDate,p_time:b.birthTime,p_known:b.birthTimeKnown,p_gender:toProfileDbGender(b.gender),p_calendar:toProfileDbCalendarType(b.calendarType),p_leap:b.isLeapMonth});
  if(error||!isProfileId(data))return blocked;
  const profile=await getUserProfile(data,user.id);
  if(!profile||(await getCurrentUser())?.id!==user.id||(await getAccountLifecycle(user.id))?.status!=="ACTIVE"||(await getActiveProfile(user.id))?.id!==data||!matchesActiveGuestBirth(intent,profile))return blocked;
  await clearPublicSignupRecovery(user.id,input.productId);
  const jar=await cookies();jar.delete(PUBLIC_CONVERSION_BOUND_COOKIE);jar.delete(PUBLIC_CONVERSION_GUEST_COOKIE);
  const next=await preparePublicConversionMemberCheckout({productId:input.productId,profileId:profile.id,updatedAt:profile.updatedAt});
  if(next.ok)return {ok:true,href:next.href};
  if(next.reason==="ALREADY_OWNED")return {ok:true,href:next.reportHref};
  const fallback=buildPublicConversionMemberPreviewHref(input.productId,profile.id);
  return {ok:true,href:fallback??"/paid-analysis/"+input.productId};
 }catch{return blocked;}
}
