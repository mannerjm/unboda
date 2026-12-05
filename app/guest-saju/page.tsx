"use client";

import { useEffect, useRef, useState } from "react";
import { emitMarketingEvent, marketingHeaders } from "@/app/lib/analytics/marketingClient";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ProfileInput, ProfileRelationshipType } from "@/app/lib/profiles/types";
import { GUEST_BIRTH_DATE_MIN, getGuestBirthDateMax } from "@/app/lib/guestFreeAnalyses/date";
import { BIRTH_TIME_RANGES, getBirthTimeOptions } from "@/app/lib/guestFreeAnalyses/birthTimeRanges";

const relationshipOptions: Array<{ value: ProfileRelationshipType; label: string }> = [
  { value: "self", label: "본인" },
  { value: "spouse", label: "배우자" },
  { value: "child", label: "자녀" },
  { value: "parent", label: "부모" },
  { value: "sibling", label: "형제자매" },
  { value: "other", label: "기타" },
];

export default function GuestSajuPage() {
  const router = useRouter();
  const [input, setInput] = useState<ProfileInput>({
    label: "",
    relationshipType: "self",
    birthDate: "",
    birthTime: "",
    birthTimeKnown: true,
    gender: "남성",
    calendarType: "양력",
    isLeapMonth: false,
  });
  const [birthTimeRange, setBirthTimeRange] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const hasStartedForm = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [generationFailed, setGenerationFailed] = useState(false);
  const [age14OrOlderConfirmed, setAge14OrOlderConfirmed] = useState(false);
  const [hasSavedResult, setHasSavedResult] = useState(false);
  const [savedResultNeedsRetry, setSavedResultNeedsRetry] = useState(false);

  // A failed generator returns to the form with a non-personal error flag.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("analysisError") === "1") {
      setGenerationFailed(true);
    }
  }, []);

  // Read-only probe: a saved guest result must never trigger a new generation here.
  useEffect(() => {
    let isCancelled = false;

    void fetch("/api/guest-free-analysis")
      .then(async (response) => {
        if (!response.ok) return;
        const body = (await response.json()) as {
          analysis?: { generationMeta?: { mainAnalysisStatus?: string } };
        };
        if (isCancelled || !body.analysis) return;
        setHasSavedResult(true);
        setSavedResultNeedsRetry(
          body.analysis.generationMeta?.mainAnalysisStatus === "failed",
        );
      })
      .catch(() => undefined);

    return () => {
      isCancelled = true;
    };
  }, []);

  async function submit() {
    if (!age14OrOlderConfirmed) {
      setError("무료 분석을 시작하려면 서비스 이용자가 만 14세 이상임을 확인해 주세요.");
      document.getElementById("guest-age-confirmation")?.focus();
      return;
    }
    if (input.birthTimeKnown !== false && (!/^([01]\\d|2[0-3]):[0-5]\\d$/.test(input.birthTime) || !birthTimeRange || (birthTimeRange !== "exact" && !getBirthTimeOptions(birthTimeRange).includes(input.birthTime)))) {
      setError("정확한 출생 시각을 선택하거나 출생 시간 모름을 확인해 주세요.");
      return;
    }
    emitMarketingEvent("FREE_SUBMIT_CLICKED");
    setIsSubmitting(true);
    setError(null);
    try {
      const response = await fetch("/api/guest-free-analysis/start", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...marketingHeaders() },
        body: JSON.stringify({ ...input, age14OrOlderConfirmed: true }),
      });
      const body = await response.json() as { error?: string };
      if (!response.ok) throw new Error(body.error ?? "무료 분석을 시작하지 못했습니다.");
      router.push("/guest-loading");
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "무료 분석을 시작하지 못했습니다.");
      setIsSubmitting(false);
    }
  }

  return (
    <main className="unboda-standalone-theme min-h-screen bg-[radial-gradient(ellipse_at_75%_10%,#f0e3ff_0%,#faf7ff_48%,#fffdfd_100%)] px-5 py-8 text-[#281744] sm:py-12">
      <div className="mx-auto w-full max-w-3xl">
        <Link href="/" className="inline-flex items-center gap-2 text-sm font-bold text-[#59617b] transition hover:text-[#11162d]">
          ← 운보다 홈으로
        </Link>

        <section className="relative mt-5 overflow-hidden rounded-[2.2rem] border border-[#dfcff8] bg-[radial-gradient(circle_at_88%_22%,rgba(201,166,255,.55),transparent_36%),linear-gradient(125deg,#ffffff_4%,#f8f1ff_66%,#e9dfff_100%)] px-6 py-8 text-[#281744] shadow-[0_18px_48px_rgba(115,76,173,0.12)] sm:px-9 sm:py-10">
          <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-[#765de7]/25 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-28 left-[14%] h-52 w-52 rounded-full bg-[#e56b9b]/12 blur-3xl" />
          <div className="relative max-w-2xl">
            <p className="text-xs font-black tracking-[0.16em] text-[#8452d2]">무료 분석부터 시작</p>
            <h1 className="mt-3 text-3xl font-black leading-tight tracking-[-0.05em] sm:text-4xl">
              먼저, 나의 흐름부터<br className="hidden sm:block" /> 확인해볼까요?
            </h1>
          </div>
        </section>

        {generationFailed ? (
          <section role="alert" className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm leading-6 text-amber-900">
            무료 사주 분석을 완료하지 못했습니다. 입력 내용을 다시 확인한 뒤 무료 분석을 시작해 주세요.
          </section>
        ) : null}

        {hasSavedResult ? (
          <section className="mt-6 rounded-[1.6rem] border border-[#e3d4f5] bg-white/95 p-6 shadow-[0_16px_38px_rgba(109,68,176,.09)]">
            <p className="text-xs font-black tracking-[0.14em] text-[#7768c7]">저장된 무료 결과</p>
            <h2 className="mt-2 text-lg font-black">
              {savedResultNeedsRetry
                ? "저장된 결과가 있습니다 · AI 해석 재생성 필요"
                : "이전에 본 무료 결과가 있습니다"}
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#69708a]">
              {savedResultNeedsRetry
                ? "사주·오행·대운·추천 결과는 그대로 있고, AI 종합 해석만 결과 화면에서 다시 생성하면 됩니다."
                : "새로 분석하지 않고 이전 결과를 그대로 다시 볼 수 있습니다."}
            </p>
            <Link
              href="/guest-result"
              className="mt-4 inline-flex rounded-xl bg-[linear-gradient(135deg,#7b4fe7,#9b6af1)] px-5 py-3 text-sm font-bold text-white shadow-[0_8px_18px_rgba(117,75,194,.19)] transition hover:brightness-110"
            >
              {savedResultNeedsRetry ? "저장된 결과 열고 AI 해석 다시 생성하기" : "저장된 결과 다시 보기"}
            </Link>
            <p className="mt-4 text-xs leading-5 text-[#7b8299]">아래 폼에 새 정보를 입력하면 새 무료 분석을 시작합니다.</p>
          </section>
        ) : null}

        <form
          className="mt-6 min-w-0 space-y-5 rounded-[2rem] border border-[#e3d4f5] bg-white/95 p-6 shadow-[0_20px_55px_rgba(109,68,176,.11)] sm:p-8"
          onChangeCapture={() => { if (!hasStartedForm.current) { hasStartedForm.current = true; emitMarketingEvent("FREE_FORM_STARTED"); } }}
          onSubmit={(event) => { event.preventDefault(); void submit(); }}
        >
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#e7eaf2] pb-5">
            <div>
              <p className="text-xs font-black tracking-[0.14em] text-[#7768c7]">출생 정보 입력</p>
              <h2 className="mt-2 text-xl font-black">무료 분석에 필요한 정보만 입력해 주세요.</h2>
            </div>
            <span className="rounded-full bg-[#f0edff] px-3 py-1.5 text-xs font-bold text-[#6555c6]">로그인 없이 가능</span>
          </div>

          <label className="block text-sm font-bold">이름 또는 구분
            <input value={input.label} onChange={(event) => setInput({ ...input, label: event.target.value })} placeholder="이름 또는 구분" className="mt-2 block box-border w-full min-w-0 max-w-full rounded-xl border border-[#d8ddea] bg-[#fbfcff] px-4 py-3 text-base outline-none transition focus:border-[#7a67e8] focus:ring-4 focus:ring-[#7a67e8]/10 sm:text-sm" required />
          </label>
          <label className="block text-sm font-bold">관계
            <select value={input.relationshipType} onChange={(event) => setInput({ ...input, relationshipType: event.target.value as ProfileRelationshipType })} className="mt-2 w-full rounded-xl border border-[#d8ddea] bg-[#fbfcff] px-4 py-3 outline-none transition focus:border-[#7a67e8] focus:ring-4 focus:ring-[#7a67e8]/10">
              {relationshipOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-1 items-start gap-5 sm:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-2">
              <label className="block text-sm font-bold leading-5" htmlFor="guest-birth-date">생년월일</label>
              {/* On iOS Safari the native date control can paint wider than its CSS width.
                  Keep the usable native picker inside a clipped, fixed-width visible field. */}
              <span className="relative block h-14 w-full min-w-0 max-w-full overflow-hidden rounded-xl border border-[#d8ddea] bg-[#fbfcff] focus-within:border-[#7a67e8] focus-within:ring-4 focus-within:ring-[#7a67e8]/10">
                <span aria-hidden="true" className="pointer-events-none flex h-full w-full min-w-0 items-center justify-between gap-2 px-4">
                  <span className={input.birthDate ? "min-w-0 truncate text-base font-medium text-[#11162d]" : "min-w-0 truncate text-base font-medium text-[#7b8299]"}>
                    {input.birthDate ? input.birthDate.replaceAll("-", ". ") : "연도 · 월 · 일 선택"}
                  </span>
                  <span className="shrink-0 text-xs font-semibold text-[#7768c7]">선택 ▾</span>
                </span>
                <input id="guest-birth-date" type="date" min={GUEST_BIRTH_DATE_MIN} max={getGuestBirthDateMax()} value={input.birthDate} onChange={(event) => setInput({ ...input, birthDate: event.target.value })} onClick={(event) => { try { event.currentTarget.showPicker?.(); } catch { /* Native picker tap still works on older Safari. */ } }} className="absolute inset-0 z-10 block h-full w-full min-w-0 max-w-full cursor-pointer opacity-0" required />
              </span>
            </div>
            <div className="flex min-w-0 flex-col gap-2">
              <label className="block text-sm font-bold leading-5" htmlFor="guest-birth-range">태어난 시간</label>
              <select id="guest-birth-range" value={input.birthTimeKnown===false?"":birthTimeRange} disabled={input.birthTimeKnown===false} required={input.birthTimeKnown!==false} onChange={event=>{setBirthTimeRange(event.target.value);setInput(previous=>({...previous,birthTime:""}));}} className="block h-14 w-full min-w-0 max-w-full rounded-xl border border-[#d8ddea] bg-[#fbfcff] px-4 text-base font-medium text-[#11162d] outline-none focus:border-[#7a67e8] focus:ring-4 focus:ring-[#7a67e8]/10 disabled:bg-slate-100">
                <option value="">{input.birthTimeKnown===false?"출생 시간 모름":"태어난 시간대 선택"}</option>
                {BIRTH_TIME_RANGES.map(range=><option key={range.id} value={range.id}>{range.label}</option>)}
                <option value="exact">정확한 시각 직접 입력</option>
              </select>
              {input.birthTimeKnown!==false&&birthTimeRange?<div className="min-w-0 space-y-2">
                <label htmlFor="guest-birth-time" className="block text-xs font-semibold text-[#685a7b]">정확한 출생 시각</label>
                {birthTimeRange==="exact"?<input id="guest-birth-time" type="time" value={input.birthTime} onChange={event=>setInput(previous=>({...previous,birthTime:event.target.value}))} className="block h-12 w-full min-w-0 max-w-full rounded-xl border border-[#d8ddea] bg-[#fbfcff] px-3 text-base" required />:<select id="guest-birth-time" value={input.birthTime} onChange={event=>setInput(previous=>({...previous,birthTime:event.target.value}))} className="block h-12 w-full min-w-0 max-w-full rounded-xl border border-[#d8ddea] bg-[#fbfcff] px-3 text-base" required><option value="">시 · 분 선택</option>{getBirthTimeOptions(birthTimeRange).map(time=><option key={time} value={time}>{time}</option>)}</select>}
                <p className="text-xs leading-5 text-[#685a7b]">정확한 시각을 모르면 아래 ‘출생 시간 모름’을 선택해 주세요.</p>
              </div>:null}
              <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={input.birthTimeKnown === false} onChange={(event) => { setBirthTimeRange(""); setInput({ ...input, birthTimeKnown: !event.target.checked, birthTime: event.target.checked ? "12:00" : "" }); }} className="h-4 w-4 accent-[#6f5ce7]" />
                출생 시간 모름
              </label>
              {input.birthTimeKnown === false ? <p className="text-xs leading-5 text-slate-600">임시 시각은 사주 계산에만 사용하며, 결과의 시주는 ‘시간 미상’으로 표시합니다.</p> : null}
            </div>
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <label className="block text-sm font-bold">성별
              <select value={input.gender} onChange={(event) => setInput({ ...input, gender: event.target.value as ProfileInput["gender"] })} className="mt-2 w-full rounded-xl border border-[#d8ddea] bg-[#fbfcff] px-4 py-3 outline-none transition focus:border-[#7a67e8] focus:ring-4 focus:ring-[#7a67e8]/10"><option value="남성">남성</option><option value="여성">여성</option></select>
            </label>
            <label className="block text-sm font-bold">달력
              <select value={input.calendarType} onChange={(event) => setInput({ ...input, calendarType: event.target.value as ProfileInput["calendarType"], isLeapMonth: event.target.value === "양력" ? false : input.isLeapMonth })} className="mt-2 w-full rounded-xl border border-[#d8ddea] bg-[#fbfcff] px-4 py-3 outline-none transition focus:border-[#7a67e8] focus:ring-4 focus:ring-[#7a67e8]/10"><option value="양력">양력</option><option value="음력">음력</option></select>
            </label>
          </div>
          {input.calendarType === "음력" ? <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={input.isLeapMonth} onChange={(event) => setInput({ ...input, isLeapMonth: event.target.checked })} className="accent-[#6f5ce7]" /> 윤달</label> : null}
          <div role="group" aria-labelledby="guest-age-confirmation-label" aria-describedby={error ? "guest-analysis-error" : undefined} className="rounded-2xl bg-[#f7f8fc] px-4 py-3">
            <label htmlFor="guest-age-confirmation" id="guest-age-confirmation-label" className="flex min-h-11 items-center gap-3 text-sm font-bold text-[#222842]">
              <input
                id="guest-age-confirmation"
                name="age14OrOlderConfirmed"
                type="checkbox"
                checked={age14OrOlderConfirmed}
                onChange={(event) => { setAge14OrOlderConfirmed(event.target.checked); if (event.target.checked) setError(null); }}
                className="h-5 w-5 shrink-0 rounded border-[#aab1c8] accent-[#6f5ce7] focus:ring-2 focus:ring-[#6f5ce7] focus:ring-offset-2"
                aria-invalid={Boolean(error && !age14OrOlderConfirmed)}
              />
              <span>저는 만 14세 이상입니다.</span>
            </label>
            <p className="mt-1 pl-8 text-xs leading-5 text-[#7b8299]">서비스 이용자 기준이며, 분석 대상의 나이와는 다릅니다.</p>
          </div>
          {error ? <p id="guest-analysis-error" role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p> : null}
          <button type="submit" disabled={isSubmitting} className="w-full rounded-xl bg-[linear-gradient(135deg,#7c4ce9,#a56ef2)] px-5 py-4 font-black text-white shadow-[0_12px_28px_rgba(115,72,212,0.25)] transition hover:brightness-105 disabled:opacity-55">{isSubmitting ? "무료 분석 중..." : "무료로 내 흐름 보기"}</button>
        </form>
      </div>
    </main>
  );
}
