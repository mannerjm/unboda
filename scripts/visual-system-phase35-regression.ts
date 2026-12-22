import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function read(path: string) {
  return readFileSync(path, "utf8");
}

const layout = read("app/layout.tsx");
const shell = read("app/components/AppShell.tsx");
const guestSaju = read("app/guest-saju/page.tsx");
const guestLoading = read("app/guest-loading/page.tsx");
const memberLoading = read("app/loading/page.tsx");
const loadingVisual = read("app/components/MysticLoadingScreen.tsx");
const memberSaju = read("app/saju/page.tsx");
const result = read("app/result/page.tsx");
const recommendations = read("app/recommendations/page.tsx");
const deep = read("app/deep-analysis/page.tsx");
const login = read("app/auth/login/page.tsx");
const signup = read("app/auth/signup/page.tsx");
const compatibility = read("app/special-analysis/compatibility/page.tsx");
const paidDetail = read("app/paid-analysis/[productId]/page.tsx");
const checkout = read("app/checkout/[productId]/page.tsx");
const mypage = read("app/mypage/page.tsx");
const interests = read("app/interests/page.tsx");
const interestedList = read("app/components/InterestedAnalysesList.tsx");
const purchased = read("app/purchased-analyses/page.tsx");
const purchasedList = read("app/components/PurchasedAnalysesListMultiEdition.tsx");
const support = read("app/support/SupportCenterClient.tsx");
const account = read("app/account/page.tsx");
const admin = read("app/admin/page.tsx");
const adminGuide = read("app/admin/guide/page.tsx");
const adminSupport = read("app/admin/support/page.tsx");
const adminAi = read("app/admin/ai-consulting/page.tsx");
const adminAiOperations = read("app/admin/ai-consulting/operations/page.tsx");
const adminGrowth = read("app/admin/AdminGrowthOverview.tsx");
const adminRefunds = read("app/admin/AdminRefundClosureOverview.tsx");
const adminOperations = read("app/admin/AdminOperationsOverview.tsx");
const adminLookup = read("app/admin/AdminLookupConsole.tsx");
const adminSupportConsole = read("app/admin/support/AdminSupportConsole.tsx");

assert(layout.includes('bg-[#f5f7fc]'), "root canvas must use the cool visual-system background");
assert(!layout.includes("#f7f3ea"), "root layout must not restore the legacy beige canvas");

for (const [name, source] of [
  ["AppShell", shell],
  ["guest free-saju", guestSaju],
  ["member free-saju", memberSaju],
  ["free result", result],
  ["recommendations", recommendations],
  ["deep analysis", deep],
  ["login", login],
  ["signup", signup],
  ["compatibility catalog", compatibility],
  ["paid detail", paidDetail],
  ["checkout", checkout],
  ["my page", mypage],
  ["interests", interests],
  ["purchased analyses", purchased],
  ["support", support],
  ["account", account],
  ["admin", admin],
  ["admin guide", adminGuide],
  ["admin support", adminSupport],
  ["admin AI quality", adminAi],
  ["admin AI operations", adminAiOperations],
] as const) {
  assert(!source.includes("#f7f3ea"), `${name} must not use the legacy beige page canvas`);
}


const phase35CompletionSurfaces = [
  ["my page", mypage],
  ["interests", interests],
  ["interested analyses list", interestedList],
  ["purchased analyses", purchased],
  ["purchased analyses list", purchasedList],
  ["support", support],
  ["account", account],
  ["admin", admin],
  ["admin guide", adminGuide],
  ["admin support", adminSupport],
  ["admin AI quality", adminAi],
  ["admin AI operations", adminAiOperations],
  ["admin growth", adminGrowth],
  ["admin refunds", adminRefunds],
  ["admin operations", adminOperations],
  ["admin lookup", adminLookup],
  ["admin support console", adminSupportConsole],
] as const;

for (const [name, source] of phase35CompletionSurfaces) {
  for (const warmToken of ["#f7f3ea", "#fbfbfa", "#cdbb98", "#f3eee4"]) {
    assert(!source.includes(warmToken), `${name} must not use legacy warm token ${warmToken}`);
  }
  assert(!source.includes("text-stone-") && !source.includes("bg-stone-") && !source.includes("border-stone-"), `${name} must use the cool slate-based neutral system`);
}

for (const [name, source] of [
  ["my page", mypage],
  ["interests", interests],
  ["purchased analyses", purchased],
  ["support", support],
  ["account", account],
  ["admin", admin],
  ["admin guide", adminGuide],
  ["admin support", adminSupport],
  ["admin AI quality", adminAi],
  ["admin AI operations", adminAiOperations],
] as const) {
  if (name.startsWith("admin")) {
    assert(source.includes('min-h-screen bg-white') && !source.includes('bg-[#f5f7fc]'), `${name} must use the approved white admin canvas`);
  } else {
    assert(source.includes('bg-[#f5f7fc]'), `${name} must use the cool Phase 3.5 canvas`);
  }
}

