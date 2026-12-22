import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function read(path: string): string {
  return readFileSync(path, "utf8");
}

const portfolio = read("app/lib/aiConsulting/portfolio.ts");
const portfolioApi = read("app/api/ai-consulting/portfolio/route.ts");
const portfolioQuestionApi = read("app/api/ai-consulting/portfolio/question/route.ts");
const client = read("app/ai-consulting/AiConsultingPortfolioClient.tsx");
const page = read("app/ai-consulting/page.tsx");
const entry = read("app/paid-analysis/[productId]/report/AiConsultingEntryCard.tsx");
const library = read("app/components/PurchasedAnalysesListMultiEdition.tsx");
const preview = read("app/admin/ai-consulting-preview/page.tsx");
const creditMigration = read("supabase/migrations/043_ai_consulting_profile_credit_ledger.sql");
const runtimeMigration = read("supabase/migrations/044_ai_consulting_credit_runtime.sql");
const memoryApi = read("app/api/ai-consulting/memories/route.ts");
const answerPipeline = read("app/lib/aiConsulting/answerPipeline.ts");

assert(portfolio.includes("listUserPaidAnalysisSummaries"), "portfolio must derive owned scope from active paid-analysis summaries");
assert(portfolio.includes('summary.profileId === input.profileId'), "portfolio owned scope must stay profile-scoped");
assert(portfolio.includes('summary.reportStatus === "completed"'), "only completed paid reports may expand consulting scope");
assert(portfolio.includes("Boolean(summary.analysisEditionKey)"), "portfolio scope must remain exact-edition bound");
assert(portfolio.includes("getAiConsultingCreditBalance(input)"), "portfolio must use the existing shared profile credit balance");
assert(portfolio.includes("evaluateAiConsultingScope"), "portfolio router must reuse existing deterministic product scope evaluation");
assert(portfolio.includes("routingScore("), "portfolio router must rank eligible owned reports deterministically");
assert(portfolio.includes('scope.scopeTier === "CORE" ? 20') && portfolio.includes('scope.scopeTier === "BRIDGE" ? 5'), "owned CORE reports must outrank broader BRIDGE answers");
assert(portfolio.includes("isAiConsultingContinuationQuestion") && portfolio.includes("continuationFollowup") && portfolio.includes("continuation: continuationFollowup && isPreferredSource"), "validated short follow-ups must inherit only the previous owned source, not every report");
assert(answerPipeline.includes("continuation: input.continuation === true"), "answer pipeline must reproduce the server-validated continuation scope before charging");
assert(portfolio.includes("ensureGeneralAiConsultingThread") && !portfolio.includes('state: "clarify_source"'), "ambiguous portfolio questions may use independent consultation");
assert(portfolio.includes("answerGeneralPortfolioQuestion"), "questions outside owned analyses must have a general answer route");
assert(portfolio.includes("preferredProductId") && portfolio.includes("preferredEditionKey"), "a report-originated question must be able to prefer its exact owned report");
assert(portfolio.includes("ensureAiConsultingThreadForAnalysis"), "portfolio routing must preserve exact report entitlement/thread boundaries");
assert(portfolio.includes("answerAiConsultingQuestion"), "portfolio answers must reuse the existing charge-safe grounded answer pipeline");
assert(portfolio.includes("recordAiConsultingSuccessOutcome") && portfolio.includes("recordAiConsultingFailureOutcome"), "portfolio answers must remain visible to AI operations telemetry");
assert(!portfolio.includes("insert into") && !portfolio.includes("grantEntitlement"), "portfolio routing must not create commercial access outside existing boundaries");

assert(portfolioApi.includes("getCurrentUser") && portfolioApi.includes("getActiveProfile"), "portfolio state API must authenticate and enforce active profile");
assert(portfolioApi.includes("activeProfile.id !== profile.id"), "portfolio state API must reject non-active profiles");
assert(portfolioQuestionApi.includes("getCurrentUser") && portfolioQuestionApi.includes("getActiveProfile"), "portfolio question API must enforce auth and active profile");
assert(portfolioQuestionApi.includes("crypto.randomUUID") === false, "portfolio question API must not invent hidden retry request ids");
assert(portfolioQuestionApi.includes("300"), "portfolio question API must keep the 300-character cap");
assert(portfolioQuestionApi.includes("answerAiConsultingPortfolioQuestion"), "portfolio question API must delegate to the server router");

