"use client";
import React,{useEffect,useRef,useState} from "react";
import type {MemberPreviewRequest,MemberPreviewAction} from "../../lib/purchaseConversion/memberPreviewContract";
import type {ConversionChart} from "../../lib/purchaseConversion/chartPreview";
import { buildConversionChart } from "../../lib/purchaseConversion/chartPreview";
import { ConversionPersonalPreview } from "./ConversionPersonalPreview";
import { ConversionChartPreview } from "./ConversionChartPreview";
import type { ProfileDto } from "../../lib/profiles/types";
import { planMemberProfileSelection } from "../../lib/purchaseConversion/accountContinuity";

const relationships:Record<ProfileDto["relationshipType"],string>={self:"본인",spouse:"배우자",child:"자녀",parent:"부모",sibling:"형제·자매",other:"기타"};
const messages={PROFILE_REQUIRED:"사주를 볼 사람을 다시 골라 주세요.",PROFILE_INPUT_INVALID:"마이페이지에서 생일과 태어난 시간을 확인해 주세요.",BIRTH_TIME_CONFIRMATION_REQUIRED:"태어난 시간을 아는지 먼저 확인해 주세요.",DAEUN_TIME_REQUIRED:"이 상품은 정확히 몇 시에 태어났는지 알아야 볼 수 있어요.",SELF_PROFILE_CONFLICT:"기존 본인 정보를 확인해 주세요.",PROFILE_LIMIT_REACHED:"저장할 수 있는 사람 수를 확인해 주세요.",LUNAR_PROVENANCE_UNRESOLVED:"처음 입력한 음력 생일을 확인해 주세요.",PRODUCT_UNSUPPORTED:"지금은 이 상품을 볼 수 없어요."};
function revision(p:ProfileDto,productId:string){return JSON.stringify([productId,p.id,p.updatedAt,p.label,p.relationshipType,p.birthDate,p.birthTime,p.birthTimeKnown,p.gender,p.calendarType,p.isLeapMonth]);}
/** Unmounted offline prototype. Props are synthetic only until server ownership
 * and isolated runtime gates are verified. No fetch, storage, navigation or writes. */
