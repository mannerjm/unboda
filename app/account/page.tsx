"use client";

import { useEffect, useState } from "react";
import { getCustomerContinuation, buildCustomerAccountHref, getConversionNiceContinuation, getPublicConversionNiceContinuation } from "@/app/lib/customerEntry/returnTo";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { AccountLifecycleStatus, PaidEligibilityStatus } from "@/app/lib/accounts/server";
import AppShell from "@/app/components/AppShell";
import NiceAdultVerificationButton from "./NiceAdultVerificationButton";
import type { ReactNode } from "react";

const statusLabels: Record<AccountLifecycleStatus, string> = {
  ACTIVE: "사용 중",
  DELETION_REQUESTED: "탈퇴 처리 중",
  CLOSED: "종료됨",
};

/**
 * Canonical labels for paid eligibility status.
 * IMPORTANT: These labels describe only the eligibility enrollment state, NOT account holder age.
 * - UNVERIFIED: Eligibility has not been confirmed (enrollment incomplete, no provider data collected).
 * - VERIFIED_ADULT: Adult eligibility has been verified (external provider confirmed).
 * - REVOKED: Eligibility has been revoked (provider revocation or account action).
 *
 * Profile birth date is NOT used here. Relationship=self is NOT identity proof.
 */
const eligibilityLabels: Record<PaidEligibilityStatus, string> = {
  UNVERIFIED: "인증 전",
  VERIFIED_ADULT: "인증 완료 · 유료 이용 가능",
  REVOKED: "재확인 필요",
};

const eligibilityGuidance: Record<PaidEligibilityStatus, string> = {
  UNVERIFIED: "회원가입과 무료 분석 이용에는 인증이 필요하지 않습니다. 유료 분석 결제 전에는 본인/성인 인증이 필요합니다.",
  VERIFIED_ADULT: "이 계정은 현재 유료 분석 결제 자격이 확인되었습니다.",
  REVOKED: "새 유료 분석 결제는 현재 이용할 수 없습니다. 기존에 구매한 분석은 이용 권한 상태에 따라 계속 확인할 수 있습니다.",
};

type AccountStatusResponse = {
  email: string;
  emailVerified: boolean;
  account: {
    generation: number;
    status: AccountLifecycleStatus;
    paidEligibilityStatus: PaidEligibilityStatus;
    finalizationStartedAt?: string | null;
  };
};

function AccountPageFrame({ children }: { children: ReactNode }) {
  return (
    <AppShell>
      <main className="min-h-screen bg-[#f5f7fc] px-5 py-12 text-slate-900 sm:py-16">
        <div className="mx-auto w-full max-w-xl">{children}</div>
      </main>
    </AppShell>
  );
}

