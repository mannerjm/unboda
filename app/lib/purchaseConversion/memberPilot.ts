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
