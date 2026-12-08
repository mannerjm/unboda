import {getLaunchProductIds} from "../paidAnalysisTopicConfig";
import {COMPATIBILITY_GUIDE_SLUGS,getCompatibilityPublicGuide} from "../compatibilityPublicGuides";
import {buildConversionDesignModel} from "./designModel";
import type {ConversionDesignModel} from "./designModel";

export const CONVERSION_CATALOG_PREVIEW_PATH="/internal/purchase-conversion/catalog";
const ids=[...getLaunchProductIds(),...COMPATIBILITY_GUIDE_SLUGS.map(slug=>getCompatibilityPublicGuide(slug)!.product.id)];
/** Read-only catalog route, separate from checkout/registration allowlists.
 * The page must independently authenticate and authorize the named account. */
export function buildConversionCatalogPreviewHref(productId:string,view?:"preview"):string|null{
 if(!ids.includes(productId)|| (view!==undefined&&view!=="preview"))return null;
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
