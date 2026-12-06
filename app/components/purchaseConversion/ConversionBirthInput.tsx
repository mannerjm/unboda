"use client";
import React,{useId,useState} from "react";
import { buildConversionChart,type ConversionChart } from "../../lib/purchaseConversion/chartPreview";
import { ConversionChartPreview } from "./ConversionChartPreview";
import GuestBirthDatePicker from "../GuestBirthDatePicker";
import { GUEST_BIRTH_DATE_MIN,getGuestBirthDateMax } from "../../lib/guestFreeAnalyses/date";
import { BIRTH_TIME_RANGES,getBirthTimeOptions } from "../../lib/guestFreeAnalyses/birthTimeRanges";
import { getAnalysisEditionPolicy } from "../../lib/analysisEditionPolicy";
import { emptyConversionBirthDraft,validateConversionBirthDraft,type ConversionBirthDraft } from "../../lib/purchaseConversion/birthDraft";

const field="block h-11 w-full min-w-0 rounded-xl border border-[#dccdea] bg-white px-3 text-base text-[#382052] focus:outline-[#8452d2]";
const option=(selected:boolean)=>field+(selected?" !border-[#8452d2] !bg-[#f1e7ff] font-bold":"");
const relationships=[["self","본인"],["spouse","배우자"],["child","자녀"],["parent","부모"],["sibling","형제·자매"],["other","기타"]] as const;
const pad=(v:string)=>v.padStart(2,"0");
/** Unmounted, offline UI. No API calls, browser storage, analytics, or profile creation. */
export function ConversionBirthInput({productId}:{productId:string}){
 const prefix=useId();
 const [draft,setDraft]=useState(emptyConversionBirthDraft);
 const [lunarParts,setLunarParts]=useState(["","",""]);
 const [chart,setChart]=useState<ConversionChart|null>(null);
 const [result,setResult]=useState<"valid"|"invalid"|null>(null);
 const [message,setMessage]=useState("");
 const [confirmation,setConfirmation]=useState<{originalBirthDate:string;isLeapMonth:boolean;solarDate:string}|null>(null);
 const [approvedSolarDate,setApprovedSolarDate]=useState<string|undefined>();
 const max=getGuestBirthDateMax();
 const requiresTime=getAnalysisEditionPolicy(productId)==="DAEUN";
 function patch(value:Partial<ConversionBirthDraft>){setChart(null);setConfirmation(null);setApprovedSolarDate(undefined);setResult(null);setMessage("");setDraft(old=>({...old,...value}));}
 function lunarPart(index:number,value:string){
   const next=lunarParts.map((v,i)=>i===index?value:v);setLunarParts(next);
   patch({birthDate:next.every(Boolean)?next[0]+"-"+pad(next[1])+"-"+pad(next[2]):""});
 }
 function clear(){setChart(null);setConfirmation(null);setApprovedSolarDate(undefined);setDraft(emptyConversionBirthDraft());setLunarParts(["","",""]);setResult(null);setMessage("");}
 return <form data-conversion-birth-draft="true" autoComplete="off" className="mt-4 space-y-4" onSubmit={event=>{
   event.preventDefault();
   const checked=validateConversionBirthDraft(draft,productId,new Date(),approvedSolarDate);
   setConfirmation(checked.valid?null:checked.solarConfirmation??null);
   const calculated=checked.valid?buildConversionChart(checked.value,productId):null;
   setChart(calculated);
   setResult(calculated?"valid":"invalid");
   setMessage(checked.valid?(calculated?"입력 정보 및 명식 계산 확인 완료 · 아직 저장하지 않았습니다.":"명식 계산에 실패했습니다. 입력 정보를 다시 확인해 주세요."):checked.error);
 }}>
   <p className="text-xs leading-5 text-[#645677]">개발용 입력 화면 · 테스트 정보만 사용해 주세요. 입력값을 전송하거나 저장하지 않습니다.</p>
   <div className="space-y-2"><label htmlFor={prefix+"label"} className="text-sm font-bold">이름 또는 구분</label><input id={prefix+"label"} autoComplete="off" maxLength={100} value={draft.label} onChange={e=>patch({label:e.target.value})} className={field} placeholder="이름 또는 구분" required/></div>
   <div className="space-y-2"><label htmlFor={prefix+"relation"} className="text-sm font-bold">분석 대상</label><select id={prefix+"relation"} value={draft.relationshipType} className={field} onChange={e=>patch({relationshipType:e.target.value as ConversionBirthDraft["relationshipType"]})}>{relationships.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></div>
   <fieldset className="space-y-2"><legend className="text-sm font-bold">성별</legend><div className="grid grid-cols-2 gap-2">{(["남성","여성"] as const).map(g=><button key={g} type="button" aria-pressed={draft.gender===g} onClick={()=>patch({gender:g})} className={option(draft.gender===g)}>{g}</button>)}</div></fieldset>
   <fieldset className="space-y-2"><legend className="text-sm font-bold">양력 · 음력</legend><div className="grid grid-cols-2 gap-2">{(["양력","음력"] as const).map(v=><button key={v} type="button" aria-pressed={draft.calendarType===v} onClick={()=>{if(v!==draft.calendarType){setLunarParts(["","",""]);patch({calendarType:v,isLeapMonth:false,birthDate:""});}}} className={option(draft.calendarType===v)}>{v}</button>)}</div></fieldset>
   {draft.calendarType==="양력"?<div className="space-y-2"><label htmlFor={prefix+"date"} className="text-sm font-bold">생년월일</label><GuestBirthDatePicker id={prefix+"date"} value={draft.birthDate} min={GUEST_BIRTH_DATE_MIN} max={max} onChange={birthDate=>patch({birthDate})}/></div>:<fieldset className="space-y-2"><legend className="text-sm font-bold">음력 생년월일</legend><div className="grid grid-cols-3 gap-2">{[Array.from({length:Number(max.slice(0,4))-1899},(_,i)=>String(Number(max.slice(0,4))-i)),Array.from({length:12},(_,i)=>String(i+1)),Array.from({length:30},(_,i)=>String(i+1))].map((options,i)=><select key={i} aria-label={["음력 연도","음력 월","음력 일"][i]} value={lunarParts[i]} onChange={e=>lunarPart(i,e.target.value)} className={field}><option value="">{["연도","월","일"][i]}</option>{options.map(v=><option key={v} value={v}>{v}{["년","월","일"][i]}</option>)}</select>)}</div><label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={draft.isLeapMonth} onChange={e=>patch({isLeapMonth:e.target.checked})}/>윤달</label><p className="text-xs leading-5 text-[#645677]">선택한 음력 날짜와 윤달의 실제 존재 여부를 입력 확인 시 검사합니다.</p></fieldset>}
   <div className="space-y-2"><label htmlFor={prefix+"range"} className="text-sm font-bold">시간대</label><select id={prefix+"range"} className={field} value={draft.range} disabled={!draft.birthTimeKnown} onChange={e=>patch({range:e.target.value,birthTime:""})}><option value="">시간대 선택</option>{BIRTH_TIME_RANGES.map(v=><option key={v.id} value={v.id}>{v.label}</option>)}</select>
   {draft.birthTimeKnown&&draft.range?<><label htmlFor={prefix+"time"} className="text-sm font-bold">정확한 출생 시각</label><select id={prefix+"time"} value={draft.birthTime} className={field} onChange={e=>patch({birthTime:e.target.value})}><option value="">시 · 분 선택</option>{getBirthTimeOptions(draft.range).map(v=><option key={v}>{v}</option>)}</select></>:null}
   <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" disabled={requiresTime} checked={!draft.birthTimeKnown} onChange={e=>patch({birthTimeKnown:!e.target.checked,range:"",birthTime:""})}/>출생 시간 모름</label>
   <p className="text-xs leading-5 text-[#645677]">{requiresTime?"대운 분석은 정확한 출생 시간이 필요합니다.":draft.birthTimeKnown?"정확한 시간을 모르면 출생 시간 모름을 선택해 주세요.":"출생 시간 미상으로 처리하며 시주를 임의로 표시하지 않습니다."}</p></div>
   {confirmation?<section aria-label="양력 변환 확인" className="space-y-3 rounded-xl border border-[#dac4f2] bg-[#faf3ff] p-4 text-sm leading-6">
     <p className="font-bold">음력과 양력 날짜 확인</p>
     <p>입력한 음력: {confirmation.originalBirthDate} {confirmation.isLeapMonth?"(윤달)":"(평달)"}</p>
     <p>같은 날의 양력: {confirmation.solarDate}</p>
     <p>기존 프로필 저장 형식을 위해 양력으로 신규 입력값을 준비합니다. 기존 프로필은 변경되지 않습니다.</p>
     <label className="flex min-h-11 items-start gap-2"><input type="checkbox" className="mt-1" checked={approvedSolarDate===confirmation.solarDate} onChange={e=>{setChart(null);setApprovedSolarDate(e.target.checked?confirmation.solarDate:undefined);setResult(null);setMessage("");}}/>위 양력 날짜로 신규 프로필을 준비하는 데 동의합니다.</label>
   </section>:null}
   <div className="flex gap-2"><button type="button" onClick={clear} className="min-h-11 rounded-xl border border-[#dccdea] px-4 text-sm font-bold">초기화</button><button type="submit" className="min-h-11 flex-1 rounded-xl bg-[#704ad0] px-3 py-2 font-bold text-white">입력 확인</button></div>
   <p role="status" aria-live="polite" className={"text-sm leading-6 "+(result==="invalid"?"text-red-700":"text-[#645677]")}>{message}</p>
   <ConversionChartPreview chart={chart}/>
 </form>;
}