assert(page.includes("getActiveProfile") && page.includes("AiConsultingPortfolioClient"), "AI consulting page must be a profile-scoped unified hub");
assert(page.includes("focusProductId") && page.includes("focusEdition"), "report-originated navigation must keep an optional starting context without restricting the hub");
assert(page.includes("getAiConsultingPortfolioState") && page.includes("reportEntryMatchesProfile") && page.includes("verifiedReport") && page.includes("initialPortfolioState={initialPortfolioState}") && !page.includes("messageSource: requestedReport"), "report entry must verify ownership but load unified history instead of fixing the consultation to one report");
assert(client.includes("initialPortfolioState ?? null") && client.includes("setPortfolio(initialPortfolioState)") && client.includes("reportEntryUnavailable"), "server-verified report context must be available on first render and invalid links must not claim an unrelated report");

for (const copy of [
  "운담 선생님과 AI 상담하기",
  "공용 질문권",
  "모든 보유 분석에서 함께 사용",
  "상담할 분석은 질문 내용에 따라 AI가 자동으로 찾습니다.",
  "답할 수 없는 질문은 차감하지 않아요.",
]) {
  assert(client.includes(copy), `unified AI consulting UX must expose: ${copy}`);
}
const trustCard = read("app/components/TrustPrinciplesCard.tsx");
assert(client.includes("<TrustPrinciplesCard compact />") && trustCard.includes("리포트 없이도 AI 상담") && trustCard.includes("실제 보유한 유효한 리포트는 관련 질문에 참고합니다."), "preserve existing trust guidance after removing duplicate paragraphs");
assert(client.includes('fetch("/api/ai-consulting/portfolio/question"'), "unified composer must submit through the portfolio router");
assert(client.includes("preferredProductId") && client.includes("preferredEditionKey") && client.includes("preferContinuation: true"), "previous conversation can inform automatic routing without customer-selected report restrictions");
assert(client.includes('data-section="portfolio-conversation"') && client.includes('data-ai-composer="portfolio-sticky"'), "unified composer must stay inside the conversation section");
assert(client.includes("sourceTitle") && client.includes("sourceEditionLabel"), "each aggregated message must show which report/edition grounded it");
assert(client.includes("threadId: message.threadId"), "memory writes must preserve the originating internal thread");
assert(client.includes("showAllAnalyses") && client.includes("ownedAnalyses.slice(0, 3)"), "the purchase library must use all completed owned reports, not the birth-time-filtered consultation scope");
assert(client.includes("filteredAnalyses.slice(0, visibleAnalysisLimit)") && client.includes("분석 8개 더 보기"), "expanded analyses must remain bounded and searchable, never render hundreds of chips at once");
assert(client.includes("visibleAnalyses.map((analysis) => (") && !client.includes("setChosenSource") && !client.includes("loadPortfolio(analysis)") && !client.includes("시작 기준"), "purchased report chips must remain read-only and must not set the consultation basis");
assert(portfolio.includes("ownedAnalyses: AiConsultingPortfolioAnalysis[]") && portfolio.includes("ownedAnalyses.push(") && portfolio.includes("analyses: currentAnalyses, ownedAnalyses"), "all completed owned reports must be returned separately from the automatic routing set");
assert(portfolio.includes("AnalysisInputSnapshotSchema.safeParse(") && portfolio.includes("canonicalAnalysisInputMatches(") && portfolio.includes("historicalCohort"), "previous-input report entry must route across every matching purchase-time snapshot, without mixing changed birth times");
assert(client.includes("portfolio?.ownedAnalyses ?? []") && client.includes("ownedAnalysisLibrary") && client.includes("{!isLoading && portfolio ? ("), "owned reports must be discoverable even when no current-input reports can answer new questions");
assert(client.includes('id="owned-analysis-selector"') && client.includes('aria-controls="owned-analysis-selector"') && client.includes('setManagementPanel((value) => value === "owned" ? null : "owned")') && client.includes('href="/purchased-analyses"'), "customers can inspect owned analyses through the management menu without choosing the active consultation basis");
const consultingHeader = client.slice(client.indexOf("<header "), client.indexOf("</header>"));
assert(!consultingHeader.includes("구매한 분석 보기") && consultingHeader.includes("공용 질문권") && consultingHeader.includes("질문권 구매하기 →"), "top banner must omit only the duplicate purchased-analysis shortcut and retain credit purchase access");
assert(client.includes("전체 보기 · +") && client.includes("접기"), "owned analysis display must support expand/collapse for the full portfolio");
assert(client.includes("최근 구매한 분석 ${Math.min(3, ownedAnalyses.length)}개") && client.includes("전체 보유 분석 ${filteredAnalyses.length}개"), "owned-analysis labels must show the full purchased count even when eligible consultation scope differs");
assert(client.includes("답변 완료 시 질문권 1회 차감 · 답할 수 없는 질문은 차감하지 않아요.") && !client.includes("상담 이용 안내"), "consulting guidance must be one readable line without repetitive policy chips");
assert(!client.includes("dangerouslySetInnerHTML"), "unified consultation must render model output as plain text");

