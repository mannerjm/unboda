"use server";
import {cookies} from "next/headers";
import {getCurrentUser} from "../../../../lib/supabase/auth";
import {isNewYearPublicSaleEnabled} from "../../../../lib/toss/config";
import {isPublicConversionGuestJourneyReady} from "../../../../lib/purchaseConversion/entryReadiness";
import {PUBLIC_CONVERSION_GUEST_COOKIE,PUBLIC_CONVERSION_COOKIE_OPTIONS,sealPublicGuestPreview,buildPublicGuestResumeHref} from "../../../../lib/purchaseConversion/publicGuestRecovery";
import {prepareConversionBirthRecord} from "../../../../lib/purchaseConversion/birthProvenance";
import type {GuestSaveAction} from "../../../../lib/purchaseConversion/guestPilotContract";
export async function savePublicGuestJourney(input:Parameters<GuestSaveAction>[0]):ReturnType<GuestSaveAction>{
 try{
  if(!input||typeof input.productId!=="string"||input.consent!==true||!isPublicConversionGuestJourneyReady(process.env,input.productId)||await getCurrentUser())return {ok:false};
  if(input.productId==="new-year-fortune"&&!isNewYearPublicSaleEnabled())return {ok:false};
  const record=prepareConversionBirthRecord(input.draft,input.productId,new Date(),input.confirmedSolarDate);
  if(!record.valid||record.record.representation!=="as-entered"||record.record.calculationInput.relationshipType!=="self")return {ok:false};
  const token=sealPublicGuestPreview(process.env,input.productId,input.draft,input.confirmedSolarDate);
  const resume=buildPublicGuestResumeHref(process.env,input.productId);
  if(!token||!resume)return {ok:false};
  (await cookies()).set(PUBLIC_CONVERSION_GUEST_COOKIE,token,PUBLIC_CONVERSION_COOKIE_OPTIONS);
  return {ok:true,loginHref:"/auth/login?returnTo="+encodeURIComponent(resume)};
 }catch{return {ok:false};}
}
export async function clearPublicGuestJourney():Promise<void>{
 if(!await getCurrentUser())(await cookies()).delete(PUBLIC_CONVERSION_GUEST_COOKIE);
}
