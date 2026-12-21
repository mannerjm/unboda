"use client";
import type { PriceComparison } from "@/app/lib/priceComparison";
import ProductPrice from "@/app/components/ProductPrice";
import { CompatibilityConfirmationPanel } from "./CompatibilityConfirmationPanel";
import { getTossCheckoutClientKey, assertConversionTestCheckoutKey } from "@/app/lib/toss/checkoutClient";
import Link from "next/link";
import { buildCustomerAccountHref } from "@/app/lib/customerEntry/returnTo";
import { useEffect, useRef, useState } from "react";
import {
  guestAuthState,
  type AuthState,
} from "@/app/lib/auth";
import type { AccountLifecycleStatus, PaidEligibilityStatus } from "@/app/lib/accounts/server";
import { createClient } from "@/app/lib/supabase/client";
import { getCanonicalPremiumProductId } from "@/app/lib/premiumProductRegistry";
import NiceAdultVerificationButton from "@/app/account/NiceAdultVerificationButton";
import { isFreeAnalysisFoundationReady } from "@/app/lib/freeAnalysisEligibility";
import type { ProfileFreeAnalysisStatus } from "@/app/lib/freeAnalysisResults/server";
import {
  COMPATIBILITY_FAMILY_PARENT_CHILD_SESSION_KEY,
  getCompatibilityPairEntryPath,
  getCompatibilityPairSessionKey,
  getSpecialAnalysisProduct,
  isCompatibilityFamilyParentChildProductId,
  isCompatibilityPairProductId,
} from "@/app/lib/specialAnalysisProducts";

declare global {
  interface Window {
    TossPayments?: (clientKey: string) => {
      payment: (options: { customerKey: string }) => {
        requestPayment: (input: {
          method: "CARD";
          amount: { currency: "KRW"; value: number };
          orderId: string;
          orderName: string;
          successUrl: string;
          failUrl: string;
        }) => Promise<void>;
      };
    };
  }
}

type CheckoutAccessPanelProps = {
  productId: string;
  profileId?: string;
  productTitle: string;
  profileLabel?: string;
  priceLabel: string;
  price?: PriceComparison;
  editionLabel?: string;
  freeAnalysisStatus?: ProfileFreeAnalysisStatus | null;
  profileEntryHref?: string;
  conversionOrigin?: boolean;
  publicNiceRecovery?: boolean;
  directConfirmation?: string;
  directError?: string;
  directSpecialPilot?: boolean;
};

type AccountStatusResponse = {
  emailVerified: boolean;
  account: {
    status: AccountLifecycleStatus;
    paidEligibilityStatus: PaidEligibilityStatus;
  };
};

function isCheckoutCompatibleTossClientKey(clientKey: string | undefined): clientKey is string {
  return typeof clientKey === "string" && /^(?:test|live)_ck_[A-Za-z0-9_-]+$/.test(clientKey);
}

