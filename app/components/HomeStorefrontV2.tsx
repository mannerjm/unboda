import Image from "next/image";
import Link from "next/link";
import HomeStoreHero,{type StoreSlide} from "./HomeStoreHero";
import {buildStoreCategories,getStoreCards} from "@/app/lib/customerEntry/storeHome";
import {FEATURED_SEARCH_PRODUCTS,getPublicProductPreview} from "@/app/lib/publicProductPreview";
import StructuredData from "@/app/components/StructuredData";
import {SITE_ORIGIN} from "@/app/lib/seo";
import {newYearTargetYear} from "@/app/lib/newYearFortune";
import {getServerAnchorDate,parseAnchorDate} from "@/app/lib/analysisReferencePeriod";
import type {StorePersonalCard} from "@/app/lib/customerEntry/storePersonalization";
export default function HomeStorefrontV2({freeHref,categories,profileId,personal}:{freeHref:string;categories:readonly {label:string;icon:string;href:string}[];profileId?:string;personal?:StorePersonalCard}){
  const year=newYearTargetYear(parseAnchorDate(getServerAnchorDate()));
  const cards=getStoreCards(profileId);
  const slideSpecs=[{id:"new-year-fortune",label:"다가오는 한 해",title:year+"년 신년운세",action:"신년운세 보기",href:"/paid-analysis/new-year-fortune",overlayTitle:true},{id:"compatibility-romantic",label:"두 사람의 이야기",title:"연인·배우자 궁합",action:"궁합 살펴보기",href:"/special-analysis/compatibility/guide/romantic"},{id:"wealth",label:"나의 재물운",title:"나의 재물운",action:"재물운 보기",href:"/paid-analysis/wealth"},{id:"relationship",label:"나의 연애운",title:"나의 연애운",action:"연애운 보기",href:"/paid-analysis/relationship"}];
  const slides:StoreSlide[]=slideSpecs.flatMap(spec=>{const image=getPublicProductPreview(spec.id,year);return image?[{...spec,image}]:[];});
  return <div data-store-home-v2 className="mx-auto w-full max-w-[35rem] lg:max-w-[40rem]">
    <h1 className="sr-only">운보다 무료 사주와 맞춤 운세 분석, AI 상담</h1>
    <HomeStoreHero slides={slides}/>
    <nav aria-label="분석 카테고리" className="mt-3 px-1">
      <h2 className="mb-4 text-lg font-black tracking-tight">어떤 운이 궁금하세요?</h2>
      <div className="grid grid-cols-4 gap-2 sm:gap-3">
        {buildStoreCategories(categories,freeHref).map(item=><Link key={item.label} href={item.href} className="flex min-h-[82px] flex-col items-center justify-center gap-2 rounded-xl px-1 py-1 text-center transition hover:bg-[#faf7fd] focus-visible:ring-2 focus-visible:ring-[#8150c8]"><span aria-hidden="true" className="grid h-12 w-12 place-items-center rounded-2xl bg-[#f6f2fb] text-[27px]">{item.icon}</span><span className="break-keep text-xs font-bold text-[#37204f] sm:text-[13px]">{item.label}</span></Link>)}
      </div>
    </nav>
    <section aria-label="지금 주목할 사주" className="mt-8 mb-6">
      <div className="flex items-end justify-between gap-2"><h2 className="text-lg font-black tracking-tight">🔥 지금 주목할 사주</h2><Link href="/deep-analysis" className="shrink-0 text-xs font-bold text-[#7545bd]">전체 보기 ›</Link></div>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:gap-4">
        {cards.map(card=><Link key={card.id} href={card.href} className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[#e9dff2] bg-white shadow-sm focus-visible:ring-2 focus-visible:ring-[#8150c8]">
          <div className="relative aspect-[4/3] overflow-hidden bg-[#f6effb]"><Image src={card.image.url} alt={card.image.alt} fill unoptimized sizes="(max-width:640px) 45vw, 300px" className={card.id==="new-year-fortune"?"object-contain object-center":"object-cover object-center"}/></div>
          <div className="flex flex-1 flex-col p-3"><h3 className="break-keep text-sm font-black leading-5 text-[#2f1d47]">{card.question}</h3><p className="mt-1 break-keep text-xs leading-5 text-[#74647f]">{card.title}</p><p className="mt-auto pt-3 text-sm font-black text-[#6531b3]">{card.amount.toLocaleString("ko-KR")}원</p></div>
        </Link>)}
      </div>
    </section>
    {personal?<section aria-label="기존 분석 이어보기" className="mt-6 rounded-2xl border border-[#e3d6f3] bg-[#f9f4ff] p-4">
      <p className="text-xs font-bold text-[#744ca6]">{personal.label} · {personal.statusLabel}</p>
      <h2 className="mt-2 break-keep text-lg font-black">{personal.title}</h2>
      <p className="mt-2 break-keep text-xs leading-6 text-[#65536f]">{personal.description}</p>
      <div className="mt-3 flex flex-wrap items-center gap-3"><Link href={personal.primaryHref} className="rounded-xl bg-[#7545bd] px-4 py-3 text-xs font-bold text-white">{personal.primary}</Link><Link href={personal.secondaryHref} className="text-xs font-bold text-[#654191] underline">{personal.secondary}</Link></div>
    </section>:null}
    <StructuredData data={{"@context":"https://schema.org","@type":"ItemList",name:"지금 주목할 사주",itemListElement:FEATURED_SEARCH_PRODUCTS.map((p,i)=>({ "@type":"ListItem",position:i+1,name:p.id==="new-year-fortune"?year+"년 신년운세":p.label,url:SITE_ORIGIN+p.path,...(getPublicProductPreview(p.id,year)?{image:SITE_ORIGIN+getPublicProductPreview(p.id,year)!.url}:{}) }))}}/>
  </div>;
}
