import { resolveLaunchPurchasableProduct } from "../purchases/products";
import { getPremiumProduct } from "../premiumProductRegistry";
import { getPublicProductPreview } from "../publicProductPreview";
import { getCustomerProductCopy } from "../customerProductCopy";
import { getReadablePaidQuestion } from "../premiumQuestionDisplay";
import { buildPaidAnalysisV4PreviewModel } from "../paidAnalysisV4PreviewModel";
import { getWealthStorefrontCopy } from "../wealthStorefrontCopy";
import { getTopicTeacher } from "../topicTeachers";
import { COMPATIBILITY_GUIDE_SLUGS, getCompatibilityPublicGuide, getCompatibilityPublicGuidePath } from "../compatibilityPublicGuides";

export const CONVERSION_DESIGN_PILOT_ID = "wealth";
export type ConversionDesignModel = {
  id:string; seasonalYear?:number; kind:"topic"|"period"|"compatibility"; category:string;
  title:string; question:string; description:string; amount:number;
  image:{url:string;alt:string}; teacher:string; canonicalPath:string;
  concerns:readonly string[]; lockedTopics:readonly string[];
  disclaimer:string;
};
/** Presentation data only. Not a purchase authorization or profile lookup.
 * Only public, already registered product information can enter this model.
 * Seasonal year must be supplied by the server for the new-year item.
 */
export function buildConversionDesignModel(id:string, seasonalYear?:number):ConversionDesignModel|null {
  const resolved=resolveLaunchPurchasableProduct(id);
  if(!resolved.ok || resolved.productId!==id) return null;
  if(id==="new-year-fortune" && (!Number.isInteger(seasonalYear)||!seasonalYear||seasonalYear<1900||seasonalYear>2200)) return null;
  const image=getPublicProductPreview(id,seasonalYear);
  if(!image) return null;
  const guide=COMPATIBILITY_GUIDE_SLUGS.map(getCompatibilityPublicGuide).find(g=>g?.product.id===id);
  if(guide) return {id,kind:"compatibility",category:"compatibility",title:guide.product.title,
    question:guide.questions[0],description:guide.audience,amount:resolved.amount,image,teacher:"화담",
    canonicalPath:getCompatibilityPublicGuidePath(guide.slug),concerns:guide.questions,lockedTopics:guide.focus,disclaimer:guide.distinction};
  const product=getPremiumProduct(id);
  if(!product) return null;
  const preview=buildPaidAnalysisV4PreviewModel(product);
  if(!preview) return null;
  const copy=getCustomerProductCopy(id);
  const period=product.kind==="PERIOD";
  const teacher=period?"태운":product.category==="money"?"금운":getTopicTeacher(product.category)?.name;
  if(!teacher) return null;
  return {id,seasonalYear:id==="new-year-fortune"?seasonalYear:undefined,kind:period?"period":"topic",category:product.category,
    title:id==="new-year-fortune"?seasonalYear+"년 신년운세":getWealthStorefrontCopy(id)?.title??product.title,
    question:getReadablePaidQuestion(id,product.title),description:copy?.description??product.description,
    amount:resolved.amount,image,teacher,canonicalPath:"/paid-analysis/"+id,
    concerns:copy?.topics??preview.topics.slice(0,3),
    lockedTopics:copy?.topics??preview.topics,
    disclaimer:product.category==="health"?"사주 풀이는 병을 알아내거나 치료하는 일을 대신할 수 없어요.":product.category==="money"||product.category==="business"?"사주 풀이는 참고용이에요. 돈이나 사업에서 어떤 결과가 나올지 약속할 수 없으며 전문가의 상담을 대신할 수 없어요.":"사주 풀이는 참고용이에요. 앞으로 어떤 일이 꼭 일어난다는 뜻은 아니에요."};
}
