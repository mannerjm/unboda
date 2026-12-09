"use client";
import React,{useId,useRef,useState} from "react";
import {ConversionBirthInput,type GuestPreviewSelection} from "./ConversionBirthInput";
import {ConversionIntroDesign,ConversionPreviewDesign} from "./ConversionDesign";
import {ConversionChartPreview} from "./ConversionChartPreview";
import {ConversionPersonalPreviewCard} from "./ConversionPersonalPreview";
import type {ConversionDesignModel} from "../../lib/purchaseConversion/designModel";
import {validateCompatibilityGuestRequest,validateGuestCompatibilityContext,compatibilityGuestContextLabel,type CompatibilityGuestContext,type CompatibilityGuestRequest} from "../../lib/purchaseConversion/compatibilityGuestContract";
import {WORKPLACE_RELATIONS} from "../../lib/workplaceCompatibilityRelation";
import {FAMILY_OTHER_RELATIONSHIP_KINDS,getFamilyOtherRelationshipLabel,getFamilyOtherRoleLabel,resolveFamilyOtherRolePair,type FamilyOtherRelationshipKind,type FamilyOtherRole} from "../../lib/familyCompatibilityExtended";
import {COMPATIBILITY_WORKPLACE_PRODUCT_ID,isCompatibilityFamilyParentChildProductId,isCompatibilityFamilyOtherProductId} from "../../lib/specialAnalysisProducts";

