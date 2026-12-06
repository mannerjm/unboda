import React from "react";
import type { ConversionChart } from "../../lib/purchaseConversion/chartPreview";
const names=[["hour","태어난 시간"],["day","태어난 날"],["month","태어난 달"],["year","태어난 해"]] as const;
const readings:Record<string,string>={甲:"갑",乙:"을",丙:"병",丁:"정",戊:"무",己:"기",庚:"경",辛:"신",壬:"임",癸:"계",子:"자",丑:"축",寅:"인",卯:"묘",辰:"진",巳:"사",午:"오",未:"미",申:"신",酉:"유",戌:"술",亥:"해"};
const elements=[["목","木","#3c8759"],["화","火","#bd5547"],["토","土","#a17835"],["금","金","#687783"],["수","水","#477bb1"]] as const;
function colorOf(character:string){
 const groups=["甲乙寅卯","丙丁巳午","戊己辰戌丑未","庚辛申酉","壬癸亥子"];
 return elements[groups.findIndex(group=>group.includes(character)&&character.length===1)]?.[2]??"#82728e";
}
export function ConversionChartPreview({chart}:{chart:ConversionChart|null}){
 return <section data-conversion-chart={chart?"calculated":"empty"} className="mt-4 space-y-3 rounded-2xl border border-[#e5dcef] bg-white p-3 sm:p-4">
   <h2 className="text-base font-black">사주팔자와 오행</h2>
   {!chart?<p className="text-sm leading-6">누구의 사주를 볼지 고르면 결과가 나와요.</p>:<>
     <div className="grid min-w-0 gap-4 sm:grid-cols-2">
      <div className="min-w-0">
       <h3 className="mb-2 text-sm font-black">나의 사주팔자</h3><p className="mb-2 text-xs leading-5 text-[#645677]">태어난 해, 달, 날, 시간을 여덟 글자로 나타낸 거예요.</p>
       <div className="grid grid-cols-4 gap-1.5">{names.map(([key,label])=><div key={key} aria-label={label+" "+(chart.pillars[key]??"시간 모름")} className="min-w-0 text-center"><p className="mb-1 text-xs text-[#645677]">{label}</p>{[0,1].map(i=>{const ch=chart.pillars[key]?.[i]??"—";return <p key={i} style={{backgroundColor:colorOf(ch)}} className="mb-1 rounded-lg py-2 text-lg font-bold text-white sm:text-2xl">{ch}<span className="ml-1 text-xs font-medium">{readings[ch]??""}</span></p>})}{key==="hour"&&!chart.birthTimeKnown?<p className="text-xs">시간 모름</p>:null}</div>)}</div>
      </div>
      <div className="min-w-0 border-t border-[#e5dcef] pt-3 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
       <h3 className="mb-2 text-sm font-black">나의 오행 구성</h3>
       <div className="grid grid-cols-5 gap-1">{elements.map(([key,hanja,color])=><div key={key} className="min-w-0 text-center"><span className="text-[11px] font-semibold tabular-nums" style={{color}}>{chart.percentages[key].toFixed(1)}%</span><div className="mx-auto flex h-24 w-full max-w-9 items-end rounded bg-[#f6f1fa]"><div className="w-full rounded-t" style={{backgroundColor:color,height:chart.percentages[key]+"%"}}/></div><p data-conversion-element={key} className="mt-1 text-xs font-semibold">{key} <span className="font-normal">{hanja}</span></p></div>)}</div>
      </div>
     </div>
     <p className="text-xs leading-5 text-[#645677]">{chart.birthTimeKnown?"오행은 목·화·토·금·수, 다섯 가지 기운을 말해요. 내 사주에 어떤 기운이 얼마나 있는지 살펴보세요.":"태어난 시간을 모르기 때문에 시간에 해당하는 두 글자는 빼고 계산했어요. 오행도 나머지 여섯 글자를 바탕으로 보여줘요."} 숫자를 반올림해서 모두 더하면 100%와 조금 다를 수 있어요.</p>
     <p className="text-xs text-[#645677]">지금은 사주를 미리 보는 화면이에요. 자세한 풀이는 아직 볼 수 없어요.</p>
   </>}
 </section>;
}