assert(entry.includes("질문권은 보유 분석에서 함께 사용해요."), "paid-report entry must explain shared credits in customer language");
assert(entry.includes("presentation.productTitle") && client.includes("질문권은 모든 보유 분석에서 함께 사용해요."), "report entry must identify its purchased analysis; shared-credit scope must stay clear in simple Korean");
assert(entry.includes("const href = `/ai-consulting?") && entry.includes("지난 상담 이어가기"), "report entry must preserve report-scoped routing and concise continuation copy into the shared hub");
assert(entry.includes("이 리포트로 상담 선생님에게 질문하기") && entry.includes("상담 화면 보기") && entry.includes("새 답변을 받으려면 질문권이 필요해요."), "first-time buyer must see a clear report-scoped action without claiming zero-credit consultations are free");

assert(library.includes("AI 상담 · 구매한 분석 이어보기") && library.includes("리포트 읽고 끝내지 말고, AI에게 바로 물어보세요"), "purchased library must foreground a concise report-to-AI action");
assert(library.includes("새 답변에는 질문권이 필요해요."), "library must not imply AI answers are free without question credits");
assert(library.includes("구매한 분석 바탕으로 답변") && library.includes("리포트 이어서 질문"), "library must concisely explain report-grounded AI consulting");
assert(library.includes("지난 상담 이어보기") && library.includes("리포트 읽고 끝내지 말고, AI에게 바로 물어보세요"), "library should expose continuation without a lengthy policy paragraph");
assert(library.includes("통합 AI 상담 바로가기"), "library must expose a single prominent global AI consultation entry");
assert(library.includes("다른 심층 분석이나 전문 분석을 둘러볼 수 있습니다."), "library next-question copy must remain future-category neutral");
assert(library.includes("전문 분석 보기"), "library specialist CTA must use the generic label");
assert(!library.includes("이 리포트로 질문하기"), "purchased library must avoid per-report AI consultation buttons now that the unified hub is the single entry point");

