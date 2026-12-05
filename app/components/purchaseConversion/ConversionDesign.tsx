import React from "react";
import Image from "next/image";
import WealthTeacherCard from "../WealthTeacherCard";
import TopicTeacherCard from "../TopicTeacherCard";
import NewYearTeacherCard from "../NewYearTeacherCard";
import HwadamCompatibilityTeacherCard from "../HwadamCompatibilityTeacherCard";
import type { ConversionDesignModel } from "../../lib/purchaseConversion/designModel";

const formatPrice=(amount:number)=>amount.toLocaleString("ko-KR")+"원";
const frame="mx-auto w-full max-w-[760px] min-w-0 rounded-3xl bg-white text-[#2e2044] shadow-sm";
function Teacher({model}:{model:ConversionDesignModel}) {
  if(model.kind==="compatibility") return <HwadamCompatibilityTeacherCard placement="detail"/>;
  if(model.kind==="period") return <NewYearTeacherCard variant="detail" scope={model.id==="new-year-fortune"?"new-year":"period"}/>;
  if(model.category==="money") return <WealthTeacherCard variant="detail"/>;
  return <TopicTeacherCard category={model.category} variant="detail"/>;
}
/** Unmounted, noninteractive stage-03 layout prototype. Do not import from a live route. */
export function ConversionIntroDesign({model}:{model:ConversionDesignModel}) {
  return <article data-conversion-design="intro" className={frame}>
    <header className="overflow-hidden rounded-t-3xl bg-[#2e2044] text-white">
      <div className="relative aspect-[4/3] w-full bg-[#241a35]">
        <Image src={model.image.url} alt={model.image.alt} fill sizes="(max-width: 760px) 100vw, 760px" className="object-contain"/>
      </div>
      <div className="space-y-3 px-5 py-6 sm:px-8 sm:py-8">
        <p className="text-sm font-semibold text-[#e2c8ff]">운보다 · {model.teacher} 선생님</p>
        <h1 className="break-keep text-2xl font-black sm:text-4xl">{model.title}</h1>
        <p className="break-keep text-lg font-semibold">{model.question}</p>
        <p className="break-keep leading-7 text-[#eee4fa]">{model.description}</p>
      </div>
    </header>
    <div className="space-y-7 px-4 py-5 sm:px-8">
      <Teacher model={model}/>
      <p className="text-xs text-[#645677]">운보다 AI 명리 캐릭터</p>
      <section aria-label="이런 고민을 살펴봐요">
        <h2 className="text-xl font-bold">이런 고민을 살펴봐요</h2>
        <ul className="mt-4 divide-y divide-[#ece4f4]">{model.concerns.map((topic,i)=><li key={i} className="break-keep py-4 leading-7">{topic}</li>)}</ul>
      </section>
      <p className="text-sm leading-6 text-[#645677]">{model.disclaimer}</p>
      <div className="rounded-2xl bg-[#f5effc] p-4">
        <p className="text-sm">개인 맞춤형 리포트</p>
        <p className="my-2 text-2xl font-black">{formatPrice(model.amount)}</p>
        <button type="button" disabled className="min-h-12 w-full rounded-xl bg-[#704ad0] px-4 py-3 font-bold text-white">내 분석 미리보기 →</button>
        <p className="mt-2 text-xs">개발 시안 · 아직 이동 기능이 연결되지 않았습니다.</p>
      </div>
    </div>
  </article>;
}
/** No fake chart, hidden result, order action or customer information.
 * Actual input and verified chart calculation are later stages.
 */
export function ConversionPreviewDesign({model}:{model:ConversionDesignModel}) {
  return <article data-conversion-design="preview" className={frame}>
    <div className="space-y-6 p-4 sm:p-8">
      <header className="rounded-2xl bg-[#302043] p-5 text-white sm:p-7">
        <p className="text-sm text-[#e4caff]">{model.teacher} 선생님의 맞춤 분석</p>
        <h1 className="mt-2 break-keep text-2xl font-black sm:text-3xl">{model.title} 미리보기</h1>
        <p className="mt-3 leading-6">사주 정보를 확인하고 구매 후 제공되는 분석 내용을 살펴보세요.</p>
      </header>
      <section data-preview-placeholder="profile" className="rounded-2xl border border-[#e5dcef] p-4">
        <h2 className="text-lg font-bold">분석 대상 및 출생 정보</h2>
        <p className="mt-2 text-sm leading-6">개발 시안 · {model.kind==="compatibility"?"두 사람의 출생 정보 입력":"기존 프로필 선택 또는 새 출생 정보 입력"} 기능은 후속 단계에서 연결됩니다.</p>
      </section>
      <section data-preview-placeholder="chart" className="rounded-2xl border border-[#e5dcef] p-4">
        <h2 className="text-lg font-bold">사주팔자와 오행</h2>
        <p className="mt-2 text-sm leading-6">출생 정보가 확인되면 기존 명리 엔진의 실제 계산 결과를 표시합니다. 현재 계산 결과는 없습니다.</p>
      </section>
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
