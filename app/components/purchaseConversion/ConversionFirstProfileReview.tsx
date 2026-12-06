"use client";
import React,{useRef,useState} from "react";

export function ConversionFirstProfileReview({productId,revision,timeOptions,register}:{productId:string;revision:string;timeOptions:string[];register:(input:{productId:string;revision:string;consent:boolean;exactTime?:string})=>Promise<{ok:true;href:string}|{ok:false}>}){
 const [consent,setConsent]=useState(false),[exactTime,setExactTime]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const running=useRef(false);
 async function save(){
  if(running.current||!consent||(timeOptions.length>0&&!timeOptions.includes(exactTime)))return;
  running.current=true;setBusy(true);setError("");
  try{
   const result=await register({productId,revision,consent,...(timeOptions.length?{exactTime}:{})});
   if(result.ok){window.location.assign(result.href);return;}
   setError("사주를 등록하지 못했어요. 기존 프로필이 있다면 마이페이지에서 확인해 주세요.");
  }catch{setError("사주를 등록하지 못했어요. 다시 시도해 주세요.");}
  finally{running.current=false;setBusy(false);}
 }
 return <section className="space-y-3 rounded-2xl border p-5" aria-label="최초 사주 등록">
  <h2 className="font-black">입력한 사주를 마이페이지에 등록할까요?</h2>
  <p className="text-sm">가입한 계정에 최초 본인 사주를 등록하고, 이 사주로 풀이를 다시 확인할 수 있어요. 기존 사주는 변경하지 않아요.</p>
  {timeOptions.length>0?<div className="space-y-2"><label className="block text-sm font-bold">실제로 태어난 정확한 시각<select className="mt-1 block w-full rounded-lg border p-2" value={exactTime} disabled={busy} onChange={e=>setExactTime(e.target.value)}><option value="">정확한 시각 선택</option>{timeOptions.map(time=><option key={time} value={time}>{time}</option>)}</select></label><p className="text-xs">시간대만 알고 있다면 임의의 시각을 고르지 마세요. 현재 검증 단계에서는 시간대만으로 등록하는 기능이 아직 준비되지 않았어요.</p></div>:null}
  <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/>위 사주를 내 계정의 최초 프로필로 저장하는 데 동의합니다.</label>
  <button type="button" disabled={busy||!consent||(timeOptions.length>0&&!timeOptions.includes(exactTime))} onClick={()=>void save()} className="block w-full rounded-xl bg-[#704ad0] p-3 text-center font-bold text-white disabled:opacity-50">{busy?"등록 중":"사주 등록하고 풀이 확인"}</button>
  {error?<p role="alert" className="text-sm text-red-700">{error}</p>:null}
 </section>;
}