assert(mypage.includes('bg-[#eeecff]') && mypage.includes('border-[#b9b2f6]'), "My Page active profile emphasis must use violet rather than beige");
assert(interests.includes("MY LIBRARY") && purchased.includes("MY LIBRARY"), "library pages must share the renewed hierarchy");

// Interest library must match the purchased-report library's finished header system
// without altering the server-authoritative profile or saved-interest controls.
assert(interests.includes('max-w-5xl') && interests.includes('rounded-[2rem] border border-[#dce1ef] bg-white p-6 shadow-sm sm:p-8'),
  "interest library must match purchased library width and premium header treatment");
assert(!interests.includes("현재 분석 대상 · {activeProfile.label}") && shell.includes("data-sidebar-active-profile") && interests.includes('href="/mypage"') && interests.includes("프로필 변경"),
  "interest library must preserve the existing active profile source and My Page link");
assert(interestedList.includes("아직 저장한 관심 분석이 없어요")
  && interestedList.includes("왼쪽 심층 분석 또는 전문 분석 메뉴")
  && !interestedList.includes("다른 심층 분석 둘러보기"),
  "interest library must show an informative empty state without unsolicited cross-navigation CTAs");
assert(!interestedList.includes("최근 저장한 관심 분석")
  && interestedList.includes("전체 관심 분석")
  && interestedList.includes('lg:grid-cols-2')
  && interestedList.includes("저장 {displayAnalyses.length}개")
  && interestedList.includes("PREMIUM_PRODUCT_PHOTOS")
  && !interestedList.includes("궁합 상품 저장")
  && interestedList.includes('"compatibility"'),
  "saved interests must render one responsive photo library without extra badges");
assert(interestedList.includes("removeAnalysisAction(productId)")
  && interestedList.includes("setRemovedIds")
  && interestedList.includes("item.currentState.ownsCurrentEdition")
  && interestedList.includes('"/purchased-analyses"')
  && interestedList.includes("분석 자세히 보기")
  && !interestedList.includes("현재 회차 미보유")
  && !interestedList.includes("관심 저장됨"),
  "interest redesign preserves removal and ownership routing with only requested buttons");
assert(!interestedList.includes("새 회차 구매") && !interestedList.includes("재구매"),
  "interest cards must not silently introduce unapproved repurchase prompts");

assert(support.includes('fetch("/api/support/requests"'), "support request submission behavior must remain intact");

assert(mypage.includes('max-w-5xl') && mypage.includes('aria-labelledby="account-status-heading"')
  && mypage.includes('rounded-[2rem] border border-[#dce1ef] bg-white')
  && !mypage.includes('aria-labelledby="library-heading"') && !mypage.includes("내 보관함")
  && shell.includes('href: "/purchased-analyses"') && shell.includes('href: "/interests"'),
  "My Page must omit duplicate library cards and preserve dedicated library navigation");
assert(mypage.includes('aria-labelledby="profile-management-heading"')
  && mypage.includes('aria-labelledby="payment-history-heading"')
  && mypage.includes('href="/mypage/payments"')
  && mypage.includes('onClick={() => void signOut()}')
  && mypage.includes('onClick={openCreateForm}'),
  "My Page redesign must preserve profile, payment and account actions");
assert(support.includes('max-w-5xl') && support.includes('rounded-[2rem] border border-[#dce1ef] bg-white')
  && support.includes('MY REQUESTS') && support.includes('접수된 문의가 없습니다.'),
  "Support Center must match premium card system in empty and inquiry states");
assert(support.includes('onClick={() => { setCategory(item);')
  && support.includes('initialRefundOrder') && support.includes('invalidRefundOrder')
  && support.includes('onSubmit={submit}') && support.includes('window.location.reload()'),
  "Support visual changes must preserve category selection, refund-order guards, inquiry submit and refresh");

assert(account.includes('fetch("/api/account/status"') && account.includes('fetch("/api/account/request-closure"'), "account lifecycle behavior must remain intact");
assert(admin.includes("getAdminGrowthDashboard") && admin.includes("getAdminRefundClosureDashboard"), "admin dashboard data behavior must remain intact");
assert(adminSupport.includes("listSupportRequestsForOperator"), "admin support data behavior must remain intact");

assert(shell.includes("linear-gradient(170deg,#ffffff_0%,#f8f3ff_52%,#efe7ff_100%)"), "desktop detail sidebar must match the approved premium lavender/white homepage");
assert(shell.includes("linear-gradient(135deg,#7b4de4,#9c72f2)"), "mobile active navigation must retain a visible violet brand accent");
assert(shell.includes('bg-[#f5f7fc]'), "shell content canvas must use cool white");

assert(guestSaju.includes("먼저, 나의 흐름부터"), "guest free-saju must use the renewed entry narrative");
assert(guestSaju.includes("무료로 내 흐름 보기"), "guest free-saju must keep the renewed primary CTA");
assert(guestSaju.includes('fetch("/api/guest-free-analysis/start"'), "guest free-saju runtime must remain unchanged");
assert(guestSaju.includes('router.push("/guest-loading")'), "guest free-saju must still enter the generation route");

