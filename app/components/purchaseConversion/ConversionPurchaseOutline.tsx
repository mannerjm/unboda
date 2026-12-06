import React from "react";
import type { ConversionDesignModel } from "../../lib/purchaseConversion/designModel";

/** Public report scope only. Never pass generated paid report text to this component. */
export function ConversionLockedTopics({model}:{model:Pick<ConversionDesignModel,"lockedTopics"|"title">}){
 return <section data-conversion-locked-topics="public-outline" aria-label="구매 후 제공되는 분석 항목" className="overflow-hidden rounded-2xl border border-[#e5dcef]">
   <div className="bg-[#302043] p-5 text-white">
     <p className="text-xs font-semibold text-[#e4caff]">{model.title}</p>
     <h2 className="mt-1 text-xl font-bold">구매 후 확인할 분석 내용</h2>
     <p className="mt-2 text-sm leading-6 text-[#eee4fa]">상품별 리포트 목차입니다. 개인별 유료 분석 결과는 아직 생성되지 않았습니다.</p>
   </div>
   <ol className="divide-y divide-[#ece4f4]">{model.lockedTopics.map((topic,i)=><li key={i} data-locked-topic="true" className="p-4">
     <p className="flex items-center gap-2 text-xs font-bold text-[#7951ab]"><svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 018 0v3"/></svg>분석 {String(i+1).padStart(2,"0")} · 잠금</p>
     <p className="mt-2 break-keep font-semibold leading-7">{topic}</p>
     <p className="mt-2 text-sm leading-6 text-[#645677]">결제 후 맞춤 리포트에서 확인</p>
   </li>)}</ol>
 </section>;
}
/** Disabled prototype: displayed price is not an order or price reservation. */
export function ConversionPurchaseBar({amount}:{amount:number}){
 return <footer data-conversion-design="purchase-bar" className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 border-t border-[#e5dcef] bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
   <div className="min-w-0 flex-1"><p className="text-sm">최종 결제 금액</p><p className="text-xl font-black tabular-nums">{amount.toLocaleString("ko-KR")}원</p></div>
   <button type="button" disabled className="min-h-12 max-w-full break-keep rounded-xl bg-[#704ad0] px-4 py-3 font-bold text-white disabled:opacity-60">내 분석 결과 결제하기</button>
   <p className="w-full text-xs text-[#645677]">개발 시안 · 결제 기능 미연결</p>
 </footer>;
}
