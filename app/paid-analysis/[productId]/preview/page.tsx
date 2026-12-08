import type {Metadata} from "next";
import {notFound} from "next/navigation";
import {getCurrentUser} from "../../../lib/supabase/auth";
import {getPublicConversionMemberProfile} from "../../../lib/purchaseConversion/publicMemberServer";
import {isPublicConversionPreviewProfileMatch} from "../../../lib/purchaseConversion/entryReadiness";
import {buildConversionDesignModel} from "../../../lib/purchaseConversion/designModel";
import {newYearTargetYear} from "../../../lib/newYearFortune";
import {getServerAnchorDate,parseAnchorDate} from "../../../lib/analysisReferencePeriod";
import {ConversionMemberJourney} from "../../../components/purchaseConversion/ConversionMemberJourney";
import {confirmPublicConversionMemberPreview,preparePublicConversionMemberCheckout} from "./actions";
import AppShell from "../../../components/AppShell";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"운보다 · 내 분석 미리보기",robots:{index:false,follow:false}};
/** No public guest recovery, profile write or order creation in this route. */
export default async function PublicMemberConversionPreview({params,searchParams}:{params:Promise<{productId:string}>;searchParams:Promise<{profileId?:string}>}){
 const {productId}=await params;
 const user=await getCurrentUser();
 if(!user)notFound();
 const active=await getPublicConversionMemberProfile(user.id,productId);
 const {profileId}=await searchParams;
 if(!active||!isPublicConversionPreviewProfileMatch(active.id,profileId))notFound();
 const model=buildConversionDesignModel(productId,productId==="new-year-fortune"?newYearTargetYear(parseAnchorDate(getServerAnchorDate())):undefined);
 if(!model||model.kind==="compatibility")notFound();
 const input={productId,profileId:active.id,updatedAt:active.updatedAt};
 const purchase=await preparePublicConversionMemberCheckout(input);
 const ownedHref=purchase.ok===false&&purchase.reason==="ALREADY_OWNED"?purchase.reportHref:undefined;
 return <AppShell activeProfileId={active.id}><main className="min-h-screen bg-[#f7f2fc] px-3 py-5 sm:px-6 sm:py-8">
  <ConversionMemberJourney key={productId+":"+active.id+":"+active.updatedAt} model={model} profile={active} initialOwnedHref={ownedHref} introHref={model.canonicalPath+"?profileId="+encodeURIComponent(active.id)} confirm={confirmPublicConversionMemberPreview} checkout={preparePublicConversionMemberCheckout}/>
 </main></AppShell>;
}