export default function CheckoutAccessPanel({
  productId,
  profileId,
  productTitle,
  profileLabel,
  priceLabel,
  price,
  editionLabel,
  freeAnalysisStatus,
  profileEntryHref,
  conversionOrigin=false,
  publicNiceRecovery=false,
  directConfirmation,
  directError,
  directSpecialPilot=false,
}: CheckoutAccessPanelProps) {
  const [authState, setAuthState] = useState<AuthState>(guestAuthState);
  const [accountStatus, setAccountStatus] = useState<AccountStatusResponse | null>(null);
  const [accountStatusLoading, setAccountStatusLoading] = useState(true);
  const [compatibilityPartner, setCompatibilityPartner] = useState<unknown>(null);
  const [familyParentChild, setFamilyParentChild] = useState<unknown>(null);
  const [specialPayloadChecked, setSpecialPayloadChecked] = useState(false);
  const [compatibilityToken,setCompatibilityToken]=useState<string|null>(null);
  const [isPaying, setIsPaying] = useState(false);
  const [immediateGenerationAcknowledged, setImmediateGenerationAcknowledged] = useState(false);
  const acknowledgementRef = useRef<HTMLInputElement>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const specialProduct = getSpecialAnalysisProduct(productId);
  const canonicalProductId = specialProduct?.id ?? getCanonicalPremiumProductId(productId);
  const pairProductId = isCompatibilityPairProductId(canonicalProductId) ? canonicalProductId : null;
  const isPairCompatibility = Boolean(pairProductId);
  const isFamilyParentChild = isCompatibilityFamilyParentChildProductId(canonicalProductId);

  useEffect(() => {
    try {
      if (pairProductId) {
        const stored = window.sessionStorage.getItem(getCompatibilityPairSessionKey(pairProductId));
        setCompatibilityPartner(stored ? JSON.parse(stored) : null);
      } else if (isFamilyParentChild) {
        const stored = window.sessionStorage.getItem(COMPATIBILITY_FAMILY_PARENT_CHILD_SESSION_KEY);
        setFamilyParentChild(stored ? JSON.parse(stored) : null);
      }
    } catch {
      if (pairProductId) setCompatibilityPartner(null);
      if (isFamilyParentChild) setFamilyParentChild(null);
    } finally {
      setSpecialPayloadChecked(true);
    }
  }, [isFamilyParentChild, pairProductId]);

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (cancelled) return;
      if (!user) {
        setAccountStatusLoading(false);
        return;
      }

      setAuthState({
        status: "authenticated",
        user: {
          id: user.id,
          email: user.email ?? "",
          name: "",
          accessLevel: "free_member",
        },
      });

      try {
        const response = await fetch("/api/account/status", { cache: "no-store" });
        const payload = await response.json().catch(() => null) as AccountStatusResponse | null;
        if (!cancelled && response.ok && payload) {
          setAccountStatus(payload);
        }
      } finally {
        if (!cancelled) setAccountStatusLoading(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  async function handlePayment() {
    if (authState.status !== "authenticated" || !profileId || isPaying) return;
    if (directSpecialPilot && !compatibilityToken) {setErrorMessage("두 사람의 분석 정보를 먼저 확인해 주세요.");return;}
    if (!isFreeAnalysisFoundationReady(freeAnalysisStatus) && !directConfirmation && !compatibilityToken) {
      setErrorMessage("현재 분석 대상의 무료 사주를 먼저 확인해 주세요.");
      return;
    }
    if (!accountStatus || !accountStatus.emailVerified || accountStatus.account.paidEligibilityStatus !== "VERIFIED_ADULT") {
      setErrorMessage("결제 전에 계정 인증을 완료해 주세요.");
      return;
    }
    if (isPairCompatibility && !compatibilityPartner) {
      setErrorMessage(`${specialProduct?.shortTitle ?? "궁합"}에 필요한 상대방 정보를 다시 입력해 주세요.`);
      return;
    }
    if (isFamilyParentChild && !familyParentChild) {
      setErrorMessage("부모·자녀 궁합에 필요한 가족 정보를 다시 입력해 주세요.");
      return;
    }
    if (!immediateGenerationAcknowledged) {
      setErrorMessage("개인화 분석 생성 안내를 확인해 주세요.");
      acknowledgementRef.current?.focus();
      return;
    }

    if (!window.TossPayments) {
      setErrorMessage("결제 기능이 아직 준비되지 않았습니다.");
      return;
    }

    setIsPaying(true);
    setErrorMessage(null);

    try {
      const { clientKey } = await getTossCheckoutClientKey();
      if (!isCheckoutCompatibleTossClientKey(clientKey)) throw new Error("토스 결제 키를 확인하지 못했습니다.");
      const orderResponse = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: canonicalProductId,
          profileId,
          immediateGenerationAcknowledged: true,
          ...(directConfirmation ? { directConfirmation } : {}),
          ...(directSpecialPilot && compatibilityToken ? {directCompatibilityConfirmation:compatibilityToken}:{}),
          ...(isPairCompatibility ? { compatibilityPartner } : {}),
          ...(isFamilyParentChild ? { familyParentChild } : {}),
        }),
      });

      if (!orderResponse.ok) {
        const body = await orderResponse.json().catch(() => null) as { error?: string } | null;
        throw new Error(body?.error ?? `주문 생성에 실패했습니다. (${orderResponse.status})`);
      }

      const { order,conversionTestCheckout } = (await orderResponse.json()) as { order: { id: string; amount: number; conversionTestRouteFingerprint?: string }; conversionTestCheckout?: unknown };
      assertConversionTestCheckoutKey(clientKey,order.conversionTestRouteFingerprint,conversionTestCheckout);
      if (price && order.amount !== price.amount) throw new Error("상품 가격이 변경되었습니다. 결제 화면을 새로고침해 주세요.");
      const toss = window.TossPayments(clientKey);
      await toss.payment({ customerKey: authState.user.id }).requestPayment({
        method: "CARD",
        amount: { currency: "KRW", value: order.amount },
        orderId: order.id,
        orderName: productTitle,
        successUrl: `${window.location.origin}/checkout/success?productId=${encodeURIComponent(canonicalProductId)}&profileId=${encodeURIComponent(profileId)}`,
        failUrl: `${window.location.origin}/checkout/fail?productId=${encodeURIComponent(canonicalProductId)}&profileId=${encodeURIComponent(profileId)}`,
      });
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "결제를 완료하지 못했습니다.");
      setIsPaying(false);
    }
  }

  const returnTo = `/checkout/${productId}${profileId ? `?profileId=${profileId}${conversionOrigin?"&source=conversion":""}` : ""}`;
  const accountHref=buildCustomerAccountHref(returnTo);

  return (
    <section className="mt-6 rounded-[2rem] border border-[#d9deed] bg-white p-6 shadow-[0_16px_45px_rgba(33,40,83,0.07)] sm:p-8">
      {authState.status === "guest" ? (
        <>
          <p className="text-xs font-semibold tracking-[0.2em] text-slate-500">ACCOUNT REQUIRED</p>
          <h2 className="mt-3 text-2xl font-bold text-[#11162d]">구매한 분석을 보관하려면 계정 연결이 필요합니다</h2>
          <p className="mt-4 text-sm leading-7 text-slate-600">
            상품 설명과 가격은 누구나 볼 수 있습니다. 결제와 구매 결과 보관을 위해서만 계정 연결이 필요합니다.
          </p>
          <div className="mt-7 grid gap-3 sm:grid-cols-2">
            <Link href={`/auth/login?returnTo=${encodeURIComponent(returnTo)}`} className="rounded-2xl bg-[#6f5ce7] px-5 py-4 text-center font-semibold text-white transition hover:bg-[#5f4fd2]">로그인</Link>
            <Link href={`/auth/signup?returnTo=${encodeURIComponent(returnTo)}`} className="rounded-2xl border border-[#cfd5e6] bg-white px-5 py-4 text-center font-semibold text-[#11162d] transition hover:bg-[#f7f8fc]">회원가입</Link>
          </div>
        </>
      ) : accountStatusLoading ? (
        <div className="py-4">
          <p className="text-xs font-semibold tracking-[0.2em] text-slate-500">PURCHASE CHECK</p>
          <h2 className="mt-3 text-2xl font-bold text-[#11162d]">결제 가능 상태를 확인하고 있습니다</h2>
        </div>
      ) : !accountStatus ? (
        <>
          <h2 className="text-2xl font-bold text-[#11162d]">계정 상태를 확인하지 못했습니다</h2>
          <p className="mt-4 text-sm leading-7 text-slate-600">잠시 후 새로고침하거나 계정 정보에서 인증 상태를 확인해 주세요.</p>
          <Link href={accountHref} className="mt-6 inline-flex rounded-2xl border border-[#cfd5e6] px-5 py-3 text-sm font-semibold text-slate-800">계정 정보 확인</Link>
        </>
      ) : !profileId ? (
        <>
          <p className="text-xs font-semibold tracking-[0.2em] text-slate-500">ANALYSIS SUBJECT REQUIRED</p>
          <h2 className="mt-3 text-2xl font-bold text-[#11162d]">먼저 분석할 프로필을 선택해 주세요</h2>
          <p className="mt-4 text-sm leading-7 text-slate-600">상품 정보는 자유롭게 볼 수 있습니다. 실제 결제는 마이페이지에 저장된 분석 대상을 선택한 뒤 진행합니다.</p>
          <Link href={profileEntryHref ?? "/mypage"} className="mt-6 inline-flex w-full justify-center rounded-2xl bg-[#6f5ce7] px-5 py-4 text-sm font-bold text-white">마이페이지에서 분석 대상 선택</Link>
        </>
      ) : directError ? (
        <>
          <h2 className="text-2xl font-bold">분석 정보를 확인해 주세요</h2>
          <p className="mt-4 text-sm text-slate-600">{directError}</p>
          <Link href={profileEntryHref ?? "/mypage"} className="mt-6 inline-flex rounded-xl bg-[#6f5ce7] px-5 py-3 font-bold text-white">사주 프로필 확인하기</Link>
        </>
      ) : !isFreeAnalysisFoundationReady(freeAnalysisStatus) && !directConfirmation && !directSpecialPilot ? (
        <>
          <p className="text-xs font-semibold tracking-[0.2em] text-slate-500">FREE ANALYSIS REQUIRED</p>
          <h2 className="mt-3 text-2xl font-bold text-[#11162d]">유료 분석 전에 무료 사주를 먼저 확인해 주세요</h2>
          <p className="mt-4 text-sm leading-7 text-slate-600">
            {freeAnalysisStatus === "stale"
              ? "저장된 출생 정보가 바뀌어 기존 무료 사주와 기준이 달라졌습니다. 현재 프로필 기준으로 무료 사주를 다시 확인하면 유료 분석을 이어갈 수 있습니다."
              : freeAnalysisStatus === "generating"
                ? "현재 프로필의 무료 사주를 만들고 있습니다. 결과가 준비된 뒤 이 분석의 결제를 이어갈 수 있습니다."
                : "현재 프로필의 기본 사주 흐름을 먼저 확인한 뒤, 같은 생년월일시 정보를 기준으로 심층·전문 분석을 이어갑니다."}
          </p>
          <Link
            href={freeAnalysisStatus === "generating" ? `/loading?profileId=${encodeURIComponent(profileId)}` : "/saju"}
            className="mt-6 inline-flex w-full justify-center rounded-2xl bg-[#6f5ce7] px-5 py-4 text-sm font-bold text-white transition hover:bg-[#5f4fd2]"
          >
            {freeAnalysisStatus === "generating" ? "무료 사주 결과 확인" : "무료 사주 먼저 보기"}
          </Link>
        </>
      ) : !accountStatus.emailVerified ? (
        <>
          <p className="text-xs font-semibold tracking-[0.2em] text-slate-500">EMAIL VERIFICATION</p>
          <h2 className="mt-3 text-2xl font-bold text-[#11162d]">결제 전에 이메일 인증을 완료해 주세요</h2>
          <p className="mt-4 text-sm leading-7 text-slate-600">무료 분석과 상품 탐색에는 영향이 없으며, 유료 결제를 시작할 때만 확인합니다.</p>
          <Link href={accountHref} className="mt-6 inline-flex w-full justify-center rounded-2xl bg-[#6f5ce7] px-5 py-4 text-sm font-bold text-white transition hover:bg-[#5f4fd2]">이메일 인증 확인하기</Link>
        </>
      ) : accountStatus.account.paidEligibilityStatus !== "VERIFIED_ADULT" ? (
        <>
          <p className="text-xs font-semibold tracking-[0.2em] text-slate-500">PAYMENT VERIFICATION</p>
          <h2 className="mt-3 text-2xl font-bold text-[#11162d]">결제 전에 본인·성인 인증이 필요합니다</h2>
          <p className="mt-4 text-sm leading-7 text-slate-600">
            상품은 자유롭게 둘러볼 수 있습니다. 실제 유료 결제를 진행하는 회원만 한 번 본인·성인 인증을 완료하면 됩니다.
          </p>
          <NiceAdultVerificationButton
            accountStatus={accountStatus.account.status}
            emailVerified={accountStatus.emailVerified}
            eligibilityStatus={accountStatus.account.paidEligibilityStatus}
            conversionReturnTo={conversionOrigin||publicNiceRecovery?returnTo:undefined}
          />
        </>
      ) : pairProductId && specialPayloadChecked && !compatibilityPartner ? (
        <>
          <p className="text-xs font-semibold tracking-[0.2em] text-slate-500">COMPATIBILITY INPUT</p>
          <h2 className="mt-3 text-2xl font-bold text-[#11162d]">상대방 정보를 다시 확인해 주세요</h2>
          <p className="mt-4 text-sm leading-7 text-slate-600">{specialProduct?.shortTitle ?? "궁합"} 입력 화면에서 상대방 정보를 확인한 뒤 결제로 이동해 주세요.</p>
          <Link href={getCompatibilityPairEntryPath(pairProductId)} className="mt-6 inline-flex w-full justify-center rounded-2xl bg-[#6f5ce7] px-5 py-4 text-sm font-bold text-white transition hover:bg-[#5f4fd2]">{specialProduct?.shortTitle ?? "궁합"} 입력으로 돌아가기</Link>
        </>
      ) : isFamilyParentChild && specialPayloadChecked && !familyParentChild ? (
        <>
          <p className="text-xs font-semibold tracking-[0.2em] text-slate-500">FAMILY INPUT</p>
          <h2 className="mt-3 text-2xl font-bold text-[#11162d]">가족 정보를 다시 확인해 주세요</h2>
          <p className="mt-4 text-sm leading-7 text-slate-600">부모·자녀 궁합 입력 화면에서 역할과 가족 정보를 확인한 뒤 결제로 이동해 주세요.</p>
          <Link href="/special-analysis/compatibility/family/parent-child#family-relationship-selector" className="mt-6 inline-flex w-full justify-center rounded-2xl bg-[#6f5ce7] px-5 py-4 text-sm font-bold text-white transition hover:bg-[#5f4fd2]">부모·자녀 궁합 입력으로 돌아가기</Link>
        </>
      ) : (
        <>
          <p className="text-xs font-semibold tracking-[0.2em] text-slate-500">PURCHASE READY</p>
          <h2 className="mt-3 text-2xl font-bold text-[#11162d]">결제를 진행할 수 있습니다</h2>
          <p className="mt-4 text-sm leading-7 text-slate-600">
            {profileId ? "인증과 분석 대상을 확인했습니다. 아래 내용을 확인한 뒤 결제를 계속해 주세요." : "분석 대상을 선택한 뒤 결제를 계속 진행할 수 있습니다."}
          </p>

          {directConfirmation ? <p className="mt-3 rounded-xl bg-[#f3f1ff] p-3 text-sm text-[#5143b0]">위 분석 대상과 출생정보를 확인해 주세요. 정보 변경 또는 확인 시간 만료 시 결제 화면을 다시 확인해야 합니다.</p> : null}
          <div className="mt-5 grid gap-2 text-xs sm:grid-cols-3" aria-label="결제 준비 상태">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 font-semibold text-emerald-700">계정 인증 확인</div>
            <div className={`rounded-xl border px-3 py-2.5 font-semibold ${profileId ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-[#dce1ef] bg-[#f7f8fc] text-slate-500"}`}>분석 대상 {profileId ? "확인" : "선택 필요"}</div>
            <div className="rounded-xl border border-[#d8d3ff] bg-[#f3f1ff] px-3 py-2.5 font-semibold text-[#5e4bd1]">결제 후 즉시 생성</div>
          </div>

          {profileId ? (
            <>
              {directSpecialPilot?<CompatibilityConfirmationPanel key={productId+":"+profileId} input={{productId:canonicalProductId,profileId,compatibilityPartner,familyParentChild}} onToken={token=>{setCompatibilityToken(token);setImmediateGenerationAcknowledged(false);}} onReset={()=>{setCompatibilityToken(null);setImmediateGenerationAcknowledged(false);}}/>:null}
              {directSpecialPilot&&compatibilityToken?<p className="mt-2 text-sm text-emerald-700">두 사람의 정보 확인 완료</p>:null}
              <div className="mt-7 border-t border-[#dce1ef] pt-6" aria-labelledby="checkout-notice-title">
                <h3 id="checkout-notice-title" className="text-base font-bold text-[#11162d]">결제 및 분석 생성 안내</h3>
                <dl className="mt-4 space-y-2 text-sm leading-6 text-slate-700">
                  <div className="flex justify-between gap-4"><dt className="text-slate-500">상품</dt><dd className="text-right font-semibold">{productTitle}</dd></div>
                  <div className="flex justify-between gap-4"><dt className="text-slate-500">분석 대상</dt><dd className="text-right font-semibold">{profileLabel ?? "-"}</dd></div>
                  <div className="flex justify-between gap-4"><dt className="text-slate-500">결제 금액</dt><dd className="text-right font-semibold">{price ? <ProductPrice price={price}/> : priceLabel}</dd></div>
                  <div className="flex justify-between gap-4"><dt className="text-slate-500">온라인 재열람</dt><dd className="text-right font-semibold">결제 승인일부터 12개월</dd></div>
                  {editionLabel ? <div className="flex justify-between gap-4"><dt className="text-slate-500">분석 기준</dt><dd className="text-right font-semibold">{editionLabel}</dd></div> : null}
                </dl>
                <p className="mt-5 text-sm font-semibold leading-6 text-[#11162d]">결제가 승인되면 개인화 분석 생성이 즉시 시작되고 구매한 분석에 보관됩니다.</p>
                <div className="mt-3 rounded-xl border border-[#e0e4f0] bg-[#f8f9fd] px-4 py-3">
                  <p className="text-sm font-bold text-[#11162d]">구매 전 확인해 주세요</p>
                  <p className="mt-1 text-sm leading-6 text-slate-700">결제 후 개인화 리포트 생성이 시작됩니다. 콘텐츠 제공이 시작된 뒤에는 법정 요건에 따라 단순 변심에 따른 청약철회가 제한될 수 있습니다.</p>
                  <Link href="/refund" className="mt-2 inline-flex text-sm font-semibold text-[#5e4bd1] underline underline-offset-4">환불·취소·청약철회 정책 자세히 보기 →</Link>
                </div>
                <label className="mt-5 flex items-start gap-3 text-sm leading-6 text-slate-700">
                  <input ref={acknowledgementRef} type="checkbox" checked={immediateGenerationAcknowledged} onChange={(event) => setImmediateGenerationAcknowledged(event.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-[#6f5ce7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6f5ce7]" />
                  <span>결제 승인 후 개인화 분석 생성이 즉시 시작된다는 내용과 콘텐츠 제공 개시 후 청약철회가 관련 법령에 따라 제한될 수 있음을 확인했습니다.</span>
                </label>
              </div>
              <button type="button" onClick={handlePayment} disabled={isPaying || !immediateGenerationAcknowledged || (directSpecialPilot && !compatibilityToken)} className="mt-7 w-full rounded-2xl bg-[#6f5ce7] px-5 py-4 font-bold text-white shadow-[0_12px_28px_rgba(93,76,209,0.22)] transition hover:bg-[#5f4fd2] disabled:cursor-not-allowed disabled:bg-slate-400 disabled:shadow-none">
                {isPaying ? "결제 처리 중..." : `${priceLabel} 결제하기`}
              </button>
            </>
          ) : null}

          {errorMessage ? <p className="mt-4 text-sm leading-6 text-red-600">{errorMessage}</p> : null}
        </>
      )}
    </section>
  );
}
