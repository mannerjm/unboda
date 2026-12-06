"use client";
import React,{useEffect,useState} from "react";
import { buildConversionChart } from "../../lib/purchaseConversion/chartPreview";
import { ConversionChartPreview } from "./ConversionChartPreview";
import type { ProfileDto } from "../../lib/profiles/types";
import { planMemberProfileSelection } from "../../lib/purchaseConversion/accountContinuity";

const relationships:Record<ProfileDto["relationshipType"],string>={self:"본인",spouse:"배우자",child:"자녀",parent:"부모",sibling:"형제·자매",other:"기타"};
const messages={PROFILE_REQUIRED:"등록된 분석 대상을 다시 선택해 주세요.",PROFILE_INPUT_INVALID:"등록된 사주 정보를 마이페이지에서 확인해 주세요.",BIRTH_TIME_CONFIRMATION_REQUIRED:"출생 시간을 알고 있는지 먼저 확인해 주세요.",DAEUN_TIME_REQUIRED:"대운 분석은 정확한 출생 시간이 필요합니다.",SELF_PROFILE_CONFLICT:"기존 본인 정보를 확인해 주세요.",PROFILE_LIMIT_REACHED:"등록 가능한 인원 수를 확인해 주세요.",LUNAR_PROVENANCE_UNRESOLVED:"음력 원본 정보 확인이 필요합니다.",PRODUCT_UNSUPPORTED:"지원하지 않는 분석 상품입니다."};
function revision(p:ProfileDto,productId:string){return JSON.stringify([productId,p.id,p.updatedAt,p.label,p.relationshipType,p.birthDate,p.birthTime,p.birthTimeKnown,p.gender,p.calendarType,p.isLeapMonth]);}
/** Unmounted offline prototype. Props are synthetic only until server ownership
 * and isolated runtime gates are verified. No fetch, storage, navigation or writes. */
export function ConversionMemberProfileInput({productId,profiles}:{productId:string;profiles:readonly ProfileDto[]}){
 const [choice,setChoice]=useState<{id:string;revision:string}|null>(null);
 const [confirmed,setConfirmed]=useState<string|null>(null);
 const candidate=profiles.find(p=>p.id===choice?.id);
 const chosen=candidate&&choice?.revision===revision(candidate,productId)?candidate:undefined;
 const decision=chosen?planMemberProfileSelection(profiles,chosen.id,productId):null;
 const ready=decision?.kind==="selected";
 const isConfirmed=Boolean(ready&&chosen&&confirmed===revision(chosen,productId));
 const chart=isConfirmed&&chosen?buildConversionChart(chosen,productId):null;
 // Once a selected profile changes or disappears, do not revive an old confirmation.
 useEffect(()=>{if(choice&&!chosen){setChoice(null);setConfirmed(null);}},[choice,chosen]);
 const compact=Boolean(chart&&chosen);
 return <section data-conversion-member-profile="true" className="mt-4 space-y-4">
   {!compact?<>
   <p className="text-sm leading-6 text-[#645677]">등록된 분석 대상을 선택하면 사주 정보를 다시 입력할 필요가 없습니다.</p>
   <p className="text-xs text-[#645677]">개발용 화면 · 테스트 프로필만 사용합니다.</p>
   <div role="group" aria-label="등록된 분석 대상" className="grid max-h-80 gap-2 overflow-y-auto">
     {profiles.map((p,i)=><button type="button" key={p.id+":"+i} aria-pressed={chosen?.id===p.id} className={"min-h-12 rounded-xl border px-4 py-3 text-left "+(chosen?.id===p.id?"border-[#8452d2] bg-[#f1e7ff]":"border-[#dccdea] bg-white")} onClick={()=>{setChoice({id:p.id,revision:revision(p,productId)});setConfirmed(null);}}>
       <span className="block break-all font-bold">{p.label}</span><span className="block text-xs text-[#645677]">{relationships[p.relationshipType]}</span>
     </button>)}
   </div>
   {profiles.length===0?<p className="text-sm">아직 등록된 분석 대상이 없습니다. 마이페이지에서 분석 대상을 등록해 주세요.</p>:null}
   {chosen?<div className="rounded-xl border border-[#e5dcef] bg-[#fcf9ff] p-4 text-sm leading-7">
     <p className="font-bold">선택한 분석 대상: {chosen.label}</p>
     <p>{chosen.calendarType} {chosen.birthDate}{chosen.calendarType==="음력"?(chosen.isLeapMonth?" (윤달)":" (평달)"):""}</p>
     <p>출생 시간: {chosen.birthTimeKnown===true?chosen.birthTime:chosen.birthTimeKnown===false?"모름":"확인 필요"} · {chosen.gender}</p>
   </div>:null}
   <button type="button" disabled={!ready||isConfirmed} className="min-h-12 w-full rounded-xl bg-[#704ad0] px-4 font-bold text-white disabled:opacity-50" onClick={()=>{if(ready&&chosen)setConfirmed(revision(chosen,productId));}}>선택한 분석 대상 확인</button>
   </>:chosen?<div data-conversion-confirmed-profile="true" className="flex flex-wrap items-center gap-3 rounded-xl border border-[#e8dcf5] bg-[#f2e9fc] p-3"><div aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e8d7fa] text-[#7951ab]"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-5 w-5"><circle cx="12" cy="8" r="3"/><path d="M5 20v-2a7 7 0 0 1 14 0v2"/></svg></div><div className="min-w-0 flex-1 text-sm"><p className="text-xs text-[#645677]">분석 대상</p><p className="break-all font-black">{chosen.label} ({relationships[chosen.relationshipType]})</p><p className="text-xs leading-5">{chosen.calendarType} {chosen.birthDate}{chosen.calendarType==="음력"?(chosen.isLeapMonth?" (윤달)":" (평달)"):""} · {chosen.birthTimeKnown?chosen.birthTime:"시간 미상"}</p></div><button type="button" className="min-h-11 shrink-0 rounded-full border border-[#d9c5f2] bg-white px-3 text-xs font-bold text-[#7040ac]" onClick={()=>{setChoice(null);setConfirmed(null);}}>대상 변경 ›</button></div>:null}
   <p role="status" aria-live="polite" className={compact?"sr-only":"text-sm text-[#645677]"}>{decision?.kind==="blocked"?messages[decision.reason]:isConfirmed?(chart?"분석 대상 및 명식 계산 확인 완료 · 계정 연결은 아직 진행하지 않습니다.":"명식 계산에 실패했습니다. 분석 정보를 확인해 주세요."):choice&&!chosen?"분석 정보가 변경되었습니다. 다시 선택해 주세요.":"분석 대상을 직접 선택해 주세요."}</p>
   <ConversionChartPreview chart={chart}/>
 </section>;
}
