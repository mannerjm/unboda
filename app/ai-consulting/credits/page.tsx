import Link from "next/link";
import { isGeneralConsultingSource } from "@/app/lib/aiConsulting/generalSource";
import { getAiConsultingCreditBalance } from "@/app/lib/aiConsulting/server";
import Script from "next/script";
import CreditCheckoutClient from "./CreditCheckoutClient";
import {
  isAiConsultingCreditCheckoutEnabled,
} from "@/app/lib/aiConsulting/creditCheckout";
import {
  AI_CONSULTING_CREDIT_BUNDLES,
  getAiConsultingCreditBundle,
} from "@/app/lib/aiConsulting/commercialPolicy";
import {
  listAiConsultingCreditHistory,
  type AiConsultingCreditHistoryEntry,
} from "@/app/lib/aiConsulting/creditHistory";
import { getAiConsultingSessionState } from "@/app/lib/aiConsulting/session";
import { getUserProfile } from "@/app/lib/profiles/server";
import { requireConsultingAdult } from "@/app/lib/aiConsulting/consultingFoundation";
import { requireCustomerConsultingFoundation } from "@/app/lib/customerEntry/consultingPreparationServer";
import { isCustomerEntryPaymentEnvironmentAllowed } from "@/app/lib/customerEntry/isolation";
import { isDirectConsultingPilotEnabled } from "@/app/lib/customerEntry/consultingPreparation";
import { buildCustomerAccountHref,buildEntryProfileHref } from "@/app/lib/customerEntry/returnTo";
import { isProfileId } from "@/app/lib/profiles/types";
import { getCurrentUser } from "@/app/lib/supabase/auth";
import { getTossConfigForAccount, isTossCheckoutUserAllowed } from "@/app/lib/toss/config";

function getHistoryLabel(entry: AiConsultingCreditHistoryEntry): string {
  if (entry.entryType === "PURCHASE") {
    const bundle = entry.bundleId ? getAiConsultingCreditBundle(entry.bundleId) : null;
    return bundle ? `AI 질문권 ${bundle.questions}회 구매` : "AI 질문권 구매";
  }
  if (entry.entryType === "CONSUME") return "AI 상담 답변 1회 사용";
  if (entry.entryType === "REFUND") return "AI 질문권 환불";
  return "AI 질문권 조정";
}

function getHistoryTypeLabel(entry: AiConsultingCreditHistoryEntry): string {
  if (entry.entryType === "PURCHASE") return "구매";
  if (entry.entryType === "CONSUME") return "사용";
  if (entry.entryType === "REFUND") return "환불";
  return "조정";
}

function formatCreditDelta(quantity: number): string {
  return `${quantity > 0 ? "+" : ""}${quantity}회`;
}

