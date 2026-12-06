import type { Metadata } from "next";
import AppShell from "../../../components/AppShell";
import { ConversionPilotCatalog } from "../../../components/purchaseConversion/ConversionPilotCatalog";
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
export default async function WealthMemberPilotPage({searchParams}:{searchParams:Promise<{view?:string;product?:string}>}){
  if(!isConversionMemberPilotEnvironment(process.env))notFound();
  const user=await getCurrentUser();
  if(!user||!isConversionMemberPilotAccount(process.env,user.id))notFound();
  const lifecycle=await getAccountLifecycle(user.id);
  if(lifecycle?.status!=="ACTIVE")notFound();
  const {view,product}=await searchParams;
  const productId=product??"wealth";
  if(productId!=="wealth"&&productId!=="money-shared-finance")notFound();
  const model=buildConversionDesignModel(productId);
  if(!model)notFound();
  const introHref=MEMBER_PILOT_PATH+(productId==="wealth"?"":"?product=money-shared-finance");
  const previewHref=introHref+(productId==="wealth"?"?":"&")+"view=preview";
  if(view!==undefined&&view!=="preview"&&view!=="list")notFound();
  const catalogHref=MEMBER_PILOT_PATH+"?view=list";
  const items=["wealth","money-shared-finance"].flatMap(id=>{const item=buildConversionDesignModel(id);return item?[{model:item,href:MEMBER_PILOT_PATH+(id==="wealth"?"":"?product="+id)}]:[];});
  // Do not fetch or serialize profile data on the introduction screen.
  const profiles=view==="preview"?await listUserProfiles(user.id):undefined;
  return <AppShell purchaseConversionPilot={{catalogHref}}><main className="min-h-screen bg-[#f7f2fc] px-3 py-5 sm:px-6 sm:py-8">
    <div className="mx-auto mb-4 max-w-[760px] rounded-xl border border-[#dac4f2] bg-white p-3 text-sm text-[#382052]">
      테스트 화면입니다. 허용된 테스트 회원만 볼 수 있어요. 아직 결제하거나 정보를 저장할 수 없어요.
      <p className="mt-1">다른 메뉴는 테스트 중에는 열리지 않아요.</p>
    </div>
    {view==="list"?<ConversionPilotCatalog items={items}/>:view==="preview"?<ConversionPreviewDesign model={model} memberProfiles={profiles} pilotIntroHref={introHref}/>:<ConversionIntroDesign model={model} pilotPreviewHref={previewHref} pilotCatalogHref={catalogHref}/>}
  </main></AppShell>;
}
