"use client";
import React,{useState} from "react";
import type {GuestResumeAction,GuestResumeResult} from "../../lib/purchaseConversion/guestPilotContract";
export function ConversionGuestResume({productId,title,previewHref,resume}:{productId:string;title:string;previewHref:string;resume:GuestResumeAction}){
 const [result,setResult]=useState<GuestResumeResult|null>(null);
 const [busy,setBusy]=useState(false);
 return <section data-conversion-guest-resume="true" className="mx-auto max-w-[760px] space-y-4 rounded-3xl border border-[#e8dcf5] bg-[#fcf9ff] p-4 text-[#382052] sm:p-6">
   <h1 className="text-xl font-black">{title} 이어서 보기</h1>
   <p className="text-sm leading-6">로그인 전에 적은 사주를 지금 로그인한 계정에서 확인할 수 있어요. 직접 확인하기 전에는 계정에 연결하지 않아요.</p>
   {!result?.ok?<button type="button" disabled={busy} className="min-h-11 w-full rounded-xl bg-[#704ad0] px-3 py-2 font-bold text-white disabled:opacity-50" onClick={async()=>{setBusy(true);try{setResult(await resume(productId));}catch{setResult({ok:false});}finally{setBusy(false);}}}>{busy?"확인 중...":"전에 입력한 사주 확인하기"}</button>:null}
   {result&&!result.ok?<p role="alert" className="text-sm text-red-700">전에 적은 정보를 찾을 수 없어요. 30분이 지났거나 다른 계정에서 확인했을 수 있어요.</p>:null}
   {result?.ok?<div className="space-y-3 rounded-xl border border-[#e5dcef] bg-white p-4 text-sm leading-6">
     <p className="font-bold">{result.birth.label}</p>
     <p>{result.birth.calendarType} {result.birth.birthDate}{result.birth.calendarType==="음력"?(result.birth.isLeapMonth?" (윤달)":" (평달)"):""} · {result.birth.birthTimeKnown?result.birth.birthTime:"태어난 시간 모름"}</p>
     {result.decision==="choose-existing"?<p>이미 저장한 사주 중 같은 정보가 있어요. {result.matches.join(", ")}. 아래에서 직접 골라 주세요.</p>:result.decision==="new-profile-review"?<p>새로 저장할 사주 정보예요. 이 테스트에서는 아직 계정에 저장하지 않아요.</p>:<p>이미 저장한 정보나 저장할 수 있는 사람 수를 확인해야 해요. 기존 정보는 바꾸지 않았어요.</p>}
   </div>:null}
   <a className="block rounded-xl border border-[#dccdea] px-3 py-3 text-center text-sm font-bold" href={previewHref}>저장된 사주 보러 가기</a>
   <p className="text-xs text-[#645677]">테스트 화면입니다. 결제하거나 새 사주를 저장하지 않아요.</p>
 </section>;
}
