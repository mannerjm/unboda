import ProductPrice from "@/app/components/ProductPrice";
import type {Metadata} from "next";
import {notFound,redirect} from "next/navigation";
import {getCurrentUser} from "../../../../lib/supabase/auth";
import {getEmailVerificationState} from "../../../../lib/accounts/server";
import {getActiveProfile} from "../../../../lib/profiles/activeServer";
import {listUserProfiles} from "../../../../lib/profiles/server";
import {getTossConfigForAccount,isTossCheckoutUserAllowed,isNewYearCheckoutAllowed} from "../../../../lib/toss/config";
import {isPublicConversionGuestJourneyReady,isPublicConversionMemberReady,buildPublicConversionMemberPreviewHref} from "../../../../lib/purchaseConversion/entryReadiness";
import {buildCustomerAccountHref} from "../../../../lib/customerEntry/returnTo";
import {buildPublicGuestResumeHref,openPublicGuestPreview} from "../../../../lib/purchaseConversion/publicGuestRecovery";
import {resolvePublicSignupPreview} from "../../../../lib/purchaseConversion/publicGuestRecoveryStore";
import {guestPreviewRevision,planProductionFirstProfile,matchesActiveGuestBirth} from "../../../../lib/purchaseConversion/productionGuestContinuation";
import {buildConversionDesignModel} from "../../../../lib/purchaseConversion/designModel";
import {newYearTargetYear} from "../../../../lib/newYearFortune";
import {getServerAnchorDate,parseAnchorDate} from "../../../../lib/analysisReferencePeriod";
import {ConversionFirstProfileReview} from "../../../../components/purchaseConversion/ConversionFirstProfileReview";
import {registerPublicFirstProfile} from "./actions";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"운보다 · 사주 등록 및 구매 계속하기",robots:{index:false,follow:false}};
export default async function PublicGuestResumePage({params}:{params:Promise<{productId:string}>}){
 const {productId}=await params;
 if(!isPublicConversionGuestJourneyReady(process.env,productId))notFound();
 const model=buildConversionDesignModel(productId,productId==="new-year-fortune"?newYearTargetYear(parseAnchorDate(getServerAnchorDate())):undefined);
 const resume=buildPublicGuestResumeHref(process.env,productId);
 if(!model||!resume||model.kind==="compatibility")notFound();
 const user=await getCurrentUser();if(!user)redirect("/auth/login?returnTo="+encodeURIComponent(resume));
 if(!isPublicConversionMemberReady(process.env,user.id,productId))redirect(model.canonicalPath);
 let live=false;
 try{live=getTossConfigForAccount(user.id).environment==="production"&&isTossCheckoutUserAllowed(user.id)&&(productId!=="new-year-fortune"||isNewYearCheckoutAllowed(user.id));}catch{}
 if(!live)redirect(model.canonicalPath);
 if(!(await getEmailVerificationState())?.emailVerified)return <main className="mx-auto max-w-lg space-y-4 px-4 py-10"><h1 className="text-xl font-black">{model.title}</h1><p>이메일 인증을 완료하면 구매를 계속할 수 있어요.</p><a className="block rounded-xl bg-[#704ad0] p-3 text-center font-bold text-white" href={buildCustomerAccountHref(resume)}>이메일 인증 확인</a></main>;
 const token=await resolvePublicSignupPreview(productId);
 const intent=token?openPublicGuestPreview(process.env,productId,token):null;
 const [owned,active]=await Promise.all([listUserProfiles(user.id),getActiveProfile(user.id)]);
 if(intent&&active&&matchesActiveGuestBirth(intent,active)){const href=buildPublicConversionMemberPreviewHref(productId,active.id);if(href)redirect(href);}
 const firstReview=Boolean(intent&&token&&planProductionFirstProfile(intent,owned,active,true,undefined,new Date(),"public").ok);
 return <main className="mx-auto max-w-lg space-y-4 px-4 py-10 text-[#382052]">
  <section className="space-y-3 rounded-2xl border border-[#e5dcef] bg-[#f0e5fc] p-5"><div className="flex items-center justify-between gap-2"><h1 className="text-xl font-black">{model.title}</h1><p className="font-black"><ProductPrice productId={model.id} amount={model.amount}/></p></div>{firstReview&&intent?<><p className="font-bold">{intent.draft.label}님의 사주</p><p className="text-sm">{intent.draft.calendarType} {intent.draft.birthDate} · {intent.draft.birthTimeKnown?intent.draft.birthTime:"태어난 시간 모름"}</p></>:null}</section>
  {firstReview&&token?<ConversionFirstProfileReview productId={productId} revision={guestPreviewRevision(token)} register={registerPublicFirstProfile}/>:<section className="space-y-3 rounded-2xl border p-5"><p>{owned.length?"기존 사주는 변경하지 않아요. 등록된 사주를 확인하고 상품에서 구매를 계속해 주세요.":"임시 사주를 복원하지 못했어요. 같은 계정으로 인증했는지 확인해 주세요. 임시 보관 시간이 지났다면 마이페이지에서 사주를 등록할 수 있어요."}</p><a className="block rounded-xl border p-3 text-center font-bold" href="/mypage">마이페이지에서 사주 확인</a></section>}
  <a className="block text-center text-sm font-bold" href={model.canonicalPath}>상품으로 돌아가기</a>
 </main>;
}
