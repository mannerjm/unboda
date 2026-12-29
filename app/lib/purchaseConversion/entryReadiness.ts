import { isConversionProductionTestEnvironment,isConversionMemberPilotAccount,isConversionPilotProduct } from "./memberPilot";
import { isConversionNewTestAccount } from "../toss/config";
import { isDirectProductPilotEnabled,isSupportedDirectProduct } from "../customerEntry/productPreparation";
import { getDirectConfirmationSecret } from "../customerEntry/directOrderContract";
import { isCustomerEntryPaymentEnvironmentAllowed,isPublicCustomerEntryEnabled } from "../customerEntry/isolation";
import {isProfileId} from "../profiles/types";

/** Reuse the canonical direct-order path. Never authorize an order from this check.
 * Production conversion remains account-gated and separately opt-in. */
export function isConversionProductionDirectHandoffReady(env:Record<string,string|undefined>,userId:string,productId:string):boolean {
 return env.PURCHASE_CONVERSION_DIRECT_HANDOFF_READY==="true"
  &&isConversionProductionTestEnvironment(env)&&isConversionMemberPilotAccount(env,userId)
  &&isConversionPilotProduct(productId)&&isDirectProductPilotEnabled(env,userId)&&isSupportedDirectProduct(productId)
  &&Boolean(getDirectConfirmationSecret(env))&&isCustomerEntryPaymentEnvironmentAllowed(env,"sandbox")
  // Only the new named TEST account requires the immutable order rail.
  &&(!isConversionNewTestAccount(env,userId)||env.PURCHASE_CONVERSION_TEST_ORDER_RAIL_READY==="true");
}

/** One source of truth for the signup binding and retention readiness gates.
 * This is configuration preflight, not proof that the operator installed
 * and verified the database schema or cleanup schedule. */
export function isConversionSignupRecoveryConfigured(env:Record<string,string|undefined>):boolean{
 return isConversionProductionTestEnvironment(env)&&env.PURCHASE_CONVERSION_SIGNUP_RECOVERY_READY==="true"&&env.PURCHASE_CONVERSION_SIGNUP_RETENTION_READY==="true"
 &&Boolean(env.SUPABASE_SERVICE_ROLE_KEY&&env.SUPABASE_SERVICE_ROLE_KEY.length>=32)
 &&/^[0-9a-f]{64}$/.test(env.PURCHASE_CONVERSION_SIGNUP_APPROVAL_KEY??"")
 &&/^[0-9a-f]{64}$/.test(env.PURCHASE_CONVERSION_SIGNUP_EMAIL_DIGEST??"");
}

/** First-profile RPC is a separate, disabled-by-default pilot. The named new
 * account must be authorized on the existing TEST rail, not a general customer. */
export function isConversionFirstProfileReady(env:Record<string,string|undefined>,userId:string,productId:string):boolean {
 return env.PURCHASE_CONVERSION_FIRST_PROFILE_READY==="true"
  &&isConversionSignupRecoveryConfigured(env)
  &&isConversionNewTestAccount(env,userId)&&isConversionProductionDirectHandoffReady(env,userId,productId);
}

/** Separate, default-off expansion for the original owner TEST account only.
 * Never widens the newly designated account's immutable two-product order rail,
 * or authorizes a public/LIVE purchase. Canonical checkout still enforces every gate. */
export function isConversionCatalogCheckoutReady(env:Record<string,string|undefined>,userId:string,productId:string):boolean{
 return env.PURCHASE_CONVERSION_CATALOG_CHECKOUT_READY==="true"
  &&env.PURCHASE_CONVERSION_DIRECT_HANDOFF_READY==="true"
  &&isConversionProductionTestEnvironment(env)&&isConversionMemberPilotAccount(env,userId)
  &&userId.toLowerCase()===env.TOSS_TEST_ACCOUNT_ID?.trim().toLowerCase()
  &&isSupportedDirectProduct(productId)&&isDirectProductPilotEnabled(env,userId)
  &&Boolean(getDirectConfirmationSecret(env))&&isCustomerEntryPaymentEnvironmentAllowed(env,"sandbox");
}

