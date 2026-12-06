import React from "react";

import type {MemberPreviewAction} from "../../lib/purchaseConversion/memberPreviewContract";
import { ConversionLockedTopics,ConversionPurchaseBar } from "./ConversionPurchaseOutline";
import { ConversionBirthInput } from "./ConversionBirthInput";
import { ConversionMemberProfileInput } from "./ConversionMemberProfileInput";
import type { ProfileDto } from "../../lib/profiles/types";
import Image from "next/image";
import { ConversionTeacherCard } from "./ConversionTeacherCard";
import { ConversionLegacyStory } from "./ConversionLegacyStory";
import { getConversionTeacher } from "../../lib/purchaseConversion/teacherPresentation";
import type { ConversionDesignModel } from "../../lib/purchaseConversion/designModel";

const formatPrice=(amount:number)=>amount.toLocaleString("ko-KR")+"원";
const frame="mx-auto w-full max-w-[760px] min-w-0 rounded-3xl border border-[#e8dcf5] bg-[#fcf9ff] text-[#2e2044] shadow-sm";
/** Shared storefront presentation. Only the explicitly isolated pilot supplies a navigation destination. */
export function ConversionIntroDesign({model,pilotPreviewHref,pilotCatalogHref,birthEntry}:{model:ConversionDesignModel;pilotPreviewHref?:string;pilotCatalogHref?:string;birthEntry?:React.ReactNode}) {
  const category=getConversionTeacher(model)?.label??model.category;
  return <article data-conversion-design="intro" className="mx-auto w-full max-w-[760px] min-w-0 rounded-[1.75rem] border border-[#e8dcf5] bg-[#fcf9ff] p-3 text-[#2e2044] shadow-[0_12px_40px_rgba(83,54,124,.09)] sm:p-5">
    <nav aria-label="상품 경로" className="mb-4 flex min-h-11 items-center justify-between gap-2">
      {pilotCatalogHref?<a href={pilotCatalogHref} className="inline-flex min-h-11 items-center rounded-full border border-[#d9c5f2] bg-[#f8f1ff] px-3 text-sm font-bold text-[#6840ad]">‹ 상품 목록</a>:<button type="button" disabled className="min-h-11 rounded-full border border-[#d9c5f2] bg-[#f8f1ff] px-3 text-sm font-bold text-[#6840ad]">‹ 상품 목록</button>}
      <p className="break-keep text-sm font-black text-[#4c286d] sm:text-base">{category}</p>
    </nav>
    <header data-conversion-hero="large" className="overflow-hidden rounded-[1.4rem] bg-[#281a37] text-white sm:grid sm:grid-cols-[1.1fr_1fr] sm:items-center">
      <div data-conversion-cover="contain" className={`relative w-full overflow-hidden bg-[#241a35] sm:order-2 ${model.id==="new-year-fortune"?"aspect-[16/7]":"aspect-[4/3]"}`}>
        <Image src={model.image.url} alt={model.image.alt} fill sizes="(max-width: 760px) 100vw, 760px" className="object-contain object-center"/>
      </div>
      <div className="space-y-2 bg-[linear-gradient(135deg,#302043,#24182f)] px-4 pb-5 pt-4 sm:order-1 sm:p-6">
        <p className="text-xs font-semibold text-[#e2c8ff]">운보다 · {category} 분석</p>
        <h1 className="break-keep text-xl font-black leading-tight sm:text-3xl">{model.question}</h1>
        <p className="break-keep text-sm leading-6 text-[#eee4fa]">{model.description}</p>
        <p className="text-sm text-[#e2c8ff]">{model.title}</p>
        <p data-conversion-price="hero" className="text-2xl font-black tabular-nums text-[#ffe6a1] sm:text-3xl">{formatPrice(model.amount)}</p>
      </div>
    </header>
    <div className="space-y-3 pt-3 sm:space-y-4 sm:pt-4">
      <ConversionTeacherCard model={model}/>
      <section data-conversion-recommendations="true" className="rounded-2xl border border-[#e8dcf5] bg-[#f7f0ff] p-4 sm:p-5">
        <h2 className="text-base font-black">이런 분들께 추천드려요</h2>
        <ul className="mt-3 space-y-2">{model.concerns.slice(0,3).map((item,i)=><li key={i} className="flex items-start gap-2 break-keep text-sm leading-6"><span aria-hidden="true" className="mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#8a55ca] text-xs text-white">✓</span><span>{item}</span></li>)}</ul>
      </section>
      <ConversionLegacyStory model={model}/>
      <section data-conversion-preview-cta="true" className="rounded-2xl border border-[#dac4f2] bg-[linear-gradient(140deg,#faf3ff,#e9dbfa)] p-4 text-center sm:p-6">
        <p className="text-sm font-bold text-[#8247bf]">내 사주로 확인하는 맞춤 {category} 분석</p>
        <h2 className="mt-3 break-keep text-xl font-black text-[#382052] sm:text-2xl">이 상품의 분석 내용이 궁금하신가요?</h2>
        <p className="mt-2 break-keep text-sm leading-6">내 사주를 보고, 결제하면 어떤 이야기를 읽을 수 있는지 미리 살펴보세요.</p>
        {birthEntry?<div className="mt-4 text-left">{birthEntry}</div>:pilotPreviewHref?<a href={pilotPreviewHref} className="mx-auto mt-4 flex min-h-12 w-full max-w-[28rem] items-center justify-center gap-2 rounded-xl bg-[linear-gradient(135deg,#8150ca,#492787)] px-4 py-3 font-bold text-white shadow-sm">내 분석 미리보기 <span aria-hidden="true">›</span></a>:<button type="button" disabled className="mx-auto mt-4 flex min-h-12 w-full max-w-[28rem] items-center justify-center gap-2 rounded-xl bg-[linear-gradient(135deg,#8150ca,#492787)] px-4 py-3 font-bold text-white shadow-sm"><span aria-hidden="true">⌕</span> 내 분석 미리보기 <span aria-hidden="true">›</span></button>}
        
      </section>
      <section data-conversion-benefits="true" aria-label="구매 후 이용 안내" className="grid grid-cols-3 divide-x divide-[#e4d8f2] rounded-2xl border border-[#e8dcf5] bg-white/80 py-4 text-center">
        {[["report","내 사주에 맞춘 풀이"],["archive",model.kind==="compatibility"?"구매 보관함에서 확인":"구매 후 12개월 동안 다시 보기"],["consult",model.kind==="compatibility"?"서로를 이해하는 이야기":"분석 후 AI에게 질문하기"]].map(([id,label])=><div key={id} className="min-w-0 space-y-2 px-2 sm:px-4">
          <svg aria-hidden="true" className="mx-auto h-7 w-7 text-[#8649c9]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{id==="report"?<><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></>:id==="archive"?<><rect x="3" y="5" width="18" height="4" rx="1"/><path d="M5 9v11h14V9m-10 4h6"/></>:<><path d="M3 14v-3a9 9 0 0118 0v3M3 13h4v6H5a2 2 0 01-2-2zm18 0h-4v6h2a2 2 0 002-2zM17 19v2h-5"/></>}</svg>
          <p className="break-keep text-xs font-bold leading-5 sm:text-sm">{label}</p>
        </div>)}
      </section>
      <p className="px-1 text-xs leading-6 text-[#645677]">{model.disclaimer}{model.kind!=="compatibility"?" AI 상담에는 질문권이 따로 필요할 수 있어요.":""}</p>
    </div>
  </article>;
}
/** No fake chart, hidden result, order action or customer information.
 * Offline natal calculation only; no live route or customer account connection.
 */
