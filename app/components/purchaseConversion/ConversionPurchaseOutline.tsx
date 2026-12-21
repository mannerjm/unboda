import ProductPrice from "@/app/components/ProductPrice";
import React from "react";
import type { ConversionDesignModel } from "../../lib/purchaseConversion/designModel";

/** Public report scope only. Never pass generated paid report text to this component. */
export function ConversionLockedTopics({model,owned=false}:{model:Pick<ConversionDesignModel,"lockedTopics"|"title">;owned?:boolean}){
 if(owned)return <section data-conversion-owned-outline="true" className="rounded-2xl border border-[#e5dcef] bg-[#f0e5fc] p-4"><h2 className="font-black">이미 구매한 상품이에요</h2><p className="mt-2 text-sm">아래 버튼을 누르면 전체 풀이를 바로 볼 수 있어요.</p><ol className="mt-3 space-y-2 text-sm">{model.lockedTopics.map((topic,i)=><li key={i}>✓ {topic}</li>)}</ol></section>;
 return <section data-conversion-locked-topics="public-outline" aria-label="결제 후 볼 수 있는 내용" className="overflow-hidden rounded-2xl border border-[#e5dcef]">
   <div className="bg-[#f0e5fc] p-3 text-[#382052]">
     <p className="text-xs font-semibold text-[#7951ab]">{model.title}</p>
     <h2 className="mt-1 text-base font-black">결제하면 볼 수 있는 이야기</h2>
     <p className="mt-1 text-xs leading-5 text-[#645677]">어떤 이야기를 볼 수 있는지 먼저 살펴보세요. 나만의 풀이는 결제 후에 볼 수 있어요.</p>
   </div>
   <div data-conversion-locked-cover="true" className="relative isolate m-2 overflow-hidden rounded-xl border border-[#e5dcef] bg-[#f6effc] px-4 py-6 text-center"><div aria-hidden="true" className="pointer-events-none absolute inset-4 -z-10 space-y-3 opacity-40 blur-[3px]">{[94,82,90,67,88,75].map((width,i)=><div key={i} className="mx-auto h-2 rounded-full bg-[#aa94c3]" style={{width:width+'%'}}/>)}</div><div className="relative mx-auto max-w-xs rounded-xl bg-white/90 p-3 shadow-sm"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="mx-auto h-7 w-7 text-[#7040ac]"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg><p className="mt-2 font-black text-[#382052]">나만의 자세한 풀이</p><p className="mt-1 text-sm text-[#645677]">결제 후 전체 내용을 볼 수 있어요.</p></div></div>
   <ol className="space-y-2 bg-[#fcf9ff] p-2">{model.lockedTopics.map((topic,i)=><li key={i} data-locked-topic="true" className="rounded-xl border border-[#e8dcf5] bg-white"><details className="group"><summary className="flex cursor-pointer list-none items-center gap-2 p-3"><span className="shrink-0 rounded-md bg-[#eee3fc] px-2 py-1 text-[10px] font-black text-[#7951ab]">이야기 {String(i+1).padStart(2,"0")}</span><span className="min-w-0 flex-1 break-keep text-sm font-bold">{topic}</span><span className="shrink-0 text-xs text-[#7951ab]" aria-label="잠금 상태">🔒 <span className="hidden sm:inline">결제 후 보기</span> ▾</span></summary>
     <p className="border-t border-[#eee5f7] px-3 py-2 text-sm leading-6 text-[#645677]">결제하면 내 사주에 맞춘 풀이를 볼 수 있어요.</p></details>
   </li>)}</ol>
 </section>;
}
/** Disabled prototype: displayed price is not an order or price reservation. */
export function ConversionPurchaseBar({productId,amount,onPurchase,pending,notice,owned=false,ownedHref}:{productId?:string;amount:number;onPurchase?:()=>void;pending?:boolean;notice?:React.ReactNode;owned?:boolean;ownedHref?:string}){
 return <footer data-conversion-design="purchase-bar" className="sticky bottom-0 bottom-[var(--conversion-purchase-bottom,0px)] z-10 grid grid-cols-[max-content_minmax(0,1fr)] items-center gap-x-3 gap-y-1 rounded-b-3xl border-t border-[#e5dcef] bg-white/95 px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-6px_20px_rgba(73,39,135,.06)] sm:px-5">
   {owned?<><p className="text-sm font-bold text-[#55238b]">✓ 구매 완료</p><a href={ownedHref} aria-disabled={!ownedHref} className="flex min-h-12 min-w-0 items-center justify-center rounded-xl bg-[linear-gradient(135deg,#8150ca,#492787)] px-2 py-2 text-center text-sm font-bold text-white sm:text-base">구매한 풀이 보기 ›</a></>:<><div className="shrink-0"><p className="whitespace-nowrap text-xs text-[#645677]">결제할 금액</p><p data-conversion-amount="true" className="max-w-[180px] text-lg font-black tabular-nums text-[#55238b] sm:text-2xl"><ProductPrice productId={productId} amount={amount}/></p></div>
   <button type="button" disabled={!onPurchase||pending} onClick={onPurchase} className="min-h-12 min-w-0 break-keep rounded-xl bg-[linear-gradient(135deg,#8150ca,#492787)] px-2 py-2 text-sm font-bold leading-5 text-white disabled:opacity-60 sm:px-4 sm:text-base"><span aria-hidden="true">🔒 </span>{pending?"준비 중...":"결제하고 전체 풀이 보기"}</button></>}
   {notice?<div className="col-span-2 text-xs leading-5 text-[#645677]">{notice}</div>:null}
 </footer>;
}
