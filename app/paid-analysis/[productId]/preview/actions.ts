"use server";
import {getCurrentUser} from "../../../lib/supabase/auth";
import {getUserProfile} from "../../../lib/profiles/server";
import {getActiveProfile} from "../../../lib/profiles/activeServer";
import {getPublicConversionMemberProfile} from "../../../lib/purchaseConversion/publicMemberServer";
import {isPublicConversionMemberReady} from "../../../lib/purchaseConversion/entryReadiness";
import {confirmOwnedMemberPreview,type MemberPreviewRequest,type MemberPreviewResult} from "../../../lib/purchaseConversion/memberPreviewContract";
import {preparePublicMemberCheckoutHandoff,type CheckoutHandoffResult} from "../../../lib/purchaseConversion/memberCheckoutContract";
import {prepareDirectProductInput} from "../../../lib/customerEntry/productPreparation";
import {createAdminClient} from "../../../lib/supabase/admin";
import {PAID_ANALYSIS_RESOURCE_TYPE} from "../../../lib/purchases/types";

export async function confirmPublicConversionMemberPreview(input:MemberPreviewRequest):Promise<MemberPreviewResult>{
 const blocked={ok:false,reason:"UNAVAILABLE"} as const;
 try{
  if(!input||typeof input.productId!=="string")return blocked;
  const user=await getCurrentUser();
  if(!user||!(await getPublicConversionMemberProfile(user.id,input.productId)))return blocked;
  const result=await confirmOwnedMemberPreview(input,async id=>{const active=await getActiveProfile(user.id);return active?.id===id?active:null;},new Date(),id=>isPublicConversionMemberReady(process.env,user.id,id));
  if((await getCurrentUser())?.id!==user.id)return blocked;
  const current=await getPublicConversionMemberProfile(user.id,input.productId);
  if(!current)return blocked;
  if(result.ok&&(current.id!==input.profileId||current.updatedAt!==input.updatedAt))return {ok:false,reason:"PROFILE_CHANGED"};
  return result;
 }catch{return blocked;}
}
export async function preparePublicConversionMemberCheckout(input:MemberPreviewRequest):Promise<CheckoutHandoffResult>{
 const blocked={ok:false,reason:"UNAVAILABLE"} as const;
 try{
  if(!input||typeof input.productId!=="string")return blocked;
  const user=await getCurrentUser();
  if(!user||!(await getPublicConversionMemberProfile(user.id,input.productId)))return blocked;
  const result=await preparePublicMemberCheckoutHandoff(input,process.env,user.id,{
   loadOwned:id=>getUserProfile(id,user.id),loadActive:()=>getActiveProfile(user.id),
   checkSale:async(profile,productId)=>{
    const prepared=await prepareDirectProductInput({userId:user.id,profile,productId});
    const {count,error}=await createAdminClient().from("entitlements").select("id",{head:true,count:"exact"}).eq("user_id",user.id).eq("profile_id",profile.id).eq("resource_id",productId).eq("resource_type",PAID_ANALYSIS_RESOURCE_TYPE).eq("analysis_edition_key",prepared.edition.editionKey).eq("is_active",true).or("service_expires_at.is.null,service_expires_at.gt."+new Date().toISOString());
    if(error||count===null)return "blocked";
    return count>0?{ownedEdition:prepared.edition.editionKey}:"ready";
   }
  });
  if((await getCurrentUser())?.id!==user.id)return blocked;
  const current=await getPublicConversionMemberProfile(user.id,input.productId);
  if(!current||current.id!==input.profileId||current.updatedAt!==input.updatedAt)return blocked;
  return result;
 }catch{return blocked;}
}