export function ConversionPreviewDesign({model,memberProfiles,pilotIntroHref,confirmOnServer,personalPreview,purchaseAction,purchasePending,purchaseNotice,previewReady}:{model:ConversionDesignModel;memberProfiles?:readonly ProfileDto[];pilotIntroHref?:string;confirmOnServer?:MemberPreviewAction;personalPreview?:React.ReactNode;purchaseAction?:()=>void;purchasePending?:boolean;purchaseNotice?:React.ReactNode;previewReady?:boolean}) {
  return <article data-conversion-design="preview" className={frame}>
    <div className="space-y-3 p-3 sm:space-y-4 sm:p-5">
      {pilotIntroHref?<nav aria-label="미리보기 상품 경로" className="flex items-center justify-between gap-2"><a href={pilotIntroHref} className="inline-flex min-h-10 items-center rounded-full border border-[#dcc9f3] bg-white px-3 text-xs font-bold text-[#7040ac]">‹ 상품 설명</a><span className="text-right text-xs font-bold text-[#7951ab]">{getConversionTeacher(model)?.label??model.category} · 미리보기</span></nav>:null}
      <nav data-conversion-steps="true" aria-label="구매 진행 단계" className="relative grid grid-cols-3 gap-1 text-center text-xs font-bold text-[#7046a5] before:absolute before:left-[16.7%] before:right-[16.7%] before:top-3.5 before:h-px before:bg-[#dbc7f1] before:content-['']">{["내 사주 확인","풀이 미리보기","결제하고 보기"].map((label,i)=><div key={label} aria-current={i===((previewReady??Boolean(personalPreview))?1:0)?"step":undefined} className="relative flex flex-col items-center gap-2"><span className={"z-[1] flex h-7 w-7 items-center justify-center rounded-full "+(i===((previewReady??Boolean(personalPreview))?1:0)?"bg-[#7040ac] text-white":"bg-[#eadbf9]")}>{i+1}</span>{label}</div>)}</nav>
      <header className="px-2 pb-1 pt-1 text-center text-[#382052] sm:px-4 sm:pb-2">
        <p className="text-sm text-[#7951ab]">{model.teacher} 선생님의 맞춤 분석</p>
        <h1 className="mt-2 break-keep text-xl font-black leading-snug sm:text-2xl">내 사주로 미리 보는 {model.title}</h1>
        <p className="mt-2 text-sm leading-6 text-[#645677]">내 사주를 확인하고 결제하면 어떤 내용을 볼 수 있는지 살펴보세요.</p>
      </header>
      <section data-preview-placeholder="profile" className="rounded-2xl border border-[#e5dcef] bg-white/70 p-3 sm:p-4">
        <h2 className="text-lg font-bold"><span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#7040ac] text-sm text-white">1</span>내 사주 정보</h2>
        {personalPreview??(model.kind==="compatibility"?<p className="mt-2 text-sm leading-6">궁합은 두 사람의 생일과 태어난 시간이 필요해요.</p>:memberProfiles!==undefined?<ConversionMemberProfileInput key={model.id} productId={model.id} profiles={memberProfiles} confirmOnServer={confirmOnServer}/>:<ConversionBirthInput key={model.id} productId={model.id}/>)}
      </section>
      {model.kind==="compatibility"?<section data-preview-placeholder="chart" className="rounded-2xl border border-[#e5dcef] p-4">
        <h2 className="text-lg font-bold">사주팔자와 오행</h2>
        <p className="mt-2 text-sm leading-6">두 사람의 사주를 확인하는 기능은 아직 준비 중이에요.</p>
      </section>:null}
      <section aria-label="풀이 미리보기" className="space-y-3"><h2 className="text-lg font-black"><span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#7040ac] text-sm text-white">2</span>풀이 미리보기</h2><ConversionLockedTopics model={model}/></section>
      <section className="rounded-2xl border border-[#e4d4f3] bg-[#f3e8fc] p-3 sm:p-4"><h2 className="font-black">결제 후 이런 내용을 모두 확인할 수 있어요!</h2><ul className="mt-2 space-y-1 text-sm leading-6">{model.lockedTopics.slice(0,4).map((topic,i)=><li key={i}>✓ {topic}</li>)}</ul></section>
      <p className="text-sm leading-6 text-[#645677]">{model.disclaimer}</p>
      <p className="text-sm leading-6">AI 상담에는 질문권이 따로 필요할 수 있어요.</p>
    </div>
    <ConversionPurchaseBar amount={model.amount} onPurchase={purchaseAction} pending={purchasePending} notice={purchaseNotice}/>
  </article>;
}
