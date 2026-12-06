"use client";
import React,{useId,useState} from "react";
import type {ProfileInput} from "../../lib/profiles/types";
import {buildRangeAnalysisEvidence,type RangeAnalysisEvidence} from "../../lib/purchaseConversion/rangeAnalysisEvidence";
import {ConversionRangePreview} from "./ConversionRangePreview";
export type GuestPreviewSelection={draft:ConversionBirthDraft;confirmedSolarDate?:string;birth:ProfileInput}&({chart:ConversionChart;rangeEvidence?:never}|{chart:null;rangeEvidence:RangeAnalysisEvidence});
import { buildConversionChart,type ConversionChart } from "../../lib/purchaseConversion/chartPreview";
import { ConversionChartPreview } from "./ConversionChartPreview";
import GuestBirthDatePicker from "../GuestBirthDatePicker";
import { GUEST_BIRTH_DATE_MIN,getGuestBirthDateMax } from "../../lib/guestFreeAnalyses/date";
import { BIRTH_TIME_RANGES,getBirthTimeOptions } from "../../lib/guestFreeAnalyses/birthTimeRanges";
import { getAnalysisEditionPolicy } from "../../lib/analysisEditionPolicy";
import { emptyConversionBirthDraft,validateConversionBirthDraft,conversionRangePreviewTime,type ConversionBirthDraft } from "../../lib/purchaseConversion/birthDraft";

