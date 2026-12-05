"use client";
import {useRef,useState} from "react";
import Link from "next/link";
import Image from "next/image";
export type StoreSlide={label:string;title:string;action:string;href:string;image:{url:string;alt:string};overlayTitle?:boolean};
export default function HomeStoreHero({slides}:{slides:readonly StoreSlide[]}){
  const [index,setIndex]=useState(0);
  const track=useRef<HTMLDivElement>(null);
  if(!slides.length)return null;
  function select(i:number){
    const el=track.current;
    if(!el)return;
    const child=el.children.item(i) as HTMLElement|null;
    if(!child)return;
    const left=child.offsetLeft-(el.clientWidth-child.clientWidth)/2;
    el.scrollTo({left,behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
  }
  return <section className="mt-3 sm:mt-4" aria-label="운보다 상품 배너" aria-roledescription="캐러셀">
    <div ref={track} onScroll={()=>{const el=track.current;if(!el)return;let nearest=0;let distance=Infinity;Array.from(el.children).forEach((child,i)=>{const item=child as HTMLElement;const d=Math.abs(item.offsetLeft+item.clientWidth/2-el.scrollLeft-el.clientWidth/2);if(d<distance){distance=d;nearest=i;}});setIndex(nearest);}} className="relative flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain px-[5%] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" onKeyDown={e=>{if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();select(Math.max(0,Math.min(slides.length-1,index+(e.key==="ArrowRight"?1:-1))));}}}>
      {slides.map((slide,i)=><Link key={slide.href} href={slide.href} className="relative block w-full shrink-0 basis-full snap-center overflow-hidden rounded-[1.4rem] bg-[#261736] text-white focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-white" aria-label={slide.title+" · "+slide.action}>
        <div className="relative aspect-[4/3] overflow-hidden">
          <Image src={slide.image.url} alt={slide.image.alt} fill unoptimized priority={i===0} sizes="(max-width:640px) 88vw, 580px" className="object-cover object-center"/>
          {slide.overlayTitle?<div className="absolute inset-0 flex flex-col items-start justify-start bg-gradient-to-b from-black/75 via-transparent to-black/10 px-5 pt-5 sm:px-7 sm:pt-7">
            <p className="text-xs font-bold tracking-wide text-[#ffe5b6]">{slide.label}</p>
            <h2 className="mt-2 break-keep text-[clamp(1.6rem,6vw,2.5rem)] font-black tracking-tight text-white drop-shadow-md">{slide.title}</h2>
          </div>:null}
        </div>
        <div className="flex min-h-12 items-center justify-between gap-2 px-4 py-2.5 sm:px-5">
          <span className="min-w-0 break-keep text-xs font-bold text-white/90 sm:text-sm">{slide.title}</span>
          <span className="shrink-0 rounded-full bg-white px-3 py-2 text-[11px] font-black text-[#42265c] sm:text-xs">{slide.action} →</span>
        </div>
      </Link>)}
    </div>
    <div className="mt-1 flex items-center justify-center gap-0.5" aria-label="배너 선택">
      {slides.map((s,i)=><button key={s.href} type="button" aria-current={i===index?"true":undefined} aria-label={`배너 ${i+1}: ${s.title}`} onClick={()=>select(i)} className="grid h-9 min-w-8 place-items-center focus-visible:outline-2 focus-visible:outline-[#7545bd]"><span className={i===index?"h-2 w-6 rounded-full bg-[#7545bd]":"h-2 w-2 rounded-full bg-[#d6c6e8]"}/></button>)}
      <span className="sr-only" aria-live="polite">{index+1}/{slides.length} {slides[index]?.title}</span>
    </div>
  </section>;
}
