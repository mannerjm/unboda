import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {conversionTestOrderFingerprint,assertPendingConversionOrderRail,getTossConfigForReportOrder,assertNonConversionOrderAccount} from "../app/lib/toss/reportOrderRail";
import {assertConversionTestCheckoutKey} from "../app/lib/toss/checkoutClient";
import { getTossConfigForAccount, isTossCheckoutUserAllowed, isNewYearCheckoutAllowed, isNewYearPublicSaleEnabled } from "../app/lib/toss/config";

// Use synthetic account IDs and fake keys. No provider calls or real orders.
const testId = "f131d7ca-4024-4e91-a766-d81722f78c51";
const buyerId = "aeb73ee0-15e1-4f4c-80a7-ce3a5a39a22d";
const keys = [
  "NODE_ENV","TOSS_ENVIRONMENT","TOSS_REVIEW_MODE","TOSS_ALLOW_LIVE",
  "TOSS_REVIEW_ACCOUNT_IDS","TOSS_TEST_ACCOUNT_ID","TOSS_REVIEW_EXTRA_TEST_ACCOUNT_ID","TOSS_CONVERSION_NEW_TEST_ACCOUNT_ID","PURCHASE_CONVERSION_TEST_ORDER_RAIL_READY",
  "TOSS_CLIENT_KEY","TOSS_SECRET_KEY",
  "TOSS_LIVE_CLIENT_KEY","TOSS_LIVE_SECRET_KEY",
  "TOSS_HYBRID_ROUTING_ENABLED","TOSS_LIVE_CHECKOUT_ENABLED",
  "TOSS_LIVE_PILOT_ENABLED","TOSS_LIVE_PILOT_ACCOUNT_IDS","NEW_YEAR_LIVE_CHECKOUT_ENABLED",
] as const;
const env = process.env as Record<string,string|undefined>;
const original = Object.fromEntries(keys.map(k => [k,env[k]]));
function fails(fn: () => unknown): void {
  assert.throws(fn, "missing provider authorization must fail closed");
}
try {
  delete env.NEW_YEAR_LIVE_CHECKOUT_ENABLED;
  delete env.TOSS_CONVERSION_NEW_TEST_ACCOUNT_ID;
  env.NODE_ENV = "production";
  env.TOSS_ENVIRONMENT = "sandbox";
  env.TOSS_REVIEW_MODE = "enabled";
  delete env.TOSS_ALLOW_LIVE;
  env.TOSS_REVIEW_ACCOUNT_IDS = testId;
  env.TOSS_TEST_ACCOUNT_ID = testId;
  env.TOSS_CLIENT_KEY = "test_ck_sample";
  env.TOSS_SECRET_KEY = "test_sk_sample";
  delete env.TOSS_LIVE_CLIENT_KEY;
  delete env.TOSS_LIVE_SECRET_KEY;
  delete env.TOSS_LIVE_CHECKOUT_ENABLED;
  delete env.TOSS_HYBRID_ROUTING_ENABLED;
  delete env.TOSS_LIVE_PILOT_ENABLED;
  delete env.TOSS_LIVE_PILOT_ACCOUNT_IDS;

  assert.equal(getTossConfigForAccount(testId).environment, "sandbox");
  assert.equal(isTossCheckoutUserAllowed(buyerId), false, "legacy TEST review must block ordinary buyers");

  env.TOSS_HYBRID_ROUTING_ENABLED = "true";
  assert.equal(getTossConfigForAccount(testId).environment, "sandbox");
  assert.equal(getTossConfigForAccount(testId).clientKey, "test_ck_sample");
  assert.equal(isNewYearCheckoutAllowed(testId),true);
  assert.equal(isNewYearCheckoutAllowed(buyerId),false);
  assert.equal(isNewYearCheckoutAllowed(undefined),false);
  assert.equal(isNewYearPublicSaleEnabled(),false);
  assert.equal(isTossCheckoutUserAllowed(testId), true);
  fails(() => getTossConfigForAccount(buyerId)); // cards not approved

  // Existing reviewer list is Sensitive and opaque in Vercel: NEVER rewrite it.
  // The dedicated extra-reviewer flag authorizes only the exact configured
  // production TEST account under hybrid routing, without granting other users.
  env.TOSS_REVIEW_ACCOUNT_IDS = "";
  fails(() => getTossConfigForAccount(testId));
  env.TOSS_REVIEW_EXTRA_TEST_ACCOUNT_ID = buyerId;
  fails(() => getTossConfigForAccount(testId));
  env.TOSS_REVIEW_EXTRA_TEST_ACCOUNT_ID = testId;
  assert.equal(getTossConfigForAccount(testId).environment, "sandbox");
  assert.equal(isTossCheckoutUserAllowed(testId), true);
  fails(() => getTossConfigForAccount(buyerId));
  env.TOSS_HYBRID_ROUTING_ENABLED = "false";
  fails(() => getTossConfigForAccount(testId));
  env.TOSS_HYBRID_ROUTING_ENABLED = "true";
  env.TOSS_REVIEW_EXTRA_TEST_ACCOUNT_ID = "";
  fails(() => getTossConfigForAccount(testId));
  env.TOSS_REVIEW_ACCOUNT_IDS = testId;

  env.TOSS_LIVE_CHECKOUT_ENABLED = "true";
  fails(() => getTossConfigForAccount(buyerId)); // no live keys installed

  env.TOSS_LIVE_CLIENT_KEY = "live_gck_widget";
  env.TOSS_LIVE_SECRET_KEY = "live_gsk_widget";
  fails(() => getTossConfigForAccount(buyerId)); // widget keys cannot be used with SDK .payment()

  env.TOSS_LIVE_CLIENT_KEY = "live_ck_sample";
  env.TOSS_LIVE_SECRET_KEY = "test_sk_wrong";
  fails(() => getTossConfigForAccount(buyerId)); // never mix live and test

  env.TOSS_LIVE_SECRET_KEY = "live_sk_sample";
  const live = getTossConfigForAccount(buyerId);
  assert.equal(live.environment, "production");
  assert.equal(live.clientKey, "live_ck_sample");
  assert.equal(isNewYearCheckoutAllowed(buyerId),false,"seasonal live remains locked even when existing products are live");
  env.NEW_YEAR_LIVE_CHECKOUT_ENABLED = "true";
  assert.equal(isNewYearCheckoutAllowed(buyerId),true);
  assert.equal(isNewYearPublicSaleEnabled(),true);
  assert.equal(isNewYearCheckoutAllowed(undefined),false,"guest entry must never authorize an order");
  env.TOSS_LIVE_CHECKOUT_ENABLED = "false";
  assert.equal(isNewYearPublicSaleEnabled(),false);
  env.TOSS_LIVE_CHECKOUT_ENABLED = "true";
  env.TOSS_LIVE_SECRET_KEY = "test_sk_wrong";
  assert.equal(isNewYearPublicSaleEnabled(),false);
  env.TOSS_LIVE_SECRET_KEY = "live_sk_sample";
  delete env.NEW_YEAR_LIVE_CHECKOUT_ENABLED;
  assert.equal(isNewYearPublicSaleEnabled(),false);
  assert.equal(isTossCheckoutUserAllowed(buyerId), true);
  assert.equal(getTossConfigForAccount(testId).environment, "sandbox",
    "owner is always TEST even when live customers are enabled");

  env.TOSS_LIVE_CHECKOUT_ENABLED = "false";
  fails(() => getTossConfigForAccount(buyerId));
  assert.equal(isTossCheckoutUserAllowed(buyerId), false);
  env.TOSS_LIVE_PILOT_ACCOUNT_IDS = buyerId;
  fails(() => getTossConfigForAccount(buyerId)); // allowlist alone cannot open live checkout
  env.TOSS_LIVE_PILOT_ENABLED = "true";
  assert.equal(getTossConfigForAccount(buyerId).environment, "production");
  assert.equal(isTossCheckoutUserAllowed(buyerId), true);
  const otherId = "e2300b12-f546-4651-ab46-644aca902b98";
  fails(() => getTossConfigForAccount(otherId));
  assert.equal(isTossCheckoutUserAllowed(otherId), false);
  assert.equal(getTossConfigForAccount(testId).environment, "sandbox");
  env.TOSS_LIVE_PILOT_ENABLED = "false";
  fails(() => getTossConfigForAccount(buyerId));
  assert.equal(getTossConfigForAccount(buyerId,"settlement").environment, "production",
    "existing live orders must remain confirmable/refundable after new live sales pause");

  // New verification account: existing owner stays TEST; ordinary buyer stays LIVE.
  const newId = "a1b2c3d4-1234-4abc-8def-123456789abc";
  env.TOSS_LIVE_CHECKOUT_ENABLED = "true";
  env.TOSS_CONVERSION_NEW_TEST_ACCOUNT_ID = newId;
  assert.equal(getTossConfigForAccount(newId).environment,"sandbox");
  assert.equal(getTossConfigForAccount(newId,"settlement").environment,"sandbox");
  assert.equal(isTossCheckoutUserAllowed(newId),true);
  assert.equal(getTossConfigForAccount(testId).environment,"sandbox");
  assert.equal(getTossConfigForAccount(buyerId).environment,"production");
  assert.equal(isNewYearCheckoutAllowed(newId),false);
  env.TOSS_REVIEW_MODE = "disabled";
  fails(() => getTossConfigForAccount(newId));
  env.TOSS_REVIEW_MODE = "enabled";
  // Disabling hybrid must not send the designated second account to a global
  // LIVE configuration, including settlement/refund or a standalone sandbox.
  env.TOSS_HYBRID_ROUTING_ENABLED = "false";
  fails(() => getTossConfigForAccount(newId));
  fails(() => getTossConfigForAccount(newId,"settlement"));
  assert.equal(isTossCheckoutUserAllowed(newId),false);
  assert.equal(getTossConfigForAccount(testId).environment,"sandbox");
  env.TOSS_ENVIRONMENT = "production";
  env.TOSS_REVIEW_MODE = "disabled";
  env.TOSS_CLIENT_KEY = "live_ck_sample";
  env.TOSS_SECRET_KEY = "live_sk_sample";
  assert.equal(getTossConfigForAccount(buyerId).environment,"production");
  fails(() => getTossConfigForAccount(newId));
  fails(() => getTossConfigForAccount(newId,"settlement"));
  assert.equal(isTossCheckoutUserAllowed(newId),false);
  env.TOSS_ENVIRONMENT = "sandbox";
  env.TOSS_REVIEW_MODE = "enabled";
  env.TOSS_CLIENT_KEY = "test_ck_sample";
  env.TOSS_SECRET_KEY = "test_sk_sample";
  env.TOSS_HYBRID_ROUTING_ENABLED = "true";
  // New order marker remains disabled until the reviewed DB schema is ready.
  delete env.PURCHASE_CONVERSION_TEST_ORDER_RAIL_READY;
  fails(()=>conversionTestOrderFingerprint(newId,"wealth","toss"));
  env.PURCHASE_CONVERSION_TEST_ORDER_RAIL_READY="true";
  assert.equal(conversionTestOrderFingerprint(testId,"wealth","toss"),null);
  assert.equal(conversionTestOrderFingerprint(buyerId,"wealth","toss"),null);
  fails(()=>conversionTestOrderFingerprint(newId,"career","toss"));
  fails(()=>conversionTestOrderFingerprint(newId,"wealth","mock"));
  fails(()=>assertNonConversionOrderAccount(newId));
  assertNonConversionOrderAccount(buyerId);
  const marker=conversionTestOrderFingerprint(newId,"wealth","toss");assert(marker);
  const marked={userId:newId,productId:"wealth",paymentProvider:"toss",conversionTestRouteFingerprint:marker};
  const financeMarker=conversionTestOrderFingerprint(newId,"money-shared-finance","toss");
  assert.equal(financeMarker,marker);
  const financeMarked={...marked,productId:"money-shared-finance",conversionTestRouteFingerprint:financeMarker};
  const proof={clientKey:"test_ck_sample",environment:"sandbox"};
  assertConversionTestCheckoutKey("test_ck_sample",marker,proof);
  assertConversionTestCheckoutKey("live_ck_sample",undefined,undefined);
  for(const wrong of [undefined,{...proof,clientKey:"test_ck_other"},{clientKey:"live_ck_sample",environment:"production"},{...proof,environment:"production"}])fails(()=>assertConversionTestCheckoutKey("test_ck_sample",marker,wrong));
  fails(()=>assertConversionTestCheckoutKey("live_ck_sample",marker,proof));
  fails(()=>assertConversionTestCheckoutKey("test_ck_sample",undefined,proof));
  const legacy={userId:buyerId,productId:"wealth",paymentProvider:"toss"};
  assert.equal(getTossConfigForReportOrder(marked,"settlement").environment,"sandbox");
  assert.equal(getTossConfigForReportOrder(legacy,"settlement").environment,"production");
  fails(()=>getTossConfigForReportOrder({...legacy,userId:newId},"settlement"));
  assertPendingConversionOrderRail(marked,marker);
  fails(()=>assertPendingConversionOrderRail(marked,null));
  fails(()=>assertPendingConversionOrderRail(legacy,marker));
  delete env.TOSS_CONVERSION_NEW_TEST_ACCOUNT_ID;
  assert.equal(getTossConfigForAccount(newId).environment,"production");
  // Settlement of both actually exercised product types must remain TEST even
  // after designation removal (synthetic regression, no provider IO).
  for(const reportOrder of [marked,financeMarked]){
    assert.equal(getTossConfigForReportOrder(reportOrder,"settlement").environment,"sandbox");
    assert.equal(getTossConfigForReportOrder(reportOrder,"settlement").clientKey,"test_ck_sample");
  }
  env.TOSS_CLIENT_KEY="test_ck_different";
  fails(()=>getTossConfigForReportOrder(marked,"settlement"));
  env.TOSS_CLIENT_KEY="test_ck_sample";
  env.TOSS_HYBRID_ROUTING_ENABLED="false";
  fails(()=>getTossConfigForReportOrder(marked,"settlement"));
  env.TOSS_HYBRID_ROUTING_ENABLED="true";
  fails(()=>getTossConfigForReportOrder({...marked,conversionTestRouteFingerprint:"bad"},"settlement"));
  fails(()=>getTossConfigForReportOrder({...marked,productId:"career"},"settlement"));

  env.TOSS_TEST_ACCOUNT_ID = "";
  fails(() => getTossConfigForAccount(testId));
  assert.equal(isNewYearCheckoutAllowed(testId),false);
} finally {
  for (const key of keys) {
    if (original[key] === undefined) delete env[key];
    else env[key] = original[key];
  }
}