const field="block h-11 w-full min-w-0 rounded-xl border border-[#dccdea] bg-white px-3 text-base text-[#382052] focus:outline-[#8452d2]";
const option=(selected:boolean)=>field+(selected?" !border-[#8452d2] !bg-[#f1e7ff] font-bold":"");
const relationships=[["self","본인"],["spouse","배우자"],["child","자녀"],["parent","부모"],["sibling","형제·자매"],["other","기타"]] as const;
const pad=(v:string)=>v.padStart(2,"0");
/** Unmounted, offline UI. No API calls, browser storage, analytics, or profile creation. */
export function ConversionBirthInput({productId,onPreview}:{productId:string;onPreview?:(selection:GuestPreviewSelection)=>void}){
 const prefix=useId();
 const [draft,setDraft]=useState(emptyConversionBirthDraft);
 const [lunarParts,setLunarParts]=useState(["","",""]);
 const [chart,setChart]=useState<ConversionChart|null>(null);
 const [rangeEvidence,setRangeEvidence]=useState<RangeAnalysisEvidence|null>(null);
 const [result,setResult]=useState<"valid"|"invalid"|null>(null);
 const [message,setMessage]=useState("");
 const [confirmation,setConfirmation]=useState<{originalBirthDate:string;isLeapMonth:boolean;solarDate:string}|null>(null);
 const [approvedSolarDate,setApprovedSolarDate]=useState<string|undefined>();
 const max=getGuestBirthDateMax();
 const requiresTime=getAnalysisEditionPolicy(productId)==="DAEUN";
 function patch(value:Partial<ConversionBirthDraft>){setChart(null);setRangeEvidence(null);setConfirmation(null);setApprovedSolarDate(undefined);setResult(null);setMessage("");setDraft(old=>({...old,...value}));}
 function lunarPart(index:number,value:string){
   const next=lunarParts.map((v,i)=>i===index?value:v);setLunarParts(next);
   patch({birthDate:next.every(Boolean)?next[0]+"-"+pad(next[1])+"-"+pad(next[2]):""});
 }
 function clear(){setChart(null);setRangeEvidence(null);setConfirmation(null);setApprovedSolarDate(undefined);setDraft(emptyConversionBirthDraft());setLunarParts(["","",""]);setResult(null);setMessage("");}
 return <form data-conversion-birth-draft="true" autoComplete="off" className="mt-4 space-y-4" onSubmit={event=>{
   event.preventDefault();
   const checked=validateConversionBirthDraft(draft,productId,new Date(),approvedSolarDate);
   setConfirmation(checked.valid?null:checked.solarConfirmation??null);
   setRangeEvidence(null);
   if(checked.valid&&draft.rangeOnly){
     const range=buildRangeAnalysisEvidence(draft,productId,new Date(),approvedSolarDate);
     setChart(null);
     if(!range.valid){setResult("invalid");setMessage(range.error);return;}
     if(onPreview){onPreview({draft:{...draft},confirmedSolarDate:approvedSolarDate,birth:checked.value,chart:null,rangeEvidence:range.evidence});return;}
     setRangeEvidence(range.evidence);setResult("valid");setMessage("시간대 전체의 사주를 확인했어요.");return;
   }
   const calculated=checked.valid?buildConversionChart(checked.value,productId):null;
   if(checked.valid&&calculated&&onPreview){onPreview({draft:{...draft},confirmedSolarDate:approvedSolarDate,birth:checked.value,chart:calculated});return;}
   setChart(calculated);
   setResult(calculated?"valid":"invalid");
   setMessage(checked.valid?(calculated?"사주를 확인했어요.":"사주를 볼 수 없어요. 생일과 시간을 다시 확인해 주세요."):checked.error);
 }}>
   <fieldset className="space-y-4 min-w-0">
   <div className="space-y-2"><label htmlFor={prefix+"label"} className="text-sm font-bold">이름 또는 별명</label><input id={prefix+"label"} autoComplete="off" maxLength={100} value={draft.label} onChange={e=>patch({label:e.target.value})} className={field} placeholder="이름 또는 별명" required/></div>
   <div className="space-y-2"><label htmlFor={prefix+"relation"} className="text-sm font-bold">누구의 사주인가요?</label><select id={prefix+"relation"} value={draft.relationshipType} className={field} onChange={e=>patch({relationshipType:e.target.value as ConversionBirthDraft["relationshipType"]})}>{relationships.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></div>
   <fieldset className="space-y-2"><legend className="text-sm font-bold">성별</legend><div className="grid grid-cols-2 gap-2">{(["남성","여성"] as const).map(g=><button key={g} type="button" aria-pressed={draft.gender===g} onClick={()=>patch({gender:g})} className={option(draft.gender===g)}>{g}</button>)}</div></fieldset>
   <fieldset className="space-y-2"><legend className="text-sm font-bold">양력 · 음력</legend><div className="grid grid-cols-2 gap-2">{(["양력","음력"] as const).map(v=><button key={v} type="button" aria-pressed={draft.calendarType===v} onClick={()=>{if(v!==draft.calendarType){setLunarParts(["","",""]);patch({calendarType:v,isLeapMonth:false,birthDate:""});}}} className={option(draft.calendarType===v)}>{v}</button>)}</div></fieldset>
   {draft.calendarType==="양력"?<div className="space-y-2"><label htmlFor={prefix+"date"} className="text-sm font-bold">생년월일</label><GuestBirthDatePicker id={prefix+"date"} value={draft.birthDate} min={GUEST_BIRTH_DATE_MIN} max={max} compact onChange={birthDate=>patch({birthDate})}/></div>:<fieldset className="space-y-2"><legend className="text-sm font-bold">음력 생년월일</legend><div className="grid grid-cols-3 gap-2">{[Array.from({length:Number(max.slice(0,4))-1899},(_,i)=>String(Number(max.slice(0,4))-i)),Array.from({length:12},(_,i)=>String(i+1)),Array.from({length:30},(_,i)=>String(i+1))].map((options,i)=><select key={i} aria-label={["음력 연도","음력 월","음력 일"][i]} value={lunarParts[i]} onChange={e=>lunarPart(i,e.target.value)} className={field}><option value="">{["연도","월","일"][i]}</option>{options.map(v=><option key={v} value={v}>{v}{["년","월","일"][i]}</option>)}</select>)}</div><label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={draft.isLeapMonth} onChange={e=>patch({isLeapMonth:e.target.checked})}/>윤달</label><p className="text-xs leading-5 text-[#645677]">음력 생일과 윤달이 맞는지 확인할게요. 윤달은 음력에서 같은 달이 한 번 더 있는 달이에요.</p></fieldset>}
   <div className="space-y-2"><label htmlFor={prefix+"range"} className="text-sm font-bold">태어난 시각</label><select id={prefix+"range"} className={field} value={draft.range} disabled={!draft.birthTimeKnown} onChange={e=>patch({range:e.target.value,birthTime:requiresTime?"":conversionRangePreviewTime(e.target.value),rangeOnly:!requiresTime&&Boolean(e.target.value)})}><option value="">태어난 시각 선택</option>{BIRTH_TIME_RANGES.map(v=><option key={v.id} value={v.id}>{v.label}</option>)}</select>
   {requiresTime&&draft.birthTimeKnown&&draft.range?<><label htmlFor={prefix+"time"} className="text-sm font-bold">정확한 시 · 분</label><select id={prefix+"time"} value={draft.birthTime} className={field} onChange={e=>patch({birthTime:e.target.value})}><option value="">시 · 분 선택</option>{getBirthTimeOptions(draft.range).map(v=><option key={v}>{v}</option>)}</select></>:null}
   <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" disabled={requiresTime} checked={!draft.birthTimeKnown} onChange={e=>patch({birthTimeKnown:!e.target.checked,range:"",birthTime:"",rangeOnly:false})}/>태어난 시간 모름</label>
   <p className="text-xs leading-5 text-[#645677]">{requiresTime?"이 상품은 정확히 몇 시에 태어났는지 알아야 볼 수 있어요.":draft.birthTimeKnown?"선택한 시간대 전체를 계산하고, 공통 결과와 달라질 수 있는 결과를 구분해요.":"태어난 시간을 모르면 시간에 해당하는 사주 글자는 보여주지 않아요."}</p></div>
   {confirmation?<section aria-label="양력 변환 확인" className="space-y-3 rounded-xl border border-[#dac4f2] bg-[#faf3ff] p-4 text-sm leading-6">
     <p className="font-bold">음력과 양력 날짜 확인</p>
     <p>입력한 음력: {confirmation.originalBirthDate} {confirmation.isLeapMonth?"(윤달)":"(평달)"}</p>
     <p>같은 날의 양력: {confirmation.solarDate}</p>
     <p>같은 날의 양력 생일로 저장할 준비를 해요. 이미 저장한 생일은 바뀌지 않아요.</p>
     <label className="flex min-h-11 items-start gap-2"><input type="checkbox" className="mt-1" checked={approvedSolarDate===confirmation.solarDate} onChange={e=>{setChart(null);setRangeEvidence(null);setApprovedSolarDate(e.target.checked?confirmation.solarDate:undefined);setResult(null);setMessage("");}}/>위 양력 생일로 준비해 주세요.</label>
   </section>:null}
   <div className="flex gap-2"><button type="button" onClick={clear} className="min-h-11 rounded-xl border border-[#dccdea] px-4 text-sm font-bold">다시 입력</button><button type="submit" className="min-h-11 flex-1 rounded-xl bg-[#704ad0] px-3 py-2 font-bold text-white">사주 미리 보기</button></div>
   <p role="status" aria-live="polite" className={"text-sm leading-6 "+(result==="invalid"?"text-red-700":"text-[#645677]")}>{message}</p>
   {onPreview?null:rangeEvidence?<ConversionRangePreview evidence={rangeEvidence} productId={productId} label={draft.label}/>:<ConversionChartPreview chart={chart}/>}
   </fieldset>

 </form>;
}
