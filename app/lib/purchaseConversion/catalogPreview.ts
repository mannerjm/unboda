import {getLaunchProductIds} from "../paidAnalysisTopicConfig";
import {COMPATIBILITY_GUIDE_SLUGS,getCompatibilityPublicGuide,getCompatibilityGuideEntryHref} from "../compatibilityPublicGuides";
import {buildConversionDesignModel} from "./designModel";
import type {ConversionDesignModel} from "./designModel";

export const CONVERSION_CATALOG_PREVIEW_PATH="/internal/purchase-conversion/catalog";
const guides=COMPATIBILITY_GUIDE_SLUGS.map(slug=>getCompatibilityPublicGuide(slug)!);
const ids=[...getLaunchProductIds(),...guides.map(guide=>guide.product.id)];
/** Existing two-person form only. Family types share the existing selector.
 * This is navigation, never permission to create or confirm an order. */
export function getConversionCompatibilityEntryHref(productId:string):string|null{
 const guide=guides.find(item=>item.product.id===productId);
 return guide?getCompatibilityGuideEntryHref(guide):null;
}
/** Read-only catalog route, separate from checkout/registration allowlists.
 * The page must independently authenticate and authorize the named account. */
export function buildConversionCatalogPreviewHref(productId:string,view?:"preview"):string|null{
 if(!ids.includes(productId)|| (view!==undefined&&view!=="preview")||(view==="preview"&&getConversionCompatibilityEntryHref(productId)))return null;
 const q=new URLSearchParams({product:productId});
 if(view)q.set("view",view);
 return CONVERSION_CATALOG_PREVIEW_PATH+"?"+q.toString();
}
export function buildConversionCatalogPreviewModels(seasonalYear:number):ConversionDesignModel[]{
 return ids.flatMap(id=>{
  const model=buildConversionDesignModel(id,id==="new-year-fortune"?seasonalYear:undefined);
  return model?[model]:[];
 });
}
