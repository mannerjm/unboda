"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { parseEntryDestination, buildEntryReturnPath, type EntryDestination } from "@/app/lib/customerEntry/returnTo";

export default function CustomerEntryContinuation({ activeProfileId, activeProfileLabel, selectionPending }: { activeProfileId: string | null; activeProfileLabel: string | null; selectionPending: boolean }) {
  const router = useRouter();
  const [destination, setDestination] = useState<EntryDestination | null>(null);
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const latestId = useRef(activeProfileId);
  useEffect(() => { latestId.current = activeProfileId; }, [activeProfileId]);
  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get("entryReturnTo");
    const parsed = parseEntryDestination(value);
    if (!parsed || !value) return;
    const controller = new AbortController();
    void fetch("/api/customer-entry/prepare", { cache: "no-store", signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then((data: { enabled?: boolean } | null) => {
        if (!controller.signal.aborted && data?.enabled === true) { setTarget(value); setDestination(parsed); }
      }).catch(() => {});
    return () => controller.abort();
  }, []);
  if (!destination) return null;
  async function continueEntry() {
    if (!destination || !activeProfileId || busy || selectionPending) return;
    const selectedId = activeProfileId;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/customer-entry/prepare", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ profileId: selectedId, destination: target }) });
      const body = await response.json() as { returnTo?: string; error?: string };
      if (!response.ok) throw new Error(body.error || "분석 준비에 실패했습니다.");
      if (latestId.current !== selectedId || body.returnTo !== buildEntryReturnPath(destination, selectedId)) throw new Error("분석 대상을 다시 확인해 주세요.");
      router.push(body.returnTo);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "다시 시도해 주세요."); }
    finally { setBusy(false); }
  }
  return <section className="mt-7 rounded-[2rem] border border-[#d8d3ff] bg-[#f6f2ff] p-6" aria-label="선택한 서비스 이어가기">
    <h2 className="text-xl font-black text-[#382462]">{destination.kind === "consulting" ? "AI 상담 이어가기" : "선택한 상품 이어가기"}</h2>
    <p className="mt-2 text-sm text-slate-700">기존 프로필을 선택하거나 인원 추가를 이용해 주세요. 새로 등록했다면 목록에서 분석 대상을 선택해 주세요.</p>
    <p className="mt-3 text-sm font-bold">현재 분석 대상: {activeProfileLabel || "선택 필요"}</p>
    <button type="button" disabled={!activeProfileId || busy || selectionPending} onClick={() => void continueEntry()} className="mt-4 rounded-xl bg-[#6f5ce7] px-5 py-3 font-bold text-white disabled:opacity-50">{busy ? "확인 중" : "선택한 대상으로 계속"}</button>
    {error ? <p role="alert" className="mt-2 text-sm text-red-700">{error}</p> : null}
  </section>;
}
