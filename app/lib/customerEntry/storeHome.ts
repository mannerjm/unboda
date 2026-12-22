import { isCustomerEntryPreparationEnabled } from "./isolation";
import { isProfileId } from "../profiles/types";
import { getPremiumProduct } from "../premiumProductRegistry";
import { resolveLaunchPurchasableProduct } from "../purchases/products";
import type { PriceComparison } from "../priceComparison";
import { getReadablePaidQuestion } from "../premiumQuestionDisplay";
import { getPublicProductPreview } from "../publicProductPreview";
import { getLaunchProductIds } from "../paidAnalysisTopicConfig";
import { COMPATIBILITY_GUIDE_SLUGS,getCompatibilityPublicGuide,getCompatibilityPublicGuidePath } from "../compatibilityPublicGuides";
import { selectSeasonalStoreIds } from "./storeSeason";
import { newYearTargetYear } from "../newYearFortune";
import { getServerAnchorDate, parseAnchorDate } from "../analysisReferencePeriod";
import { isCompatibilityPairProductId,getCompatibilityPairEntryPath } from "../specialAnalysisProducts";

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
/** Fallback editorial pool; not a fixed display order. */
export const STORE_CARD_COUNT=8;
export const STORE_FEATURED_IDS=["new-year-fortune","compatibility-romantic","wealth","relationship","career","study-learning-strategy","business-startup-readiness","yearly-current"] as const;
export type StoreCard=PriceComparison & {id:string;title:string;question:string;href:string;canonicalPath:string;image:{url:string;alt:string}};
const guides=COMPATIBILITY_GUIDE_SLUGS.map(slug=>getCompatibilityPublicGuide(slug)!);
export function getStoreCards(profileId?:string,anchorDate=getServerAnchorDate()):StoreCard[]{
  const profileQuery=isProfileId(profileId)?"?profileId="+encodeURIComponent(profileId):"";
  const year=newYearTargetYear(parseAnchorDate(anchorDate));
  function resolveCard(id:string):StoreCard|undefined{
    const resolved=resolveLaunchPurchasableProduct(id);
    const image=getPublicProductPreview(id,year);
    if(!resolved.ok||resolved.productId!==id||!image)return;
    const guide=guides.find(item=>item.product.id===id);
    if(guide){
      const canonicalPath=getCompatibilityPublicGuidePath(guide.slug);
      // Keep existing selected-profile pair entry, and family guide's explicit relation selector.
      const href=profileQuery&&isCompatibilityPairProductId(id)?getCompatibilityPairEntryPath(id):canonicalPath;
      return {id,title:guide.product.title,question:id==="compatibility-romantic"?"두 사람은 어떤 부분에서 잘 맞을까요?":guide.questions[0],href,canonicalPath,amount:resolved.amount,previousAmount:resolved.previousAmount,discountPercent:resolved.discountPercent,image};
    }
    const product=getPremiumProduct(id);
    if(!product)return;
    const canonicalPath="/paid-analysis/"+id;
    return {id,title:id==="new-year-fortune"?year+"년 신년운세":product.title,question:getReadablePaidQuestion(id,product.description),href:canonicalPath+profileQuery,canonicalPath,amount:resolved.amount,previousAmount:resolved.previousAmount,discountPercent:resolved.discountPercent,image};
  }
  const pool=[...new Set([...STORE_FEATURED_IDS,...getLaunchProductIds(),...guides.map(g=>g.product.id)])];
  const available=new Map(pool.flatMap(id=>{const card=resolveCard(id);return card?[[id,card] as const]:[];}));
  return selectSeasonalStoreIds(anchorDate,id=>available.has(id),pool).map(id=>available.get(id)!);
}
export function getStoreHeroCards(cards:readonly StoreCard[]):StoreCard[]{return cards.slice(0,4);}
