"use client";
import React,{useRef,useState} from "react";
import type {ProfileDto} from "../../lib/profiles/types";
import type {ConversionDesignModel} from "../../lib/purchaseConversion/designModel";
import type {MemberPreviewAction,MemberPreviewRequest} from "../../lib/purchaseConversion/memberPreviewContract";
import type {CheckoutHandoffAction} from "../../lib/purchaseConversion/memberCheckoutContract";
import {ConversionPreviewDesign} from "./ConversionDesign";
import {ConversionMemberProfileInput} from "./ConversionMemberProfileInput";
const errors={UNAVAILABLE:"구매를 준비하지 못했어요. 다시 시도해 주세요.",PROFILE_CHANGED:"사주 정보가 바뀌었어요. 다시 확인해 주세요.",ACTIVE_PROFILE_REQUIRED:"마이페이지에서 선택한 사주가 바뀌었어요. 이 화면을 다시 열어 주세요.",ALREADY_OWNED:"이미 구매한 풀이예요. 구매한 분석에서 확인해 주세요."};
export function ConversionMemberJourney({model,profile,introHref,confirm,checkout,initialOwnedHref}:{model:ConversionDesignModel;profile:ProfileDto|null;introHref:string;confirm:MemberPreviewAction;checkout:CheckoutHandoffAction;initialOwnedHref?:string}){
 const [selection,setSelection]=useState<MemberPreviewRequest|null>(null);
 const [pending,setPending]=useState(false);
 const [error,setError]=useState("");
 const [ownedHref,setOwnedHref]=useState(initialOwnedHref);
 const owned=Boolean(ownedHref);
 const busy=useRef(false);
 const valid=selection&&selection.productId===model.id&&profile?.id===selection.profileId&&profile.updatedAt===selection.updatedAt;
 async function buy(){
  if(owned||!valid||!selection||busy.current)return;
  busy.current=true;setPending(true);setError("");
  try{
   const result=await checkout(selection);
   if(result.ok){window.location.assign(result.href);return;}
   if(result.reason==="ALREADY_OWNED"){setOwnedHref(result.reportHref);return;}
   setError(errors[result.reason]);
  }catch{setError(errors.UNAVAILABLE);}
  finally{busy.current=false;setPending(false);}
 }
 return <ConversionPreviewDesign model={model} pilotIntroHref={introHref} previewReady={Boolean(valid)} owned={owned} ownedHref={ownedHref}
 personalPreview={<ConversionMemberProfileInput productId={model.id} seasonalYear={model.seasonalYear} profile={profile} confirmOnServer={confirm} onConfirmed={setSelection} locked={pending}/>}
 purchaseAction={!owned&&valid?()=>void buy():undefined} purchasePending={pending}
 purchaseNotice={error?<p role="alert">{error}</p>:null}/>;
}
