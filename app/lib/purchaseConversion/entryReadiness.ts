import { isConversionProductionTestEnvironment,isConversionMemberPilotAccount,isConversionPilotProduct } from "./memberPilot";
import { isConversionNewTestAccount } from "../toss/config";
import { isDirectProductPilotEnabled,isSupportedDirectProduct } from "../customerEntry/productPreparation";
import { getDirectConfirmationSecret } from "../customerEntry/directOrderContract";
import { isCustomerEntryPaymentEnvironmentAllowed } from "../customerEntry/isolation";

/** Reuse the canonical direct-order path. Never authorize an order from this check.
 * Production conversion remains account-gated and separately opt-in. */
export function isConversionProductionDirectHandoffReady(env:Record<string,string|undefined>,userId:string,productId:string):boolean {
 return env.PURCHASE_CONVERSION_DIRECT_HANDOFF_READY==="true"
  &&isConversionProductionTestEnvironment(env)&&isConversionMemberPilotAccount(env,userId)
  &&isConversionPilotProduct(productId)&&isDirectProductPilotEnabled(env,userId)&&isSupportedDirectProduct(productId)
  &&Boolean(getDirectConfirmationSecret(env))&&isCustomerEntryPaymentEnvironmentAllowed(env,"sandbox");
}

/** First-profile RPC is a separate, disabled-by-default pilot. The named new
 * account must be authorized on the existing TEST rail, not a general customer. */
export function isConversionFirstProfileReady(env:Record<string,string|undefined>,userId:string,productId:string):boolean {
 return env.PURCHASE_CONVERSION_FIRST_PROFILE_READY==="true"
  &&isConversionNewTestAccount(env,userId)&&isConversionProductionDirectHandoffReady(env,userId,productId);
}
