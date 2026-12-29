"use server";
import {cookies} from "next/headers";
import {getCurrentUser} from "@/app/lib/supabase/auth";
import {getCompatibilityPublicGuide,COMPATIBILITY_GUIDE_SLUGS} from "@/app/lib/compatibilityPublicGuides";
import {getUserProfile} from "@/app/lib/profiles/server";
import {getActiveProfile,setActiveProfile} from "@/app/lib/profiles/activeServer";
import {isProfileId,toProfileDbGender,toProfileDbCalendarType} from "@/app/lib/profiles/types";
import {createAdminClient} from "@/app/lib/supabase/admin";
import {prepareDirectCompatibilityInput} from "@/app/lib/customerEntry/compatibilityPreparation";
import {COMPATIBILITY_GUEST_COOKIE,COMPATIBILITY_GUEST_BOUND_COOKIE,COMPATIBILITY_GUEST_COOKIE_OPTIONS,sealCompatibilityGuest,isCompatibilityGuestReady} from "@/app/lib/purchaseConversion/compatibilityGuestRecovery";
import {compatibilityGuestCheckoutPayload,sameCompatibilityGuestBirth,type CompatibilityGuestRequest} from "@/app/lib/purchaseConversion/compatibilityGuestContract";
import {readCompatibilityGuestForUser} from "@/app/lib/purchaseConversion/compatibilityGuestServer";

export async function beginCompatibilityGuestPurchase(input:CompatibilityGuestRequest&{consent:boolean}):Promise<{ok:true;loginHref:string}|{ok:false}>{
 try{
  if(!input||input.consent!==true||!isCompatibilityGuestReady(process.env)||await getCurrentUser())return {ok:false};
  const guide=COMPATIBILITY_GUIDE_SLUGS.map(getCompatibilityPublicGuide).find(g=>g?.product.id===input.productId);
  if(!guide)return {ok:false};
  const token=sealCompatibilityGuest(process.env,input);if(!token)return {ok:false};
  const jar=await cookies();
  jar.set(COMPATIBILITY_GUEST_COOKIE,token,COMPATIBILITY_GUEST_COOKIE_OPTIONS);
  jar.delete(COMPATIBILITY_GUEST_BOUND_COOKIE);
  return {ok:true,loginHref:"/auth/login?returnTo="+encodeURIComponent("/special-analysis/compatibility/guide/"+guide.slug+"/resume")};
 }catch{return {ok:false};}
}
export async function clearAnonymousCompatibilityGuest():Promise<void>{
 if(!await getCurrentUser())(await cookies()).delete(COMPATIBILITY_GUEST_COOKIE);
}
type ContinueResult={ok:true;href:string;sessionKey:string;payload:object}|{ok:false};
export async function continueCompatibilityGuest(input:{slug:string;revision:string;consent:boolean;profileId?:string}):Promise<ContinueResult>{
 const blocked={ok:false} as const;
 try{
  if(!input||input.consent!==true||!isCompatibilityGuestReady(process.env)||typeof input.revision!=="string"||!/^[0-9a-f]{64}$/.test(input.revision))return blocked;
  const guide=getCompatibilityPublicGuide(input.slug);if(!guide)return blocked;
  const id=guide.product.id;
  const current=await readCompatibilityGuestForUser(id);
  if(!current||current.revision!==input.revision)return blocked;
  const {user,intent,owned,active,matches,isBound}=current;
  const b=intent.checked.mine;
  let profile=active&&sameCompatibilityGuestBirth(b,active)?active:null;
  if(input.profileId!==undefined){
   if(!isProfileId(input.profileId)||!matches.some(p=>p.id===input.profileId))return blocked;
   profile=matches.find(p=>p.id===input.profileId)??null;
  }
  if(!profile){
   // Existing transaction already serializes first-profile creation with other writers.
   // Never create from an unbound cookie, overwrite an existing profile, or make an order.
   if(!isBound||owned.length||active||input.profileId!==undefined||(await getCurrentUser())?.id!==user.id)return blocked;
   const {data,error}=await createAdminClient().rpc("register_conversion_first_profile",{p_user:user.id,p_label:b.label,p_date:b.birthDate,p_time:b.birthTime,p_known:b.birthTimeKnown,p_gender:toProfileDbGender(b.gender),p_calendar:toProfileDbCalendarType(b.calendarType),p_leap:b.isLeapMonth});
   if(error||!isProfileId(data))return blocked;
   profile=await getUserProfile(data,user.id);
  }
  if(!profile||!sameCompatibilityGuestBirth(b,profile)||(await getCurrentUser())?.id!==user.id)return blocked;
  const context=intent.checked.context;
  // Read-only validation using the existing paid compatibility input contract.
  // The actual checkout independently enforces all price, ownership, policy and eligibility checks.
  prepareDirectCompatibilityInput({productId:id,profile,partner:intent.checked.partner,userRole:context.userRole,relationshipKind:context.relationshipKind});
  if((await getActiveProfile(user.id))?.id!==profile.id){
   if(input.profileId!==profile.id)return blocked;
   if(!await setActiveProfile(user.id,profile.id))return blocked;
  }
  const latest=await getUserProfile(profile.id,user.id);
  if(!latest||!sameCompatibilityGuestBirth(b,latest)||(await getActiveProfile(user.id))?.id!==profile.id||(await getCurrentUser())?.id!==user.id)return blocked;
  const handoff=compatibilityGuestCheckoutPayload(id,intent.checked.partner,context);if(!handoff)return blocked;
  return {ok:true,href:"/checkout/"+id+"?profileId="+encodeURIComponent(profile.id),...handoff};
 }catch{return blocked;}
}
/** Called only once the existing checkout session payload has been written in the browser. */
export async function clearCompletedCompatibilityGuest(slug:string,revision:string):Promise<void>{
 const guide=getCompatibilityPublicGuide(slug);if(!guide)return;
 const current=await readCompatibilityGuestForUser(guide.product.id);
 if(!current||current.revision!==revision)return;
 const jar=await cookies();jar.delete(COMPATIBILITY_GUEST_COOKIE);jar.delete(COMPATIBILITY_GUEST_BOUND_COOKIE);
}