assert(preview.includes("AiConsultingPortfolioClient"), "operator preview must render the unified portfolio client");
assert(preview.includes("재물·이직·관계·학업·창업 리포트를 한 상담에서 자동 연결"), "operator preview must demonstrate multi-product scope with enough samples for expansion");
assert(preview.includes("previewData={PREVIEW_DATA}"), "operator preview must remain static and non-mutating");
assert(preview.includes('productId: "study-learning-strategy"') && preview.includes('productId: "business-startup-readiness"'), "operator preview must include more than three analyses so expand/collapse is visible");
assert(!client.includes('공용 질문권 {portfolio.questionsRemaining}회'), "shared credit count must not be duplicated in the continuation card");
assert((client.match(/질문권 구매하기 →/g) ?? []).length === 1 && client.includes("질문권 구매 후 상담하기 →"), "credited customers can buy more; zero-credit customers get the composer-adjacent purchase action");
assert((client.match(/질문권 상품 안내 보기 →/g) ?? []).length === 2 && !client.includes("질문권 상품 보기 →"), "review-only credit products must retain informational links instead of claiming checkout availability");
assert(!client.includes("credit-recharge-title") && !client.includes("질문권이 0회예요. 이어서 질문해 보세요!"), "zero-credit state must not repeat a full-width purchase banner");
assert(!client.includes("AI_CONSULTING_CREDIT_BUNDLES"), "bundle prices belong on the credit purchase page, not in a duplicate consultation banner");
assert(client.includes("질문은 이 탭에 임시 보관되며 지금은 전송되지 않아요.") && client.indexOf('data-ai-composer="portfolio-sticky"') < client.indexOf("{ownedAnalysisLibrary}"), "zero-credit customers must see the same composer before the report library, without duplicate empty panels");
assert((client.match(/href=\{creditPurchaseHref\}/g) ?? []).length === 2 && client.includes("portfolio.questionsRemaining > 0 ? (") && client.includes("creditPurchaseHref && !isPreview ? ("), "the header purchase link is always available for eligible users and composer link handles zero credits");
assert(portfolio.includes('order("created_at", { ascending: false })') && portfolio.includes(".limit(41)") && !portfolio.includes(".limit(200)"), "conversation must load the latest page rather than the first 200 oldest messages");
assert(client.includes("loadOlderMessages") && client.includes("이전 상담 더 보기") && portfolioApi.includes("messageBefore"), "older conversations must have an authenticated cursor-based retrieval path");
assert(client.includes("preferContinuation") && portfolio.includes("input.preferContinuation") && portfolioQuestionApi.includes("input.preferContinuation === true"), "follow-up context must be validated by the server without pinning unrelated new questions");
assert(client.includes("showMemories") && client.includes("관리하기") && client.includes('id="undam-memory"'), "saved memories must remain editable while current situations stay visible");
assert(client.includes("portfolio.questionsRemaining > 0 ? <div>") && client.includes("추천 질문"), "suggested question buttons must not appear when no question can be submitted");
assert(client.includes("function unifiedSuggestedQuestion(analysis: AiConsultingPortfolioAnalysis)") && client.includes("for (const analysis of portfolio.analyses.slice(0, 8))"), "unified question examples must use the currently eligible purchased analyses, not the unfiltered historical library or the report-entry source");
assert(client.includes("재물운과 관련해 수입과 지출에서 지금 가장 먼저 점검할 점은 뭐야?") && client.includes("수면 리듬을 지키려면 취침 전 생활 습관 중 무엇부터 점검해야 할까?"), "money and sleep reports must produce distinguishable topic-first questions");
assert(client.includes("const question = unifiedSuggestedQuestion(analysis)") && !client.includes("const first = analysis.suggestedQuestions[0]") && client.includes("추천 질문 · 자동 연결"), "recommendations must name their topic rather than copying this-report prompts into a hub with no selected report");
assert(client.includes("onClick={() => setQuestion(suggestion)}") && client.includes("await sendQuestion(question)"), "topic suggestions must fill the same automatic-routing composer without auto-submitting or pinning a product");

