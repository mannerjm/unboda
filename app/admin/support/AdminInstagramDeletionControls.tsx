"use client";

import Link from "next/link";
import { useRef, useState } from "react";

type Action = "status" | "issue" | "execute";
type Result = { state?: string; challenge?: string; expiresAt?: string };
const LABEL: Record<string, string> = {
  NOT_ISSUED: "본인 확인 코드 미발급",
  waiting: "고객의 공식 Instagram DM 확인 대기",
  verified: "본인 확인 완료 · 삭제 승인 대기",
  pending: "발송 결과 대조 필요 · 삭제 보류",
  completed: "대상 자동화 DB 정리 완료",
  expired: "확인 유효기간 만료",
  WAITING_FOR_SIGNED_DM: "코드 발급 완료 · 고객의 DM 확인 대기",
  DB_ERASED_WITH_SUPPRESSION_TOKEN: "대상 자동화 DB 정리 완료 · 재접촉 차단 기록 유지",
  ALREADY_DB_ERASED: "이미 정리된 요청 · 추가 실행 불필요",
  PENDING_INFLIGHT_RECONCILIATION: "발송 결과 대조 필요 · 삭제 보류",
};

/** The server passes enabled=false until the dedicated runtime and positive
 * E2E are approved. No network request is made while locked. */
export default function AdminInstagramDeletionControls({ ticketId, status, enabled }: {
  ticketId: string; status: string; enabled: boolean;
}) {
  const [state, setState] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [challenge, setChallenge] = useState<{ text: string; expiresAt: string } | null>(null);
  const [message, setMessage] = useState("");
  const inFlight = useRef(false);
  const ready = enabled && status === "IN_REVIEW";
  async function run(action: Action) {
    if (!ready || inFlight.current) return;
    if (action === "issue" && !["NOT_ISSUED", "expired"].includes(state ?? "")) return;
    if (action === "execute" && (state !== "verified" || !confirmed)) return;
    inFlight.current = true;
    setBusy(true); setMessage(""); setConfirmed(false);
    setChallenge(null); setState(null);
    try {
      const response = await fetch("/api/internal/admin/instagram-deletion", {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ticketId, ...(action === "status" ? {} : { confirmed: true }) }),
      });
      const result = await response.json().catch(() => null) as Result | null;
      if (!response.ok || !result?.state || !Object.hasOwn(LABEL, result.state)) {
        setMessage("처리 결과를 확인하지 못했습니다. 재실행 전에 문의 상태를 조회하세요.");
        return;
      }
      if (action === "issue") {
        if (result.state !== "WAITING_FOR_SIGNED_DM" || !/^운보다 삭제 [a-f0-9]{32}$/.test(result.challenge ?? "") ||
            typeof result.expiresAt !== "string" || !Number.isFinite(Date.parse(result.expiresAt)) ||
            Date.parse(result.expiresAt) <= Date.now()) {
          setMessage("코드 발급 결과를 확인하지 못했습니다. 재발급하지 말고 상태를 조회하세요.");
          return;
        }
        setChallenge({ text: result.challenge!, expiresAt: result.expiresAt });
      }
      setState(result.state);
      setMessage(LABEL[result.state]);
    } catch {
      setMessage("연결 결과를 확인하지 못했습니다. 재실행 전에 상태를 조회하세요.");
    } finally { inFlight.current = false; setBusy(false); }
  }
  return <section className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
    <h3 className="text-sm font-bold text-slate-900">Instagram 개인정보 삭제 관리</h3>
    <p className="mt-2 text-xs leading-6 text-slate-700">Instagram 자동 안내 데이터만 대상으로 합니다. 회원 계정, 사주, 결제·구매 기록 및 Meta 자체 데이터는 변경하지 않습니다.</p>
    {!enabled ? <p className="mt-2 text-xs font-semibold text-slate-600">준비 중 · 실제 코드 발급 및 삭제는 잠금 상태입니다.</p> : null}
    {enabled && status !== "IN_REVIEW" ? <p className="mt-2 text-xs">먼저 문의 상태를 확인 중으로 저장하세요.</p> : null}
    <div className="mt-3 flex flex-wrap gap-2">
      <button type="button" disabled={!ready || busy} onClick={() => void run("status")} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold disabled:opacity-50">삭제 요청 상태 확인</button>
      <button type="button" disabled={!ready || busy || !["NOT_ISSUED","expired"].includes(state ?? "")} onClick={() => void run("issue")} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold disabled:opacity-50">본인 확인 코드 발급</button>
    </div>
    {challenge ? <div className="mt-3 rounded-lg border border-slate-300 bg-white p-3 text-xs">
      <p>고객이 공식 Instagram @unboda.kr DM으로 다음 문구를 직접 보내야 합니다. 문의 답변란이나 로그에는 저장하지 마세요.</p>
      <p className="mt-2 break-all font-mono font-semibold">{challenge.text}</p>
      <p className="mt-2">만료: {new Date(challenge.expiresAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })} KST</p>
      <button type="button" onClick={() => setChallenge(null)} className="mt-2 underline">코드 화면에서 지우기</button>
    </div> : null}
    {state === "verified" ? <div className="mt-3 rounded-lg border border-slate-300 bg-white p-3">
      <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={confirmed} disabled={!ready || busy} onChange={(e) => setConfirmed(e.target.checked)} />요청 범위와 본인 확인 상태를 검토했으며, 대상 Instagram 자동화 DB 정리를 승인합니다.</label>
      <button type="button" disabled={!ready || busy || !confirmed} onClick={() => void run("execute")} className="mt-3 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">개인정보 삭제 승인</button>
    </div> : null}
    {message ? <p role="status" className="mt-3 text-xs font-semibold leading-6">{message}</p> : null}
    <p className="mt-3 text-xs text-slate-600">실행에는 추가 인증이 필요합니다. <Link href="/admin/mfa" className="font-semibold underline">관리자 MFA 인증</Link></p>
  </section>;
}
