import { isIsolatedEntryPreparationEnabled, isDirectEntryAccountEnabled } from "../customerEntry/isolation";
import { isProfileId } from "../profiles/types";
import { isNamedNewSignupTestAccount } from "../toss/config";

export const MEMBER_PILOT_PATH = "/internal/purchase-conversion/wealth";

/** Existing production TEST rail, with optional explicitly designated fresh TEST account. No global mode change.
 * Existing hybrid routing must already designate this exact account for sandbox. */
export function isConversionProductionTestEnvironment(env:Record<string,string|undefined>):boolean{
 const id=env.TOSS_TEST_ACCOUNT_ID?.trim().toLowerCase();
 return env.VERCEL_ENV==="production"
  &&env.NEXT_PUBLIC_SUPABASE_URL==="https://eiyvdmorqclirvidihlm.supabase.co"
  &&env.TOSS_HYBRID_ROUTING_ENABLED==="true"
  &&env.TOSS_ENVIRONMENT==="sandbox"&&env.TOSS_REVIEW_MODE==="enabled"&&env.TOSS_ALLOW_LIVE!=="true"
  &&(env.TOSS_CLIENT_KEY||env.NEXT_PUBLIC_TOSS_CLIENT_KEY||"").startsWith("test_ck_")
  &&(env.TOSS_SECRET_KEY||"").startsWith("test_sk_")
  &&isProfileId(id)
  &&((env.TOSS_REVIEW_ACCOUNT_IDS||"").split(",").some(x=>x.trim().toLowerCase()===id)||env.TOSS_REVIEW_EXTRA_TEST_ACCOUNT_ID?.trim().toLowerCase()===id)
  &&Boolean(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)&&Boolean(env.SUPABASE_SERVICE_ROLE_KEY);
}
/** Staging opt-in or the existing production owner TEST account. */
export function isConversionMemberPilotEnvironment(env:Record<string,string|undefined>):boolean{
  return isConversionProductionTestEnvironment(env) || (env.PURCHASE_CONVERSION_MEMBER_PILOT_ENABLED==="true"
    && env.CUSTOMER_ENTRY_PUBLIC_ENABLED!=="true"
    && isIsolatedEntryPreparationEnabled(env)
    && Boolean(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
    && Boolean(env.SUPABASE_SERVICE_ROLE_KEY));
}
export function isConversionMemberPilotAccount(env:Record<string,string|undefined>,userId:unknown):boolean{
  if(!isProfileId(userId))return false;
  if(isConversionProductionTestEnvironment(env))return userId.toLowerCase()===env.TOSS_TEST_ACCOUNT_ID?.trim().toLowerCase() || isNamedNewSignupTestAccount(env,userId);
  return isConversionMemberPilotEnvironment(env)&&isDirectEntryAccountEnabled(env,userId);
}

export const CONVERSION_PILOT_PRODUCTS=["wealth","money-shared-finance"] as const;
export function isConversionPilotProduct(value:unknown):value is typeof CONVERSION_PILOT_PRODUCTS[number]{
  return typeof value==="string"&&CONVERSION_PILOT_PRODUCTS.some(id=>id===value);
}
/** Fixed local destinations only; never include birth information or a profile ID. */
export function conversionPilotHref(product:unknown,view?:unknown):string|null{
  if(!isConversionPilotProduct(product)||(view!==undefined&&view!=="preview"&&view!=="list"&&view!=="resume"))return null;
  const query=new URLSearchParams();
  if(product!=="wealth")query.set("product",product);
  if(view!==undefined)query.set("view",view as string);
  return MEMBER_PILOT_PATH+(query.size?"?"+query.toString():"");
}
export function conversionPilotLoginHref(product:unknown,view?:unknown):string|null{
  const path=conversionPilotHref(product,view);
  return path?"/auth/login?returnTo="+encodeURIComponent(path):null;
}

/** Guest storage remains separately disabled until staging-only deployment access,
 * abuse protection, scheduled expiry cleanup and retention controls are verified. */
export function isConversionGuestPilotEnvironment(env:Record<string,string|undefined>):boolean{
 return env.VERCEL_ENV==="preview"&&isConversionMemberPilotEnvironment(env)&&env.PURCHASE_CONVERSION_GUEST_PILOT_ENABLED==="true"
  &&env.PURCHASE_CONVERSION_GUEST_RETENTION_READY==="true"&&env.PURCHASE_CONVERSION_GUEST_ACCESS_PROTECTED==="true";
}
