import { isCustomerEntryPreparationEnabled } from "./isolation";
import { isProfileId } from "../profiles/types";
import { getPremiumProduct } from "../premiumProductRegistry";
import { resolveLaunchPurchasableProduct } from "../purchases/products";
import { getReadablePaidQuestion } from "../premiumQuestionDisplay";
import { FEATURED_SEARCH_PRODUCTS, getPublicProductPreview } from "../publicProductPreview";
import { newYearTargetYear } from "../newYearFortune";
import { getServerAnchorDate, parseAnchorDate } from "../analysisReferencePeriod";
import { COMPATIBILITY_ROMANTIC_PRODUCT, COMPATIBILITY_ROMANTIC_PRODUCT_ID, getCompatibilityPairEntryPath } from "../specialAnalysisProducts";

/** Presentation-only rollout flag. It never opens a purchase or consultation gate. */
export function isStoreHomeEnabled(env:Record<string,string|undefined>):boolean {
  return env.STORE_HOME_ENABLED==="true" && isCustomerEntryPreparationEnabled(env);
}
export function resolveStoreFreeHref(state:{kind:string;profileId?:string}):string {
  if(state.kind==="guest")return "/guest-saju";
  if(state.kind==="no_profiles"||state.kind==="needs_profile_selection")return "/mypage";
  const id=state.profileId;
  if(!isProfileId(id))return "/mypage";
  if(state.kind==="analysis_complete")return "/result?profileId="+encodeURIComponent(id);
  if(state.kind==="analysis_in_progress")return "/loading?profileId="+encodeURIComponent(id);
  return "/saju";
}
type Category={label:string;icon:string;href:string};
export function buildStoreCategories(existing:readonly Category[],freeHref:string):Category[]{
  return [{label:"무료 사주",icon:"✨",href:freeHref},...existing];
}
/** Editorial selections, not sales or popularity rankings. */
export const STORE_FEATURED_IDS=["new-year-fortune",COMPATIBILITY_ROMANTIC_PRODUCT.id,"wealth","relationship","career","study-learning-strategy","business-startup-readiness","yearly-current"] as const;
export type StoreCard={id:string;title:string;question:string;href:string;amount:number;image:{url:string;alt:string}};
export function getStoreCards(profileId?:string):StoreCard[]{
  const profileQuery=isProfileId(profileId)?"?profileId="+encodeURIComponent(profileId):"";
  return STORE_FEATURED_IDS.flatMap(id=>{
    const resolved=resolveLaunchPurchasableProduct(id);
    const year=newYearTargetYear(parseAnchorDate(getServerAnchorDate()));
    const image=getPublicProductPreview(id,year);
    if(!resolved.ok||resolved.productId!==id||!image)return [];
    if(id===COMPATIBILITY_ROMANTIC_PRODUCT.id)return [{id,title:COMPATIBILITY_ROMANTIC_PRODUCT.title,question:"두 사람은 어떤 부분에서 잘 맞을까요?",href:profileQuery?getCompatibilityPairEntryPath(COMPATIBILITY_ROMANTIC_PRODUCT_ID):FEATURED_SEARCH_PRODUCTS.find(p=>p.id===id)!.path,amount:resolved.amount,image}];
    const product=getPremiumProduct(id);
    if(!product)return [];
    return [{id,title:id==="new-year-fortune"?year+"년 신년운세":product.title,question:getReadablePaidQuestion(id,product.description),href:"/paid-analysis/"+id+profileQuery,amount:resolved.amount,image}];
  });
}
