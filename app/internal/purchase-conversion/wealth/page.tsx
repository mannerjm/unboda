import ProductPrice from "@/app/components/ProductPrice";
import type { Metadata } from "next";
import AppShell from "../../../components/AppShell";
import { ConversionMemberJourney } from "../../../components/purchaseConversion/ConversionMemberJourney";
import { isConversionCheckoutPilotEnabled } from "../../../lib/purchaseConversion/memberCheckoutContract";
import { ConversionGuestJourney } from "../../../components/purchaseConversion/ConversionGuestJourney";
import { ConversionGuestResume } from "../../../components/purchaseConversion/ConversionGuestResume";
import { ConversionPilotCatalog } from "../../../components/purchaseConversion/ConversionPilotCatalog";
import {cookies} from "next/headers";
import {resolveConversionSignupPreview} from "../../../lib/purchaseConversion/signupRecoveryStore";
import NiceAdultVerificationButton from "../../../account/NiceAdultVerificationButton";
import {GUEST_PREVIEW_COOKIE,openGuestPreview,matchesActiveGuestBirth,guestPreviewRevision} from "../../../lib/purchaseConversion/productionGuestContinuation";
import {isConversionFirstProfileReady} from "../../../lib/purchaseConversion/entryReadiness";
import {listUserProfiles} from "../../../lib/profiles/server";
import {ConversionFirstProfileReview} from "../../../components/purchaseConversion/ConversionFirstProfileReview";
import {registerProductionFirstProfile} from "./actions";
import {validateConversionBirthDraft} from "../../../lib/purchaseConversion/birthDraft";
import {buildConversionChart} from "../../../lib/purchaseConversion/chartPreview";
import {getEmailVerificationState,requireVerifiedEmailAccount} from "../../../lib/accounts/server";
import {buildCustomerAccountHref} from "../../../lib/customerEntry/returnTo";
import { notFound,redirect } from "next/navigation";
import { getCurrentUser } from "../../../lib/supabase/auth";
import { getAccountLifecycle } from "../../../lib/accounts/server";
import { getActiveProfile } from "../../../lib/profiles/activeServer";
import { isConversionMemberPilotEnvironment,isConversionMemberPilotAccount,MEMBER_PILOT_PATH,conversionPilotHref,conversionPilotLoginHref,isConversionGuestPilotEnvironment,isConversionProductionTestEnvironment } from "../../../lib/purchaseConversion/memberPilot";
import { buildConversionDesignModel } from "../../../lib/purchaseConversion/designModel";
import { confirmPilotMemberPreview,savePilotGuestDraft,resumePilotGuestDraft,preparePilotCheckout,linkPilotGuestCheckout,saveProductionGuestPreview,clearProductionGuestPreview } from "./actions";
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
  // Production resume is separate from the staging database adapter.
  const previewToken=productionTest&&view==="resume"?await resolveConversionSignupPreview(user,productId):productionTest&&!user&&view==="preview"?(await cookies()).get(GUEST_PREVIEW_COOKIE)?.value:undefined;
  const intent=previewToken?openGuestPreview(process.env.SUPABASE_SERVICE_ROLE_KEY,previewToken,productId):null;
  if(productionTest&&view==="resume"){
    const model=buildConversionDesignModel(productId);if(!model)notFound();
    const back=conversionPilotHref(productId,"preview")!;
    const resume=conversionPilotHref(productId,"resume")!;
    if(!user)redirect(loginHref);
    const emailVerified=(await getEmailVerificationState())?.emailVerified===true;
    // Account-bound recovery deliberately refuses an unverified account.
    // Keep the verification route visible even when no birth intent is readable.
    if(!emailVerified)return <main className="mx-auto max-w-md space-y-4 px-4 py-12 text-[#382052]"><h1 className="text-xl font-black">{model.title}</h1><section className="space-y-3 rounded-2xl border p-5"><h2 className="font-black">이메일을 확인해 주세요</h2><p className="text-sm">인증을 완료하면 이 상품의 구매를 이어갈 수 있어요.</p><a href={buildCustomerAccountHref(resume)} className="block rounded-xl bg-[#704ad0] p-3 text-center font-bold text-white">이메일 인증 확인</a></section></main>;
    const testAccount=isConversionMemberPilotAccount(process.env,user.id);
    if(!testAccount)return <main className="mx-auto max-w-md space-y-4 px-4 py-12 text-[#382052]"><h1 className="text-xl font-black">{model.title}</h1><p>이 구매 과정은 지정된 TEST 계정에서만 검증할 수 있어요. 일반 구매는 기존 상품 화면을 이용해 주세요.</p><a href={"/paid-analysis/"+encodeURIComponent(productId)} className="block rounded-xl bg-[#704ad0] p-3 text-center font-bold text-white">기존 상품 화면으로 이동</a></main>;
    if(!intent)return <main className="mx-auto max-w-md space-y-4 px-4 py-12"><h1 className="text-xl font-black">선택한 상품으로 돌아가기</h1><p>입력한 사주를 복원하지 못했어요. 이메일 인증과 동일한 로그인 계정을 확인해 주세요. 임시 보관 시간이 지났다면 사주를 다시 확인해 주세요.</p><a className="block rounded-xl bg-[#704ad0] p-3 text-center font-bold text-white" href={back}>사주 미리보기 ›</a></main>;
    // Reuse the canonical account bootstrap for a newly verified signup.
    const lifecycle=emailVerified?await requireVerifiedEmailAccount().then(a=>a.id===user.id?a.account:null).catch(()=>null):await getAccountLifecycle(user.id);
    const active=testAccount&&lifecycle?.status==="ACTIVE"?await getActiveProfile(user.id):null;
    const matched=matchesActiveGuestBirth(intent,active);
    const firstProfileReady=testAccount&&isConversionFirstProfileReady(process.env,user.id,productId);
    // A newly saved exact time must be reviewed in the canonical member preview,
    // including retry after a successful registration whose response was lost.
    if(firstProfileReady&&emailVerified&&matched)redirect(back);
    const reviewed=firstProfileReady&&emailVerified&&lifecycle?.status==="ACTIVE"&&!active?validateConversionBirthDraft(intent.draft,productId,new Date(),intent.confirmedSolarDate):null;
    const firstReview=Boolean(previewToken&&reviewed?.valid&&!reviewed.normalizedFrom&&intent.draft.relationshipType==="self"&&(await listUserProfiles(user.id)).length===0);
    const purchase=emailVerified&&matched&&active&&testAccount&&lifecycle?.status==="ACTIVE"?await preparePilotCheckout({productId,profileId:active.id,updatedAt:active.updatedAt}):null;
    const owned=purchase?.ok===false&&purchase.reason==="ALREADY_OWNED"?purchase.reportHref:null;
    if(owned)redirect(owned);
    // The existing checkout enforces eligibility independently. Never bypass NICE.
    if(purchase?.ok&&lifecycle?.paidEligibilityStatus==="VERIFIED_ADULT")redirect(purchase.href);
    return <main className="mx-auto max-w-lg space-y-4 px-4 py-10 text-[#382052]">
      <p className="text-xs font-bold text-[#7951ab]">구매 과정 검증 · 실제 결제는 TEST 계정만 가능</p>
      <section className="space-y-3 rounded-2xl border border-[#e5dcef] bg-[#f0e5fc] p-5"><div className="flex items-center justify-between gap-2"><h1 className="text-xl font-black">{model.title}</h1><p className="font-black"><ProductPrice productId={model.id} amount={model.amount}/></p></div><p className="font-bold">{intent.draft.label}님의 사주</p><p className="text-sm">{intent.draft.calendarType} {intent.draft.birthDate} · {intent.draft.birthTimeKnown?intent.draft.birthTime:"태어난 시간 모름"}</p></section>
      <div className="grid grid-cols-3 gap-2 text-center text-sm font-bold"><p className="rounded-lg bg-[#eee3fa] p-2">{emailVerified?"✓ ":""}이메일 인증</p><p className="rounded-lg bg-[#eee3fa] p-2">{lifecycle?.paidEligibilityStatus==="VERIFIED_ADULT"?"✓ ":""}성인인증</p><p className="rounded-lg bg-[#eee3fa] p-2">결제</p></div>
      {!emailVerified?<section className="space-y-3 rounded-2xl border p-5"><h2 className="font-black">이메일을 확인해 주세요</h2><p className="text-sm">인증을 완료하면 이 상품의 구매를 이어갈 수 있어요.</p><a href={buildCustomerAccountHref(resume)} className="block rounded-xl bg-[#704ad0] p-3 text-center font-bold text-white">이메일 인증 확인</a></section>:lifecycle?.status!=="ACTIVE"?<p role="alert">계정 상태를 확인해 주세요.</p>:firstReview&&previewToken?<ConversionFirstProfileReview productId={productId} revision={guestPreviewRevision(previewToken)} register={registerProductionFirstProfile}/>:lifecycle.paidEligibilityStatus!=="VERIFIED_ADULT"?<section className="space-y-3 rounded-2xl border p-5"><h2 className="font-black">최초 구매 전 본인·성인인증</h2><p className="text-sm">인증을 마치면 이 화면으로 돌아와요.</p><NiceAdultVerificationButton accountStatus={lifecycle.status} emailVerified={emailVerified} eligibilityStatus={lifecycle.paidEligibilityStatus} conversionReturnTo={resume}/></section>:!testAccount?<p className="rounded-xl bg-[#f0e5fc] p-4 text-sm">인증 완료. 이 검증 화면의 실제 결제는 기존 TEST 계정에서만 진행할 수 있어요.</p>:!matched?<p className="rounded-xl bg-[#f0e5fc] p-4 text-sm">입력한 사주와 마이페이지에서 선택한 사주가 달라요. 기존 사주를 바꾸지 않으므로 마이페이지에서 확인해 주세요.</p>:<p role="alert">결제를 준비하지 못했어요. 기존 무료 사주 분석과 구매 조건을 확인해 주세요.</p>}
      {testAccount&&!matched&&!firstReview?<a href="/mypage" className="block rounded-xl border p-3 text-center font-bold">마이페이지에서 사주 확인</a>:null}
      <a href={back} className="block text-center text-sm font-bold">풀이 미리보기로 돌아가기</a>
    </main>;
  }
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
  const restored=intent?validateConversionBirthDraft(intent.draft,productId,new Date(),intent.confirmedSolarDate):null;
  const restoredChart=restored?.valid?buildConversionChart(restored.value,productId):null;
  const initialSelection=intent&&restored?.valid&&restoredChart?{draft:intent.draft,birth:restored.value,chart:restoredChart,confirmedSolarDate:intent.confirmedSolarDate}:undefined;
  const items=["wealth","money-shared-finance"].flatMap(id=>{const item=buildConversionDesignModel(id);return item?[{model:item,href:MEMBER_PILOT_PATH+(id==="wealth"?"":"?product="+id)}]:[];});
  // Do not fetch or serialize profile data on the introduction screen.
  const activeProfile=view==="preview"&&user?await getActiveProfile(user.id):undefined;
  const purchaseState=activeProfile&&checkoutEnabled?await preparePilotCheckout({productId,profileId:activeProfile.id,updatedAt:activeProfile.updatedAt}):null;
  const initialOwnedHref=purchaseState?.ok===false&&purchaseState.reason==="ALREADY_OWNED"?purchaseState.reportHref:undefined;
  return <AppShell purchaseConversionPilot={{catalogHref,guest:!user}}><main className="min-h-screen bg-[#f7f2fc] px-3 py-5 sm:px-6 sm:py-8">
    <div className="mx-auto mb-4 max-w-[760px] rounded-xl border border-[#dac4f2] bg-white p-3 text-sm text-[#382052]">
      {guestPreview?"비회원 구매 과정 검증 · 실제 결제는 TEST 계정만 가능":checkoutEnabled?"테스트 전용 화면 · 토스 TEST 결제":"테스트 전용 화면 · 실제 결제 없음"}

    </div>
    {view==="list"?<>{user?<a href="/internal/purchase-conversion/catalog" className="mx-auto mb-4 block max-w-[760px] rounded-xl border border-[#dac4f2] bg-white p-3 text-center text-sm font-bold text-[#7040ac]">전체 65개 상품 미리보기 검증 ›</a>:null}<ConversionPilotCatalog items={items}/></>:view==="resume"?<ConversionGuestResume key={productId} productId={productId} title={model.title} previewHref={previewHref} resume={resumePilotGuestDraft} linkCheckout={checkoutEnabled&&process.env.PURCHASE_CONVERSION_GUEST_LINK_READY==="true"?linkPilotGuestCheckout:undefined}/>:!user&&(guestEnabled||guestPreview)?<ConversionGuestJourney key={productId} model={model} catalogHref={catalogHref} beginPurchase={guestEnabled?savePilotGuestDraft:productionTest?saveProductionGuestPreview:undefined} initialSelection={initialSelection} clearIntent={productionTest?clearProductionGuestPreview:undefined}/>:view==="preview"&&user&&activeProfile!==undefined&&checkoutEnabled?<ConversionMemberJourney key={productId+":"+(activeProfile?.id??"none")} model={model} profile={activeProfile} initialOwnedHref={initialOwnedHref} introHref={introHref} confirm={confirmPilotMemberPreview} checkout={preparePilotCheckout}/>:view==="preview"?<ConversionPreviewDesign model={model} activeProfile={activeProfile} pilotIntroHref={introHref} confirmOnServer={user?confirmPilotMemberPreview:undefined}/>:<ConversionIntroDesign model={model} pilotPreviewHref={previewHref} pilotCatalogHref={catalogHref}/>}
  </main></AppShell>;
}
