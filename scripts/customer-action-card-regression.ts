import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

// The audited customer surfaces share one opt-in visual treatment; the four
// disconnected legacy components and administrator-only screens are out of scope.
const baseline: Record<string, number> = {
  "app/account/NiceAdultVerificationButton.tsx": 1,
  "app/account/page.tsx": 4,
  "app/ai-consulting/AiConsultingPortfolioClient.tsx": 5,
  "app/ai-consulting/credits/page.tsx": 4,
  "app/ai-consulting/credits/refunds/page.tsx": 3,
  "app/ai-consulting/credits/success/page.tsx": 1,
  "app/auth/login/page.tsx": 3,
  "app/auth/signup/page.tsx": 2,
  "app/checkout/[productId]/CheckoutAccessPanel.tsx": 1,
  "app/checkout/[productId]/page.tsx": 2,
  "app/checkout/success/page.tsx": 1,
  "app/components/HomeMarketplaceContent.tsx": 1,
  "app/components/HomeStorefrontV2.tsx": 1,
  "app/components/HomeWeatherLine.tsx": 3,
  "app/components/LegalDocumentPage.tsx": 5,
  "app/components/MonthlyFreeAnalysisRefreshNotice.tsx": 1,
  "app/components/ProductReviewSummary.tsx": 1,
  "app/components/ProfileSelector.tsx": 1,
  "app/components/PurchasedAnalysesListMultiEdition.tsx": 2,
  "app/components/PwaInstallGuide.tsx": 1,
  "app/components/ReportLibraryReturnLink.tsx": 1,
  "app/components/TrustPrinciplesCard.tsx": 1,
  "app/components/purchaseConversion/ConversionMemberProfileInput.tsx": 1,
  "app/instagram-data-deletion/page.tsx": 6,
  "app/my-unboda/page.tsx": 3,
  "app/mypage/page.tsx": 3,
  "app/mypage/payments/page.tsx": 3,
  "app/paid-analysis/[productId]/report/page.tsx": 1,
  "app/purchased-analyses/page.tsx": 1,
  "app/recommendations/page.tsx": 1,
  "app/special-analysis/compatibility/PairCompatibilityPage.tsx": 2,
  "app/special-analysis/compatibility/family/page.tsx": 2,
  "app/special-analysis/compatibility/family/parent-child/page.tsx": 2,
  "app/special-analysis/compatibility/guide/[slug]/page.tsx": 2,
  "app/support/SupportCenterClient.tsx": 5,
  "app/today/page.tsx": 1
};
const legacy = new Set([
  "app/ai-consulting/AiConsultingChatClient.tsx",
  "app/components/PaidProductDiscoveryLinks.tsx",
  "app/components/PaidProductSeoIntro.tsx",
  "app/components/PurchasedAnalysesList.tsx",
]);
const root = process.cwd();
const css = readFileSync(join(root, "app/globals.css"), "utf8");
function assert(ok: boolean, message: string): void { if (!ok) throw new Error(message); }
for (const token of [".ub-action-card {", ".ub-action-card--compact", ".ub-action-card--inline", ".ub-action-card--feature", ".ub-action-card--danger", ".ub-action-card--inverse", ".ub-action-card:focus-visible", ".ub-action-card:disabled", "prefers-reduced-motion", "text-decoration: none", "overflow-wrap: anywhere"]) {
  assert(css.includes(token), `Missing shared action card presentation: ${token}`);
}
assert((css.match(/\n\.ub-action-card\s*\{/g) ?? []).length === 1, "Shared base action card style must be defined only once");
const counts = new Map<string, number>();
function scan(directory: string): void {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const file = join(directory, entry.name);
    const path = relative(root, file).split("\\").join("/");
    if (entry.isDirectory()) {
      if (path !== "app/admin" && path !== "app/internal") scan(file);
    } else if (entry.name.endsWith(".tsx") && !legacy.has(path)) {
      const source = readFileSync(file, "utf8");
      assert(!/(?:^|[\s"'`])(?:underline|hover:underline)(?=$|[\s"'`])/m.test(source), `Customer underline-only action remains: ${path}`);
      const count = (source.match(/(?:^|[\s"'`])ub-action-card(?=$|[\s"'`])/g) ?? []).length;
      if (count) counts.set(path, count);
    }
  }
}
scan(join(root, "app"));
for (const [path, expected] of Object.entries(baseline)) {
  assert((counts.get(path) ?? 0) >= expected, `Missing audited action card(s): ${path}`);
}
assert(/<Link\s+href=\{backHref\}\s+className="ub-action-card"\s*>\s*<span aria-hidden="true">←<\/span> 이전 화면으로 돌아가기\s*<\/Link>/.test(readFileSync(join(root, "app/auth/login/page.tsx"), "utf8")), "Login back navigation must use the shared action card");
const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
assert(total >= 78, "All 78 audited customer controls must use the shared card style");
console.log(`customer-action-card-regression passed: ${total} controls in ${counts.size} files`);