const read = (path:string) => readFileSync(path,"utf8");
const provider = read("app/lib/toss/server.ts");
for(const signal of ["input.config ?? getTossConfig()","config: TossSandboxConfig = getTossConfig()"]){
  assert(provider.includes(signal), "provider APIs must accept correct user-key pair: "+signal);
}
for(const p of [
  "app/api/orders/route.ts","app/api/orders/family-extended/route.ts",
  "app/api/ai-consulting/credits/orders/route.ts",
  "app/api/payments/toss/client-config/route.ts",
  "app/ai-consulting/credits/page.tsx",
]) {
  assert(read(p).includes("getTossConfigForAccount("), "missing buyer-selected key: "+p);
}
for (const p of [
  "app/api/orders/[orderId]/confirm-payment/route.ts",
  "app/api/ai-consulting/credits/orders/[orderId]/confirm-payment/route.ts",
  "app/lib/purchases/server.ts","app/lib/refunds/server.ts",
  "app/lib/aiConsulting/creditRefunds.ts",
]) {
  assert(read(p).includes('"settlement"'), "recovery/refund must use an authenticated existing order rail: "+p);
}
assert(!read("app/api/payments/toss/client-config/route.ts").includes("config.secretKey"),
  "secrets never reach the client");
const refundCore=read("app/lib/refunds/server.ts");
assert(refundCore.includes('config: getTossConfigForReportOrder(input.order, "settlement")'),"refund cancellation must use persisted report rail");
assert(refundCore.includes('getPaymentByOrderIdFromToss(workflow.orderId, getTossConfigForReportOrder(order, "settlement"))'),"refund reconciliation must use persisted report rail");
assert(read("app/api/internal/admin/report-refunds/route.ts").includes('order.id, getTossConfigForReportOrder(order, "settlement")'),"admin refund preflight must use persisted report rail");
const creditCheckout = read("app/lib/aiConsulting/creditCheckout.ts");
const creditEligibilityStart = creditCheckout.indexOf("export function isAiConsultingCreditCheckoutEnabled(");
const namedCreditGuard = creditCheckout.indexOf('if (typeof userId === "string" && isDesignatedConversionNewTestAccount(userId)) return false;',creditEligibilityStart);
const publicCreditGate = creditCheckout.indexOf("if (isTossHybridRoutingEnabled()",creditEligibilityStart);
assert(creditEligibilityStart >= 0 && namedCreditGuard > creditEligibilityStart && publicCreditGate > namedCreditGuard, "report-only TEST account must never advertise question-credit checkout before any public or pilot credit gate");
assert(creditCheckout.includes("assertNonConversionOrderAccount(input.userId)"), "server credit-order guard must remain intact");
console.log("toss-account-hybrid-launch-regression: PASS (no live charges)");
