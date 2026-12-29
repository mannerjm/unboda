import ProductPrice from "@/app/components/ProductPrice";
import type {Metadata} from "next";
import Link from "next/link";
import {notFound,redirect} from "next/navigation";
import {getCompatibilityPublicGuide,getCompatibilityPublicGuidePath} from "@/app/lib/compatibilityPublicGuides";
import {getCurrentUser} from "@/app/lib/supabase/auth";
import {getEmailVerificationState} from "@/app/lib/accounts/server";
import {buildCustomerAccountHref} from "@/app/lib/customerEntry/returnTo";
import {isCompatibilityGuestReady} from "@/app/lib/purchaseConversion/compatibilityGuestRecovery";
import {readCompatibilityGuestForUser} from "@/app/lib/purchaseConversion/compatibilityGuestServer";
import {CompatibilityGuestResume} from "@/app/components/purchaseConversion/CompatibilityGuestResume";
import {continueCompatibilityGuest,clearCompletedCompatibilityGuest} from "./actions";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"운보다 · 궁합 구매 계속하기",robots:{index:false,follow:false}};
export default async function CompatibilityGuestResumePage({params}:{params:Promise<{slug:string}>}){
 const {slug}=await params,guide=getCompatibilityPublicGuide(slug);
 if(!guide)notFound();
 const canonical=getCompatibilityPublicGuidePath(guide.slug),resume=canonical+"/resume";
 if(!isCompatibilityGuestReady(process.env))redirect(canonical);
 const user=await getCurrentUser();
 if(!user)redirect("/auth/login?returnTo="+encodeURIComponent(resume));
 if(!(await getEmailVerificationState())?.emailVerified)return <main className="mx-auto max-w-lg space-y-4 px-4 py-10"><h1 className="text-xl font-black">{guide.product.title}</h1><p>이메일 인증을 완료하면 구매를 계속할 수 있어요.</p><Link href={buildCustomerAccountHref(resume)} className="block rounded-xl bg-[#704ad0] p-3 text-center font-bold text-white">이메일 인증 확인</Link><Link href={canonical}>상품으로 돌아가기</Link></main>;
 const state=await readCompatibilityGuestForUser(guide.product.id);
 const firstProfile=!!state&&state.isBound&&!state.owned.length&&!state.active;
 const canContinue=!!state&&(firstProfile||state.matches.length>0);
 return <main className="mx-auto max-w-lg space-y-4 px-4 py-10 text-[#382052]">
  <section className="rounded-2xl border border-[#e5dcef] bg-[#f0e5fc] p-5"><div className="flex items-center justify-between gap-2"><h1 className="text-xl font-black">{guide.product.title}</h1><p className="shrink-0 font-black"><ProductPrice price={guide.product}/></p></div></section>
  {state&&canContinue?<CompatibilityGuestResume slug={slug} revision={state.revision} mine={state.intent.checked.mine} partner={state.intent.checked.partner} context={state.intent.checked.context} matches={state.matches.map(p=>({id:p.id,label:p.label}))} activeProfileId={state.active?.id} firstProfile={firstProfile} continuePurchase={continueCompatibilityGuest} clearCompleted={clearCompletedCompatibilityGuest}/>:<section className="space-y-3 rounded-2xl border p-5"><p>임시 보관한 궁합 정보를 복원하지 못했어요. 사주를 입력한 브라우저와 같은 계정인지 확인해 주세요. 임시 보관 시간이 지났거나 저장된 본인 사주가 다르면 마이페이지에서 사주를 확인하고 상품에서 이어갈 수 있어요.</p><Link href="/mypage" className="block rounded-xl border p-3 text-center font-bold">마이페이지에서 사주 확인</Link></section>}
  <Link href={canonical} className="block text-center text-sm font-bold">상품으로 돌아가기</Link>
 </main>;
}
