import ProductPrice from "@/app/components/ProductPrice";
import React from "react";
import Image from "next/image";
import type { ConversionDesignModel } from "../../lib/purchaseConversion/designModel";

/** Only the authorized pilot supplies the product links. Public catalog stays unchanged. */
export function ConversionPilotCatalog({items,heading="재물운",category="심층 분석",publicStorefront=false,renderMeta}:{items:readonly {model:ConversionDesignModel;href:string}[];heading?:string;category?:string;publicStorefront?:boolean;renderMeta?:(model:ConversionDesignModel)=>React.ReactNode}){
 const Heading=publicStorefront?"h2":"h1";
 const CardHeading=publicStorefront?"h3":"h2";
 // Public period and compatibility catalogs use the established deep-analysis card proportions.
 // Keep the isolated pilot layout unchanged.
 if(publicStorefront)return <section data-conversion-pilot-catalog="true" data-conversion-public-catalog="true" aria-label={heading} className="w-full min-w-0 mt-3">
   <div data-conversion-horizontal-grid="true" className="grid gap-3 sm:grid-cols-2">{items.map(({model,href})=><a key={model.id} data-conversion-pilot-product={model.id} href={href} aria-label={model.title+" 상세 정보 보기"} className="group grid grid-cols-[minmax(0,42%)_minmax(0,1fr)] sm:grid-cols-[minmax(0,44%)_minmax(0,1fr)] items-center gap-2.5 sm:gap-3 rounded-[1.3rem] border border-[#eadff5] bg-white p-3 text-left shadow-sm transition hover:border-[#c49be8] hover:shadow-md focus-visible:ring-2 focus-visible:ring-[#9164d1]">
     <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-[#211b32]"><Image src={model.image.url} alt={model.image.alt} fill sizes="(max-width: 640px) 42vw, (max-width: 1024px) 22vw, 240px" className="object-contain object-center"/></div>
     <div className="flex h-full min-w-0 flex-col justify-center gap-1.5">
       <p className="break-keep text-xs font-bold text-[#8054ad]">{model.title}</p>
       <h3 className="break-keep text-sm font-extrabold leading-snug text-[#302044] group-hover:text-[#753aba] sm:text-[16px]">{model.question}</h3>
       <p className="break-keep text-xs leading-relaxed text-[#6c6079] sm:text-[13px]">{model.description}</p>
       {renderMeta?.(model)}
       <div className="mt-auto flex flex-wrap items-center justify-between gap-1 pt-1"><span className="text-sm font-black text-[#372049]"><ProductPrice productId={model.id} amount={model.amount}/></span></div>
     </div>
   </a>)}</div>
 </section>;
 return <section data-conversion-pilot-catalog="true" data-conversion-public-catalog={publicStorefront?"true":undefined} className="mx-auto w-full max-w-[760px] space-y-4 rounded-3xl border border-[#e8dcf5] bg-[#fcf9ff] p-4 text-[#382052] sm:p-5">
   <header><p className="text-xs font-bold text-[#7951ab]">{category}</p><Heading className="mt-2 text-2xl font-black">{heading}</Heading><p className="mt-2 text-sm leading-6">궁금한 이야기를 골라 내 사주를 살펴보세요.</p></header>
   <div className="grid gap-3 sm:grid-cols-2">{items.map(({model,href})=><a key={model.id} data-conversion-pilot-product={model.id} href={href} className="min-w-0 overflow-hidden rounded-2xl border border-[#e8dcf5] bg-white shadow-sm">
     <div className="relative aspect-[4/3] w-full bg-[#f3eafc]"><Image src={model.image.url} alt={model.image.alt} fill sizes="(max-width: 640px) 100vw, 360px" className="object-contain"/></div>
     <div className="space-y-2 p-3"><CardHeading className="break-keep font-black">{model.title}</CardHeading><p className="break-keep text-sm leading-5">{model.question}</p><p className="font-bold text-[#55238b]"><ProductPrice productId={model.id} amount={model.amount}/></p>{renderMeta?.(model)}<p className="text-xs font-bold text-[#7040ac]">상품 설명 보기 ›</p></div>
   </a>)}</div>
 </section>;
}
