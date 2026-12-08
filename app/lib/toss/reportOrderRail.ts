import {createHash} from "node:crypto";
import {getTossConfigForAccount,isDesignatedConversionNewTestAccount,isTossHybridRoutingEnabled,type TossSandboxConfig} from "./config";
import type {OrderRecord} from "../purchases/types";

function isPilotProduct(productId:string){return productId==="wealth"||productId==="money-shared-finance";}
/** Same public-key/environment fingerprint scheme already used by AI credit checkout.
 * Not a secret or payment authorization. Never accept a client-supplied fingerprint. */
function fingerprint(config:TossSandboxConfig):string{
 return createHash("sha256").update(config.environment+":"+config.clientKey).digest("hex");
}
export function assertNonConversionOrderAccount(userId:string):void{
 if(isDesignatedConversionNewTestAccount(userId))throw new Error("CONVERSION_TEST_ORDER_SCOPE_REQUIRED");
}
/** Only the second designated account gets a marker. Ordinary orders retain
 * their exact legacy insert shape. The optional schema must be installed and
 * reviewed before the flag is enabled; an absent column fails the insert. */
export function conversionTestOrderFingerprint(userId:string,productId:string,paymentProvider:string|undefined):string|null{
 if(!isDesignatedConversionNewTestAccount(userId))return null;
 if(process.env.PURCHASE_CONVERSION_TEST_ORDER_RAIL_READY!=="true"||!isPilotProduct(productId)||paymentProvider!=="toss")throw new Error("CONVERSION_TEST_ORDER_SCOPE_REQUIRED");
 const config=getTossConfigForAccount(userId);
 if(config.environment!=="sandbox")throw new Error("CONVERSION_TEST_ORDER_ROUTE_MISMATCH");
 return fingerprint(config);
}
type RailOrder=Pick<OrderRecord,"userId"|"productId"|"paymentProvider"|"conversionTestRouteFingerprint">;
/** Reject reuse of a pending order on a different rail, including unsetting
 * the designation while an existing TEST order is still pending. */
export function assertPendingConversionOrderRail(order:RailOrder,expected:string|null):void{
 if((order.conversionTestRouteFingerprint??null)!==expected)throw new Error("CONVERSION_TEST_ORDER_ROUTE_MISMATCH");
}
/** Once created, the marked order never uses the current account's LIVE rail.
 * Restore only the same sandbox merchant from the existing primary TEST setup.
 * If hybrid or merchant changes, fail closed before provider IO; no fallback.
 * Legacy orders keep their existing routing, except an unmarked order belonging
 * to the new designated account is ambiguous and must not settle. */
export function getTossConfigForReportOrder(order:RailOrder,purpose:"settlement"):TossSandboxConfig{
 const marker=order.conversionTestRouteFingerprint;
 if(marker===undefined||marker===null){
  if(isDesignatedConversionNewTestAccount(order.userId))throw new Error("CONVERSION_TEST_ORDER_ROUTE_MISSING");
  return getTossConfigForAccount(order.userId,purpose);
 }
 if(!/^[0-9a-f]{64}$/.test(marker)||order.paymentProvider!=="toss"||!isPilotProduct(order.productId)||!isTossHybridRoutingEnabled())throw new Error("CONVERSION_TEST_ORDER_ROUTE_MISMATCH");
 const primary=process.env.TOSS_TEST_ACCOUNT_ID;
 if(!primary)throw new Error("CONVERSION_TEST_ORDER_ROUTE_MISMATCH");
 const config=getTossConfigForAccount(primary,purpose);
 if(config.environment!=="sandbox"||fingerprint(config)!==marker)throw new Error("CONVERSION_TEST_ORDER_ROUTE_MISMATCH");
 return config;
}
