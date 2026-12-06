"use client";
import React,{useEffect,useRef,useState} from "react";
import type {GuestResumeAction,GuestResumeResult,GuestLinkAction} from "../../lib/purchaseConversion/guestPilotContract";
export function ConversionGuestResume({productId,title,previewHref,resume,linkCheckout}:{productId:string;title:string;previewHref:string;resume:GuestResumeAction;linkCheckout?:GuestLinkAction}){
 const [result,setResult]=useState<GuestResumeResult|null>(null);
 const [busy,setBusy]=useState(false);
 const [selected,setSelected]=useState<string|null>(null);
 const [error,setError]=useState("");
 const started=useRef(false),inFlight=useRef(false);
 async function load(){
  if(inFlight.current)return;
  inFlight.current=true;setBusy(true);setError("");
  try{const r=await resume(productId);setResult(r);setSelected(r.ok&&r.matches.length===1?r.matches[0].id:null);}
  catch{setResult({ok:false});}
  finally{inFlight.current=false;setBusy(false);}
 }
 useEffect(()=>{if(linkCheckout&&!started.current){started.current=true;void load();}},[linkCheckout,productId]);
 async function pay(){
  if(!linkCheckout||!result?.ok||result.decision==="blocked"||(result.decision==="choose-existing"&&!result.matches.some(m=>m.id===selected))||inFlight.current)return;
  inFlight.current=true;setBusy(true);setError("");
  try{const r=await linkCheckout({productId,profileId:result.decision==="new-profile-review"?null:selected});if(r.ok){window.location.assign(r.href);return;}setError("결제를 준비하지 못했어요. 다시 시도해 주세요.");}
  catch{setError("결제를 준비하지 못했어요. 다시 시도해 주세요.");}
  finally{inFlight.current=false;setBusy(false);}
 }
 return <section data-conversion-guest-resume="true" className="mx-auto max-w-[760px] space-y-4 rounded-3xl border border-[#e8dcf5] bg-[#fcf9ff] p-4 text-[#382052] sm:p-6">
   <h1 className="text-xl font-black">{title} 결제하기</h1>
   {!result?.ok?<button type="button" disabled={busy} className="min-h-11 w-full rounded-xl bg-[#704ad0] px-3 py-2 font-bold text-white disabled:opacity-50" onClick={()=>void load()}>{busy?"사주 확인 중...":"전에 입력한 사주 확인하기"}</button>:null}
   {result&&!result.ok?<p role="alert" className="text-sm text-red-700">전에 적은 사주를 찾을 수 없어요. 사주를 다시 확인해 주세요.</p>:null}
   {result?.ok?<div className="space-y-3 rounded-xl border border-[#e5dcef] bg-white p-4 text-sm leading-6">
     <p className="font-bold">{result.birth.label}님의 사주</p>
     <p>{result.birth.calendarType} {result.birth.birthDate}{result.birth.calendarType==="음력"?(result.birth.isLeapMonth?" (윤달)":" (평달)"):""} · {result.birth.birthTimeKnown?result.birth.birthTime:"태어난 시간 모름"}</p>
     {result.decision==="choose-existing"?<fieldset disabled={busy} className="space-y-2"><legend className="font-bold">저장된 사주를 선택해 주세요.</legend>{result.matches.map(m=><label key={m.id} className="flex items-center gap-2 rounded-lg border border-[#e5dcef] p-3"><input type="radio" name="purchase-profile" checked={selected===m.id} onChange={()=>setSelected(m.id)}/>{m.label}</label>)}</fieldset>:result.decision==="new-profile-review"?<p>이 사주를 내 계정에 저장하고 결제를 진행해요.</p>:<p>이미 저장한 사주를 확인해 주세요.</p>}
     {linkCheckout&&result.decision!=="blocked"?<button type="button" disabled={busy||(result.decision==="choose-existing"&&!selected)} className="min-h-11 w-full rounded-xl bg-[#704ad0] px-3 py-2 font-bold text-white disabled:opacity-50" onClick={()=>void pay()}>{busy?"준비 중...":"이 사주로 결제하기"}</button>:null}
     {error?<p role="alert" className="text-red-700">{error}</p>:null}
   </div>:null}
   <a className="block rounded-xl border border-[#dccdea] px-3 py-3 text-center text-sm font-bold" href={previewHref}>저장된 사주 보러 가기</a>
 </section>;
}
