"use client";
import React,{useId,useState} from "react";
import type {GuestSaveAction} from "../../lib/purchaseConversion/guestPilotContract";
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
export function ConversionBirthInput({productId,saveForLogin}:{productId:string;saveForLogin?:GuestSaveAction}){
 const prefix=useId();
 const [draft,setDraft]=useState(emptyConversionBirthDraft);
 const [consent,setConsent]=useState(false);
 const [saving,setSaving]=useState(false);
 const [saveError,setSaveError]=useState("");
 const [lunarParts,setLunarParts]=useState(["","",""]);
 const [chart,setChart]=useState<ConversionChart|null>(null);
 const [result,setResult]=useState<"valid"|"invalid"|null>(null);
 const [message,setMessage]=useState("");
 const [confirmation,setConfirmation]=useState<{originalBirthDate:string;isLeapMonth:boolean;solarDate:string}|null>(null);
 const [approvedSolarDate,setApprovedSolarDate]=useState<string|undefined>();
 const max=getGuestBirthDateMax();
 const requiresTime=getAnalysisEditionPolicy(productId)==="DAEUN";
 function patch(value:Partial<ConversionBirthDraft>){setConsent(false);setSaveError("");setChart(null);setConfirmation(null);setApprovedSolarDate(undefined);setResult(null);setMessage("");setDraft(old=>({...old,...value}));}
 function lunarPart(index:number,value:string){
   const next=lunarParts.map((v,i)=>i===index?value:v);setLunarParts(next);
   patch({birthDate:next.every(Boolean)?next[0]+"-"+pad(next[1])+"-"+pad(next[2]):""});
 }
 function clear(){setConsent(false);setSaveError("");setChart(null);setConfirmation(null);setApprovedSolarDate(undefined);setDraft(emptyConversionBirthDraft());setLunarParts(["","",""]);setResult(null);setMessage("");}
 return <form data-conversion-birth-draft="true" autoComplete="off" className="mt-4 space-y-4" onSubmit={event=>{
   event.preventDefault();if(saving)return;setConsent(false);setSaveError("");
   const checked=validateConversionBirthDraft(draft,productId,new Date(),approvedSolarDate);
   setConfirmation(checked.valid?null:checked.solarConfirmation??null);
   const calculated=checked.valid?buildConversionChart(checked.value,productId):null;
   setChart(calculated);
   setResult(calculated?"valid":"invalid");
   setMessage(checked.valid?(calculated?"사주를 확인했어요. 입력한 정보는 아직 저장하지 않았어요.":"사주를 볼 수 없어요. 생일과 시간을 다시 확인해 주세요."):checked.error);
 }}>
   <fieldset disabled={saving} className="space-y-4 min-w-0">
   <p className="text-xs leading-5 text-[#645677]">{saveForLogin?"테스트 화면입니다. 연습용 정보만 적어 주세요. 로그인하고 이어서 보기 전에는 저장하지 않아요.":"테스트 화면입니다. 연습용 정보만 적어 주세요. 적은 정보는 보내거나 저장하지 않아요."}</p>
   <div className="space-y-2"><label htmlFor={prefix+"label"} className="text-sm font-bold">이름 또는 별명</label><input id={prefix+"label"} autoComplete="off" maxLength={100} value={draft.label} onChange={e=>patch({label:e.target.value})} className={field} placeholder="이름 또는 별명" required/></div>
   <div className="space-y-2"><label htmlFor={prefix+"relation"} className="text-sm font-bold">누구의 사주인가요?</label><select id={prefix+"relation"} value={draft.relationshipType} className={field} onChange={e=>patch({relationshipType:e.target.value as ConversionBirthDraft["relationshipType"]})}>{relationships.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></div>
   <fieldset className="space-y-2"><legend className="text-sm font-bold">성별</legend><div className="grid grid-cols-2 gap-2">{(["남성","여성"] as const).map(g=><button key={g} type="button" aria-pressed={draft.gender===g} onClick={()=>patch({gender:g})} className={option(draft.gender===g)}>{g}</button>)}</div></fieldset>
   <fieldset className="space-y-2"><legend className="text-sm font-bold">양력 · 음력</legend><div className="grid grid-cols-2 gap-2">{(["양력","음력"] as const).map(v=><button key={v} type="button" aria-pressed={draft.calendarType===v} onClick={()=>{if(v!==draft.calendarType){setLunarParts(["","",""]);patch({calendarType:v,isLeapMonth:false,birthDate:""});}}} className={option(draft.calendarType===v)}>{v}</button>)}</div></fieldset>
   {draft.calendarType==="양력"?<div className="space-y-2"><label htmlFor={prefix+"date"} className="text-sm font-bold">생년월일</label><GuestBirthDatePicker id={prefix+"date"} value={draft.birthDate} min={GUEST_BIRTH_DATE_MIN} max={max} onChange={birthDate=>patch({birthDate})}/></div>:<fieldset className="space-y-2"><legend className="text-sm font-bold">음력 생년월일</legend><div className="grid grid-cols-3 gap-2">{[Array.from({length:Number(max.slice(0,4))-1899},(_,i)=>String(Number(max.slice(0,4))-i)),Array.from({length:12},(_,i)=>String(i+1)),Array.from({length:30},(_,i)=>String(i+1))].map((options,i)=><select key={i} aria-label={["음력 연도","음력 월","음력 일"][i]} value={lunarParts[i]} onChange={e=>lunarPart(i,e.target.value)} className={field}><option value="">{["연도","월","일"][i]}</option>{options.map(v=><option key={v} value={v}>{v}{["년","월","일"][i]}</option>)}</select>)}</div><label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={draft.isLeapMonth} onChange={e=>patch({isLeapMonth:e.target.checked})}/>윤달</label><p className="text-xs leading-5 text-[#645677]">음력 생일과 윤달이 맞는지 확인할게요. 윤달은 음력에서 같은 달이 한 번 더 있는 달이에요.</p></fieldset>}
   <div className="space-y-2"><label htmlFor={prefix+"range"} className="text-sm font-bold">시간대</label><select id={prefix+"range"} className={field} value={draft.range} disabled={!draft.birthTimeKnown} onChange={e=>patch({range:e.target.value,birthTime:""})}><option value="">시간대 선택</option>{BIRTH_TIME_RANGES.map(v=><option key={v.id} value={v.id}>{v.label}</option>)}</select>
   {draft.birthTimeKnown&&draft.range?<><label htmlFor={prefix+"time"} className="text-sm font-bold">태어난 시각</label><select id={prefix+"time"} value={draft.birthTime} className={field} onChange={e=>patch({birthTime:e.target.value})}><option value="">시 · 분 선택</option>{getBirthTimeOptions(draft.range).map(v=><option key={v}>{v}</option>)}</select></>:null}
   <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" disabled={requiresTime} checked={!draft.birthTimeKnown} onChange={e=>patch({birthTimeKnown:!e.target.checked,range:"",birthTime:""})}/>태어난 시간 모름</label>
   <p className="text-xs leading-5 text-[#645677]">{requiresTime?"이 상품은 정확히 몇 시에 태어났는지 알아야 볼 수 있어요.":draft.birthTimeKnown?"태어난 시간을 모르면 아래의 ‘태어난 시간 모름’을 골라 주세요.":"태어난 시간을 모르면 시간에 해당하는 사주 글자는 보여주지 않아요."}</p></div>
   {confirmation?<section aria-label="양력 변환 확인" className="space-y-3 rounded-xl border border-[#dac4f2] bg-[#faf3ff] p-4 text-sm leading-6">
     <p className="font-bold">음력과 양력 날짜 확인</p>
     <p>입력한 음력: {confirmation.originalBirthDate} {confirmation.isLeapMonth?"(윤달)":"(평달)"}</p>
     <p>같은 날의 양력: {confirmation.solarDate}</p>
     <p>같은 날의 양력 생일로 저장할 준비를 해요. 이미 저장한 생일은 바뀌지 않아요.</p>
     <label className="flex min-h-11 items-start gap-2"><input type="checkbox" className="mt-1" checked={approvedSolarDate===confirmation.solarDate} onChange={e=>{setChart(null);setApprovedSolarDate(e.target.checked?confirmation.solarDate:undefined);setResult(null);setMessage("");}}/>위 양력 생일로 준비해 주세요.</label>
   </section>:null}
   <div className="flex gap-2"><button type="button" onClick={clear} className="min-h-11 rounded-xl border border-[#dccdea] px-4 text-sm font-bold">다시 입력</button><button type="submit" className="min-h-11 flex-1 rounded-xl bg-[#704ad0] px-3 py-2 font-bold text-white">사주 미리 보기</button></div>
   <p role="status" aria-live="polite" className={"text-sm leading-6 "+(result==="invalid"?"text-red-700":"text-[#645677]")}>{message}</p>
   <ConversionChartPreview chart={chart}/>
   </fieldset>
   {saveForLogin&&chart&&result==="valid"?<section className="space-y-3 rounded-xl border border-[#dccdea] bg-[#f8f1ff] p-3"><h3 className="font-bold">로그인하고 이어서 보기</h3><p className="text-sm leading-6">고른 상품과 입력한 사주 정보를 30분 동안 보관해요. 로그인한 뒤 다시 확인할 수 있어요. 아직 내 계정에 사주를 저장하거나 결제하지 않아요.</p><label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={consent} disabled={saving} onChange={e=>setConsent(e.target.checked)}/>로그인 후 이어서 볼 수 있도록 임시 보관하는 데 동의해요.</label><button type="button" disabled={!consent||saving} className="min-h-11 w-full rounded-xl bg-[#704ad0] px-3 py-2 font-bold text-white disabled:opacity-50" onClick={async()=>{if(!consent||saving)return;setSaving(true);setSaveError("");try{const r=await saveForLogin({productId,draft,confirmedSolarDate:approvedSolarDate,consent:true});if(r.ok){window.location.assign(r.loginHref);return;}setSaveError("정보를 보관할 수 없어요. 다시 시도해 주세요.");}catch{setSaveError("정보를 보관할 수 없어요. 다시 시도해 주세요.");}finally{setSaving(false);}}}>{saving?"준비 중...":"로그인하고 이어서 보기"}</button>{saveError?<p role="alert" className="text-sm text-red-700">{saveError}</p>:null}</section>:null}
 </form>;
}
