"use client";
import React,{useEffect,useMemo,useRef,useState} from "react";
import type {ConversionDesignModel} from "../../lib/purchaseConversion/designModel";
import type {GuestSaveAction} from "../../lib/purchaseConversion/guestPilotContract";
import {ConversionIntroDesign,ConversionPreviewDesign} from "./ConversionDesign";
import {ConversionBirthInput,type GuestPreviewSelection} from "./ConversionBirthInput";
import {ConversionPersonalPreview} from "./ConversionPersonalPreview";
import {BIRTH_TIME_RANGES} from "../../lib/guestFreeAnalyses/birthTimeRanges";
import {ConversionChartPreview} from "./ConversionChartPreview";
import {prepareConversionRangeBirthRecord} from "../../lib/purchaseConversion/birthProvenance";

export function ConversionGuestJourney({model,catalogHref,beginPurchase,initialSelection,clearIntent}:{model:ConversionDesignModel;catalogHref:string;beginPurchase?:GuestSaveAction;initialSelection?:GuestPreviewSelection;clearIntent?:()=>Promise<void>}){
 const [selection,setSelection]=useState<GuestPreviewSelection|null>(initialSelection??null);
 const [pending,setPending]=useState(false);
 const [error,setError]=useState("");
 const heading=useRef<HTMLDivElement>(null);
 const busy=useRef(false);
 const rangeReview=useMemo(()=>selection?.draft.rangeOnly?prepareConversionRangeBirthRecord(selection.draft,model.id,new Date(),selection.confirmedSolarDate):null,[selection,model.id]);
 useEffect(()=>{if(selection){window.scrollTo({top:0,behavior:"instant"});heading.current?.focus({preventScroll:true});}},[selection]);
 async function purchase(){
   if(!beginPurchase||!selection||busy.current)return;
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
 return <div ref={heading} tabIndex={-1} data-conversion-guest-result="true" className="outline-none">
   <ConversionPreviewDesign model={model} personalPreview={<>
     <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#f2e9fc] p-3">
       <div className="min-w-0 flex-1 text-sm leading-6"><p className="break-all font-black">{birth.label}님의 사주</p><p>{draft.calendarType} {draft.birthDate}{draft.calendarType==="음력"?(draft.isLeapMonth?" (윤달)":" (평달)"):""} · {birth.gender}</p><p>{birth.birthTimeKnown?(draft.rangeOnly?BIRTH_TIME_RANGES.find(r=>r.id===draft.range)?.label+" · 시간대 기준":birth.birthTime):"태어난 시간 모름"}</p></div>
       <button type="button" disabled={pending} className="min-h-11 rounded-full border border-[#dccdea] bg-white px-3 text-xs font-bold text-[#7040ac]" onClick={()=>{setError("");setSelection(null);if(clearIntent)void clearIntent().catch(()=>{});}}>다시 입력 ›</button>
     </div>
     {draft.rangeOnly?<p data-conversion-range-precision="true" className="rounded-xl border border-[#e5dcef] bg-white p-3 text-xs leading-6 text-[#382052]">{rangeReview?.valid&&rangeReview.record.preview.stability==="stable"?"선택한 시간대 안에서 사주팔자와 오행의 미리보기 계산 결과가 같아요. 정확한 출생 시각이나 모든 분석 결과가 확정된 것은 아니에요.":"시간대 안에서도 사주팔자나 오행이 달라질 수 있어요. 아래는 시간대의 대표 계산을 이용한 참고용 미리보기이며 정확한 출생 시각을 확정한 것은 아니에요."}</p>:null}
     <ConversionChartPreview chart={chart}/>
     <ConversionPersonalPreview productId={model.id} chart={chart} label={birth.label}/>
   </>} purchaseAction={beginPurchase?()=>void purchase():undefined} purchasePending={pending} purchaseNotice={<>{!beginPurchase?<span>비회원 미리보기 검증 · 결제는 아직 연결하지 않았어요.</span>:null}{error?<p role="alert" className="mt-1 text-red-700">{error}</p>:null}</>}/>
 </div>;
}
