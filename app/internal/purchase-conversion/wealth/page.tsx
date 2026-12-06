import type { Metadata } from "next";
import AppShell from "../../../components/AppShell";
import { ConversionMemberJourney } from "../../../components/purchaseConversion/ConversionMemberJourney";
import { isConversionCheckoutPilotEnabled } from "../../../lib/purchaseConversion/memberCheckoutContract";
import { ConversionGuestJourney } from "../../../components/purchaseConversion/ConversionGuestJourney";
import { ConversionGuestResume } from "../../../components/purchaseConversion/ConversionGuestResume";
import { ConversionPilotCatalog } from "../../../components/purchaseConversion/ConversionPilotCatalog";
import { notFound } from "next/navigation";
import { getCurrentUser } from "../../../lib/supabase/auth";
import { getAccountLifecycle } from "../../../lib/accounts/server";
import { getActiveProfile } from "../../../lib/profiles/activeServer";
import { isConversionMemberPilotEnvironment,isConversionMemberPilotAccount,MEMBER_PILOT_PATH,conversionPilotHref,conversionPilotLoginHref,isConversionGuestPilotEnvironment,isConversionProductionTestEnvironment } from "../../../lib/purchaseConversion/memberPilot";
import { buildConversionDesignModel } from "../../../lib/purchaseConversion/designModel";
import { confirmPilotMemberPreview,savePilotGuestDraft,resumePilotGuestDraft,preparePilotCheckout,linkPilotGuestCheckout } from "./actions";
import { ConversionIntroDesign,ConversionPreviewDesign } from "../../../components/purchaseConversion/ConversionDesign";

export const dynamic="force-dynamic";
export const revalidate=0;
export const metadata:Metadata={title:"운보다 재물운 격리 검증",robots:{index:false,follow:false}};

/** Production: public read-only guest preview at this unlisted route; authenticated purchase remains named TEST account only. Guest persistence remains staging-only. */
export default async function WealthMemberPilotPage({searchParams}:{searchParams:Promise<{view?:string;product?:string}>}){
  if(!isConversionMemberPilotEnvironment(process.env))notFound();
  const {view,product}=await searchParams;
  const productId=product??"wealth";
  const loginHref=conversionPilotLoginHref(productId,view);
  if(!loginHref)notFound();
  const user=await getCurrentUser();
  const productionTest=isConversionProductionTestEnvironment(process.env);
  const guestEnabled=!productionTest&&isConversionGuestPilotEnvironment(process.env);
  const guestPreview=!user&&productionTest&&view!=="resume";
  const checkoutEnabled=isConversionCheckoutPilotEnabled(process.env);
  if(view==="resume"&&!guestEnabled)notFound();
  if(!user&&!guestPreview&&(!guestEnabled||view==="resume"))return <main className="mx-auto max-w-md space-y-4 px-4 py-12 text-[#382052]"><h1 className="text-2xl font-black">운보다에 로그인해 주세요</h1><p className="text-sm leading-6">테스트 회원으로 로그인하면 보고 있던 상품으로 돌아갈 수 있어요.</p><a className="block rounded-xl bg-[#704ad0] px-4 py-3 text-center font-bold text-white" href={loginHref}>로그인하기</a></main>;
  if(user){
    if(!isConversionMemberPilotAccount(process.env,user.id))notFound();
    const lifecycle=await getAccountLifecycle(user.id);
    if(lifecycle?.status!=="ACTIVE")notFound();
  }
  const model=buildConversionDesignModel(productId);
  if(!model)notFound();
  const introHref=conversionPilotHref(productId)!;
  const previewHref=conversionPilotHref(productId,"preview")!;
  if(view!==undefined&&view!=="preview"&&view!=="list"&&view!=="resume")notFound();
  const catalogHref=MEMBER_PILOT_PATH+"?view=list";
  const items=["wealth","money-shared-finance"].flatMap(id=>{const item=buildConversionDesignModel(id);return item?[{model:item,href:MEMBER_PILOT_PATH+(id==="wealth"?"":"?product="+id)}]:[];});
  // Do not fetch or serialize profile data on the introduction screen.
  const activeProfile=view==="preview"&&user?await getActiveProfile(user.id):undefined;
  const purchaseState=activeProfile&&checkoutEnabled?await preparePilotCheckout({productId,profileId:activeProfile.id,updatedAt:activeProfile.updatedAt}):null;
  const initialOwnedHref=purchaseState?.ok===false&&purchaseState.reason==="ALREADY_OWNED"?purchaseState.reportHref:undefined;
  return <AppShell purchaseConversionPilot={{catalogHref,guest:!user}}><main className="min-h-screen bg-[#f7f2fc] px-3 py-5 sm:px-6 sm:py-8">
    <div className="mx-auto mb-4 max-w-[760px] rounded-xl border border-[#dac4f2] bg-white p-3 text-sm text-[#382052]">
      {guestPreview?"비회원 미리보기 검증 · 실제 결제 없음":checkoutEnabled?"테스트 전용 화면 · 토스 TEST 결제":"테스트 전용 화면 · 실제 결제 없음"}

    </div>
    {view==="list"?<ConversionPilotCatalog items={items}/>:view==="resume"?<ConversionGuestResume key={productId} productId={productId} title={model.title} previewHref={previewHref} resume={resumePilotGuestDraft} linkCheckout={checkoutEnabled&&process.env.PURCHASE_CONVERSION_GUEST_LINK_READY==="true"?linkPilotGuestCheckout:undefined}/>:!user&&(guestEnabled||guestPreview)?<ConversionGuestJourney key={productId} model={model} catalogHref={catalogHref} beginPurchase={guestEnabled?savePilotGuestDraft:undefined}/>:view==="preview"&&user&&activeProfile!==undefined&&checkoutEnabled?<ConversionMemberJourney key={productId+":"+(activeProfile?.id??"none")} model={model} profile={activeProfile} initialOwnedHref={initialOwnedHref} introHref={introHref} confirm={confirmPilotMemberPreview} checkout={preparePilotCheckout}/>:view==="preview"?<ConversionPreviewDesign model={model} activeProfile={activeProfile} pilotIntroHref={introHref} confirmOnServer={user?confirmPilotMemberPreview:undefined}/>:<ConversionIntroDesign model={model} pilotPreviewHref={previewHref} pilotCatalogHref={catalogHref}/>}
  </main></AppShell>;
}
