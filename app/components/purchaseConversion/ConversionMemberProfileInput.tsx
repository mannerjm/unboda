"use client";
import React,{useEffect,useState} from "react";
import type {MemberPreviewRequest,MemberPreviewAction,MemberPreviewResult} from "../../lib/purchaseConversion/memberPreviewContract";
import {buildConversionChart} from "../../lib/purchaseConversion/chartPreview";
import {ConversionPersonalPreview} from "./ConversionPersonalPreview";
import {ConversionChartPreview} from "./ConversionChartPreview";
import type {ProfileDto} from "../../lib/profiles/types";

const relationships:Record<ProfileDto["relationshipType"],string>={self:"본인",spouse:"배우자",child:"자녀",parent:"부모",sibling:"형제·자매",other:"기타"};
/** Only the active profile selected in My Page is supplied by the server.
 * Never list, switch or save profiles inside a product. */
export function ConversionMemberProfileInput({productId,profile,confirmOnServer,onConfirmed,locked}:{productId:string;profile:ProfileDto|null;confirmOnServer?:MemberPreviewAction;onConfirmed?:(input:MemberPreviewRequest|null)=>void;locked?:boolean}){
 const id=profile?.id,updatedAt=profile?.updatedAt;
 const revision=profile?JSON.stringify([productId,id,updatedAt,profile.birthDate,profile.birthTime,profile.birthTimeKnown,profile.calendarType,profile.isLeapMonth,profile.gender]):"";
 const [verified,setVerified]=useState<{revision:string;result:MemberPreviewResult}|null>(null);
 useEffect(()=>{
   if(!confirmOnServer||!id||!updatedAt)return;
   let cancelled=false;
   void confirmOnServer({productId,profileId:id,updatedAt}).then(result=>{if(!cancelled)setVerified({revision,result});}).catch(()=>{if(!cancelled)setVerified({revision,result:{ok:false,reason:"UNAVAILABLE"}});});
   return ()=>{cancelled=true;};
 },[confirmOnServer,productId,id,updatedAt,revision]);
 const result=verified?.revision===revision?verified.result:null;
 const chart=profile?(confirmOnServer?(result?.ok?result.chart:null):buildConversionChart(profile,productId)):null;
 const ready=Boolean(chart&&id&&updatedAt);
 useEffect(()=>{onConfirmed?.(ready&&id&&updatedAt?{productId,profileId:id,updatedAt}:null);},[ready,id,updatedAt,productId,onConfirmed]);
 return <section data-conversion-member-profile="true" className="mt-4 space-y-4">
   {profile?<div data-conversion-confirmed-profile="true" className="flex flex-wrap items-center gap-3 rounded-xl border border-[#e8dcf5] bg-[#f2e9fc] p-3"><div aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e8d7fa] text-[#7951ab]"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-5 w-5"><circle cx="12" cy="8" r="3"/><path d="M5 20v-2a7 7 0 0 1 14 0v2"/></svg></div><div className="min-w-0 flex-1 text-sm"><p className="text-xs text-[#645677]">현재 선택한 사주</p><p className="break-all font-black">{profile.label} ({relationships[profile.relationshipType]})</p><p className="text-xs leading-5">{profile.calendarType} {profile.birthDate}{profile.calendarType==="음력"?(profile.isLeapMonth?" (윤달)":" (평달)"):""} · {profile.birthTimeKnown===true?profile.birthTime:profile.birthTimeKnown===false?"시간 모름":"확인 필요"}</p></div>{locked?<span className="text-xs text-[#645677]">결제 준비 중</span>:<a href="/mypage" className="shrink-0 text-xs font-bold text-[#7040ac] underline underline-offset-4">마이페이지에서 변경 ›</a>}</div>:<div className="rounded-xl bg-[#f2e9fc] p-4 text-sm"><p>마이페이지에서 사주를 선택해 주세요.</p><a href="/mypage" className="mt-2 inline-block font-bold text-[#7040ac] underline">마이페이지로 이동 ›</a></div>}
   {profile&&!chart?<p role="status" className="text-sm text-[#645677]">{confirmOnServer&&!result?"사주를 확인하고 있어요.":result&&!result.ok&&result.reason==="PROFILE_CHANGED"?"마이페이지에서 선택한 사주가 바뀌었어요. 이 화면을 다시 열어 주세요.":"마이페이지에서 생일과 태어난 시간을 확인해 주세요."}</p>:null}
   <ConversionChartPreview chart={chart}/>
   {chart&&profile?<ConversionPersonalPreview productId={productId} chart={chart} label={profile.label}/>:null}
 </section>;
}
