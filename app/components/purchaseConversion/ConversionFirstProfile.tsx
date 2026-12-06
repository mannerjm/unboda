"use client";
import {useState,useRef} from "react";
import {useRouter} from "next/navigation";
import type {FirstProfilePreparationResult} from "../../lib/purchaseConversion/firstProfilePreparation";
import {getBirthTimeOptions} from "../../lib/guestFreeAnalyses/birthTimeRanges";

export function ConversionFirstProfile({productId,rangeToConfirm,prepare}:{productId:string;rangeToConfirm?:string;prepare:(input:{productId:string;consent:boolean;exactTime?:string})=>Promise<FirstProfilePreparationResult>}){
 const router=useRouter();
 const [exactTime,setExactTime]=useState("");
 const [consent,setConsent]=useState(false);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const inFlight=useRef(false);
 async function submit(){
  if(inFlight.current||!consent||(rangeToConfirm&&!exactTime))return;
  inFlight.current=true;setBusy(true);setMessage("");
  try{
   const result=await prepare({productId,consent,exactTime:exactTime||undefined});
   if(result==="ready"){setMessage("사주 준비를 완료했어요.");router.refresh();return;}
   setMessage(result==="pending"?"사주를 준비하고 있어요. 잠시 후 다시 확인해 주세요.":result==="exact-time-required"?"정확한 출생 시각을 확인해 주세요.":result==="blocked"?"저장된 사주 또는 인증 상태를 확인해 주세요.": "사주 준비를 완료하지 못했어요. 다시 시도해 주세요.");
  }catch{setMessage("사주 준비를 완료하지 못했어요. 다시 시도해 주세요.");}
  finally{inFlight.current=false;setBusy(false);}
 }
 return <section className="space-y-3 rounded-2xl border border-[#e5dcef] p-5">
  <h2 className="font-black">내 사주 준비하기</h2>
  {rangeToConfirm?<><p className="text-sm leading-6">미리보기에서 선택한 시간대는 실제 출생 시각이 아니에요. 정확한 시각을 알고 있는 경우에만 선택해 주세요. 시간대만 아는 경우에는 아직 이 검증 단계에서 저장할 수 없어요.</p><label className="block text-sm font-bold">실제 출생 시각<select value={exactTime} onChange={e=>setExactTime(e.target.value)} disabled={busy} className="mt-2 block w-full rounded-xl border p-3"><option value="">시 · 분 선택</option>{getBirthTimeOptions(rangeToConfirm).map(t=><option key={t} value={t}>{t}</option>)}</select></label></>:null}
  <label className="flex items-start gap-2 text-sm leading-6"><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)} className="mt-1"/>확인한 사주를 내 계정에 저장하고 무료 사주 분석을 준비하는 데 동의해요.</label>
  <button type="button" disabled={busy||!consent||Boolean(rangeToConfirm&&!exactTime)} onClick={()=>void submit()} className="w-full rounded-xl bg-[#704ad0] p-3 font-bold text-white disabled:opacity-50">{busy?"사주 준비 중…":"이 사주로 이어서 진행하기"}</button>
  {message?<p role="status" aria-live="polite" className="text-sm">{message}</p>:null}
 </section>;
}
