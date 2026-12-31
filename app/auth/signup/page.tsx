"use client";
import { useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {getConversionResumeProduct,getPublicConversionResumeProduct,getCompatibilityGuestResumeSlug} from "@/app/lib/customerEntry/returnTo";
import {ConversionAuthContext} from "@/app/components/purchaseConversion/ConversionAuthContext";
import { getAuthBackHref, getPublicTodayBackTo, getSafeReturnTo } from "@/app/lib/auth";
import { getSignupCompletionState } from "@/app/lib/signupPolicy/completion";
import { AUTH_CAPTCHA_ENABLED, AuthCaptcha } from "@/app/auth/AuthCaptcha";
import Link from "next/link";
import { Suspense } from "react";

function SignupPageContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const returnTo = searchParams.get("returnTo") ?? undefined;
  const safeReturnTo = getSafeReturnTo(returnTo, "/saju");
  const conversionResume=Boolean(getConversionResumeProduct(safeReturnTo)||getPublicConversionResumeProduct(safeReturnTo));
  const compatibilityResume=Boolean(getCompatibilityGuestResumeSlug(safeReturnTo));
  const origin = searchParams.get("origin");
  const isGuestOrigin = origin === "guest-result" || origin === "guest-result-navigation" || origin === "guest-navigation";
  const isGuestRecommendationContinuation = safeReturnTo === "/recommendations"
    && (origin === "guest-result" || origin === "guest-result-navigation");
  const postSignupReturnTo = isGuestRecommendationContinuation
    ? "/auth/complete-guest-analysis?next=recommendations"
    : safeReturnTo;
  // Back link is a distinct navigation target from the post-signup redirect: it must never dead-end on /result.
  const todayBackTo = safeReturnTo === "/today" ? getPublicTodayBackTo(searchParams.get("backTo")) : null;
  const backHref = getAuthBackHref(returnTo, origin, todayBackTo);
  const todayBackQuery = todayBackTo ? `&backTo=${encodeURIComponent(todayBackTo)}` : "";
  const initialError = searchParams.get("error") === "policy_incomplete"
    ? "가입 정책 확인이 완료되지 않았습니다. 두 항목을 다시 확인해 주세요."
    : null;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaResetSignal, setCaptchaResetSignal] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(initialError);
  const [isConfirmationSent, setIsConfirmationSent] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [age14OrOlderConfirmed, setAge14OrOlderConfirmed] = useState(false);
  const [conversionRecoveryConsent,setConversionRecoveryConsent]=useState(false);
  const [conversionRecoverySaved,setConversionRecoverySaved]=useState(false);
  const ageRef = useRef<HTMLInputElement>(null);
  const termsRef = useRef<HTMLInputElement>(null);

  async function handleSignup() {
    if (!age14OrOlderConfirmed) {
      setErrorMessage("서비스 이용자가 만 14세 이상임을 확인해 주세요.");
      ageRef.current?.focus();
      return;
    }
    if (!termsAccepted) {
      setErrorMessage("이용약관에 동의해 주세요.");
      termsRef.current?.focus();
      return;
    }
    if (!email || !password) {
      setErrorMessage("이메일과 비밀번호를 입력해 주세요.");
      return;
    }
    if (password !== passwordConfirm) {
      setErrorMessage("비밀번호가 일치하지 않습니다.");
      return;
    }
    if (password.length < 8) {
      setErrorMessage("비밀번호는 8자 이상이어야 합니다.");
      return;
    }
    if (AUTH_CAPTCHA_ENABLED && !captchaToken) {
      setErrorMessage("보안 확인을 완료해 주세요.");
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    const response = await fetch("/api/auth/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        password,
        termsAccepted,
        age14OrOlderConfirmed,
        returnTo: postSignupReturnTo,
        ...(conversionResume?{conversionRecoveryConsent}:{}),
        captchaToken: AUTH_CAPTCHA_ENABLED ? captchaToken : undefined,
      }),
    });
    const body = await response.json() as { error?: string; policyComplete?: boolean; emailVerified?: boolean; conversionRecovery?:"saved"|"local" };

    setIsLoading(false);
    if (AUTH_CAPTCHA_ENABLED) {
      setCaptchaToken(null);
      setCaptchaResetSignal((value) => value + 1);
    }

    if (!response.ok) {
      setErrorMessage(body.error ?? "가입을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.");
      return;
    }

    const completionState = getSignupCompletionState({
      policyComplete: body.policyComplete === true,
      emailVerified: body.emailVerified === true,
    });

    if (completionState === "SIGNUP_COMPLETE") {
      router.push(postSignupReturnTo);
      router.refresh();
      return;
    }

    if (completionState === "POLICY_RECOVERY_REQUIRED") {
      setErrorMessage("이메일 인증은 완료되었지만 가입 확인이 끝나지 않았습니다. 잠시 후 다시 시도해 주세요.");
      return;
    }

    setConversionRecoverySaved(body.conversionRecovery==="saved");
    setIsConfirmationSent(true);
  }

  if (isConfirmationSent) {
    return (
      <main className="min-h-screen bg-[#f5f7fc] px-5 py-14 text-[#11162d]">
        <div className="mx-auto w-full max-w-xl">
          <section className="mt-10 rounded-3xl border border-[#dfe3ef] bg-white p-7 shadow-sm sm:p-9 text-center">
            <h2 className="text-2xl font-bold text-[#11162d]">이메일을 확인해 주세요</h2>
            <p className="mt-4 text-sm leading-7 text-[#626b85]">
              <strong>{email}</strong> 주소로 확인 이메일을 보냈습니다.
              <br />
              {(conversionResume||compatibilityResume)?"이메일의 인증 링크를 누르면 선택한 상품으로 돌아가요.":"이메일의 링크를 클릭하면 로그인이 완료됩니다."}
            </p>
            <p className="mt-4 text-xs text-[#7b8299]">
              이메일이 오지 않으면 스팸함을 확인해 주세요.
            </p>
            {(conversionResume||compatibilityResume)?<><ConversionAuthContext returnTo={safeReturnTo}/><Link href={safeReturnTo} className="mt-4 block rounded-xl bg-[#704ad0] px-4 py-3 font-bold text-white">이메일 인증 완료했어요</Link>{!conversionRecoverySaved?<p className="mt-2 text-xs text-[#626b85]">사주를 입력한 브라우저에서 계속해 주세요.</p>:null}</>:null}
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f5f7fc] px-5 py-14 text-[#11162d]">
      <div className="mx-auto w-full max-w-xl">
        <Link
          href={backHref}
          className="text-sm font-semibold text-[#626b85] transition hover:text-[#11162d]"
        >
          ← 이전 화면으로 돌아가기
        </Link>

        <p className="mt-10 text-xs font-semibold tracking-[0.25em] text-[#7b8299]">
          SIGN UP
        </p>

        <h1 className="mt-3 text-3xl font-bold">
          운보다 계정 만들기
        </h1>

        <p className="mt-5 text-sm leading-7 text-[#626b85]">
          구매한 심층 분석과 저장한 사주 프로필을 안전하게 보관하려면
          계정을 만들어 주세요.
        </p>

        <ConversionAuthContext returnTo={safeReturnTo}/>
        <section className="mt-8 overflow-hidden rounded-[2rem] border border-[#dfe3ef] bg-white shadow-[0_20px_55px_rgba(32,38,72,0.08)]"><div className="bg-[linear-gradient(135deg,#0a1128,#15183a_58%,#241b43)] px-7 py-6 text-white"><p className="text-xs font-black tracking-[0.14em] text-[#aa9cff]">운보다 계정</p><p className="mt-2 text-sm leading-6 text-[#b7bdd1]">분석과 구매 기록을 안전하게 이어서 관리해요.</p></div><div className="p-7 sm:p-9">
          <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); void handleSignup(); }}>
            <div>
              <label htmlFor="email" className="text-sm font-semibold text-[#11162d]">
                이메일
              </label>
              <input
                id="email"
                name="email"
                type="email"
                placeholder="example@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-3 w-full rounded-2xl border border-[#d7dcea] bg-white px-4 py-4 text-sm outline-none transition focus:border-[#745fe7] focus:ring-4 focus:ring-[#745fe7]/10"
                required
              />
            </div>

            <div>
              <label htmlFor="password" className="text-sm font-semibold text-[#11162d]">
                비밀번호
              </label>
              <input
                id="password"
                name="password"
                type="password"
                placeholder="8자 이상 입력해 주세요"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-3 w-full rounded-2xl border border-[#d7dcea] bg-white px-4 py-4 text-sm outline-none transition focus:border-[#745fe7] focus:ring-4 focus:ring-[#745fe7]/10"
                required
              />
            </div>

            <div>
              <label htmlFor="passwordConfirm" className="text-sm font-semibold text-[#11162d]">
                비밀번호 확인
              </label>
              <input
                id="passwordConfirm"
                name="passwordConfirm"
                type="password"
                placeholder="비밀번호를 다시 입력해 주세요"
                value={passwordConfirm}
                onChange={(e) => setPasswordConfirm(e.target.value)}
                className="mt-3 w-full rounded-2xl border border-[#d7dcea] bg-white px-4 py-4 text-sm outline-none transition focus:border-[#745fe7] focus:ring-4 focus:ring-[#745fe7]/10"
                required
              />
            </div>

            <fieldset className="space-y-4 border-t border-[#dfe3ef] pt-6">
              <legend className="text-sm font-semibold text-[#11162d]">가입 확인</legend>
              <label className="flex items-start gap-3 text-sm leading-6 text-stone-700">
                <input
                  ref={ageRef}
                  type="checkbox"
                  checked={age14OrOlderConfirmed}
                  onChange={(e) => setAge14OrOlderConfirmed(e.target.checked)}
                  className="mt-1 h-5 w-5 shrink-0 accent-[#6f5ce7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6f5ce7]"
                />
                <span>저는 만 14세 이상입니다.</span>
              </label>
              <label className="flex items-start gap-3 text-sm leading-6 text-stone-700">
                <input
                  ref={termsRef}
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => setTermsAccepted(e.target.checked)}
                  className="mt-1 h-5 w-5 shrink-0 accent-[#6f5ce7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6f5ce7]"
                />
                <span><Link href="/terms" className="ub-action-card ub-action-card--inline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6f5ce7]">이용약관</Link>에 동의합니다.</span>
              </label>
            </fieldset>

            {conversionResume?<label className="flex items-start gap-3 rounded-xl border p-4 text-sm leading-6 text-stone-700"><input type="checkbox" checked={conversionRecoveryConsent} onChange={e=>setConversionRecoveryConsent(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-[#6f5ce7]"/><span>다른 기기에서 이어서 확인하기 (선택)<br/><span className="text-xs">선택한 상품과 입력한 사주를 구매를 이어가기 위해 임시 보관하는 데 동의합니다. 암호화하여 최대 1시간 동안 보관합니다. 최초 사주 등록 동의와는 별개입니다.</span></span></label>:null}
            <AuthCaptcha onToken={setCaptchaToken} resetSignal={captchaResetSignal} />

            {errorMessage && (
              <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                {errorMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={isLoading || (AUTH_CAPTCHA_ENABLED && !captchaToken)}
              className="w-full rounded-2xl bg-[linear-gradient(135deg,#6f5ce7,#8d68ef)] px-5 py-4 font-black text-white shadow-[0_12px_28px_rgba(111,92,231,0.20)] transition hover:brightness-105 disabled:opacity-50"
            >
              {isLoading ? "가입 중..." : "회원가입"}
            </button>
          </form>

          <div className="mt-6 border-t border-[#dfe3ef] pt-6 text-center">
            <p className="text-sm text-[#626b85]">
              이미 계정이 있으신가요?
            </p>

            <Link
              href={`/auth/login?returnTo=${encodeURIComponent(safeReturnTo)}${isGuestOrigin ? `&origin=${encodeURIComponent(origin)}` : ""}${todayBackQuery}`}
              className="ub-action-card mt-3 inline-block"
            >
              로그인하기
            </Link>
          </div>
        </div></section>
      </div>
    </main>
  );
}

export default function SignupPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#f5f7fc] px-5 py-14 text-[#11162d]">
          <div className="mx-auto w-full max-w-xl">
            <p className="text-sm text-[#626b85]">불러오는 중입니다...</p>
          </div>
        </main>
      }
    >
      <SignupPageContent />
    </Suspense>
  );
}
