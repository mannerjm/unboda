"use client";

import EditorialProductCover from "@/app/components/EditorialProductCover";
import type {ConversionChart} from "@/app/lib/purchaseConversion/chartPreview";
import { useState } from "react";
import PaidFamilyExtendedAnalysisClient from "@/app/components/PaidFamilyExtendedAnalysisClient";
import PaidFamilyParentChildAnalysisClient from "@/app/components/PaidFamilyParentChildAnalysisClient";

import type {FamilyRelationshipSelection as FamilyRelationshipType} from "@/app/lib/customerEntry/returnTo";

type FamilyRelationshipOption = {
  value: FamilyRelationshipType;
  title: string;
  description: string;
};

const RELATIONSHIP_OPTIONS: readonly FamilyRelationshipOption[] = [
  {
    value: "parent_child",
    title: "부모·자녀",
    description: "부모와 자녀가 서로 느끼는 마음과 기대, 대화하는 방법을 알아봐요.",
  },
  {
    value: "siblings",
    title: "형제·자매",
    description: "형제자매가 잘 통하는 부분과 서운한 마음을 풀어가는 방법을 알아봐요.",
  },
  {
    value: "other_family",
    title: "기타 가족",
    description: "조부모·손주, 조카, 사촌, 인척과 서로 편하게 지내는 방법을 알아봐요.",
  },
] as const;

export default function FamilyCompatibilityAnalysisClient({
  myProfileLabel,
  myChart,
  profileId,
  initialInterestSaved = false,
  initialRelationship = "parent_child",
}: {
  myProfileLabel: string;
  myChart?: ConversionChart|null;
  profileId: string;
  initialInterestSaved?: boolean;
  initialRelationship?: FamilyRelationshipType;
}) {
  const [selectedRelationship, setSelectedRelationship] = useState<FamilyRelationshipType>(initialRelationship);
  const [interestSaved, setInterestSaved] = useState(initialInterestSaved);

  function selectRelationship(option: FamilyRelationshipOption) {
    setSelectedRelationship(option.value);
    window.setTimeout(() => {
      document.querySelector(`[data-family-relationship-content="${option.value}"]`)?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 30);
  }

  return (
    <div className="family-analysis-shell mt-8">
      <section
        id="family-relationship-selector"
        data-section="family-relationship-selector"
        className="mx-auto max-w-4xl rounded-[30px] border border-[#dfe3ef] bg-white p-6 shadow-[0_18px_50px_rgba(32,38,72,0.07)] sm:p-8"
      >
        <p className="text-[11px] font-bold tracking-[0.18em] text-[#6f5ce7]">가족 관계 선택</p>
        <h2 className="mt-2 text-2xl font-bold tracking-[-0.02em] text-[#11162d]">어떤 가족 관계인가요?</h2>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-600">
          먼저 관계 유형을 선택해 주세요. 관계별로 보는 기준과 입력 항목, 결과 리포트가 따로 구성됩니다.
        </p>

        <p className="mt-3 text-sm font-semibold text-slate-600 sm:hidden">좌우로 밀어 모든 가족 관계를 확인하세요. ↔</p>
        <div className="-mx-1 mt-5 flex snap-x gap-3 overflow-x-auto px-1 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 sm:pb-0">
          {RELATIONSHIP_OPTIONS.map((option) => {
            const selected = selectedRelationship === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={selected}
                onClick={() => selectRelationship(option)}
                className={`min-w-[240px] snap-start rounded-[22px] border p-5 text-left transition sm:min-w-0 ${selected ? "border-[#7f70e5] bg-[linear-gradient(145deg,#171a3d,#24204d)] text-white shadow-[0_12px_28px_rgba(54,45,112,0.16)]" : "border-[#dce1ef] bg-white text-[#11162d] hover:border-[#aaa0f4] hover:bg-[#faf9ff]"}`}
              >
                <div className="mb-3 overflow-hidden rounded-xl"><EditorialProductCover productId={option.value==="parent_child" ? "compatibility-family-parent-child" : option.value==="siblings" ? "compatibility-family-siblings" : "compatibility-family-other"}/></div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-base font-bold">{option.title}</span>
                  <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${selected ? "bg-white/10 text-white" : "bg-[#f3f1ff] text-[#5e4bd1]"}`}>
                    {selected ? "선택됨" : "이용 가능"}
                  </span>
                </div>
                <span className={`mt-3 block text-xs leading-6 ${selected ? "text-slate-300" : "text-slate-500"}`}>{option.description}</span>
              </button>
            );
          })}
        </div>

        <p className="mt-4 text-xs leading-6 text-slate-500">가족 관계마다 별도의 해석 기준과 연도판 리포트를 사용하며, 구매한 리포트는 구매 당시 연도판으로 저장됩니다.</p>
      </section>

      {selectedRelationship === "parent_child" ? (
        <div data-family-relationship-content="parent_child" className="scroll-mt-6">
          <PaidFamilyParentChildAnalysisClient myProfileLabel={myProfileLabel} myChart={myChart} profileId={profileId} initialInterestSaved={interestSaved} onInterestSaved={() => setInterestSaved(true)} />
        </div>
      ) : null}
      {selectedRelationship === "siblings" ? (
        <div data-family-relationship-content="siblings" className="scroll-mt-6">
          <PaidFamilyExtendedAnalysisClient mode="siblings" myProfileLabel={myProfileLabel} myChart={myChart} profileId={profileId} initialInterestSaved={interestSaved} onInterestSaved={() => setInterestSaved(true)} />
        </div>
      ) : null}
      {selectedRelationship === "other_family" ? (
        <div data-family-relationship-content="other_family" className="scroll-mt-6">
          <PaidFamilyExtendedAnalysisClient mode="other_family" myProfileLabel={myProfileLabel} myChart={myChart} profileId={profileId} initialInterestSaved={interestSaved} onInterestSaved={() => setInterestSaved(true)} />
        </div>
      ) : null}
    </div>
  );
}
