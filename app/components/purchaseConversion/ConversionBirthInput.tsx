"use client";
import React,{useId,useRef,useState} from "react";
import type {ProfileInput} from "../../lib/profiles/types";
export type GuestPreviewSelection={draft:ConversionBirthDraft;confirmedSolarDate?:string;birth:ProfileInput;chart:ConversionChart};
import { buildConversionChart,type ConversionChart } from "../../lib/purchaseConversion/chartPreview";
import { ConversionChartPreview } from "./ConversionChartPreview";
import GuestBirthDatePicker from "../GuestBirthDatePicker";
import { GUEST_BIRTH_DATE_MIN,getGuestBirthDateMax } from "../../lib/guestFreeAnalyses/date";
import { getAnalysisEditionPolicy } from "../../lib/analysisEditionPolicy";
import { emptyConversionBirthDraft,validateConversionBirthDraft,type ConversionBirthDraft } from "../../lib/purchaseConversion/birthDraft";

const field="block h-11 w-full min-w-0 rounded-xl border border-[#dccdea] bg-white px-3 text-base text-[#382052] focus:outline-[#8452d2]";
const option=(selected:boolean)=>field+(selected?" !border-[#8452d2] !bg-[#f1e7ff] font-bold":"");
const relationships=[["self","본인"],["spouse","배우자"],["child","자녀"],["parent","부모"],["sibling","형제·자매"],["other","기타"]] as const;
const pad=(v:string)=>v.padStart(2,"0");
/** Unmounted, offline UI. No API calls, browser storage, analytics, or profile creation. */
export function ConversionBirthInput({productId,onPreview,selfOnly=false,formId,externalActions=false,hideRelationship=false,initialDraft,initialSolarDate,maxLabelLength=100}:{productId:string;onPreview?:(selection:GuestPreviewSelection)=>void;selfOnly?:boolean;formId?:string;externalActions?:boolean;hideRelationship?:boolean;initialDraft?:ConversionBirthDraft;initialSolarDate?:string;maxLabelLength?:number}){
 const prefix=useId();
 const [draft,setDraft]=useState(()=>initialDraft??emptyConversionBirthDraft());
 const [lunarParts,setLunarParts]=useState(()=>initialDraft?.calendarType==="음력"?initialDraft.birthDate.split("-").map((value,index)=>index===0?value:String(Number(value))):["","",""]);
 const [clockParts,setClockParts]=useState(()=>initialDraft?.birthTimeKnown&&initialDraft.birthTime?initialDraft.birthTime.split(":"):["",""]);
 const minuteRef=useRef<HTMLInputElement>(null);
 const invalidHour=draft.birthTimeKnown&&clockParts[0]!==""&&Number(clockParts[0])>23;
 const invalidMinute=draft.birthTimeKnown&&clockParts[1]!==""&&Number(clockParts[1])>59;
 const [chart,setChart]=useState<ConversionChart|null>(null);
 const [result,setResult]=useState<"valid"|"invalid"|null>(null);
 const [message,setMessage]=useState("");
 const [confirmation,setConfirmation]=useState<{originalBirthDate:string;isLeapMonth:boolean;solarDate:string}|null>(null);
 const [approvedSolarDate,setApprovedSolarDate]=useState<string|undefined>(initialSolarDate);
 const max=getGuestBirthDateMax();
 const requiresTime=getAnalysisEditionPolicy(productId)==="DAEUN";
 function patch(value:Partial<ConversionBirthDraft>){setChart(null);setConfirmation(null);setApprovedSolarDate(undefined);setResult(null);setMessage("");setDraft(old=>({...old,...value}));}
 function lunarPart(index:number,value:string){
   const next=lunarParts.map((v,i)=>i===index?value:v);setLunarParts(next);
   patch({birthDate:next.every(Boolean)?next[0]+"-"+pad(next[1])+"-"+pad(next[2]):""});
 }
 function changeClock(index:number,value:string){
   const next=clockParts.map((part,i)=>i===index?value.replace(/[^0-9]/g,"").slice(0,2):part);
   setClockParts(next);
   patch({range:"",rangeOnly:false,birthTime:next.every(Boolean)?next.map(pad).join(":"):""});
   // Move focus only after a valid two-digit hour; keep invalid hours editable.
   if(index===0&&next[0].length===2&&Number(next[0])<=23){minuteRef.current?.focus();minuteRef.current?.select();}
 }
 function clear(){setClockParts(["",""]);setChart(null);setConfirmation(null);setApprovedSolarDate(undefined);setDraft(emptyConversionBirthDraft());setLunarParts(["","",""]);setResult(null);setMessage("");}
 return <form id={formId} data-conversion-birth-draft="true" autoComplete="off" className="mt-4 space-y-4" onSubmit={event=>{
   event.preventDefault();
   const checked=validateConversionBirthDraft(draft,productId,new Date(),approvedSolarDate);
   setConfirmation(checked.valid?null:checked.solarConfirmation??null);
   const calculated=checked.valid?buildConversionChart(checked.value,productId):null;
   if(checked.valid&&calculated&&onPreview){onPreview({draft:{...draft},confirmedSolarDate:approvedSolarDate,birth:checked.value,chart:calculated});return;}
   setChart(calculated);
   setResult(calculated?"valid":"invalid");
   setMessage(checked.valid?(calculated?"사주를 확인했어요.":"사주를 볼 수 없어요. 생일과 시간을 다시 확인해 주세요."):checked.error);
 }}>
   <fieldset className="space-y-4 min-w-0">
   <div className="space-y-2"><label htmlFor={prefix+"label"} className="text-sm font-bold">이름 또는 별명</label><input id={prefix+"label"} autoComplete="off" maxLength={maxLabelLength} value={draft.label} onChange={e=>patch({label:e.target.value})} className={field} placeholder="이름 또는 별명" required/></div>
   {!hideRelationship?<div className="space-y-2"><label htmlFor={prefix+"relation"} className="text-sm font-bold">누구의 사주인가요?</label><select id={prefix+"relation"} value={draft.relationshipType} className={field} onChange={e=>patch({relationshipType:e.target.value as ConversionBirthDraft["relationshipType"]})}>{relationships.filter(([v])=>!selfOnly||v==="self").map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></div>:null}
   <fieldset className="space-y-2"><legend className="text-sm font-bold">성별</legend><div className="grid grid-cols-2 gap-2">{(["남성","여성"] as const).map(g=><button key={g} type="button" aria-pressed={draft.gender===g} onClick={()=>patch({gender:g})} className={option(draft.gender===g)}>{g}</button>)}</div></fieldset>
   <fieldset className="space-y-2"><legend className="text-sm font-bold">양력 · 음력</legend><div className="grid grid-cols-2 gap-2">{(["양력","음력"] as const).map(v=><button key={v} type="button" aria-pressed={draft.calendarType===v} onClick={()=>{if(v!==draft.calendarType){setLunarParts(["","",""]);patch({calendarType:v,isLeapMonth:false,birthDate:""});}}} className={option(draft.calendarType===v)}>{v}</button>)}</div></fieldset>
   <div className="space-y-1">
   {/* Compact controls share a row; keep the date popup anchored to its full width. */}
   <div data-conversion-birth-row="true" className={"relative flex flex-wrap items-start gap-2 "+(draft.calendarType==="양력"?"max-w-[19rem]":"max-w-[28rem]")}>
   {draft.calendarType==="양력"?<div data-conversion-birth-date="true" className="min-w-0 max-w-[11.5rem] flex-[1_1_10rem] space-y-2"><label htmlFor={prefix+"date"} className="block text-sm font-bold">생년월일</label><GuestBirthDatePicker id={prefix+"date"} value={draft.birthDate} min={GUEST_BIRTH_DATE_MIN} max={max} compact inlineRow onChange={birthDate=>patch({birthDate})}/></div>:<fieldset className="min-w-0 w-full max-w-[20rem] space-y-2"><legend className="text-sm font-bold">음력 생년월일</legend><div className="grid grid-cols-3 gap-2">{[Array.from({length:Number(max.slice(0,4))-1899},(_,i)=>String(Number(max.slice(0,4))-i)),Array.from({length:12},(_,i)=>String(i+1)),Array.from({length:30},(_,i)=>String(i+1))].map((options,i)=><select key={i} aria-label={["음력 연도","음력 월","음력 일"][i]} value={lunarParts[i]} onChange={e=>lunarPart(i,e.target.value)} className={field}><option value="">{["연도","월","일"][i]}</option>{options.map(v=><option key={v} value={v}>{v}{["년","월","일"][i]}</option>)}</select>)}</div><label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={draft.isLeapMonth} onChange={e=>patch({isLeapMonth:e.target.checked})}/>윤달</label><p className="text-xs leading-5 text-[#645677]">음력 생일과 윤달이 맞는지 확인할게요. 윤달은 음력에서 같은 달이 한 번 더 있는 달이에요.</p></fieldset>}
   <fieldset className="w-[6.75rem] min-w-0 shrink-0 space-y-2"><legend className="text-sm font-bold">태어난 시각</legend>
   <div data-conversion-birth-clock="true" role="group" aria-label="시 · 분 직접 입력 (24시간제)" className={"flex h-11 w-full min-w-0 items-center justify-center gap-1 rounded-xl border border-[#dccdea] bg-white px-2 focus-within:border-[#8452d2] focus-within:ring-1 focus-within:ring-[#8452d2]"+(!draft.birthTimeKnown?" opacity-60":"")}>
     <input id={prefix+"hour"} aria-label="태어난 시" aria-invalid={invalidHour} aria-describedby={invalidHour?prefix+"clock-error":undefined} type="text" inputMode="numeric" autoComplete="off" maxLength={2} value={clockParts[0]} disabled={!draft.birthTimeKnown} onChange={e=>changeClock(0,e.target.value)} className="h-full w-8 min-w-0 rounded-md border-0 bg-transparent px-1 text-center text-base tabular-nums text-[#382052] placeholder:text-[#9c90ae] focus:outline-none focus-visible:bg-[#f5effd] aria-invalid:text-red-700 disabled:cursor-not-allowed" placeholder="__"/>
     <span aria-hidden="true" className="select-none text-base font-semibold text-[#685a7b]">:</span>
     <input ref={minuteRef} id={prefix+"minute"} aria-label="태어난 분" aria-invalid={invalidMinute} aria-describedby={invalidMinute?prefix+"clock-error":undefined} type="text" inputMode="numeric" autoComplete="off" maxLength={2} value={clockParts[1]} disabled={!draft.birthTimeKnown} onChange={e=>changeClock(1,e.target.value)} className="h-full w-8 min-w-0 rounded-md border-0 bg-transparent px-1 text-center text-base tabular-nums text-[#382052] placeholder:text-[#9c90ae] focus:outline-none focus-visible:bg-[#f5effd] aria-invalid:text-red-700 disabled:cursor-not-allowed" placeholder="__"/>
   </div>
   </fieldset>
   </div>
   {invalidHour||invalidMinute?<p id={prefix+"clock-error"} aria-live="polite" className="text-xs leading-5 text-red-700">{invalidHour?"시는 00~23 사이로 입력해 주세요.":"분은 00~59 사이로 입력해 주세요."}</p>:null}
   <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" disabled={requiresTime} checked={!draft.birthTimeKnown} onChange={e=>{setClockParts(["",""]);patch({birthTimeKnown:!e.target.checked,range:"",birthTime:"",rangeOnly:false});}}/>태어난 시간 모름</label>
   {requiresTime||!draft.birthTimeKnown?<p className="text-xs leading-5 text-[#645677]">{requiresTime?"이 상품은 정확히 몇 시에 태어났는지 알아야 볼 수 있어요.":"태어난 시간을 모르면 시간에 해당하는 사주 글자는 보여주지 않아요."}</p>:null}</div>
   {confirmation?<section aria-label="양력 변환 확인" className="space-y-3 rounded-xl border border-[#dac4f2] bg-[#faf3ff] p-4 text-sm leading-6">
     <p className="font-bold">음력과 양력 날짜 확인</p>
     <p>입력한 음력: {confirmation.originalBirthDate} {confirmation.isLeapMonth?"(윤달)":"(평달)"}</p>
     <p>같은 날의 양력: {confirmation.solarDate}</p>
     <p>같은 날의 양력 생일로 저장할 준비를 해요. 이미 저장한 생일은 바뀌지 않아요.</p>
     <label className="flex min-h-11 items-start gap-2"><input type="checkbox" className="mt-1" checked={approvedSolarDate===confirmation.solarDate} onChange={e=>{setChart(null);setApprovedSolarDate(e.target.checked?confirmation.solarDate:undefined);setResult(null);setMessage("");}}/>위 양력 생일로 준비해 주세요.</label>
   </section>:null}
   {!externalActions?<div className="flex gap-2"><button type="button" onClick={clear} className="min-h-11 rounded-xl border border-[#dccdea] px-4 text-sm font-bold">다시 입력</button><button type="submit" className="min-h-11 flex-1 rounded-xl bg-[#704ad0] px-3 py-2 font-bold text-white">사주 미리 보기</button></div>:null}
   <p role="status" aria-live="polite" className={"text-sm leading-6 "+(result==="invalid"?"text-red-700":"text-[#645677]")}>{message}</p>
   {onPreview?null:<ConversionChartPreview chart={chart}/>}
   </fieldset>

 </form>;
}