assert(client.includes("visibleChatMessages.length === 0 && (portfolio.questionsRemaining > 0 || hasOlderMessages)") && !client.includes("첫 상담 기록이 아직 없어요. 위에서 질문권 상품과 이용 방법을 확인해 주세요.") && client.includes("visibleChatMessages.map((message)"), "zero-credit new visitors must not see a repeated empty-history warning; previously saved messages remain readable");
assert(client.includes("현재 질문권 결제 준비 중") && client.includes("질문권 상품 안내 보기 →"), "review-only checkout must not imply customers can immediately buy credits");
assert(client.includes("const draftKey = `unboda:ai-consulting:draft:${profileId}`") && client.includes("window.sessionStorage.getItem(draftKey)") && client.includes("window.sessionStorage.setItem(draftKey, question)") && client.includes("window.sessionStorage.removeItem(draftKey)"), "unsent questions must survive the credit-checkout roundtrip in tab-scoped, profile-scoped storage and clear after an answer");
assert(client.includes("draftHydratedFor !== draftKey") && client.includes("setDraftHydratedFor(draftKey)"), "draft hydration must not overwrite a different profile draft on navigation");
assert(client.includes("portfolio.questionsRemaining <= 0") && client.includes("if (!portfolio || portfolio.questionsRemaining <= 0) return;"), "zero-credit questions must never reach the submit API, even via a programmatic form submit");
assert(client.includes('id="portfolio-question"') && client.includes('data-ai-composer="portfolio-sticky"') && !client.includes("              {portfolio.questionsRemaining > 0 ? (\n                <form"), "the text input must be present regardless of credit balance");
assert(!client.includes("OWNED ANALYSES") && !client.includes("LONG-TERM MEMORY") && client.includes("내 보유 분석") && client.includes("내 상황 · 목표"), "customer-facing card headings must use simple Korean and present memory as a customer-owned situation asset");
assert(portfolio.includes("id.lt.${input.beforeId}") && portfolioApi.includes("messageBeforeId") && client.includes("beforeId: oldest.id"), "history pagination must use timestamp plus message ID to avoid dropping messages sharing a timestamp");
assert(portfolio.includes("messageSource?: { productId: string; analysisEditionKey: string } | null") && portfolio.includes("analyses: messageAnalyses"), "large multi-report portfolios must retrieve selected report history without paging unrelated conversations");
assert(portfolioApi.includes("messageProductId") && portfolioApi.includes("messageEdition") && portfolioApi.includes("messageSource:"), "report-scoped history must pass through the existing authenticated portfolio API");
assert(!client.includes('portfolioParams.set("messageProductId"') && !client.includes('params.set("messageProductId"') && client.includes("const visibleChatMessages = allLoadedMessages;"), "unified consultation and paged history must not be filtered to a customer-selected source");
assert(client.includes("portfolioRequestSeq.current"), "slow asynchronous history responses must not replace a newer consultation");
assert(client.includes("통합 AI 상담") && client.includes("운담 선생님") && !client.includes("activeAnalysis") && !client.includes("sourceMode") && !client.includes("다른 분석으로 상담하기") && !client.includes('kind: "select"'), "unified composer must not present a fixed report title, report-selection controls or source-choice prompts");
assert(client.includes("message.sourceTitle") && client.includes("message.sourceEditionLabel"), "the report actually used must remain visible on individual messages, not pinned above the composer");
assert(portfolio.includes("SELECTED_REPORT_OUT_OF_SCOPE") && portfolio.includes("!input.preferContinuation") && client.includes("preferContinuation: true"), "legacy explicit-report API boundary stays safe while unified customer questions automatically route over all owned analyses");
assert(client.includes("saveEditedMemory") && client.includes('method: "PATCH"') && client.includes("상황이 바뀌었어요") && client.includes("변화 저장"), "customers must be able to update outdated user-stated memories while preserving history");
for (const boundary of ['export async function PATCH(request: Request)', 'resolveProfileBoundary(input.profileId)', '.eq("user_id", boundary.user.id)', '.eq("profile_id", boundary.profile.id)', '.eq("provenance", "USER_STATED")', '.eq("status", "active")', '"수정할 기억을 찾지 못했습니다."']) {
  assert(memoryApi.includes(boundary), `saved-memory edit must preserve owner, profile, provenance and active-state boundary: ${boundary}`);
}
assert(!memoryApi.includes("grantEntitlement") && !memoryApi.includes("reserveAiConsultingQuestion"), "updating a remembered fact must never change purchases or question credits");
assert(answerPipeline.includes("첫 문장은 바로 결론으로 시작하고") && answerPipeline.includes("구매 분석에 실제로 있는 이번 질문과 관련된 결과") && answerPipeline.includes("일반적인 생활 조언을 유료 리포트의 특별한 결과처럼 꾸미지 않는다"), "new AI replies should lead with an easy direct answer grounded in an actual paid-report detail rather than generic advice");
assert(answerPipeline.includes("질문을 다시 설명하지 말고") && answerPipeline.includes("작은 행동 최대 2개"), "replies must avoid repeating customer questions and provide only a short actionable follow-up");
assert(answerPipeline.includes("전체 220~420자 내외") && answerPipeline.includes("합계 최대 120자") && answerPipeline.includes("최대 2개") && answerPipeline.includes("AI_CONSULTING_MAX_ACCEPTED_ANSWER_CHARS = 950"), "new paid consulting answers must be brief and have a readable core before the optional report evidence");
assert(answerPipeline.includes("중학생도 한 번에 이해할 수 있는 쉬운 한국어") && answerPipeline.includes("한 문장에는 한 가지 뜻만 담고") && answerPipeline.includes("'검증', '재정 소모', '유지 비용', '책임 범위', '회복감', '변동 폭'"), "customer-facing consultation text must prefer plain everyday Korean over abstract or expert wording");
assert(answerPipeline.includes("'적절합니다', '우선됩니다', '검토하세요', '구조인지', '관점에서는'") && answerPipeline.includes("'먼저 ~해보세요', '~부터 확인해보세요'"), "the direct answer should sound like an understandable conversation rather than a report");

assert(client.includes("const firstSentenceEnd = main.search(") && client.includes("답변 더 읽기") && client.includes("const shortAnswer = hasLongAnswer"), "long older paid answers must retain their full text while starting with a complete short sentence");
assert(client.includes("다음 상담에서도 기억할까요?") && client.includes("내가 허용한 내용만 장기 기억으로 남습니다.") && client.includes("이번만 사용") && client.includes("기억하기"), "customer memory UX must require explicit confirmation and make non-persistence easy");

