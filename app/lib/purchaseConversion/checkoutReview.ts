import { isProfileId, type ProfileDto } from "../profiles/types";
import { resolveLaunchPurchasableProduct } from "../purchases/products";
import { getAnalysisEditionPolicy } from "../analysisEditionPolicy";
import { resolveAnalysisInputProfileVersion } from "../analysisInputSnapshot";
import type { ResolvedAnalysisEditionForOrder } from "../analysisEditionForOrder";
import { buildEntryReturnPath } from "../customerEntry/returnTo";
import { issueDirectConfirmation, verifyDirectConfirmation, getDirectConfirmationSecret } from "../customerEntry/directOrderContract";
import { isIsolatedEntryPreparationEnabled, isDirectEntryAccountEnabled } from "../customerEntry/isolation";
import { planMemberProfileSelection } from "./accountContinuity";
import { buildConversionChart } from "./chartPreview";

type TrustedCheckoutState = {
  userId:string|null;
  activeProfileId:string|null;
  profile:ProfileDto|null;
  productId:string;
  edition:ResolvedAnalysisEditionForOrder|null;
  /** Result of existing server-side sale/eligibility/entitlement checks, not client flags. */
  saleAllowed:boolean;
  accountEligible:boolean;
  alreadyOwned:boolean;
};
type BlockReason="ISOLATION_REQUIRED"|"AUTH_REQUIRED"|"PROFILE_REQUIRED"|"PROFILE_CHANGED"|"PRODUCT_UNSUPPORTED"|"SALE_UNAVAILABLE"|"ACCOUNT_INELIGIBLE"|"ALREADY_OWNED"|"EDITION_UNAVAILABLE"|"CONFIRMATION_CHANGED";
type Block={ok:false;reason:BlockReason};
const blocked=(reason:BlockReason):Block=>({ok:false,reason});

/**
 * Offline integration seam, never mount directly from a live route.
 * State MUST be assembled by existing server ownership/active-profile, eligibility,
 * launch-sale, exact-edition entitlement and edition-resolution services, then freshly
 * reloaded on confirmation. The booleans are not authorization themselves.
 * Never forward this token as a substitute for checkout's own direct confirmation.
 * No session/DB/provider calls here, no order creation or automatic profile switch.
 */
function prepare(state:TrustedCheckoutState,env:Record<string,string|undefined>,now:number){
  const secret=getDirectConfirmationSecret(env);
  if(!secret||!isIsolatedEntryPreparationEnabled(env)||env.CUSTOMER_ENTRY_PUBLIC_ENABLED==="true"||env.DIRECT_PRODUCT_ENTRY_ENABLED!=="true")return blocked("ISOLATION_REQUIRED");
  if(!isProfileId(state.userId))return blocked("AUTH_REQUIRED");
  if(!isDirectEntryAccountEnabled(env,state.userId))return blocked("ISOLATION_REQUIRED");
  const product=resolveLaunchPurchasableProduct(state.productId);
  if(!product.ok||product.productId!==state.productId||!getAnalysisEditionPolicy(state.productId))return blocked("PRODUCT_UNSUPPORTED");
  if(!state.saleAllowed)return blocked("SALE_UNAVAILABLE");
  if(!state.accountEligible)return blocked("ACCOUNT_INELIGIBLE");
  if(!state.profile||!isProfileId(state.activeProfileId)||state.activeProfileId!==state.profile.id)return blocked("PROFILE_REQUIRED");
  if(planMemberProfileSelection([state.profile],state.profile.id,state.productId).kind!=="selected"||!buildConversionChart(state.profile,state.productId,new Date(now)))return blocked("PROFILE_CHANGED");
  if(!state.edition?.editionKey)return blocked("EDITION_UNAVAILABLE");
  if(resolveAnalysisInputProfileVersion(state.edition.inputSnapshot,state.profile)!=="current")return blocked("PROFILE_CHANGED");
  if(state.alreadyOwned)return blocked("ALREADY_OWNED");
  if(!Number.isSafeInteger(now)||now<0||now>Number.MAX_SAFE_INTEGER-900000)return blocked("CONFIRMATION_CHANGED");
  const expected={userId:state.userId,profileId:state.profile.id,productId:product.productId,amount:product.amount,edition:state.edition,
    context:{purpose:"purchase-conversion-preview-handoff-v1",profileUpdatedAt:state.profile.updatedAt,relationshipType:state.profile.relationshipType,label:state.profile.label}};
  return {ok:true as const,secret,expected};
}
export function issueConversionCheckoutReview(state:TrustedCheckoutState,env:Record<string,string|undefined>,now:number){
  const result=prepare(state,env,now);
  if(!result.ok)return result;
  return {ok:true as const,confirmation:issueDirectConfirmation(result.secret,result.expected,now),amount:result.expected.amount,editionKey:result.expected.edition.editionKey};
}
export function confirmConversionCheckoutReview(state:TrustedCheckoutState,env:Record<string,string|undefined>,confirmation:unknown,now:number){
  const result=prepare(state,env,now);
  if(!result.ok)return result;
  if(!verifyDirectConfirmation(result.secret,confirmation,result.expected,now))return blocked("CONFIRMATION_CHANGED");
  return {ok:true as const,checkoutHref:buildEntryReturnPath({kind:"product",productId:result.expected.productId},result.expected.profileId)};
}
