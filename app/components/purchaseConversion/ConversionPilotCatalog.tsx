import React from "react";
import Image from "next/image";
import type { ConversionDesignModel } from "../../lib/purchaseConversion/designModel";

/** Only the authorized pilot supplies the product links. Public catalog stays unchanged. */
export function ConversionPilotCatalog({items,heading="재물운",category="심층 분석",publicStorefront=false,renderMeta}:{items:readonly {model:ConversionDesignModel;href:string}[];heading?:string;category?:string;publicStorefront?:boolean;renderMeta?:(model:ConversionDesignModel)=>React.ReactNode}){
 const Heading=publicStorefront?"h2":"h1";
 const CardHeading=publicStorefront?"h3":"h2";
 return <section data-conversion-pilot-catalog="true" data-conversion-public-catalog={publicStorefront?"true":undefined} className="mx-auto w-full max-w-[760px] space-y-4 rounded-3xl border border-[#e8dcf5] bg-[#fcf9ff] p-4 text-[#382052] sm:p-5">
   <header><p className="text-xs font-bold text-[#7951ab]">{category}</p><Heading className="mt-2 text-2xl font-black">{heading}</Heading><p className="mt-2 text-sm leading-6">궁금한 이야기를 골라 내 사주를 살펴보세요.</p></header>
   <div className="grid gap-3 sm:grid-cols-2">{items.map(({model,href})=><a key={model.id} data-conversion-pilot-product={model.id} href={href} className="min-w-0 overflow-hidden rounded-2xl border border-[#e8dcf5] bg-white shadow-sm">
     <div className="relative aspect-[4/3] w-full bg-[#f3eafc]"><Image src={model.image.url} alt={model.image.alt} fill sizes="(max-width: 640px) 100vw, 360px" className="object-contain"/></div>
     <div className="space-y-2 p-3"><CardHeading className="break-keep font-black">{model.title}</CardHeading><p className="break-keep text-sm leading-5">{model.question}</p><p className="font-bold text-[#55238b]">{model.amount.toLocaleString("ko-KR")}원</p>{renderMeta?.(model)}<p className="text-xs font-bold text-[#7040ac]">상품 설명 보기 ›</p></div>
   </a>)}</div>
 </section>;
}
