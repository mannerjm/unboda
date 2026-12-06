import React from "react";
import type { ConversionDesignModel } from "../../lib/purchaseConversion/designModel";

/** Public report scope only. Never pass generated paid report text to this component. */
export function ConversionLockedTopics({model}:{model:Pick<ConversionDesignModel,"lockedTopics"|"title">}){
 return <section data-conversion-locked-topics="public-outline" aria-label="구매 후 제공되는 분석 항목" className="overflow-hidden rounded-2xl border border-[#e5dcef]">
   <div className="bg-[#f0e5fc] p-3 text-[#382052]">
     <p className="text-xs font-semibold text-[#7951ab]">{model.title}</p>
     <h2 className="mt-1 text-base font-black">구매 후 확인할 분석 내용</h2>
     <p className="mt-1 text-xs leading-5 text-[#645677]">상품별 리포트 목차입니다. 개인별 유료 분석 결과는 아직 생성되지 않았습니다.</p>
   </div>
   <ol className="space-y-2 bg-[#fcf9ff] p-2">{model.lockedTopics.map((topic,i)=><li key={i} data-locked-topic="true" className="rounded-xl border border-[#e8dcf5] bg-white"><details className="group"><summary className="flex cursor-pointer list-none items-center gap-2 p-3"><span className="shrink-0 rounded-md bg-[#eee3fc] px-2 py-1 text-[10px] font-black text-[#7951ab]">PART {String(i+1).padStart(2,"0")}</span><span className="min-w-0 flex-1 break-keep text-sm font-bold">{topic}</span><span className="shrink-0 text-xs text-[#7951ab]" aria-label="잠금 상태">🔒 <span className="hidden sm:inline">구매 후 공개</span> ▾</span></summary>
     <p className="border-t border-[#eee5f7] px-3 py-2 text-sm leading-6 text-[#645677]">결제 후 맞춤 리포트에서 확인</p></details>
   </li>)}</ol>
 </section>;
}
/** Disabled prototype: displayed price is not an order or price reservation. */
export function ConversionPurchaseBar({amount}:{amount:number}){
 return <footer data-conversion-design="purchase-bar" className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 border-t border-[#e5dcef] bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
   <div className="min-w-0 flex-1"><p className="text-sm">최종 결제 금액</p><p className="text-xl font-black tabular-nums">{amount.toLocaleString("ko-KR")}원</p></div>
   <button type="button" disabled className="min-h-12 max-w-full break-keep rounded-xl bg-[#704ad0] px-4 py-3 font-bold text-white disabled:opacity-60"><span aria-hidden="true">🔒 </span>지금 구매하고 전체 리포트 보기</button>
   <p className="w-full text-xs text-[#645677]">개발 시안 · 결제 기능 미연결</p>
 </footer>;
}