assert(guestLoading.includes("MysticLoadingScreen"), "guest loading must use shared Modern Mystic loading");
assert(memberLoading.includes("MysticLoadingScreen"), "member loading must use shared Modern Mystic loading");
assert(loadingVisual.includes("당신의 흐름을 읽고 있어요."), "shared loading visual must explain the analysis state");
assert(loadingVisual.includes("사주 구조 확인") && loadingVisual.includes("현재 흐름 계산") && loadingVisual.includes("다음 질문 찾기"), "loading visual must show the three analysis stages");

assert(result.includes('bg-[#f5f7fc]'), "free result must use cool reading canvas");
assert(!result.includes("#f6f4ef"), "free result must not use the warm phase-3 canvas");
assert(result.includes("restoreStoredResult") && result.includes("calculateWeightedElements") && result.includes("calculateSeun"), "free-result calculation/restoration contracts must remain present");

assert(recommendations.includes('bg-[#f5f7fc]'), "recommendation page must use cool reading canvas");
assert(deep.includes('bg-[radial-gradient(ellipse_at_50%_0%,#ffffff_0%,#faf5ff_55%,#efe6ff_100%)]') && !deep.includes("#f6f4ef"), "deep-analysis storefront must use the approved white/lavender brand canvas, never the legacy beige one");

assert(login.includes('bg-[#f5f7fc]') && signup.includes('bg-[#f5f7fc]'), "auth entry screens must use cool canvas");
assert(login.includes("signInWithPassword"), "login auth behavior must remain intact");
assert(signup.includes('fetch("/api/auth/signup"'), "signup behavior must remain intact");

assert(!compatibility.includes("#fbf6ed") && !compatibility.includes("#dfd3c1"), "compatibility catalog must not restore the old warm card palette");
assert(paidDetail.includes('bg-[#f5f7fc]'), "paid product detail must use cool canvas");
assert(checkout.includes('bg-[#f5f7fc]'), "checkout must use cool canvas");
assert(checkout.includes("js.tosspayments.com/v2/standard"), "Toss checkout integration must remain intact");


/* Premium detail visual regression only. Functional contracts above remain in force. */
const css = read("app/globals.css");
const premiumLoader = read("app/components/MysticLoadingScreen.tsx");
const aiPortfolio = read("app/ai-consulting/AiConsultingPortfolioClient.tsx");
const paidReport = read("app/paid-analysis/[productId]/PaidAnalysisV4Report.tsx");
const paidCompatibility = read("app/components/CompatibilityPaidReportView.tsx");
const checkoutSuccess = read("app/checkout/success/page.tsx");
const mainLanding = read("app/components/HomeExperience.tsx");
assert(shell.includes("unboda-detail-theme"), "AppShell detail theme must be opt-in, not global");
assert(css.includes("UNBODA DETAIL VISUAL THEME") && css.includes(".unboda-detail-theme"),
  "shared detail colors should use premium white-lavender tokens");
assert(!mainLanding.includes("unboda-detail-theme"), "the approved homepage must remain visually unchanged");
assert(guestSaju.includes("unboda-standalone-theme") && guestSaju.includes("bg-[radial-gradient(ellipse_at_75%_10%"),
  "guest free-saju form must use the premium light canvas");
assert(guestSaju.includes('fetch("/api/guest-free-analysis/start"') &&
       guestSaju.includes('router.push("/guest-loading")') &&
       guestSaju.includes("age14OrOlderConfirmed"),
  "guest free generation and age gates must not change for visual styling");
assert(premiumLoader.includes('asSection ? "section" : "main"') &&
       premiumLoader.includes("showAnimation") &&
       premiumLoader.includes("{title}") && premiumLoader.includes("{description}") &&
       premiumLoader.includes("rounded-[2.25rem]"),
  "shared paid/free loading keeps exact copy and animated/stopped states");
assert(checkoutSuccess.includes('fetch(`/api/orders/${encodeURIComponent(orderId)}/confirm-payment`') &&
       checkoutSuccess.includes('router.replace(') &&
       checkoutSuccess.includes("radial-gradient(circle_at_72%_14%"),
  "checkout approval UI must preserve server payment confirmation and redirects");
assert(aiPortfolio.includes('onSubmit={submitQuestion}') &&
       aiPortfolio.includes("data-ai-composer=") &&
       aiPortfolio.includes("bg-[radial-gradient(ellipse_at_86%_20%") &&
       aiPortfolio.includes("/teachers/undam-consulting.webp") && aiPortfolio.includes("/teachers/undam-consulting-banner.webp"),
  "AI 상담 questions and conversation history remain wired into visually polished UI");
assert(paidReport.includes("detail.conclusion.headline") &&
       paidReport.includes("bg-[linear-gradient(160deg,#fffefe_0%,#faf6ff_45%,#f0eaff_100%)]"),
  "premium report content must remain bound to existing detail data");
assert(paidCompatibility.includes("report.relationshipCore.headline") &&
       paidCompatibility.includes("border-[#e1d3f5]"),
  "compatibility report remains actual data-backed while styled");

console.log("Visual system phase 3.5 regression passed ✓");
