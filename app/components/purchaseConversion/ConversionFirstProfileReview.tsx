"use client";
import React,{useRef,useState} from "react";

export function ConversionFirstProfileReview({productId,revision,register}:{productId:string;revision:string;register:(input:{productId:string;revision:string;consent:boolean;exactTime?:string})=>Promise<{ok:true;href:string}|{ok:false}>}){
 const [consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const running=useRef(false);
 async function save(){
  if(running.current||!consent)return;
  running.current=true;setBusy(true);setError("");
  try{
   const result=await register({productId,revision,consent});
   if(result.ok){window.location.assign(result.href);return;}
   setError("사주를 등록하지 못했어요. 기존 프로필이 있다면 마이페이지에서 확인해 주세요.");
  }catch{setError("사주를 등록하지 못했어요. 다시 시도해 주세요.");}
  finally{running.current=false;setBusy(false);}
 }
 return <section className="space-y-3 rounded-2xl border p-5" aria-label="최초 사주 등록">
  <h2 className="font-black">입력한 사주를 마이페이지에 등록할까요?</h2>
  <p className="text-sm">방금 확인한 사주를 내 계정에 저장하고 결제를 계속할 수 있어요. 기존 사주는 변경하지 않으며, 결제는 다음 화면에서 직접 확인해요.</p>
  <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/>위 사주를 내 계정의 최초 프로필로 저장하는 데 동의합니다.</label>
  <button type="button" disabled={busy||!consent} onClick={()=>void save()} className="block w-full rounded-xl bg-[#704ad0] p-3 text-center font-bold text-white disabled:opacity-50">{busy?"등록 중":"사주 등록하고 결제 계속하기"}</button>
  {error?<p role="alert" className="text-sm text-red-700">{error}</p>:null}
 </section>;
}
