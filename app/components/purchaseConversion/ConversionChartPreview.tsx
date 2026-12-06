import React from "react";
import type { ConversionChart } from "../../lib/purchaseConversion/chartPreview";
const names=[["hour","시주"],["day","일주"],["month","월주"],["year","년주"]] as const;
const elements=[["목","木","#3c8759"],["화","火","#bd5547"],["토","土","#a17835"],["금","金","#687783"],["수","水","#477bb1"]] as const;
function colorOf(character:string){
 const groups=["甲乙寅卯","丙丁巳午","戊己辰戌丑未","庚辛申酉","壬癸亥子"];
 return elements[groups.findIndex(group=>group.includes(character)&&character.length===1)]?.[2]??"#82728e";
}
export function ConversionChartPreview({chart}:{chart:ConversionChart|null}){
 return <section data-conversion-chart={chart?"calculated":"empty"} className="mt-4 space-y-3 rounded-2xl border border-[#e5dcef] bg-white p-3 sm:p-4">
   <h2 className="text-base font-black">사주팔자와 오행</h2>
   {!chart?<p className="text-sm leading-6">분석 대상을 확인하면 실제 계산 결과를 표시합니다.</p>:<>
     <div className="grid min-w-0 gap-4 sm:grid-cols-2">
      <div className="min-w-0">
       <h3 className="mb-2 text-sm font-black">나의 사주팔자</h3>
       <div className="grid grid-cols-4 gap-1.5">{names.map(([key,label])=><div key={key} aria-label={label+" "+(chart.pillars[key]??"시간 미상")} className="min-w-0 text-center"><p className="mb-1 text-xs text-[#645677]">{label}</p>{[0,1].map(i=>{const ch=chart.pillars[key]?.[i]??"—";return <p key={i} style={{backgroundColor:colorOf(ch)}} className="mb-1 rounded-lg py-2 text-lg font-bold text-white sm:text-2xl">{ch}</p>})}{key==="hour"&&!chart.birthTimeKnown?<p className="text-xs">시간 미상</p>:null}</div>)}</div>
      </div>
      <div className="min-w-0 border-t border-[#e5dcef] pt-3 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
       <h3 className="mb-2 text-sm font-black">오행 분포 (가중치 기준)</h3>
       <div className="grid grid-cols-5 gap-1">{elements.map(([key,hanja,color])=><div key={key} className="min-w-0 text-center"><span className="text-[11px] font-semibold tabular-nums" style={{color}}>{chart.percentages[key].toFixed(1)}%</span><div className="mx-auto flex h-24 w-full max-w-9 items-end rounded bg-[#f6f1fa]"><div className="w-full rounded-t" style={{backgroundColor:color,height:chart.percentages[key]+"%"}}/></div><p className="mt-1 text-xs">{key} {hanja}</p></div>)}</div>
      </div>
     </div>
     <p className="text-xs leading-5 text-[#645677]">{chart.birthTimeKnown?"기존 명리 엔진의 천간·지지·지장간 가중치를 적용한 분포입니다.":"출생 시간이 미상이므로 시주와 그 오행 가중치는 제외했습니다. 년·월·일주 기준 결과입니다."} 반올림에 따라 합계가 100%와 조금 다를 수 있습니다.</p>
     <p className="text-xs text-[#645677]">개발용 계산 미리보기 · 유료 해석 및 AI 리포트는 생성하지 않습니다.</p>
   </>}
 </section>;
}