export function ConversionMemberProfileInput({productId,profiles,confirmOnServer,onConfirmed,locked}:{productId:string;profiles:readonly ProfileDto[];confirmOnServer?:MemberPreviewAction;onConfirmed?:(input:MemberPreviewRequest|null)=>void;locked?:boolean}){
 const [choice,setChoice]=useState<{id:string;revision:string}|null>(null);
 const [confirmed,setConfirmed]=useState<string|null>(null);
 const [serverChart,setServerChart]=useState<ConversionChart|null>(null);
 const [pending,setPending]=useState(false);
 const [serverError,setServerError]=useState("");
 const sequence=useRef(0);
 function resetConfirmation(){onConfirmed?.(null);sequence.current++;setConfirmed(null);setServerChart(null);setPending(false);setServerError("");}
 const candidate=profiles.find(p=>p.id===choice?.id);
 const chosen=candidate&&choice?.revision===revision(candidate,productId)?candidate:undefined;
 const decision=chosen?planMemberProfileSelection(profiles,chosen.id,productId):null;
 const ready=decision?.kind==="selected";
 const isConfirmed=Boolean(ready&&chosen&&confirmed===revision(chosen,productId));
 const chart=isConfirmed&&chosen?(confirmOnServer?serverChart:buildConversionChart(chosen,productId)):null;
 async function confirm(){
   if(!ready||!chosen||pending)return;
   const selectedRevision=revision(chosen,productId);
   if(!confirmOnServer){setConfirmed(selectedRevision);return;}
   const request=++sequence.current;setPending(true);setServerError("");setServerChart(null);setConfirmed(null);
   try{const result=await confirmOnServer({productId,profileId:chosen.id,updatedAt:chosen.updatedAt});
     if(request!==sequence.current)return;
     if(result.ok){setServerChart(result.chart);setConfirmed(selectedRevision);}
     else setServerError(result.reason==="PROFILE_CHANGED"?"저장한 정보가 바뀌었어요. 화면을 새로 열고 다시 골라 주세요.":"사주를 확인할 수 없어요. 다시 시도해 주세요.");
   }catch{if(request===sequence.current)setServerError("사주를 확인할 수 없어요. 다시 시도해 주세요.");}
   finally{if(request===sequence.current)setPending(false);}
 }
 // Once a selected profile changes or disappears, do not revive an old confirmation.
 useEffect(()=>{if(choice&&!chosen){setChoice(null);resetConfirmation();}},[choice,chosen]);
 const compact=Boolean(chart&&chosen);
 const confirmedId=chart&&chosen?chosen.id:null,confirmedUpdatedAt=chart&&chosen?chosen.updatedAt:null;
 useEffect(()=>{onConfirmed?.(confirmedId&&confirmedUpdatedAt?{productId,profileId:confirmedId,updatedAt:confirmedUpdatedAt}:null);},[confirmedId,confirmedUpdatedAt,productId,onConfirmed]);
 return <section data-conversion-member-profile="true" className="mt-4 space-y-4">
   {!compact?<>
   <p className="text-sm leading-6 text-[#645677]">사주를 볼 사람을 골라 주세요. 저장한 생일과 시간은 다시 적지 않아도 돼요.</p>
   <div role="group" aria-label="사주를 볼 사람" className="grid max-h-80 gap-2 overflow-y-auto">
     {profiles.map((p,i)=><button type="button" key={p.id+":"+i} disabled={locked} aria-pressed={chosen?.id===p.id} className={"min-h-12 rounded-xl border px-4 py-3 text-left "+(chosen?.id===p.id?"border-[#8452d2] bg-[#f1e7ff]":"border-[#dccdea] bg-white")} onClick={()=>{resetConfirmation();setChoice({id:p.id,revision:revision(p,productId)});}}>
       <span className="block break-all font-bold">{p.label}</span><span className="block text-xs text-[#645677]">{relationships[p.relationshipType]}</span>
     </button>)}
   </div>
   {profiles.length===0?<p className="text-sm">아직 저장한 사람이 없어요. 마이페이지에서 생일과 시간을 등록해 주세요.</p>:null}
   {chosen?<div className="rounded-xl border border-[#e5dcef] bg-[#fcf9ff] p-4 text-sm leading-7">
     <p className="font-bold">고른 사람: {chosen.label}</p>
     <p>{chosen.calendarType} {chosen.birthDate}{chosen.calendarType==="음력"?(chosen.isLeapMonth?" (윤달)":" (평달)"):""}</p>
     <p>출생 시간: {chosen.birthTimeKnown===true?chosen.birthTime:chosen.birthTimeKnown===false?"모름":"확인 필요"} · {chosen.gender}</p>
   </div>:null}
   <button type="button" disabled={!ready||isConfirmed||pending||locked} className="min-h-12 w-full rounded-xl bg-[#704ad0] px-4 font-bold text-white disabled:opacity-50" onClick={()=>void confirm()}>{pending?"사주 확인 중...":"이 사람 사주 보기"}</button>
   </>:chosen?<div data-conversion-confirmed-profile="true" className="flex flex-wrap items-center gap-3 rounded-xl border border-[#e8dcf5] bg-[#f2e9fc] p-3"><div aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e8d7fa] text-[#7951ab]"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-5 w-5"><circle cx="12" cy="8" r="3"/><path d="M5 20v-2a7 7 0 0 1 14 0v2"/></svg></div><div className="min-w-0 flex-1 text-sm"><p className="text-xs text-[#645677]">사주를 볼 사람</p><p className="break-all font-black">{chosen.label} ({relationships[chosen.relationshipType]})</p><p className="text-xs leading-5">{chosen.calendarType} {chosen.birthDate}{chosen.calendarType==="음력"?(chosen.isLeapMonth?" (윤달)":" (평달)"):""} · {chosen.birthTimeKnown?chosen.birthTime:"시간 모름"}</p></div><button type="button" className="min-h-11 shrink-0 rounded-full border border-[#d9c5f2] bg-white px-3 text-xs font-bold text-[#7040ac]" disabled={locked} onClick={()=>{setChoice(null);resetConfirmation();}}>다른 사람 보기 ›</button></div>:null}
   <p role="status" aria-live="polite" className={compact?"sr-only":"text-sm text-[#645677]"}>{serverError|| (decision?.kind==="blocked"?messages[decision.reason]:isConfirmed?(chart?"고른 사람의 사주를 확인했어요.":"사주를 볼 수 없어요. 생일과 시간을 다시 확인해 주세요."):choice&&!chosen?"저장한 정보가 바뀌었어요. 사람을 다시 골라 주세요.":"사주를 볼 사람을 골라 주세요.")}</p>
   <ConversionChartPreview chart={chart}/>
   {chart&&chosen?<ConversionPersonalPreview productId={productId} chart={chart} label={chosen.label}/>:null}
 </section>;
}
