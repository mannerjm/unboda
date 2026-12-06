"use client";
import React,{useEffect,useRef,useState} from "react";
import type {ConversionDesignModel} from "../../lib/purchaseConversion/designModel";
import type {GuestSaveAction} from "../../lib/purchaseConversion/guestPilotContract";
import {ConversionIntroDesign,ConversionPreviewDesign} from "./ConversionDesign";
import {ConversionBirthInput,type GuestPreviewSelection} from "./ConversionBirthInput";
import {ConversionChartPreview} from "./ConversionChartPreview";

export function ConversionGuestJourney({model,catalogHref,beginPurchase}:{model:ConversionDesignModel;catalogHref:string;beginPurchase:GuestSaveAction}){
 const [selection,setSelection]=useState<GuestPreviewSelection|null>(null);
 const [pending,setPending]=useState(false);
 const [error,setError]=useState("");
 const heading=useRef<HTMLDivElement>(null);
 const busy=useRef(false);
 useEffect(()=>{if(selection){window.scrollTo({top:0,behavior:"instant"});heading.current?.focus({preventScroll:true});}},[selection]);
 async function purchase(){
   if(!selection||busy.current)return;
   busy.current=true;setPending(true);setError("");
   try{
     const result=await beginPurchase({productId:model.id,draft:selection.draft,confirmedSolarDate:selection.confirmedSolarDate,consent:true});
     if(result.ok){window.location.assign(result.loginHref);return;}
     setError("구매를 준비하지 못했어요. 다시 시도해 주세요.");
   }catch{setError("구매를 준비하지 못했어요. 다시 시도해 주세요.");}
   finally{busy.current=false;setPending(false);}
 }
 if(!selection)return <ConversionIntroDesign model={model} pilotCatalogHref={catalogHref} birthEntry={<ConversionBirthInput productId={model.id} onPreview={setSelection}/>}/>;
 const {birth,chart,draft}=selection;
 const entries=Object.entries(chart.percentages);
 const max=Math.max(...entries.map(([,v])=>Math.round(v*10)));
 const strongest=entries.filter(([,v])=>Math.round(v*10)===max).map(([key])=>key).join("·");
 return <div ref={heading} tabIndex={-1} data-conversion-guest-result="true" className="outline-none">
   <ConversionPreviewDesign model={model} personalPreview={<>
     <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#f2e9fc] p-3">
       <div className="min-w-0 flex-1 text-sm leading-6"><p className="break-all font-black">{birth.label}님의 사주</p><p>{draft.calendarType} {draft.birthDate}{draft.calendarType==="음력"?(draft.isLeapMonth?" (윤달)":" (평달)"):""} · {birth.gender}</p><p>{birth.birthTimeKnown?birth.birthTime:"태어난 시간 모름"}</p></div>
       <button type="button" disabled={pending} className="min-h-11 rounded-full border border-[#dccdea] bg-white px-3 text-xs font-bold text-[#7040ac]" onClick={()=>{setError("");setSelection(null);}}>다시 입력 ›</button>
     </div>
     <ConversionChartPreview chart={chart}/>
     <div data-conversion-personal-fact="true" className="mt-3 rounded-xl border border-[#e5dcef] bg-[#f8f1ff] p-3 text-sm leading-6"><p className="font-black">{birth.label}님의 사주에는 {strongest} 기운의 비율이 가장 높아요.</p><p className="mt-1">이 사주에서 {model.title}에 대해 어떤 이야기를 살펴볼 수 있을까요?</p></div>
   </>} purchaseAction={()=>void purchase()} purchasePending={pending} purchaseNotice={<><span>구매하려면 로그인해 주세요. 입력한 사주를 이어서 확인할 수 있어요.</span>{error?<p role="alert" className="mt-1 text-red-700">{error}</p>:null}</>}/>
 </div>;
}
