import { readFileSync } from "fs";
import { join } from "path";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(`FAIL: ${message}`);
}

function read(relativePath: string): string {
  return readFileSync(join(process.cwd(), relativePath), "utf-8");
}

const checkoutPage = read("app/checkout/[productId]/page.tsx");
const checkoutPanel = read("app/checkout/[productId]/CheckoutAccessPanel.tsx");
const resultPage = read("app/result/page.tsx");
const paidPage = read("app/paid-analysis/[productId]/page.tsx");
const accessPanel = read("app/paid-analysis/[productId]/PaidAnalysisAccessPanel.tsx");
const reportPage = read("app/paid-analysis/[productId]/report/page.tsx");
const reportGate = read("app/paid-analysis/[productId]/report/ReportAccessGate.tsx");
const detailClient = read("app/paid-analysis/[productId]/PaidAnalysisDetailV2Client.tsx");
const detailRoute = read("app/api/paid-analysis-detail-v2/route.ts");
const ordersRoute = read("app/api/orders/route.ts");
const purchaseServer = read("app/lib/purchases/server.ts");
const selector = read("app/components/ProfileSelector.tsx");
const purchasedAnalysesPage = read("app/purchased-analyses/page.tsx");
const mypage = read("app/mypage/page.tsx");
const notFoundPage = read("app/not-found.tsx");

assert(selector.includes('fetch("/api/profiles")'), "selector must load profiles through the Profile API");
assert(!selector.includes("localStorage") && !selector.includes("sessionStorage"), "selector must not persist profile ownership in browser storage");
assert(!selector.includes("profiles[0]") && !selector.includes("relationshipType === \"self\""), "selector must not auto-select self or first profile");
assert(selector.includes("?profileId=${profile.id}"), "selector must navigate using profileId query context");
assert(selector.includes("max-h-80") && selector.includes("overflow-y-auto"), "selector must scroll when the profile list is long");
console.log("1. selector requires explicit URL-backed profile selection ✓");

assert(resultPage.includes("setProfileSelectionProductId(productId)"), "result paid-analysis entry must open Profile selection instead of navigating directly");
assert(resultPage.includes("<ProfileSelector") && resultPage.includes('destination="paid-analysis"'), "result must reuse ProfileSelector for the selected recommendation product");
assert(resultPage.includes("currentProfileId={currentProfileId}"), "result must preserve existing profileId query context when present");
assert(!resultPage.includes("router.push(`/paid-analysis/${productId}`)"), "result must not navigate to paid analysis without profileId");
assert(!resultPage.includes("profiles[0]") && !resultPage.includes("relationshipType === \"self\""), "result must not auto-select self or first profile");
console.log("2. result requires explicit Profile selection before paid-analysis navigation ✓");

assert(checkoutPage.includes("<ProfileSelector") && checkoutPage.includes("user && !profileId"), "checkout may show explicit ProfileSelector only when authenticated profile context is absent");
assert(checkoutPage.includes("const profile = user && profileId ? await getUserProfile(profileId, user.id) : null;"), "checkout profile must originate from the explicit owned URL profile, not active-profile fallback");
assert(checkoutPage.includes("if (user && profileId && !profile) notFound();"), "foreign profile must fail closed");
assert((checkoutPage.match(/getActiveProfile\(user\.id\)/g) ?? []).length === 2 && checkoutPage.includes('if ((await getActiveProfile(user.id))?.id !== profile.id) throw new Error("PROFILE_BOUNDARY_MISMATCH")'), "active profile lookup may only validate direct checkout context, never select it");
assert(checkoutPage.includes("if (directPilot && user && profile && directSecret)") && checkoutPage.includes("profileId:profile.id"), "direct confirmation requires explicit owned profile");
const foundation = read("app/lib/customerEntry/foundation.ts");
assert((foundation.match(/\(await deps\.loadActiveProfile\(\)\)\?\.id !== profileId/g) ?? []).length === 2, "direct entry must verify active profile before and after chart preparation");
assert(ordersRoute.includes('prepareProfileFoundation(profile.id,"product")') && ordersRoute.includes("verifyDirectConfirmation(directSecret,requestBody?.directConfirmation,directExpectation)"), "server must recheck profile and confirmation before direct order creation");
assert(checkoutPage.includes("resolveLaunchPurchasableProduct(productId)") && checkoutPage.includes("if (!resolved.ok) notFound();"), "checkout must reject unknown or non-saleable product");
assert(paidPage.includes("if (!product) {") && paidPage.includes("notFound();"), "paid page must return HTTP 404 for an invalid product");
assert(notFoundPage.includes("페이지를 찾을 수 없습니다.") && notFoundPage.includes('href="/deep-analysis"'), "shared 404 page must provide Korean recovery guidance");
console.log("2b. invalid paid product routes use the shared 404 contract ✓");