type Begin=(input:CompatibilityGuestRequest&{consent:boolean})=>Promise<{ok:true;loginHref:string}|{ok:false}>;
const selectClass="block min-h-11 w-full rounded-xl border border-[#dccdea] bg-white px-3 text-base";
const roles:FamilyOtherRole[]=["grandparent","grandchild","aunt_uncle","niece_nephew","cousin","in_law","relative"];
export function CompatibilityGuestJourney({model,beginPurchase,clearIntent,initialRequest}:{model:ConversionDesignModel;beginPurchase:Begin;clearIntent?:()=>Promise<void>;initialRequest?:CompatibilityGuestRequest}){
 const prefix=useId(),mineId=prefix+"mine",partnerId=prefix+"partner";
 const mineRef=useRef<GuestPreviewSelection|null>(null),partnerRef=useRef<GuestPreviewSelection|null>(null);
 const [context,setContext]=useState<CompatibilityGuestContext>(initialRequest?.context??{});
 const [result,setResult]=useState<{request:CompatibilityGuestRequest;checked:NonNullable<ReturnType<typeof validateCompatibilityGuestRequest>>}|null>(()=>{const checked=initialRequest&&validateCompatibilityGuestRequest(initialRequest);return checked&&initialRequest?{request:initialRequest,checked}:null;});
 const [editing,setEditing]=useState<CompatibilityGuestRequest|undefined>();
 const [generation,setGeneration]=useState(0);
 const [error,setError]=useState(""),[consent,setConsent]=useState(false),[busy,setBusy]=useState(false);
 const running=useRef(false);
 function preview(){
  setError("");mineRef.current=null;partnerRef.current=null;
  const mineForm=document.getElementById(mineId) as HTMLFormElement|null,partnerForm=document.getElementById(partnerId) as HTMLFormElement|null;
  if(!mineForm||!partnerForm)return;
  mineForm.requestSubmit();
  if(!mineRef.current)return;
  partnerForm.requestSubmit();
  if(!partnerRef.current)return;
  const a=mineRef.current as GuestPreviewSelection,b=partnerRef.current as GuestPreviewSelection;
  if(!validateGuestCompatibilityContext(model.id,context)){setError("두 사람의 관계를 확인해 주세요.");return;}
  const request={productId:model.id,mine:{draft:a.draft,confirmedSolarDate:a.confirmedSolarDate},partner:{draft:b.draft,confirmedSolarDate:b.confirmedSolarDate},context};
  const checked=validateCompatibilityGuestRequest(request);
  if(!checked){setError("두 사람의 생일과 시간을 다시 확인해 주세요. 태어난 시간을 모를 때는 날짜에 따라 정확한 궁합을 계산하기 어려울 수 있어요.");return;}
  setResult({request,checked});setConsent(false);window.scrollTo({top:0,behavior:"instant"});
 }
 async function purchase(){
  if(!result||!consent||running.current)return;
  running.current=true;setBusy(true);setError("");
  try{
   const res=await beginPurchase({...result.request,consent:true});
   if(res.ok){window.location.assign(res.loginHref);return;}
   setError("구매를 준비하지 못했어요. 다시 시도해 주세요.");
  }catch{setError("구매를 준비하지 못했어요. 다시 시도해 주세요.");}
  finally{running.current=false;setBusy(false);}
 }
 function edit(){
  if(busy)return;
  setEditing(result?.request);setResult(null);setConsent(false);setError("");
  if(clearIntent)void clearIntent().catch(()=>{});
 }
 if(result){
  const {checked}=result;
  return <div data-compatibility-guest-preview="true">
   <ConversionPreviewDesign model={model} personalPreview={<>
     <div className="mt-3 flex justify-end"><button type="button" disabled={busy} className="rounded-full border border-[#dccdea] bg-white px-3 py-2 text-xs font-bold text-[#7040ac]" onClick={edit}>다시 입력 ›</button></div>
     {([{birth:checked.mine,chart:checked.myChart,subject:"나"},{birth:checked.partner,chart:checked.partnerChart,subject:"상대방"}] as const).map(p=><section key={p.subject} className="mt-3 min-w-0">
      <div className="rounded-xl bg-[#f2e9fc] p-3 text-sm leading-6"><p className="break-all font-black">{p.subject==="나"?"내 사주":"상대방 사주"} · {p.birth.label}</p><p>{p.birth.calendarType} {p.birth.birthDate}{p.birth.isLeapMonth?" (윤달)":""} · {p.birth.gender}</p><p>{p.birth.birthTimeKnown?p.birth.birthTime:"태어난 시간 모름"}</p></div>
      <ConversionChartPreview chart={p.chart} subject={p.subject}/>
     </section>)}
     {compatibilityGuestContextLabel(checked.context)?<p className="mt-3 rounded-xl border p-3 text-sm font-bold">{compatibilityGuestContextLabel(checked.context)}</p>:null}
     <ConversionPersonalPreviewCard heading={"두 사람의 사주 · "+checked.reading.topic} reading={checked.reading}/>
     <label className="mt-4 flex items-start gap-2 text-sm leading-6"><input className="mt-1 shrink-0" type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/>상대방 정보를 이용할 권한이 있으며, 구매를 계속하기 위해 두 사람의 정보를 이 브라우저에 최대 1시간 임시 보관하는 데 동의해요.</label>
   </>} purchaseAction={consent?()=>void purchase():undefined} purchasePending={busy} purchaseNotice={<>{!consent?<span>구매를 계속하려면 위 임시 보관 동의를 확인해 주세요.</span>:<span>인증 후 이 브라우저에서 구매를 이어갈 수 있어요.</span>}{error?<p role="alert" className="text-red-700">{error}</p>:null}</>}/>
  </div>;
 }
 const otherKind=context.relationshipKind as FamilyOtherRelationshipKind|undefined;
 return <ConversionIntroDesign model={model} pilotCatalogHref="/special-analysis/compatibility" publicAction={{eyebrow:"두 사람의 사주로 확인하는 궁합",heading:"우리 두 사람의 궁합이 궁금하신가요?",description:"두 사람의 사주를 입력하고 궁합을 미리 살펴보세요."}} birthEntry={<div data-compatibility-guest-entry="true" className="space-y-4">
  <section className="rounded-xl border border-[#dccdea] bg-white/70 p-3 sm:p-4"><h3 className="font-black">내 사주 정보</h3><ConversionBirthInput key={"mine"+generation} productId="wealth" selfOnly hideRelationship externalActions formId={mineId} initialDraft={editing?.mine.draft} initialSolarDate={editing?.mine.confirmedSolarDate} onPreview={s=>{mineRef.current=s;}}/></section>
  <section className="rounded-xl border border-[#dccdea] bg-white/70 p-3 sm:p-4"><h3 className="font-black">상대방 사주 정보</h3><ConversionBirthInput key={"partner"+generation} productId="wealth" selfOnly hideRelationship externalActions maxLabelLength={40} formId={partnerId} initialDraft={editing?.partner.draft} initialSolarDate={editing?.partner.confirmedSolarDate} onPreview={s=>{partnerRef.current=s;}}/></section>
  {model.id===COMPATIBILITY_WORKPLACE_PRODUCT_ID?<label className="block space-y-2 text-sm font-bold">나를 기준으로 직장 관계<select className={selectClass} value={context.workplaceRelation??""} onChange={e=>setContext({workplaceRelation:e.target.value})}><option value="">관계 선택</option>{WORKPLACE_RELATIONS.map(r=><option key={r.id} value={r.id}>{r.label}</option>)}</select></label>:null}
  {isCompatibilityFamilyParentChildProductId(model.id)?<label className="block space-y-2 text-sm font-bold">나의 역할<select className={selectClass} value={context.userRole??""} onChange={e=>setContext({userRole:e.target.value})}><option value="">역할 선택</option><option value="parent">부모</option><option value="child">자녀</option></select></label>:null}
  {isCompatibilityFamilyOtherProductId(model.id)?<div className="space-y-3"><label className="block space-y-2 text-sm font-bold">가족 관계<select className={selectClass} value={otherKind??""} onChange={e=>setContext({relationshipKind:e.target.value})}><option value="">관계 선택</option>{FAMILY_OTHER_RELATIONSHIP_KINDS.map(k=><option key={k} value={k}>{getFamilyOtherRelationshipLabel(k)}</option>)}</select></label><label className="block space-y-2 text-sm font-bold">나의 역할<select className={selectClass} value={context.userRole??""} onChange={e=>setContext({...context,userRole:e.target.value})}><option value="">역할 선택</option>{otherKind?roles.filter(r=>resolveFamilyOtherRolePair(otherKind,r)).map(r=><option key={r} value={r}>{getFamilyOtherRoleLabel(r)}</option>):null}</select></label></div>:null}
  <div className="flex gap-2"><button type="button" onClick={()=>{setEditing(undefined);setContext({});setGeneration(v=>v+1);setError("");if(clearIntent)void clearIntent().catch(()=>{});}} className="min-h-11 rounded-xl border border-[#dccdea] px-3 text-sm font-bold">다시 입력</button><button type="button" onClick={preview} className="min-h-11 flex-1 rounded-xl bg-[#704ad0] px-3 font-bold text-white">궁합 미리 보기</button></div>
  {error?<p role="alert" className="text-sm text-red-700">{error}</p>:null}
 </div>}/>;
}
