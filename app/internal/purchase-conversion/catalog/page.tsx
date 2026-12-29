import type {Metadata} from "next";
import {notFound} from "next/navigation";
import AppShell from "../../../components/AppShell";
import {ConversionPilotCatalog} from "../../../components/purchaseConversion/ConversionPilotCatalog";
import {ConversionIntroDesign,ConversionPreviewDesign} from "../../../components/purchaseConversion/ConversionDesign";
import {ConversionMemberJourney} from "../../../components/purchaseConversion/ConversionMemberJourney";
import {isConversionCatalogCheckoutReady} from "../../../lib/purchaseConversion/entryReadiness";
import {confirmPilotMemberPreview,preparePilotCheckout} from "../wealth/actions";
import {getCurrentUser} from "../../../lib/supabase/auth";
import {getAccountLifecycle} from "../../../lib/accounts/server";
import {getActiveProfile} from "../../../lib/profiles/activeServer";
import {isConversionMemberPilotEnvironment,isConversionMemberPilotAccount,MEMBER_PILOT_PATH} from "../../../lib/purchaseConversion/memberPilot";
import {buildConversionCatalogPreviewHref,buildConversionCatalogPreviewModels,getConversionCompatibilityEntryHref,CONVERSION_CATALOG_PREVIEW_PATH} from "../../../lib/purchaseConversion/catalogPreview";
import {newYearTargetYear} from "../../../lib/newYearFortune";
import {getServerAnchorDate,parseAnchorDate} from "../../../lib/analysisReferencePeriod";

export const dynamic="force-dynamic";
export const revalidate=0;
export const metadata:Metadata={title:"운보다 전체 상품 미리보기 검증",robots:{index:false,follow:false}};

/** Named TEST accounts only; default read-only. Original owner checkout
 * expansion is separately gated and never grants the new account more products.
 * Compatibility uses its existing two-person input contract. */
export default async function ConversionCatalogPreviewPage({searchParams}:{searchParams:Promise<{product?:string;view?:string}>}){
 if(!isConversionMemberPilotEnvironment(process.env))notFound();
 const user=await getCurrentUser();
 if(!user||!isConversionMemberPilotAccount(process.env,user.id))notFound();
 if((await getAccountLifecycle(user.id))?.status!=="ACTIVE")notFound();
 const {product,view}=await searchParams;
 if((product!==undefined&&typeof product!=="string")||(view!==undefined&&view!=="preview")||(!product&&view))notFound();
 const year=newYearTargetYear(parseAnchorDate(getServerAnchorDate()));
 const models=buildConversionCatalogPreviewModels(year);
 const model=product?models.find(item=>item.id===product):undefined;
 if(product!==undefined&&!model)notFound();
 if(view==="preview"&&model?.kind==="compatibility")notFound();
 const active=view==="preview"&&model?await getActiveProfile(user.id):undefined;
 const checkoutReady=Boolean(model&&view==="preview"&&isConversionCatalogCheckoutReady(process.env,user.id,model.id));
 const purchaseState=checkoutReady&&active&&model?await preparePilotCheckout({productId:model.id,profileId:active.id,updatedAt:active.updatedAt}):null;
 const ownedHref=purchaseState?.ok===false&&purchaseState.reason==="ALREADY_OWNED"?purchaseState.reportHref:undefined;
 const groups=[{kind:"topic",heading:"심층 분석",category:"50개 상품"},{kind:"period",heading:"기간별 분석",category:"8개 상품"},{kind:"compatibility",heading:"궁합 분석",category:"7개 상품"}] as const;
 return <AppShell purchaseConversionPilot={{catalogHref:CONVERSION_CATALOG_PREVIEW_PATH,guest:false}}><main className="min-h-screen space-y-4 bg-[#f7f2fc] px-3 py-5 sm:px-6 sm:py-8">
  <div className="mx-auto max-w-[760px] space-y-2 rounded-xl border border-[#dac4f2] bg-white p-3 text-sm text-[#382052]">
   <p className="font-bold">{checkoutReady?"기존 지정 TEST 계정 · 토스 TEST 결제 준비":"전체 상품 검증 · 읽기 전용 · 실제 결제 없음"}</p>
   <p>기존 상품 가격과 분석 정보를 사용합니다. 구매 권한은 변경하지 않습니다.</p>
   <a href={MEMBER_PILOT_PATH+"?view=list"} className="font-bold text-[#7040ac] underline">기존 2개 TEST 구매 상품 목록</a>
  </div>
  {!model?groups.map(group=><ConversionPilotCatalog key={group.kind} heading={group.heading} category={group.category} items={models.filter(item=>item.kind===group.kind).map(item=>({model:item,href:buildConversionCatalogPreviewHref(item.id)!}))}/>):view==="preview"?checkoutReady&&active!==undefined?<ConversionMemberJourney key={model.id+":"+(active?.id??"none")} model={model} profile={active} initialOwnedHref={ownedHref} introHref={buildConversionCatalogPreviewHref(model.id)!} confirm={confirmPilotMemberPreview} checkout={preparePilotCheckout}/>:<ConversionPreviewDesign model={model} activeProfile={active} pilotIntroHref={buildConversionCatalogPreviewHref(model.id)!} purchaseNotice="검증용 미리보기 · 이 화면에서는 결제할 수 없어요."/>:<><ConversionIntroDesign model={model} pilotCatalogHref={CONVERSION_CATALOG_PREVIEW_PATH} pilotPreviewHref={model.kind==="compatibility"?getConversionCompatibilityEntryHref(model.id)??undefined:buildConversionCatalogPreviewHref(model.id,"preview")!}/>{model.kind==="compatibility"?<section className="mx-auto max-w-[760px] rounded-xl bg-white p-4 text-sm text-[#382052]"><p className="font-bold">궁합 분석은 두 사람의 사주가 필요해요.</p><p className="mt-2">기존 관계별 궁합 입력 화면을 연결했습니다. 가족 궁합은 기존 관계 선택 메뉴를 이용해 주세요. 이 검증 계정의 추가 결제는 허용하지 않습니다.</p><a className="mt-3 block font-bold text-[#7040ac] underline" href={model.canonicalPath}>기존 궁합 상품 안내 보기</a></section>:null}</>}
 </main></AppShell>;
}