assert(client.includes("function ConsultingAnswer({ content,") && client.includes('<ConsultingAnswer content={message.content} general=') && client.includes("상담 근거 보기") && client.includes("핵심 답변") && client.includes("지금 해볼 일") && client.includes("구매 분석 근거 보기") && client.includes("구매 리포트에서 확인한 내용") && client.includes("직접 알려주신 상황 · 목표"), "answer layout should show the answer and action first and let customers expand the underlying report evidence");
assert(client.includes('if (!main || !action || !report || userFacts === undefined)') && client.includes('return <div className="whitespace-pre-wrap">{content}</div>'), "unknown older answer formats must remain readable without losing content");
assert(client.includes("MEMORY_KIND_LABELS") && client.includes("memoryDraftKind") && client.includes("setMemoryDraftKind") && !client.includes("<select"), "memory categories must use simple customer-language chips rather than technical fields");
assert(client.includes("setMemoryDraftContent(message.content.slice(0, 300))") && client.includes("kind: memoryDraftKind") && client.includes("const content = memoryDraftContent.trim()") && !client.includes("saveAiConsultingMemory("), "memory candidate may start from the customer message, but persistence must use only the customer-confirmed draft and selected category");
assert(memoryApi.includes('isUserMemoryKind(input.kind)') && memoryApi.includes('.eq("role", "user")') && memoryApi.includes('provenance: "USER_STATED"'), "existing server authorization and provenance checks must protect explicitly saved goal or situation");



assert(creditMigration.includes("unused paid questions can be used later against any separately purchased"), "profile credit ledger must remain explicitly cross-product");
assert(runtimeMigration.includes("one AI credit purchase may authorize multiple separately purchased analyses"), "runtime must remain shared-credit across owned analyses");
assert(runtimeMigration.includes("profile-wide balance"), "runtime reservation must remain profile-wide");
assert(runtimeMigration.includes("base_entitlement_id"), "internal access must remain pinned to an exact entitlement even with unified UX");

console.log("Unified AI consulting portfolio regression passed ✓");

assert(client.indexOf("visibleChatMessages.map((message)") < client.indexOf('data-ai-composer="portfolio-sticky"'), "chat composer follows messages");
assert(client.includes("ref={chatScrollRef}") && client.includes("overflow-y-auto") && client.includes("/teachers/undam-consulting.webp"), "chat has bounded history and the selected teacher portrait");
assert(page.includes("<AppShell activeProfileId={activeProfile.id}>") && client.includes("운담 선생님과 AI 상담하기") && client.includes('alt="운담 선생님 AI 캐릭터"'), "existing navigation and AI identity remain explicit");

assert(client.includes("/teachers/undam-consulting-banner.webp") && client.includes('data-undam-banner="reference"'), "approved banner artwork must be used rather than enlarging the small avatar");
assert(client.includes("max-w-[1360px]") && client.includes("lg:h-[calc(100dvh-18.5rem)]") && client.includes("min-h-0 flex-1 space-y-2 overflow-y-auto"), "consultation must fill desktop space and bound history to keep composer visible");
assert(client.includes('data-user-avatar="true"') && client.includes("ml-auto w-fit max-w-[90%]") && client.includes("w-fit max-w-[94%]") && client.includes("rows={1}"), "message bubbles and one-row composer follow the approved mockup");

assert(client.includes('maskComposite: "intersect"') && client.includes("h-full aspect-[2.38]"), "banner fade applies to the artwork itself, not its empty container");
assert(client.includes("if (!isSending && initialMessageCount <= 2)") && client.includes("el.scrollTop = 0;") && client.includes("[overflow-anchor:none]"), "short first conversation starts with intact greeting; new messages follow latest");
assert(client.includes('id="undam-management"') && client.includes("grid grid-cols-3") && ["owned","memory","guide"].every(panel => client.includes(`hidden={managementPanel !== "${panel}"}`)), "management functions use one compact menu with separate accessible panels");
assert(client.includes("sm:text-[17px]") && client.includes("sm:h-14 sm:w-14"), "chat text and avatars are easier to read");

assert(client.includes("sm:min-w-[min(100%,34rem)]") && client.includes("min-h-12 min-w-0 flex-1"), "readable answer width and composer height");
