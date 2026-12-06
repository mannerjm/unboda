import { isIsolatedEntryPreparationEnabled, isDirectEntryAccountEnabled } from "../customerEntry/isolation";
import { isProfileId } from "../profiles/types";

export const MEMBER_PILOT_PATH = "/internal/purchase-conversion/wealth";

/** A separate, read-only staging gate; never use the public entry rollout gate. */
export function isConversionMemberPilotEnvironment(env:Record<string,string|undefined>):boolean{
  return env.PURCHASE_CONVERSION_MEMBER_PILOT_ENABLED==="true"
    && env.CUSTOMER_ENTRY_PUBLIC_ENABLED!=="true"
    && isIsolatedEntryPreparationEnabled(env)
    && Boolean(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
    && Boolean(env.SUPABASE_SERVICE_ROLE_KEY);
}
export function isConversionMemberPilotAccount(env:Record<string,string|undefined>,userId:unknown):boolean{
  return isConversionMemberPilotEnvironment(env)&&isProfileId(userId)&&isDirectEntryAccountEnabled(env,userId);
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
 return isConversionMemberPilotEnvironment(env)&&env.PURCHASE_CONVERSION_GUEST_PILOT_ENABLED==="true"
  &&env.PURCHASE_CONVERSION_GUEST_RETENTION_READY==="true"&&env.PURCHASE_CONVERSION_GUEST_ACCESS_PROTECTED==="true";
}
