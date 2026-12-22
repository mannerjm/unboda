"use client";
import {useLayoutEffect,useRef,useState,type PointerEvent,type ReactNode} from "react";
import Link from "next/link";
import Image from "next/image";
import {resolveStoreHeroDragSlot,storeHeroLogicalIndex,storeHeroCanonicalSlot,STORE_HERO_DRAG_START} from "../lib/customerEntry/storeHeroGesture";
export type StoreSlide={label:string;title:string;action:string;href:string;image:{url:string;alt:string};price:ReactNode;priceLabel:string;overlayTitle?:boolean};
type Drag={pointerId:number;startX:number;startScroll:number;startIndex:number;dragging:boolean};
export default function HomeStoreHero({slides}:{slides:readonly StoreSlide[]}){
  const [index,setIndex]=useState(0);
  const track=useRef<HTMLDivElement>(null);
  const drag=useRef<Drag|null>(null);
  const suppressClick=useRef(false);
  const settleTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const count=slides.length;
  const looping=count>1;
  // Adjacent duplicates make native touch scrolling and mouse dragging continuous.
  const slots=looping?[slides[count-1],...slides,slides[0]]:slides;
  useLayoutEffect(()=>{
    const el=track.current;
    if(!el)return;
    const start=el.children.item(count>1?1:0) as HTMLElement|null;
    if(start)el.scrollTo({left:start.offsetLeft-(el.clientWidth-start.clientWidth)/2,behavior:"instant"});
    return ()=>{if(settleTimer.current!==null)clearTimeout(settleTimer.current);};
  },[count]);
  if(!count)return null;
  function nearestIndex(el:HTMLDivElement){
    let nearest=0,distance=Infinity;
    Array.from(el.children).forEach((child,i)=>{const item=child as HTMLElement;const d=Math.abs(item.offsetLeft+item.clientWidth/2-el.scrollLeft-el.clientWidth/2);if(d<distance){distance=d;nearest=i;}});
    return nearest;
  }
  function clearSettle(){
    if(settleTimer.current!==null){clearTimeout(settleTimer.current);settleTimer.current=null;}
  }
  function settle(){
    const el=track.current;
    if(!el||drag.current)return;
    clearSettle();
    const slot=nearestIndex(el);
    const canonical=storeHeroCanonicalSlot(slot,count);
    setIndex(storeHeroLogicalIndex(slot,count));
    if(slot!==canonical){
      const child=el.children.item(canonical) as HTMLElement|null;
      if(child)el.scrollTo({left:child.offsetLeft-(el.clientWidth-child.clientWidth)/2,behavior:"instant"});
    }
  }
  function handleScroll(){
    const el=track.current;
    if(!el)return;
    setIndex(storeHeroLogicalIndex(nearestIndex(el),count));
    clearSettle();
    if(!drag.current)settleTimer.current=setTimeout(settle,180);
  }
  function select(i:number){
    const el=track.current;
    if(!el)return;
    clearSettle();
    const child=el.children.item(i) as HTMLElement|null;
    if(!child)return;
    const left=child.offsetLeft-(el.clientWidth-child.clientWidth)/2;
    el.scrollTo({left,behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
  }
  function begin(e:PointerEvent<HTMLDivElement>){
    suppressClick.current=false;
    // Touch and trackpads use native scrolling, including vertical page scrolling.
    if(e.pointerType!=="mouse"||e.button!==0||!e.isPrimary)return;
    const el=e.currentTarget;
    settle();
    clearSettle();
    drag.current={pointerId:e.pointerId,startX:e.clientX,startScroll:el.scrollLeft,startIndex:nearestIndex(el),dragging:false};
  }
  function move(e:PointerEvent<HTMLDivElement>){
    const d=drag.current;
    if(!d||d.pointerId!==e.pointerId)return;
    const el=e.currentTarget,dx=e.clientX-d.startX;
    if(!d.dragging&&Math.abs(dx)<STORE_HERO_DRAG_START)return;
    if(!d.dragging){
      d.dragging=true;
      suppressClick.current=true;
      el.setPointerCapture(e.pointerId);
      el.style.scrollSnapType="none";
      el.style.cursor="grabbing";
    }
    e.preventDefault();
    el.scrollLeft=d.startScroll-dx;
  }
  function finish(e:PointerEvent<HTMLDivElement>,cancelled=false){
    const d=drag.current;
    if(!d||d.pointerId!==e.pointerId)return;
    drag.current=null;
    const el=e.currentTarget;
    if(!d.dragging){settle();return;}
    const width=(el.children.item(d.startIndex) as HTMLElement|null)?.clientWidth??el.clientWidth;
    const target=cancelled?nearestIndex(el):resolveStoreHeroDragSlot(d.startIndex,e.clientX-d.startX,width,count);
    el.style.removeProperty("scroll-snap-type");
    el.style.removeProperty("cursor");
    if(el.hasPointerCapture(e.pointerId))el.releasePointerCapture(e.pointerId);
    select(target);
  }
  return <section className="mt-3 sm:mt-4" aria-label="운보다 상품 배너" aria-roledescription="캐러셀">
    <div ref={track} onScroll={handleScroll} onPointerDown={begin} onPointerMove={move} onPointerUp={finishPointer} onPointerCancel={e=>finish(e,true)} onLostPointerCapture={e=>finish(e,true)} onPointerLeave={e=>{if(drag.current&&!drag.current.dragging)finish(e,true);}} onDragStart={e=>e.preventDefault()} onClickCapture={e=>{if(suppressClick.current&&e.detail!==0){e.preventDefault();e.stopPropagation();suppressClick.current=false;}}} className="relative flex cursor-grab select-none snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain px-[5%] [scroll-padding-inline:5%] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" onKeyDown={e=>{if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();settle();select(Math.max(0,Math.min(slots.length-1,storeHeroCanonicalSlot(nearestIndex(e.currentTarget),count)+(e.key==="ArrowRight"?1:-1))));}}}>
      {slots.map((slide,i)=><Link key={`${i}:${slide.href}`} href={slide.href} draggable={false} aria-hidden={looping&&(i===0||i===slots.length-1)?true:undefined} tabIndex={looping&&(i===0||i===slots.length-1)?-1:undefined} className="relative block w-full shrink-0 basis-full snap-center overflow-hidden rounded-[1.4rem] bg-[#261736] text-white focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-white" aria-label={slide.title+" · "+slide.priceLabel+" · "+slide.action}>
        <div className={slide.overlayTitle?"relative flex aspect-[4/3] flex-col justify-center overflow-hidden bg-gradient-to-b from-[#fff5e4] to-[#efe5f6] text-[#4b285b]":"relative aspect-[4/3] overflow-hidden bg-[#261736]"}>
          {slide.overlayTitle?<div className="shrink-0 px-5 py-3 sm:px-7 sm:py-4">
            <p className="text-xs font-bold tracking-wide text-[#8d5262]">{slide.label}</p>
            <h2 className="mt-1 break-keep text-[clamp(1.5rem,5.5vw,2.25rem)] font-black tracking-tight">{slide.title}</h2>
          </div>:null}
          <div className={slide.overlayTitle?"relative min-h-0 flex-1":"absolute inset-0"}>
            <Image src={slide.image.url} alt={slide.image.alt} fill unoptimized priority={i===(looping?1:0)} draggable={false} sizes="(max-width:640px) 88vw, 580px" className="pointer-events-none object-contain object-center"/>
          </div>
        </div>
        <div className="flex min-h-12 items-center justify-between gap-2 px-4 py-2.5 sm:px-5 sm:py-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="min-w-0 break-keep text-xs font-bold text-white/90 sm:text-sm">{slide.overlayTitle?"한 해의 운세 흐름을 미리 확인하세요":slide.title}</span>
            <div data-store-hero-price="true" className="min-w-0 text-lg leading-tight text-white sm:text-xl">{slide.price}</div>
          </div>
          <span className="shrink-0 rounded-full bg-white px-3 py-2 text-[11px] font-black text-[#42265c] sm:text-xs">{slide.action} →</span>
        </div>
      </Link>)}
    </div>
    <div className="mt-1 flex items-center justify-center gap-0.5" aria-label="배너 선택">
      {slides.map((s,i)=><button key={s.href} type="button" aria-current={i===index?"true":undefined} aria-label={`배너 ${i+1}: ${s.title}`} onClick={()=>select(looping?i+1:i)} className="grid h-9 min-w-8 place-items-center focus-visible:outline-2 focus-visible:outline-[#7545bd]"><span className={i===index?"h-2 w-6 rounded-full bg-[#7545bd]":"h-2 w-2 rounded-full bg-[#d6c6e8]"}/></button>)}
      <span className="sr-only" aria-live="polite">{index+1}/{slides.length} {slides[index]?.title}</span>
    </div>
  </section>;
  function finishPointer(e:PointerEvent<HTMLDivElement>){finish(e);}
}
