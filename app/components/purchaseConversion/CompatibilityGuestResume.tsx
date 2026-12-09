"use client";
import React,{useRef,useState} from "react";
import type {ProfileInput} from "../../lib/profiles/types";
import type {CompatibilityPartnerInput} from "../../lib/compatibilityCustomerInput";
import type {CompatibilityGuestContext} from "../../lib/purchaseConversion/compatibilityGuestContract";
import {WORKPLACE_RELATIONS} from "../../lib/workplaceCompatibilityRelation";
import {getFamilyOtherRelationshipLabel,getFamilyOtherRoleLabel,type FamilyOtherRelationshipKind,type FamilyOtherRole} from "../../lib/familyCompatibilityExtended";

type ContinueResult={ok:true;href:string;sessionKey:string;payload:object}|{ok:false};
export function CompatibilityGuestResume({slug,revision,mine,partner,context,matches,activeProfileId,firstProfile,continuePurchase,clearCompleted}:{slug:string;revision:string;mine:ProfileInput;partner:CompatibilityPartnerInput;context:CompatibilityGuestContext;matches:{id:string;label:string}[];activeProfileId?:string;firstProfile:boolean;continuePurchase:(input:{slug:string;revision:string;consent:boolean;profileId?:string})=>Promise<ContinueResult>;clearCompleted:(slug:string,revision:string)=>Promise<void>}){
 const [selected,setSelected]=useState(matches.some(p=>p.id===activeProfileId)?activeProfileId:matches.length===1?matches[0].id:undefined);
 const [consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const running=useRef(false);
 const valid=firstProfile||matches.some(p=>p.id===selected);
 const relation=context.workplaceRelation?WORKPLACE_RELATIONS.find(r=>r.id===context.workplaceRelation)?.label:context.relationshipKind?getFamilyOtherRelationshipLabel(context.relationshipKind as FamilyOtherRelationshipKind)+" · "+getFamilyOtherRoleLabel(context.userRole as FamilyOtherRole):context.userRole==="parent"?"내 역할: 부모":context.userRole==="child"?"내 역할: 자녀":null;
 async function next(){
  if(!valid||!consent||running.current)return;
  running.current=true;setBusy(true);setError("");
  try{
   const result=await continuePurchase({slug,revision,consent:true,...(firstProfile?{}:{profileId:selected})});
   if(!result.ok){setError("구매를 계속하지 못했어요. 사주와 계정 상태를 확인해 주세요.");return;}
   // Same checkout transport used by the existing member compatibility forms.
   window.sessionStorage.setItem(result.sessionKey,JSON.stringify(result.payload));
   try{await clearCompleted(slug,revision);}catch{/* encrypted temporary copy expires automatically */}
   window.location.assign(result.href);
  }catch{setError("구매를 계속하지 못했어요. 같은 브라우저에서 다시 시도해 주세요.");}
  finally{running.current=false;setBusy(false);}
 }
 return <section data-compatibility-guest-resume="true" className="space-y-4 rounded-2xl border border-[#e5dcef] bg-white p-5">
  <h2 className="text-lg font-black">방금 확인한 두 사람의 사주</h2>
  {([{...mine,subject:"내 사주"},{...partner,subject:"상대방 사주"}]).map(p=><div key={p.subject} className="rounded-xl bg-[#f2e9fc] p-3 text-sm leading-6"><p className="break-all font-bold">{p.subject} · {p.label}</p><p>{p.calendarType} {p.birthDate}{p.isLeapMonth?" (윤달)":""} · {p.gender}</p><p>{p.birthTimeKnown?p.birthTime:"태어난 시간 모름"}</p></div>)}
  {relation?<p className="rounded-xl border p-3 text-sm font-bold">{relation}</p>:null}
  {firstProfile?<p className="text-sm leading-6">내 사주를 최초 프로필로 등록해요. 상대방 사주는 별도 프로필로 저장하지 않아요.</p>:<fieldset className="space-y-2"><legend className="text-sm font-bold">일치하는 저장 사주를 확인해 주세요.</legend>{matches.map(p=><label key={p.id} className="flex items-center gap-2 rounded-xl border p-3 text-sm"><input type="radio" name="compatibility-matching-profile" value={p.id} checked={selected===p.id} onChange={()=>setSelected(p.id)} disabled={busy}/>{p.label}{p.id===activeProfileId?" · 현재 선택":""}</label>)}</fieldset>}
  <label className="flex items-start gap-2 text-sm leading-6"><input className="mt-1" type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/>{firstProfile?"입력한 내 사주를 이 계정에 최초 프로필로 등록하고 구매를 계속하는 데 동의합니다.":"선택한 저장 사주와 상대방 정보로 구매를 계속하는 데 동의합니다."}</label>
  <button type="button" disabled={!valid||!consent||busy} onClick={()=>void next()} className="min-h-12 w-full rounded-xl bg-[#704ad0] p-3 font-bold text-white disabled:opacity-50">{busy?"준비 중...":firstProfile?"내 사주 등록하고 결제 계속하기":"결제 계속하기"}</button>
  {error?<p role="alert" className="text-sm text-red-700">{error}</p>:null}
 </section>;
}
