import React from "react";
import type { ConversionChart } from "../../lib/purchaseConversion/chartPreview";
const names=[["year","년주"],["month","월주"],["day","일주"],["hour","시주"]] as const;
const elements=[["목","木","#3c8759"],["화","火","#bd5547"],["토","土","#a17835"],["금","金","#687783"],["수","水","#477bb1"]] as const;
export function ConversionChartPreview({chart}:{chart:ConversionChart|null}){
 return <section data-conversion-chart={chart?"calculated":"empty"} className="mt-5 space-y-4 rounded-2xl border border-[#e5dcef] p-4">
   <h2 className="text-lg font-bold">사주팔자와 오행</h2>
   {!chart?<p className="text-sm leading-6">분석 대상을 확인하면 실제 계산 결과를 표시합니다.</p>:<>
     <div className="grid grid-cols-4 gap-2">{names.map(([key,label])=><div key={key} className="min-w-0 rounded-xl bg-[#f5effa] p-2 text-center"><p className="text-xs text-[#645677]">{label}</p><p className="mt-2 text-xl font-bold sm:text-2xl">{chart.pillars[key]??"—"}</p>{key==="hour"&&!chart.birthTimeKnown?<p className="text-xs">시간 미상</p>:null}</div>)}</div>
     <h3 className="text-sm font-bold">오행 분포 (가중치 기준)</h3>
     {elements.map(([key,hanja,color])=><div key={key} className="grid grid-cols-[3rem_1fr_3.5rem] items-center gap-2 text-sm"><span>{key} {hanja}</span><div className="h-2 overflow-hidden rounded-full bg-[#eee8f4]"><div className="h-2 rounded-full" style={{backgroundColor:color,width:chart.percentages[key]+"%"}}/></div><span className="text-right tabular-nums">{chart.percentages[key].toFixed(1)}%</span></div>)}
     <p className="text-xs leading-5 text-[#645677]">{chart.birthTimeKnown?"기존 명리 엔진의 천간·지지·지장간 가중치를 적용한 분포입니다.":"출생 시간이 미상이므로 시주와 그 오행 가중치는 제외했습니다. 년·월·일주 기준 결과입니다."} 반올림에 따라 합계가 100%와 조금 다를 수 있습니다.</p>
     <p className="text-xs text-[#645677]">개발용 계산 미리보기 · 유료 해석 및 AI 리포트는 생성하지 않습니다.</p>
   </>}
 </section>;
}
