"use server";
import { getCurrentUser } from "../../../lib/supabase/auth";
import { getAccountLifecycle } from "../../../lib/accounts/server";
import { getUserProfile } from "../../../lib/profiles/server";
import { isConversionMemberPilotEnvironment,isConversionMemberPilotAccount } from "../../../lib/purchaseConversion/memberPilot";
import { confirmOwnedMemberPreview,type MemberPreviewRequest,type MemberPreviewResult } from "../../../lib/purchaseConversion/memberPreviewContract";

export async function confirmPilotMemberPreview(input:MemberPreviewRequest):Promise<MemberPreviewResult>{
 if(!isConversionMemberPilotEnvironment(process.env))return {ok:false,reason:"UNAVAILABLE"};
 try{
   const user=await getCurrentUser();
   if(!user||!isConversionMemberPilotAccount(process.env,user.id))return {ok:false,reason:"UNAVAILABLE"};
   if((await getAccountLifecycle(user.id))?.status!=="ACTIVE")return {ok:false,reason:"UNAVAILABLE"};
   const result=await confirmOwnedMemberPreview(input,id=>getUserProfile(id,user.id));
   const current=await getCurrentUser();
   if(current?.id!==user.id||(await getAccountLifecycle(user.id))?.status!=="ACTIVE")return {ok:false,reason:"UNAVAILABLE"};
   return result;
 }catch{return {ok:false,reason:"UNAVAILABLE"};}
}
