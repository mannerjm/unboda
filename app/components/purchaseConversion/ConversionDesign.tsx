import React from "react";
import { ConversionBirthInput } from "./ConversionBirthInput";
import { ConversionMemberProfileInput } from "./ConversionMemberProfileInput";
import type { ProfileDto } from "../../lib/profiles/types";
import Image from "next/image";
import { ConversionTeacherCard } from "./ConversionTeacherCard";
import { ConversionLegacyStory } from "./ConversionLegacyStory";
import { getConversionTeacher } from "../../lib/purchaseConversion/teacherPresentation";
import type { ConversionDesignModel } from "../../lib/purchaseConversion/designModel";

const formatPrice=(amount:number)=>amount.toLocaleString("ko-KR")+"원";
const frame="mx-auto w-full max-w-[760px] min-w-0 rounded-3xl bg-white text-[#2e2044] shadow-sm";
/** Unmounted, noninteractive stage-03 layout prototype. Do not import from a live route. */
export function ConversionIntroDesign({model}:{model:ConversionDesignModel}) {
  const category=getConversionTeacher(model)?.label??model.category;
  return <article data-conversion-design="intro" className="mx-auto w-full max-w-[760px] min-w-0 rounded-[1.75rem] border border-[#e8dcf5] bg-[#fcf9ff] p-3 text-[#2e2044] shadow-[0_12px_40px_rgba(83,54,124,.09)] sm:p-5">
    <nav aria-label="상품 경로" className="mb-4 flex min-h-11 items-center justify-between gap-2">
      <button type="button" disabled className="min-h-11 rounded-full border border-[#d9c5f2] bg-[#f8f1ff] px-3 text-sm font-bold text-[#6840ad]">‹ 상품 목록</button>
      <p className="break-keep text-sm font-black text-[#4c286d] sm:text-base">{category}</p>
    </nav>
    <header data-conversion-hero="large" className="overflow-hidden rounded-[1.4rem] bg-[#281a37] text-white">
      <div data-conversion-cover="contain" className={`relative w-full overflow-hidden bg-[#241a35] ${model.id==="new-year-fortune"?"aspect-[16/7]":"aspect-[4/3]"}`}>
        <Image src={model.image.url} alt={model.image.alt} fill sizes="(max-width: 760px) 100vw, 760px" className="object-contain object-center"/>
      </div>
      <div className="space-y-2 bg-[linear-gradient(135deg,#302043,#24182f)] px-4 pb-5 pt-4 sm:px-6">
        <p className="text-xs font-semibold text-[#e2c8ff]">운보다 · {category} 분석</p>
        <h1 className="break-keep text-xl font-black leading-tight sm:text-3xl">{model.question}</h1>
        <p className="break-keep text-sm leading-6 text-[#eee4fa]">{model.description}</p>
        <p className="text-sm text-[#e2c8ff]">{model.title}</p>
        <p data-conversion-price="hero" className="text-2xl font-black tabular-nums text-[#ffe6a1] sm:text-3xl">{formatPrice(model.amount)}</p>
      </div>
    </header>
    <div className="space-y-4 pt-4">
      <ConversionTeacherCard model={model}/>
      <ConversionLegacyStory model={model}/>
      <section data-conversion-preview-cta="true" className="rounded-2xl border border-[#dac4f2] bg-[linear-gradient(140deg,#faf3ff,#e9dbfa)] p-4 text-center sm:p-7">
        <p className="text-sm font-bold text-[#8247bf]">내 사주로 확인하는 맞춤 {category} 분석</p>
        <h2 className="mt-3 break-keep text-xl font-black text-[#382052] sm:text-2xl">이 상품의 분석 내용이 궁금하신가요?</h2>
        <p className="mt-2 break-keep text-sm leading-6">내 사주 정보와 구매 후 제공되는 리포트의 구성을 미리 확인해보세요.</p>
        <button type="button" disabled className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[linear-gradient(135deg,#8150ca,#492787)] px-4 py-3 font-bold text-white shadow-sm"><span aria-hidden="true">⌕</span> 내 분석 미리보기 <span aria-hidden="true">›</span></button>
        <p className="mt-2 text-xs text-[#645677]">개발 시안 · 아직 이동 기능이 연결되지 않았습니다.</p>
      </section>
      <section data-conversion-benefits="true" aria-label="구매 후 이용 안내" className="grid grid-cols-3 divide-x divide-[#e4d8f2] rounded-2xl border border-[#e8dcf5] bg-white/80 py-4 text-center">
        {[["report","개인 맞춤형 리포트"],["archive",model.kind==="compatibility"?"구매 보관함에서 확인":"구매 후 12개월 재열람"],["consult",model.kind==="compatibility"?"관계 이해를 위한 분석":"분석 후 AI 상담 연계"]].map(([id,label])=><div key={id} className="min-w-0 space-y-2 px-2 sm:px-4">
          <svg aria-hidden="true" className="mx-auto h-7 w-7 text-[#8649c9]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{id==="report"?<><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></>:id==="archive"?<><rect x="3" y="5" width="18" height="4" rx="1"/><path d="M5 9v11h14V9m-10 4h6"/></>:<><path d="M3 14v-3a9 9 0 0118 0v3M3 13h4v6H5a2 2 0 01-2-2zm18 0h-4v6h2a2 2 0 002-2zM17 19v2h-5"/></>}</svg>
          <p className="break-keep text-xs font-bold leading-5 sm:text-sm">{label}</p>
        </div>)}
      </section>
      <p className="px-1 text-xs leading-6 text-[#645677]">{model.disclaimer}{model.kind!=="compatibility"?" AI 상담은 질문권 등 별도 이용 조건에 따라 제공됩니다.":""}</p>
    </div>
  </article>;
}
/** No fake chart, hidden result, order action or customer information.
 * Offline natal calculation only; no live route or customer account connection.
 */
export function ConversionPreviewDesign({model,memberProfiles}:{model:ConversionDesignModel;memberProfiles?:readonly ProfileDto[]}) {
  return <article data-conversion-design="preview" className={frame}>
    <div className="space-y-6 p-4 sm:p-8">
      <header className="rounded-2xl bg-[#302043] p-5 text-white sm:p-7">
        <p className="text-sm text-[#e4caff]">{model.teacher} 선생님의 맞춤 분석</p>
        <h1 className="mt-2 break-keep text-2xl font-black sm:text-3xl">{model.title} 미리보기</h1>
        <p className="mt-3 leading-6">사주 정보를 확인하고 구매 후 제공되는 분석 내용을 살펴보세요.</p>
      </header>
      <section data-preview-placeholder="profile" className="rounded-2xl border border-[#e5dcef] p-4">
        <h2 className="text-lg font-bold">분석 대상 및 출생 정보</h2>
        {model.kind==="compatibility"?<p className="mt-2 text-sm leading-6">궁합은 두 사람의 입력과 관계 선택을 별도로 연결합니다.</p>:memberProfiles!==undefined?<ConversionMemberProfileInput key={model.id} productId={model.id} profiles={memberProfiles}/>:<ConversionBirthInput key={model.id} productId={model.id}/> }
      </section>
      {model.kind==="compatibility"?<section data-preview-placeholder="chart" className="rounded-2xl border border-[#e5dcef] p-4">
        <h2 className="text-lg font-bold">사주팔자와 오행</h2>
        <p className="mt-2 text-sm leading-6">궁합은 두 사람의 명식을 별도 검증한 후 표시합니다.</p>
      </section>:null}
      <section aria-label="구매 후 제공되는 분석 항목" className="overflow-hidden rounded-2xl border border-[#e5dcef]">
        <div className="bg-[#302043] p-5 text-white">
          <h2 className="text-xl font-bold">구매 후 확인할 분석 내용</h2>
          <p className="mt-2 text-sm text-[#eee4fa]">상품별 리포트 목차 · 아직 개인별 결과가 생성되지 않았습니다.</p>
        </div>
        <ol className="divide-y divide-[#ece4f4]">{model.lockedTopics.map((topic,i)=><li key={i} className="p-4">
          <p className="text-xs font-bold text-[#7951ab]">분석 {String(i+1).padStart(2,"0")} · 잠금</p>
          <p className="mt-2 break-keep font-semibold leading-7">{topic}</p>
          <div aria-hidden="true" className="mt-3 space-y-2 rounded-xl bg-[#f5f0fa] p-3">
            <div className="h-2 w-11/12 rounded-full bg-[#ded3ed]"/><div className="h-2 w-8/12 rounded-full bg-[#ded3ed]"/>
          </div>
          <p className="mt-2 text-sm text-[#645677]">결제 후 맞춤 리포트에서 확인</p>
        </li>)}</ol>
      </section>
      <p className="text-sm leading-6 text-[#645677]">{model.disclaimer}</p>
      <p className="text-sm leading-6">AI 상담은 질문권 등 별도 이용 조건에 따라 이어갈 수 있습니다.</p>
    </div>
    <footer data-conversion-design="purchase-bar" className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 border-t border-[#e5dcef] bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="min-w-0 flex-1"><p className="text-sm">최종 결제 금액</p><p className="text-xl font-black">{formatPrice(model.amount)}</p></div>
      <button type="button" disabled className="min-h-12 rounded-xl bg-[#704ad0] px-5 py-3 font-bold text-white">내 분석 결과 결제하기</button>
      <p className="w-full text-xs text-[#645677]">개발 시안 · 결제 기능 미연결</p>
    </footer>
  </article>;
}
