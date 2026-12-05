import Image from "next/image";
import Link from "next/link";
import HomeStoreHero,{type StoreSlide} from "./HomeStoreHero";
import {buildStoreCategories,getStoreCards} from "@/app/lib/customerEntry/storeHome";
import {getPublicProductPreview} from "@/app/lib/publicProductPreview";
import {newYearTargetYear} from "@/app/lib/newYearFortune";
import {getServerAnchorDate,parseAnchorDate} from "@/app/lib/analysisReferencePeriod";
type Copy={eyebrow:string;title:string;description:string;primary:string;primaryHref:string;secondary:string;secondaryHref:string};
export default function HomeStorefrontV2({freeHref,categories,profileId,personal}:{freeHref:string;categories:readonly {label:string;icon:string;href:string}[];profileId?:string;personal?:{label:string;statusLabel:string|null;copy:Copy}}){
  const year=newYearTargetYear(parseAnchorDate(getServerAnchorDate()));
  const slides:StoreSlide[]=[
    {label:"다가오는 한 해",title:year+"년 신년운세",description:"한 해의 흐름과 분야별 운세를 미리 살펴보세요.",action:"신년운세 자세히 보기",href:"/paid-analysis/new-year-fortune",image:getPublicProductPreview("new-year-fortune",year),tone:"violet"},
    {label:"두 사람의 이야기",title:"우리의 궁합은 어떨까요?",description:"연애, 직장, 친구, 가족 관계에 맞는 궁합 분석을 찾아보세요.",action:"궁합 살펴보기",href:"/special-analysis/compatibility",image:getPublicProductPreview("compatibility-romantic"),tone:"rose"},
    {label:"회원가입 없이도 시작",title:"나의 사주, 무료로 확인",description:"출생 정보를 바탕으로 내 사주와 운의 흐름을 알아보세요.",action:"무료 사주 보기",href:freeHref,tone:"cream"},
  ];
  const cards=getStoreCards(profileId);
  return <div data-store-home-v2 className="mx-auto w-full max-w-[35rem] lg:max-w-[40rem]">
    <h1 className="sr-only">운보다 무료 사주와 맞춤 운세 분석, AI 상담</h1>
    <HomeStoreHero slides={slides}/>
    <nav aria-label="무료 사주, 상품 분석, AI 상담 바로가기" className="mt-3 grid grid-cols-3 gap-2">
      {[{title:"무료 사주",detail:"내 운 확인",href:freeHref,icon:"✦"},{title:"상품 분석",detail:"원하는 주제",href:"/deep-analysis",icon:"▤"},{title:"AI 상담",detail:"운담 선생님",href:"/ai-consulting",icon:"◇"}].map(item=><Link key={item.title} href={item.href} className="flex min-h-20 flex-col items-center justify-center gap-1 rounded-2xl border border-[#e7dcf2] bg-white p-2 text-center focus-visible:ring-2 focus-visible:ring-[#8150c8]"><span aria-hidden="true" className="text-xl text-[#8050c7]">{item.icon}</span><strong className="text-sm text-[#35204f]">{item.title}</strong><span className="text-[10px] text-[#716078]">{item.detail}</span></Link>)}
    </nav>
    <nav aria-label="분석 카테고리" className="mt-6">
      <h2 className="mb-3 text-lg font-black tracking-tight">어떤 운이 궁금하세요?</h2>
      <div className="grid grid-cols-4 gap-2 sm:gap-3">
        {buildStoreCategories(categories,freeHref).map(item=><Link key={item.label} href={item.href} className="flex min-h-[88px] flex-col items-center justify-center gap-2 rounded-2xl border border-[#eee4f5] bg-[#fcfaff] px-1 py-2 text-center focus-visible:ring-2 focus-visible:ring-[#8150c8]"><span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-xl bg-[#f0e8fa] text-[25px]">{item.icon}</span><span className="break-keep text-xs font-bold text-[#37204f] sm:text-[13px]">{item.label}</span></Link>)}
      </div>
    </nav>
    {personal?<section aria-label="기존 분석 이어보기" className="mt-6 rounded-2xl border border-[#e3d6f3] bg-[#f9f4ff] p-4">
      <p className="text-xs font-bold text-[#744ca6]">{personal.label} · {personal.statusLabel}</p>
      <h2 className="mt-2 break-keep text-lg font-black">{personal.copy.title}</h2>
      <p className="mt-2 break-keep text-xs leading-6 text-[#65536f]">{personal.copy.description}</p>
      <div className="mt-3 flex flex-wrap items-center gap-3"><Link href={personal.copy.primaryHref} className="rounded-xl bg-[#7545bd] px-4 py-3 text-xs font-bold text-white">{personal.copy.primary}</Link><Link href={personal.copy.secondaryHref} className="text-xs font-bold text-[#654191] underline">{personal.copy.secondary}</Link></div>
    </section>:null}
    <section aria-label="추천 분석 상품" className="mt-7">
      <div className="flex items-end justify-between gap-2"><h2 className="text-lg font-black tracking-tight">지금 살펴볼 추천 분석</h2><Link href="/deep-analysis" className="shrink-0 text-xs font-bold text-[#7545bd]">전체 상품 →</Link></div>
      <p className="mt-1 text-xs text-[#74647f]">궁금한 주제에 맞는 상품을 골라보세요.</p>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:gap-4">
        {cards.map(card=><Link key={card.id} href={card.href} className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[#e9dff2] bg-white shadow-sm focus-visible:ring-2 focus-visible:ring-[#8150c8]">
          <div className="relative aspect-[4/3] overflow-hidden bg-[#f6effb]"><Image src={card.image.url} alt={card.image.alt} fill unoptimized sizes="(max-width:640px) 45vw, 300px" className="object-contain object-center"/></div>
          <div className="flex flex-1 flex-col p-3"><h3 className="break-keep text-sm font-black leading-5 text-[#2f1d47]">{card.question}</h3><p className="mt-1 break-keep text-xs leading-5 text-[#74647f]">{card.title}</p><p className="mt-auto pt-3 text-sm font-black text-[#6531b3]">{card.amount.toLocaleString("ko-KR")}원</p></div>
        </Link>)}
      </div>
    </section>
    <nav aria-label="기존 서비스" className="my-6 grid grid-cols-2 gap-2 text-center text-xs font-bold text-[#5f3c89]">
      <Link className="rounded-xl border border-[#e9dff2] py-3" href="/today">오늘의 운보다</Link><Link className="rounded-xl border border-[#e9dff2] py-3" href="/purchased-analyses">구매한 분석</Link><Link className="rounded-xl border border-[#e9dff2] py-3" href="/ai-consulting">AI 상담 이어가기</Link><Link className="rounded-xl border border-[#e9dff2] py-3" href="/mypage">분석 대상 관리</Link>
    </nav>
  </div>;
}