function formatHistoryDate(value: string): string {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export default async function AiConsultingCreditsPage({
  searchParams,
}: {
  searchParams: Promise<{ profileId?: string; productId?: string; edition?: string }>;
}) {
  const { profileId, productId, edition } = await searchParams;
  const returnParams = profileId && productId && edition
    ? new URLSearchParams({ profileId, productId, edition }).toString()
    : "";
  const general = Boolean(productId && edition && isGeneralConsultingSource(productId, edition));
  const consultationHref = returnParams && !general ? `/ai-consulting?${returnParams}` : "/ai-consulting";
  const currentHref = returnParams ? `/ai-consulting/credits?${returnParams}` : "/ai-consulting/credits";
  const user = await getCurrentUser();

  if (!user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f5f7fc] px-5 text-[#11162d]">
        <section className="w-full max-w-xl rounded-[1.75rem] border border-[#dce1ef] bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-bold">로그인이 필요합니다</h1>
          <p className="mt-3 text-sm leading-7 text-slate-700">AI 질문권은 현재 계정·프로필에 연결됩니다. 리포트 없이도 상담할 수 있습니다.</p>
          <Link
            href={`/auth/login?returnTo=${encodeURIComponent(currentHref)}`}
            className="mt-6 inline-flex rounded-2xl bg-[#171a3d] px-5 py-3 text-sm font-semibold text-white"
          >
            로그인
          </Link>
        </section>
      </main>
    );
  }

  if (!profileId || !isProfileId(profileId) || !productId || !edition) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f5f7fc] px-5 text-[#11162d]">
        <section className="w-full max-w-xl rounded-[1.75rem] border border-[#dce1ef] bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-bold">AI 질문권 정보를 확인하지 못했습니다</h1>
          <p className="mt-3 text-sm leading-7 text-slate-700">구매한 심층 분석의 AI 상담 화면에서 다시 진입해 주세요.</p>
        </section>
      </main>
    );
  }

  const profile = await getUserProfile(profileId, user.id).catch(() => null);
  if (!profile) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f5f7fc] px-5 text-[#11162d]">
        <section className="w-full max-w-xl rounded-[1.75rem] border border-[#dce1ef] bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-bold">프로필을 확인하지 못했습니다</h1>
          <Link href={consultationHref} className="mt-5 inline-flex text-sm font-semibold underline underline-offset-4">AI 상담으로 돌아가기</Link>
        </section>
      </main>
    );
  }

  let foundationReady = false;
  let adultReady = false;
  let directFoundation=false;
  const directPilot=isDirectConsultingPilotEnabled(process.env,user.id);
  try { const foundation=await requireCustomerConsultingFoundation(user.id,profile.id); directFoundation=foundation.mode==="direct"; foundationReady = true; } catch { /* fail closed */ }
  try { await requireConsultingAdult(user.id); adultReady = true; } catch { /* fail closed */ }

  let session;
  try {
    session = general ? { state: "ready" as const, questionsRemaining: await getAiConsultingCreditBalance({ userId: user.id, profileId: profile.id }) } : await getAiConsultingSessionState({
      userId: user.id,
      profileId: profile.id,
      productId,
      analysisEditionKey: edition,
    });
  } catch {
    session = null;
  }

  if (!session || session.state === "report_required") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f5f7fc] px-5 text-[#11162d]">
        <section className="w-full max-w-xl rounded-[1.75rem] border border-[#dce1ef] bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-bold">AI 질문권을 사용할 수 있는 분석이 아닙니다</h1>
          <p className="mt-3 text-sm leading-7 text-slate-700">완료된 구매 심층 분석의 AI 상담 화면에서 질문권을 확인해 주세요.</p>
          <Link href={consultationHref} className="mt-5 inline-flex text-sm font-semibold underline underline-offset-4">AI 상담으로 돌아가기</Link>
        </section>
      </main>
    );
  }

  let history: AiConsultingCreditHistoryEntry[] | null = null;
  try {
    history = await listAiConsultingCreditHistory({
      userId: user.id,
      profileId: profile.id,
      limit: 50,
    });
  } catch {
    history = null;
  }

  let providerReady = false;
  let reviewCheckout = false;
  if (isAiConsultingCreditCheckoutEnabled(user.id)) {
    try {
      const tossConfig = getTossConfigForAccount(user.id);
      // A production-hosted Toss TEST checkout is restricted to review accounts.
      // Display purchase as available only when the authenticated user can use it.
      providerReady = foundationReady && adultReady && isTossCheckoutUserAllowed(user.id) && (!directFoundation || isCustomerEntryPaymentEnvironmentAllowed(process.env,tossConfig.environment));
      reviewCheckout = providerReady && tossConfig.environment === "sandbox";
    } catch {
      providerReady = false;
    }
  }

  return (
    <main className="min-h-screen bg-[#f5f7fc] px-4 py-7 text-[#11162d] sm:px-8 sm:py-10">
      <Script src="https://js.tosspayments.com/v2/standard" strategy="afterInteractive" />
      <div className="mx-auto max-w-4xl">
        <Link href={consultationHref} className="text-sm font-semibold text-slate-700 hover:text-[#11162d]">
          ← AI 상담으로 돌아가기
        </Link>

        <header className="mt-4 flex flex-col gap-3 rounded-[1.75rem] border border-[#35375f] bg-[linear-gradient(135deg,#111734,#282052)] p-5 text-white shadow-[0_12px_30px_rgba(24,29,67,0.12)] sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div>
            <p className="text-xs font-bold tracking-[0.12em] text-[#c9c3ff]">AI 질문권 · 상담 이어가기</p>
            <h1 className="mt-1 text-2xl font-black">궁금한 점을 운담 선생님에게 물어보세요</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-200">
              질문권은 현재 프로필의 일반 상담과 구매 분석 상담에서 함께 사용하고, 지난 상담과 직접 저장한 내 상황을 이어서 질문할 수 있어요.
            </p>
          </div>
          <div className="self-start rounded-2xl border border-white/20 bg-white/10 px-4 py-3 sm:self-center">
            <p className="text-xs text-slate-300">{profile.label} · 남은 질문권</p>
            <p className="mt-1 text-2xl font-black">{session.questionsRemaining}회</p>
          </div>
        </header>

        {(!foundationReady || !adultReady) ? <section className="mt-4 rounded-2xl border border-[#ded0f5] bg-white p-5"><p className="font-bold">{!foundationReady ? (directPilot?"사주 프로필과 계정 인증을 먼저 확인해 주세요.":"현재 프로필의 무료 사주를 먼저 완료해 주세요.") : "질문권 구매 전에 성인인증을 완료해 주세요."}</p><Link href={!foundationReady ? (directPilot?buildEntryProfileHref({kind:"consulting"}):"/saju") : (directPilot?buildCustomerAccountHref("/ai-consulting?entryProfileId="+profile.id):"/account")} className="mt-3 inline-block font-bold text-[#713bd6] underline">{!foundationReady ? (directPilot?"분석 대상 확인":"무료 사주 먼저 보기") : "성인인증 확인하기"}</Link></section> : null}
        <CreditCheckoutClient
          customerKey={user.id}
          profileId={profile.id}
          productId={productId}
          edition={edition}
          currentBalance={session.questionsRemaining}
          bundles={AI_CONSULTING_CREDIT_BUNDLES}
          checkoutEnabled={providerReady}
          reviewCheckout={reviewCheckout}
        />

        <section className="mt-6 rounded-[1.75rem] border border-[#dce1ef] bg-white p-5 shadow-sm sm:p-7">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold tracking-[0.18em] text-slate-500">CREDIT HISTORY</p>
              <h2 className="mt-2 text-xl font-bold text-[#11162d]">질문권 구매·사용 내역</h2>
            <Link href={`/ai-consulting/credits/refunds?profileId=${encodeURIComponent(profile.id)}`} className="mt-2 inline-block text-sm font-bold text-[#5143b0] underline">구매 건별 이용기간·환불 관리 →</Link>
            </div>
            <p className="text-sm text-slate-700">현재 잔액 <strong className="text-[#11162d]">{session.questionsRemaining}회</strong></p>
          </div>

          <p className="mt-4 text-sm leading-7 text-slate-700">
            정상 AI 답변이 저장되어 실제 차감된 경우에만 사용 내역이 기록됩니다. 최근 50건을 표시합니다.
          </p>

          {history === null ? (
            <div className="mt-6 rounded-2xl bg-rose-50 px-5 py-5 text-sm leading-7 text-rose-800">
              질문권 내역을 불러오지 못했습니다. 현재 잔액은 그대로 유지되며, 잠시 후 다시 확인해 주세요.
            </div>
          ) : history.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-[#cfd5e6] px-5 py-8 text-center text-sm leading-7 text-slate-500">
              아직 질문권 구매 또는 사용 내역이 없습니다.
            </div>
          ) : (
            <ul className="mt-6 divide-y divide-[#dce1ef] border-y border-[#dce1ef]">
              {history.map((entry) => (
                <li key={entry.id} className="flex items-center justify-between gap-4 py-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#eef0f6] px-2.5 py-1 text-xs font-semibold text-slate-700">
                        {getHistoryTypeLabel(entry)}
                      </span>
                      <p className="font-semibold text-[#11162d]">{getHistoryLabel(entry)}</p>
                    </div>
                    <p className="mt-2 text-sm text-slate-500">{formatHistoryDate(entry.createdAt)}</p>
                  </div>
                  <span className={`shrink-0 text-base font-bold ${entry.quantity > 0 ? "text-emerald-700" : "text-slate-800"}`}>
                    {formatCreditDelta(entry.quantity)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <p className="mt-6 text-xs leading-6 text-slate-500">
          질문권만으로 구매하지 않은 유료 분석 내용이 열리지는 않습니다. 확인 요청, 안전 안내, 생성 실패에는 질문권이 차감되지 않습니다.
        </p>
      </div>
    </main>
  );
}