export default function AccountPage() {
  const router = useRouter();
  const [entryReturnTo,setEntryReturnTo]=useState<string|null>(null);
  const [data, setData] = useState<AccountStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Email change state
  const [showEmailChange, setShowEmailChange] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [emailSubmitting, setEmailSubmitting] = useState(false);
  const [emailMessage, setEmailMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Password change state
  const [showPasswordChange, setShowPasswordChange] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSubmitting, setPasswordSubmitting] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Resend verification state
  const [resendSubmitting, setResendSubmitting] = useState(false);
  const [resendMessage, setResendMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Account closure state
  const [showClosureConfirm, setShowClosureConfirm] = useState(false);
  const [closureSubmitting, setClosureSubmitting] = useState(false);
  const [closureMessage, setClosureMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  async function loadAccountStatus() {
    try {
      const res = await fetch("/api/account/status");
      if (res.status === 401) {
        const destination=getCustomerContinuation(new URLSearchParams(window.location.search).get("entryReturnTo"));
        router.push(destination?"/auth/login?returnTo="+encodeURIComponent(buildCustomerAccountHref(destination)):"/auth/login?returnTo=/account");
        return;
      }
      if (!res.ok) {
        throw new Error("계정 정보를 불러오지 못했습니다.");
      }
      const json: AccountStatusResponse = await res.json();
      setData(json);
    } catch (err: unknown) {
      setFetchError(err instanceof Error ? err.message : "오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setEntryReturnTo(getCustomerContinuation(new URLSearchParams(window.location.search).get("entryReturnTo")));
    void loadAccountStatus();
  }, []);

  async function handleResendVerification() {
    setResendSubmitting(true);
    setResendMessage(null);
    try {
      const res = await fetch("/api/account/resend-verification", { method: "POST", ...(entryReturnTo?{headers:{"Content-Type":"application/json"},body:JSON.stringify({entryReturnTo})}:{}) });
      const json = await res.json();
      if (!res.ok) {
        setResendMessage({ type: "error", text: json.error || "발송 실패" });
      } else {
        setResendMessage({ type: "success", text: json.message });
      }
    } catch {
      setResendMessage({ type: "error", text: "요청 중 오류가 발생했습니다." });
    } finally {
      setResendSubmitting(false);
    }
  }

  async function handleChangeEmail(e: React.FormEvent) {
    e.preventDefault();
    setEmailSubmitting(true);
    setEmailMessage(null);
    try {
      const res = await fetch("/api/account/change-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newEmail }),
      });
      const json = await res.json();
      if (!res.ok) {
        setEmailMessage({ type: "error", text: json.error || "변경 실패" });
      } else {
        setEmailMessage({ type: "success", text: json.message });
        setNewEmail("");
      }
    } catch {
      setEmailMessage({ type: "error", text: "요청 중 오류가 발생했습니다." });
    } finally {
      setEmailSubmitting(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPasswordSubmitting(true);
    setPasswordMessage(null);
    try {
      const res = await fetch("/api/account/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, confirmPassword }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPasswordMessage({ type: "error", text: json.error || "변경 실패" });
      } else {
        setPasswordMessage({ type: "success", text: json.message });
        setPassword("");
        setConfirmPassword("");
      }
    } catch {
      setPasswordMessage({ type: "error", text: "요청 중 오류가 발생했습니다." });
    } finally {
      setPasswordSubmitting(false);
    }
  }

  async function handleRequestClosure() {
    setClosureSubmitting(true);
    setClosureMessage(null);
    try {
      const res = await fetch("/api/account/request-closure", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setClosureMessage({ type: "error", text: json.error || "요청 실패" });
      } else {
        setClosureMessage({ type: "success", text: json.message });
        setShowClosureConfirm(false);
        await loadAccountStatus();
      }
    } catch {
      setClosureMessage({ type: "error", text: "요청 중 오류가 발생했습니다." });
    } finally {
      setClosureSubmitting(false);
    }
  }

  async function handleCancelClosure() {
    setClosureSubmitting(true);
    setClosureMessage(null);
    try {
      const res = await fetch("/api/account/cancel-closure", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setClosureMessage({ type: "error", text: json.error || "취소 실패" });
      } else {
        setClosureMessage({ type: "success", text: json.message });
        await loadAccountStatus();
      }
    } catch {
      setClosureMessage({ type: "error", text: "요청 중 오류가 발생했습니다." });
    } finally {
      setClosureSubmitting(false);
    }
  }

  if (loading) {
    return (
      <AccountPageFrame>
        <div className="text-center">
          <p className="text-sm font-semibold text-slate-600">계정 정보를 불러오는 중입니다...</p>
        </div>
      </AccountPageFrame>
    );
  }

  if (fetchError || !data) {
    return (
      <AccountPageFrame>
        <p className="text-sm text-red-600">{fetchError || "계정 정보를 불러올 수 없습니다."}</p>
        <Link href="/mypage" className="mt-4 inline-block text-sm font-semibold text-slate-600">마이페이지로 돌아가기</Link>
      </AccountPageFrame>
    );
  }

  const { email, emailVerified, account } = data;

  return (
    <AccountPageFrame>
        <Link href="/mypage" className="text-sm font-semibold text-slate-600">마이페이지로 돌아가기</Link>
        {entryReturnTo?<section className="mt-5 rounded-2xl border border-[#d8d3ff] bg-white p-4 text-sm"><p>인증을 마치면 선택한 서비스로 돌아가 다시 확인해 주세요.</p><Link href={entryReturnTo} className="mt-3 inline-flex rounded-xl bg-[#6f5ce7] px-4 py-3 font-bold text-white">선택한 서비스로 돌아가기</Link></section>:null}
        <p className="mt-10 text-xs font-semibold tracking-[0.25em] text-slate-500">ACCOUNT</p>
        <h1 className="mt-3 text-3xl font-bold">계정 정보</h1>

        <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8" aria-labelledby="account-status-heading">
          <p className="text-xs font-semibold tracking-[0.2em] text-slate-500">ACCOUNT STATUS</p>
          <h2 id="account-status-heading" className="mt-2 text-xl font-bold text-slate-900">계정 상태</h2>
          {/* 로그인 이메일 & 이메일 변경 */}
          <div className="mt-6">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-500">로그인 이메일</p>
              <button
                type="button"
                onClick={() => { setShowEmailChange(!showEmailChange); setEmailMessage(null); }}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline"
              >
                {showEmailChange ? "취소" : "이메일 변경"}
              </button>
            </div>
            <p className="mt-2 break-all text-sm font-semibold">{email}</p>

            {showEmailChange && (
              <form onSubmit={(e) => void handleChangeEmail(e)} className="mt-4 space-y-3 rounded-2xl bg-[#f7f8fc] p-4 border border-[#dce1ef]">
                <label htmlFor="newEmailInput" className="block text-xs font-semibold text-slate-700">
                  새 이메일 주소
                </label>
                <input
                  id="newEmailInput"
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="new-email@example.com"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-normal outline-none focus:border-[#6f5ce7]"
                  required
                />
                <button
                  type="submit"
                  disabled={emailSubmitting}
                  className="w-full rounded-xl bg-[#6f5ce7] py-2.5 text-xs font-semibold text-white transition hover:bg-[#5f4fd2] disabled:bg-slate-400"
                >
                  {emailSubmitting ? "요청 중..." : "이메일 변경 확인 메일 발송"}
                </button>
                {emailMessage && (
                  <p className={`text-xs ${emailMessage.type === "success" ? "text-emerald-600" : "text-red-600"}`}>
                    {emailMessage.text}
                  </p>
                )}
              </form>
            )}
          </div>

          {/* 이메일 인증 */}
          <div className="border-t border-slate-100 pt-5">
            <div className="flex items-center justify-between gap-4">
              <span className="text-sm text-slate-600">이메일 인증</span>
              <span className="text-sm font-semibold">{emailVerified ? "인증됨" : "인증 필요"}</span>
            </div>
            {!emailVerified && (
              <div className="mt-3">
                <button
                  type="button"
                  onClick={() => void handleResendVerification()}
                  disabled={resendSubmitting}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:bg-slate-100"
                >
                  {resendSubmitting ? "발송 중..." : "인증메일 재전송"}
                </button>
                {resendMessage && (
                  <p className={`mt-2 text-xs ${resendMessage.type === "success" ? "text-emerald-600" : "text-red-600"}`}>
                    {resendMessage.text}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* 본인/성인 인증 */}
          <div className="border-t border-slate-100 pt-5">
            <div className="flex items-center justify-between gap-4">
              <span className="text-sm text-slate-600">본인/성인 인증</span>
              <span className="text-sm font-semibold">{eligibilityLabels[account.paidEligibilityStatus]}</span>
            </div>
            <p className="mt-3 text-sm leading-6 text-slate-600">{eligibilityGuidance[account.paidEligibilityStatus]}</p>
            <p className="mt-2 text-xs leading-5 text-slate-500">분석 프로필의 생년월일과 계정 본인 인증은 별개입니다.</p>
            <NiceAdultVerificationButton
              accountStatus={account.status}
              emailVerified={emailVerified}
              eligibilityStatus={account.paidEligibilityStatus}
              conversionReturnTo={getConversionNiceContinuation(entryReturnTo)?.path??getPublicConversionNiceContinuation(entryReturnTo)?.path}
            />
          </div>

          {/* 계정 상태 */}
          <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-5">
            <span className="text-sm text-slate-600">계정 상태</span>
            <span className="text-sm font-semibold">{statusLabels[account.status]}</span>
          </div>

          {/* 비밀번호 변경 */}
          <div className="border-t border-slate-100 pt-5">
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-600">비밀번호 변경</span>
              <button
                type="button"
                onClick={() => { setShowPasswordChange(!showPasswordChange); setPasswordMessage(null); }}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline"
              >
                {showPasswordChange ? "닫기" : "비밀번호 변경하기"}
              </button>
            </div>

            {showPasswordChange ? (
              <form onSubmit={(e) => void handleChangePassword(e)} className="mt-4 space-y-3 rounded-2xl bg-[#f7f8fc] p-4 border border-[#dce1ef]">
                <div>
                  <label htmlFor="newPasswordInput" className="block text-xs font-semibold text-slate-700">
                    새 비밀번호 (8자 이상)
                  </label>
                  <input
                    id="newPasswordInput"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#6f5ce7]"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="confirmPasswordInput" className="block text-xs font-semibold text-slate-700">
                    비밀번호 확인
                  </label>
                  <input
                    id="confirmPasswordInput"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#6f5ce7]"
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={passwordSubmitting}
                  className="w-full rounded-xl bg-[#6f5ce7] py-2.5 text-xs font-semibold text-white transition hover:bg-[#5f4fd2] disabled:bg-slate-400"
                >
                  {passwordSubmitting ? "변경 중..." : "비밀번호 변경"}
                </button>
                {passwordMessage && (
                  <p className={`text-xs ${passwordMessage.type === "success" ? "text-emerald-600" : "text-red-600"}`}>
                    {passwordMessage.text}
                  </p>
                )}
              </form>
            ) : (
              <div className="mt-2 text-right">
                <Link href="/auth/forgot-password?returnTo=/account" className="text-xs text-slate-500 hover:underline">
                  비밀번호가 기억나지 않으신가요? (재설정 이메일 보내기)
                </Link>
              </div>
            )}
          </div>

          {/* 회원탈퇴 요청 / 취소 */}
          <div className="border-t border-slate-100 pt-5">
            {account.status === "ACTIVE" ? (
              <div>
                {!showClosureConfirm ? (
                  <button
                    type="button"
                    onClick={() => setShowClosureConfirm(true)}
                    className="text-xs font-semibold text-red-600 hover:underline"
                  >
                    회원탈퇴 요청하기
                  </button>
                ) : (
                  <div className="rounded-2xl bg-red-50 p-4 border border-red-200 space-y-3">
                    <p className="text-xs font-semibold text-red-900">회원탈퇴 요청 안내</p>
                    <p className="text-xs leading-5 text-red-700">
                      탈퇴를 요청하시면 계정이 &apos;탈퇴 처리 중&apos; 상태로 전환되며 새 유료 결제가 제한됩니다.
                      진행 중인 환불이나 결제 확인 건이 없어야 탈퇴 요청이 접수됩니다.
                    </p>
                    <div className="flex items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleRequestClosure()}
                        disabled={closureSubmitting}
                        className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:bg-red-400"
                      >
                        {closureSubmitting ? "처리 중..." : "네, 탈퇴 요청합니다"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowClosureConfirm(false)}
                        className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        취소
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : account.status === "DELETION_REQUESTED" ? (
              <div className="rounded-2xl bg-amber-50 p-4 border border-amber-200 space-y-3">
                <p className="text-xs font-semibold text-amber-900">현재 회원탈퇴 요청 처리 중입니다.</p>
                {account.finalizationStartedAt ? (
                  <p className="text-xs leading-5 text-amber-800">
                    탈퇴 처리가 진행 중이므로 요청을 취소할 수 없습니다.
                  </p>
                ) : (
                  <>
                    <p className="text-xs leading-5 text-amber-800">
                      탈퇴 요청 취소를 원하시면 아래 버튼을 누르면 계정이 다시 활성화됩니다.
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleCancelClosure()}
                      disabled={closureSubmitting}
                      className="rounded-xl bg-amber-700 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800 disabled:bg-amber-400"
                    >
                      {closureSubmitting ? "처리 중..." : "회원탈퇴 요청 취소하기"}
                    </button>
                  </>
                )}
              </div>
            ) : null}

            {closureMessage && (
              <p className={`mt-3 text-xs ${closureMessage.type === "success" ? "text-emerald-600" : "text-red-600"}`}>
                {closureMessage.text}
              </p>
            )}
          </div>
        </section>

    </AccountPageFrame>
  );
}