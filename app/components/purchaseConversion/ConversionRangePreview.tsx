import React from "react";
import type {RangeAnalysisEvidence} from "../../lib/purchaseConversion/rangeAnalysisEvidence";
import type {ConversionChart} from "../../lib/purchaseConversion/chartPreview";
import {ConversionPersonalPreview} from "./ConversionPersonalPreview";
const names=[["hour","태어난 시간"],["day","태어난 날"],["month","태어난 달"],["year","태어난 해"]] as const;
const elements=[["목","木"],["화","火"],["토","土"],["금","金"],["수","水"]] as const;

/** Only a common, fully invariant chart may enter the existing personal-preview
 * interpreter. Never use a representative minute as a substitute. */
export function commonRangeChart(evidence:RangeAnalysisEvidence):ConversionChart|null{
 const {year,month,day,hour}=evidence.commonPillars;
 if(!year||!month||!day||!hour||!evidence.commonElementPercentages)return null;
 return {birthTimeKnown:true,pillars:{year,month,day,hour},percentages:evidence.commonElementPercentages};
}
export function ConversionRangePreview({evidence,productId,label}:{evidence:RangeAnalysisEvidence;productId:string;label:string}){
 const stable=commonRangeChart(evidence);
 const proportions=evidence.commonElementPercentages;
 return <div className="space-y-3">
  <section data-conversion-chart="range" data-conversion-range-stability={stable?"invariant":"variable"} className="mt-4 space-y-3 rounded-2xl border border-[#e5dcef] bg-white p-3 sm:p-4">
   <h2 className="text-base font-black">시간대 기준 사주팔자와 오행</h2>
   <p className="text-xs leading-5 text-[#645677]">선택한 시간대 전체를 계산했어요. 정확한 출생 시각은 확인되지 않았으므로 공통 결과와 달라질 수 있는 결과를 구분해 보여드려요.</p>
   <div className="grid min-w-0 grid-cols-4 gap-1.5">
    {names.map(([key,name])=><div key={key} className="min-w-0 rounded-lg bg-[#f6f1fa] p-2 text-center" data-range-pillar={key} data-range-common={evidence.commonPillars[key]?"true":"false"}>
     <p className="text-xs text-[#645677]">{name}</p>
     {evidence.commonPillars[key]?<p className="mt-1 text-lg font-bold">{evidence.commonPillars[key]}</p>:<><p className="mt-1 text-xs font-bold text-[#7040ac]">변동 가능</p><p className="mt-1 break-all text-sm">{evidence.possiblePillars[key].join(" · ")}</p></>}
    </div>)}
   </div>
   <h3 className="text-sm font-black">나의 오행 구성</h3>
   {proportions?<><p className="text-xs text-[#645677]">시간대 전체에서 동일한 오행 비율이에요.</p><div className="grid grid-cols-5 gap-1">{elements.map(([key,hanja])=><div key={key} className="min-w-0 rounded-lg bg-[#f6f1fa] p-2 text-center"><p className="text-xs font-bold tabular-nums">{proportions[key].toFixed(1)}%</p><p data-conversion-element={key} className="mt-1 text-xs">{key} {hanja}</p></div>)}</div></>:<p data-range-elements-variable="true" className="text-sm leading-6 text-[#645677]">시간대 안에서 오행 비율이 달라져 하나의 비율로 표시하지 않아요.</p>}
   <p className="text-xs leading-5 text-[#645677]">정확한 시각이 필요한 대운과 시기별 풀이는 여기에서 확정하지 않아요.</p>
  </section>
  {stable?<ConversionPersonalPreview productId={productId} chart={stable} label={label}/>:<p data-range-reading-limited="true" className="rounded-xl bg-[#f8f1ff] p-3 text-sm leading-6">시간에 따라 달라지는 사주 정보가 있어 하나의 개인 풀이로 단정하지 않아요.</p>}
 </div>;
}