for (const [name, source] of [["paid page", paidPage]] as const) {
  assert(source.includes("getUserProfile(profileId, user.id)"), `${name} must server-verify selected profile ownership`);
  assert(source.includes("<PaidAnalysisAccessPanel productId={product.id} profileId={profileId}"), `${name} must pass verified profile context to the access panel`);
  assert(!source.includes("<ProfileSelector") && !source.includes("ProfileTargetControl"), `${name} must not expose an intermediate profile selector or change control`);
}
assert(accessPanel.includes("getUserProfile(profileId, user.id)"), "standalone access panel must verify the profile before rendering product state");
assert(checkoutPage.includes("searchParams") && checkoutPage.includes("profileId"), "checkout page must read and preserve profileId query context");
assert(checkoutPanel.includes("profileId?: string") && checkoutPanel.includes("{profileId ? ("), "checkout must render payment only after explicit profile selection");
assert(
  checkoutPanel.includes("productId: canonicalProductId") &&
    checkoutPanel.includes("profileId,") &&
    checkoutPanel.includes("immediateGenerationAcknowledged: true") &&
    !checkoutPanel.includes("body.userId"),
  "checkout must send only the selected product/profile context plus acknowledgement to orders API",
);
assert(checkoutPanel.includes("?profileId=${profileId}"), "checkout success navigation must preserve profileId");
assert(ordersRoute.includes("getUserProfile(rawProfileId, user.id)"), "orders API must ownership-verify profileId");
assert(checkoutPage.includes("issueConversionOrderConfirmation(") && checkoutPanel.includes('source:"conversion"') && ordersRoute.includes("verifyConversionOrderConfirmation(") && ordersRoute.includes("requireActiveProfile:{updatedAt:profile.updatedAt}"), "conversion checkout must preserve explicit server-bound profile context through order creation");
console.log("3. checkout requires and preserves selected profileId ✓");

assert(!purchasedAnalysesPage.includes("ProfileSelector") && purchasedAnalysesPage.includes("getActiveProfile(user.id)"), "purchased analyses must remain active-profile scoped without a switcher");
assert(mypage.includes("분석 대상 변경") && mypage.includes("인원 추가") && mypage.includes("pendingProfileSwitchId") && mypage.includes("setActiveProfileId"), "My Page must remain the profile management location");
console.log("3b. profile switching stays in My Page except approved checkout recovery ✓");

for (const [name, source] of [["paid page", paidPage], ["report page", reportPage]] as const) {
  assert(source.includes("searchParams"), `${name} must read profileId query context`);
}
for (const [name, source] of [["access panel", accessPanel], ["report gate", reportGate]] as const) {
  assert(source.includes("isProfileId(profileId)"), `${name} must reject missing/invalid profileId`);
  assert(source.includes("getUserProfile(profileId, user.id)"), `${name} must verify profile ownership`);
  assert(source.includes("notFound()"), `${name} must return 404 for invalid/foreign profile`);
}
assert(accessPanel.includes("currentEditionOwnership") && accessPanel.includes("analysisEditionKey"), "paid detail access must derive from the current edition for the verified profile");
assert(reportGate.includes("? edition") && reportGate.includes("hasAccess"), "explicit report routes must honor their requested edition after profile verification");
assert(reportGate.includes("?profileId=${profileId}"), "report gate return link must preserve profileId");
console.log("4. paid access and report gate are profile-scoped ✓");

assert(/<PaidAnalysisDetailV2Client\s+key=\{`\$\{profileId\}:\$\{productId\}:\$\{exactEdition\}`\}\s+productId=\{productId\}\s+profileId=\{profileId\}\s+edition=\{exactEdition\}/.test(reportPage), "report page must pass exact edition and explicit profile and remount on context changes");
assert(detailClient.includes("profileId?: string") && detailClient.includes("edition?: string") && detailClient.includes("JSON.stringify({ productId, profileId, edition })"), "detail client must send only productId, profileId, and the optional edition selector");
assert(!detailClient.includes("sessionStorage"), "detail client must not use free-analysis sessionStorage as report input");
assert(detailRoute.includes("isProfileId(input.profileId)"), "detail API must reject missing/invalid profileId");
assert(detailRoute.includes("getUserProfile(input.profileId, user.id)"), "detail API must verify profile ownership");
assert(detailRoute.includes("getActiveProfile(user.id)") && detailRoute.includes("activeProfile.id !== profile.id"), "detail API must reject a report request for a non-active profile");
assert(detailRoute.includes("getActiveEntitlementForProfile"), "detail API must use strict profile entitlement lookup");
const entitlementIndex = detailRoute.indexOf("getActiveEntitlementForProfile");
const generateIndex = detailRoute.indexOf("generatePaidAnalysisDetailForPurchasedRuntime(");
assert(entitlementIndex !== -1 && generateIndex !== -1 && entitlementIndex < generateIndex, "detail entitlement check must precede paid analysis runtime generation");
assert(detailRoute.includes("status: 400") && detailRoute.includes("status: 404") && detailRoute.includes("status: 403"), "detail API must distinguish invalid, foreign, and no-entitlement requests");
console.log("5. detail API verifies profile entitlement before OpenAI ✓");

assert(!purchaseServer.includes("export async function hasActiveEntitlement("), "account-wide entitlement accessor must be removed");
assert(!purchaseServer.includes("export async function getActiveEntitlement("), "account-wide entitlement lookup must be removed");
assert(!accessPanel.includes("hasActiveEntitlement(user.id") && !reportGate.includes("hasActiveEntitlement(user.id") && !detailRoute.includes("hasActiveEntitlement(user.id"), "paid-analysis boundaries must not retain account-wide access calls");
console.log("6. account-wide paid-analysis entitlement fallback removed ✓");

console.log("\nprofile-context-access-regression passed ✓");