/** Public member presentation is separately opt-in. This never authorizes
 * payment or widens either designated TEST account. */
export function isPublicConversionMemberReady(env:Record<string,string|undefined>,userId:string,productId:string):boolean{
 return env.PURCHASE_CONVERSION_PUBLIC_MEMBER_READY==="true"
  &&isPublicCustomerEntryEnabled(env)&&env.TOSS_LIVE_CHECKOUT_ENABLED==="true"
  &&isProfileId(userId)&&userId.toLowerCase()!==env.TOSS_TEST_ACCOUNT_ID?.trim().toLowerCase()
  &&userId.toLowerCase()!==env.TOSS_CONVERSION_NEW_TEST_ACCOUNT_ID?.trim().toLowerCase()
  &&isSupportedDirectProduct(productId)&&isDirectProductPilotEnabled(env,userId)
  &&Boolean(getDirectConfirmationSecret(env));
}

/** Bind the preview link to the profile chosen at the product detail. A change
 * in another tab must never silently substitute a different analysis subject. */
export function isPublicConversionPreviewProfileMatch(activeProfileId:unknown,requestedProfileId:unknown):boolean{
 return isProfileId(activeProfileId)&&isProfileId(requestedProfileId)&&activeProfileId===requestedProfileId;
}
export function buildPublicConversionMemberPreviewHref(productId:string,activeProfileId:string,requestedProfileId?:string):string|null{
 if(!isSupportedDirectProduct(productId)||!isProfileId(activeProfileId)||(requestedProfileId!==undefined&&!isPublicConversionPreviewProfileMatch(activeProfileId,requestedProfileId)))return null;
 return "/paid-analysis/"+encodeURIComponent(productId)+"/preview?profileId="+encodeURIComponent(activeProfileId);
}

/** Independent default-off gate. Never grants payment or bypasses TEST isolation. */
export function isPublicConversionGuestRecoveryReady(env:Record<string,string|undefined>,productId:string):boolean{
 return env.PURCHASE_CONVERSION_PUBLIC_GUEST_READY==="true"
  &&env.PURCHASE_CONVERSION_PUBLIC_MEMBER_READY==="true"
  &&env.PURCHASE_CONVERSION_PUBLIC_GUEST_SCHEMA_READY==="true"
  &&env.PURCHASE_CONVERSION_PUBLIC_GUEST_RETENTION_READY==="true"
  &&env.NEXT_PUBLIC_AUTH_CAPTCHA_ENABLED==="true"
  &&isPublicCustomerEntryEnabled(env)&&env.DIRECT_PRODUCT_ENTRY_ENABLED==="true"
  &&env.TOSS_LIVE_CHECKOUT_ENABLED==="true"&&Boolean(getDirectConfirmationSecret(env))
  &&/^[0-9a-f]{64}$/.test(env.PURCHASE_CONVERSION_PUBLIC_GUEST_KEY??"")
  &&env.PURCHASE_CONVERSION_PUBLIC_GUEST_KEY!==env.PURCHASE_CONVERSION_SIGNUP_APPROVAL_KEY
  &&env.PURCHASE_CONVERSION_PUBLIC_GUEST_KEY!==env.SUPABASE_SERVICE_ROLE_KEY
  &&isSupportedDirectProduct(productId)
  &&(productId!=="new-year-fortune"||env.NEW_YEAR_LIVE_CHECKOUT_ENABLED==="true");
}

/** Separate activation proof for cross-writer first-profile transaction tests. */
export function isPublicConversionGuestJourneyReady(env:Record<string,string|undefined>,productId:string):boolean{
 return env.PURCHASE_CONVERSION_PUBLIC_FIRST_PROFILE_READY==="true"&&isPublicConversionGuestRecoveryReady(env,productId);
}
export function buildPublicConversionGuestEntryHref(env:Record<string,string|undefined>,productId:string):string|undefined{
 return isPublicConversionGuestJourneyReady(env,productId)?"/paid-analysis/"+productId+"/preview/guest":undefined;
}
