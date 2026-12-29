import type {Metadata} from "next";
import {notFound,redirect} from "next/navigation";
import {getCurrentUser} from "../../../../lib/supabase/auth";
import {isNewYearPublicSaleEnabled} from "../../../../lib/toss/config";
import {isPublicConversionGuestJourneyReady} from "../../../../lib/purchaseConversion/entryReadiness";
import {buildConversionDesignModel} from "../../../../lib/purchaseConversion/designModel";
import {newYearTargetYear} from "../../../../lib/newYearFortune";
import {getServerAnchorDate,parseAnchorDate} from "../../../../lib/analysisReferencePeriod";
import {getPublicGuestSelection} from "../../../../lib/purchaseConversion/publicGuestSelectionServer";
import {ConversionGuestJourney} from "../../../../components/purchaseConversion/ConversionGuestJourney";
import AppShell from "../../../../components/AppShell";
import {savePublicGuestJourney,clearPublicGuestJourney} from "./actions";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"운보다 · 내 사주 미리보기",robots:{index:false,follow:false}};
export default async function PublicGuestPage({params}:{params:Promise<{productId:string}>}){
 const {productId}=await params;
 if(!isPublicConversionGuestJourneyReady(process.env,productId)||(productId==="new-year-fortune"&&!isNewYearPublicSaleEnabled()))notFound();
 if(await getCurrentUser())redirect("/paid-analysis/"+productId);
 const model=buildConversionDesignModel(productId,productId==="new-year-fortune"?newYearTargetYear(parseAnchorDate(getServerAnchorDate())):undefined);
 if(!model||model.kind==="compatibility")notFound();
 const initialSelection=await getPublicGuestSelection(productId);
 return <AppShell><main className="min-h-screen bg-[#f7f2fc] px-3 py-5 sm:px-6 sm:py-8">
  <ConversionGuestJourney key={productId} model={model} catalogHref={model.canonicalPath} beginPurchase={savePublicGuestJourney} clearIntent={clearPublicGuestJourney} initialSelection={initialSelection} selfOnly/>
 </main></AppShell>;
}
