"use client";
import {useState} from "react";
import Link from "next/link";
import Image from "next/image";
export type StoreSlide={label:string;title:string;description:string;action:string;href:string;image?:{url:string;alt:string};tone:"violet"|"rose"|"cream"};
const backgrounds={violet:"bg-gradient-to-br from-[#382052] via-[#6840a3] to-[#9270cb] text-white",rose:"bg-gradient-to-br from-[#66304d] via-[#994a77] to-[#bd7799] text-white",cream:"bg-gradient-to-br from-[#f3e4fb] to-[#f9f0df] text-[#39214f]"} as const;
/** User-controlled, no auto motion. Real links remain keyboard accessible. */
export default function HomeStoreHero({slides}:{slides:readonly StoreSlide[]}){
  const [index,setIndex]=useState(0);
  if(!slides.length)return null;
  const slide=slides[index%slides.length];
  const move=(delta:number)=>setIndex(i=>(i+delta+slides.length)%slides.length);
  return <section className="mt-4" aria-label="운보다 추천 배너" aria-roledescription="캐러셀">
    <div className={`relative min-h-[210px] overflow-hidden rounded-[1.65rem] p-5 sm:min-h-[245px] sm:p-7 ${backgrounds[slide.tone]}`}>
      <div className="relative z-10 grid grid-cols-[minmax(0,1fr)_minmax(85px,34%)] items-center gap-3 sm:gap-5">
        <div>
          <p className="text-xs font-bold opacity-90">{slide.label}</p>
          <h2 className="mt-2 break-keep text-[clamp(1.35rem,4.7vw,2rem)] font-black leading-[1.25] tracking-tight">{slide.title}</h2>
          <p className="mt-3 break-keep text-xs leading-5 opacity-95 sm:text-sm sm:leading-6">{slide.description}</p>
          <Link href={slide.href} className="mt-4 inline-flex min-h-11 items-center rounded-full bg-white px-4 py-2.5 text-xs font-black text-[#4b286b] shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">{slide.action} →</Link>
        </div>
        {slide.image?<div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-white/15 shadow-lg"><Image src={slide.image.url} alt="" fill unoptimized sizes="(max-width:640px) 28vw, 200px" className="object-contain"/></div>:<div aria-hidden="true" className="grid aspect-square place-items-center rounded-full border border-[#c3a5e5] bg-white/40 text-5xl">✦</div>}
      </div>
    </div>
    <div className="mt-2 flex items-center justify-center gap-2" aria-label="배너 선택">
      <button type="button" onClick={()=>move(-1)} className="grid h-11 w-11 place-items-center rounded-full border border-[#e4d7f0] text-xl font-bold text-[#573578]" aria-label="이전 배너">‹</button>
      {slides.map((s,i)=><button key={s.label} type="button" aria-current={i===index?"true":undefined} aria-label={`배너 ${i+1}: ${s.label}`} onClick={()=>setIndex(i)} className="grid h-11 min-w-8 place-items-center"><span className={i===index?"h-2.5 w-5 rounded-full bg-[#7545bd]":"h-2.5 w-2.5 rounded-full bg-[#d6c6e8]"}/></button>)}
      <button type="button" onClick={()=>move(1)} className="grid h-11 w-11 place-items-center rounded-full border border-[#e4d7f0] text-xl font-bold text-[#573578]" aria-label="다음 배너">›</button>
      <span className="sr-only" aria-live="polite">{index+1}/{slides.length} {slide.label}</span>
    </div>
  </section>;
}
