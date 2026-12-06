import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCurrentUser } from "../../../lib/supabase/auth";
import { getAccountLifecycle } from "../../../lib/accounts/server";
import { listUserProfiles } from "../../../lib/profiles/server";
import { isConversionMemberPilotEnvironment,isConversionMemberPilotAccount,MEMBER_PILOT_PATH } from "../../../lib/purchaseConversion/memberPilot";
import { buildConversionDesignModel } from "../../../lib/purchaseConversion/designModel";
import { ConversionIntroDesign,ConversionPreviewDesign } from "../../../components/purchaseConversion/ConversionDesign";

export const dynamic="force-dynamic";
export const revalidate=0;
export const metadata:Metadata={title:"운보다 재물운 격리 검증",robots:{index:false,follow:false}};

/** Read-only, explicitly allowlisted test account route. No account creation,
 * active profile updates, payment, AI generation or guest persistence. */
export default async function WealthMemberPilotPage({searchParams}:{searchParams:Promise<{view?:string}>}){
  if(!isConversionMemberPilotEnvironment(process.env))notFound();
  const user=await getCurrentUser();
  if(!user||!isConversionMemberPilotAccount(process.env,user.id))notFound();
  const lifecycle=await getAccountLifecycle(user.id);
  if(lifecycle?.status!=="ACTIVE")notFound();
  const model=buildConversionDesignModel("wealth");
  if(!model)notFound();
  const {view}=await searchParams;
  if(view!==undefined&&view!=="preview")notFound();
  // Do not fetch or serialize profile data on the introduction screen.
  const profiles=view==="preview"?await listUserProfiles(user.id):undefined;
  return <main className="min-h-screen bg-[#f7f2fc] px-3 py-5 sm:px-6 sm:py-8">
    <div className="mx-auto mb-4 max-w-[760px] rounded-xl border border-[#dac4f2] bg-white p-3 text-sm text-[#382052]">
      격리 테스트 · 허용된 테스트 회원 전용 · 결제 및 저장 기능 미연결
      {view==="preview"?<a href={MEMBER_PILOT_PATH} className="mt-2 block font-bold underline">상품 설명으로 돌아가기</a>:null}
    </div>
    {view==="preview"?<ConversionPreviewDesign model={model} memberProfiles={profiles}/>:<ConversionIntroDesign model={model} pilotPreviewHref={MEMBER_PILOT_PATH+"?view=preview"}/>}
  </main>;
}
