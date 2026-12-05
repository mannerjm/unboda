import { NextResponse } from "next/server";
import { getCurrentUser } from "@/app/lib/supabase/auth";
import { isProfileId } from "@/app/lib/profiles/types";
import { confirmCompatibilityPurchase, CompatibilityPilotUnavailable } from "@/app/lib/customerEntry/compatibilityConfirmation";
import { DirectCompatibilityInputError } from "@/app/lib/customerEntry/compatibilityPreparation";
export const dynamic="force-dynamic";
const reply=(value:object,status=200)=>NextResponse.json(value,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(request:Request){
  const user=await getCurrentUser();
  if(!user) return reply({error:"로그인이 필요합니다."},401);
  const body=await request.json().catch(()=>null);
  if(!body || typeof body!=="object" || typeof body.productId!=="string" || !isProfileId(body.profileId)) return reply({error:"상품과 분석 대상을 확인해 주세요."},400);
  try {return reply(await confirmCompatibilityPurchase(user.id,{productId:body.productId,profileId:body.profileId,compatibilityPartner:body.compatibilityPartner,familyParentChild:body.familyParentChild,familyPayload:body.familyPayload}));}
  catch(error){if(error instanceof CompatibilityPilotUnavailable)return reply({error:"직접 구매를 이용할 수 없습니다."},403);return reply({error:error instanceof DirectCompatibilityInputError?error.message:"계정 인증 및 두 사람의 사주 정보를 다시 확인해 주세요."},409);}
}
