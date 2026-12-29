import React,{useState} from "react";
import {createRoot} from "react-dom/client";
import AppShell from "../app/components/AppShell";
import {ConversionMemberJourney} from "../app/components/purchaseConversion/ConversionMemberJourney";
import {ConversionGuestResume} from "../app/components/purchaseConversion/ConversionGuestResume";
import {CompatibilityGuestJourney} from "../app/components/purchaseConversion/CompatibilityGuestJourney";
import {CompatibilityGuestResume} from "../app/components/purchaseConversion/CompatibilityGuestResume";
import {compatibilityGuestCheckoutPayload} from "../app/lib/purchaseConversion/compatibilityGuestContract";
import {ConversionGuestJourney} from "../app/components/purchaseConversion/ConversionGuestJourney";
import {ConversionFirstProfileReview} from "../app/components/purchaseConversion/ConversionFirstProfileReview";
import {confirmOwnedMemberPreview,type MemberPreviewRequest} from "../app/lib/purchaseConversion/memberPreviewContract";
import {ConversionPilotCatalog} from "../app/components/purchaseConversion/ConversionPilotCatalog";
import {ConversionIntroDesign,ConversionPreviewDesign} from "../app/components/purchaseConversion/ConversionDesign";
import {buildConversionDesignModel} from "../app/lib/purchaseConversion/designModel";
import {getLaunchProductIds} from "../app/lib/paidAnalysisTopicConfig";
import {COMPATIBILITY_GUIDE_SLUGS,getCompatibilityPublicGuide} from "../app/lib/compatibilityPublicGuides";
import {buildConversionChart} from "../app/lib/purchaseConversion/chartPreview";
import {buildPairPersonalPreview} from "../app/lib/purchaseConversion/personalPreview";
import {ConversionPersonalPreviewCard} from "../app/components/purchaseConversion/ConversionPersonalPreview";
import type {ProfileDto} from "../app/lib/profiles/types";

const self:ProfileDto={id:"123e4567-e89b-42d3-a456-426614174000",label:"테스트 본인",relationshipType:"self",birthDate:"1990-01-15",birthTime:"12:00",birthTimeKnown:true,gender:"남성",calendarType:"양력",isLeapMonth:false,createdAt:"2026-01-01",updatedAt:"2026-01-01"};
const spouse:ProfileDto={...self,id:"123e4567-e89b-42d3-a456-426614174001",label:"테스트 배우자",relationshipType:"spouse",birthDate:"1992-05-20",gender:"여성"};
const legacy:ProfileDto={...self,id:"123e4567-e89b-42d3-a456-426614174002",label:"시간 미확인",relationshipType:"other",birthTimeKnown:null};
function Harness(){
 const [mode,setMode]=useState<"guest"|"member">("guest");
 const initial=new URLSearchParams(window.location.search);
 const [product,setProduct]=useState(initial.get("product")==="money-shared-finance"?"money-shared-finance":"wealth");
 const [view,setView]=useState(initial.get("view")==="intro"?"intro":"preview");
 const [edited,setEdited]=useState(false);
 const [active,setActive]=useState<ProfileDto|null>(self);
 const model=buildConversionDesignModel(product)!;
 return <main className="mx-auto w-full max-w-[760px] min-w-0 p-4 text-[#382052]">
  <h1 className="text-xl font-bold">운보다 격리 브라우저 검사</h1>
  <p>합성 정보 전용 · 운영 서버 및 결제 연결 없음</p>
  <nav className="flex flex-wrap gap-3 py-3"><button type="button" onClick={()=>setMode("guest")}>비회원 시험</button><button type="button" onClick={()=>setMode("member")}>회원 시험</button><button type="button" onClick={()=>setProduct("wealth")}>재물운 시험</button><button type="button" onClick={()=>setProduct("daeun-current")}>대운 시험</button><button type="button" onClick={()=>setEdited(v=>!v)}>프로필 변경 시험</button><button type="button" onClick={()=>setActive(self)}>마이페이지 본인 선택 시험</button><button type="button" onClick={()=>setActive(spouse)}>마이페이지 배우자 선택 시험</button><button type="button" onClick={()=>setActive(null)}>마이페이지 선택 해제 시험</button><button type="button" onClick={()=>setActive(legacy)}>마이페이지 시간 미확인 시험</button></nav>
  <nav className="flex flex-wrap gap-3 pb-3"><button type="button" onClick={()=>setProduct("money-shared-finance")}>함께 쓰는 돈 시험</button><button type="button" onClick={()=>setView("intro")}>상품 소개 시험</button><button type="button" onClick={()=>setView("preview")}>미리보기 시험</button></nav>
  {view==="intro"?<ConversionIntroDesign model={model} pilotPreviewHref={"/?view=preview&product="+product}/>:<ConversionPreviewDesign key={product+mode} model={model} pilotIntroHref={"/?view=intro&product="+product} activeProfile={mode==="guest"?undefined:active&&edited?{...active,birthDate:"1990-01-16",updatedAt:"2026-01-02"}:active}/> }
 </main>;
}
// Simulated transport only; the actual server action is not invoked in the static harness.
async function fixtureConfirm(input:MemberPreviewRequest){return confirmOwnedMemberPreview(input,async id=>[self,spouse,legacy].find(p=>p.id===id)??null,new Date(),id=>{const model=buildConversionDesignModel(id,id==="new-year-fortune"?2027:undefined);return Boolean(model&&model.kind!=="compatibility");});}
function ShellHarness(){
 const query=new URLSearchParams(window.location.search);
 const requested=query.get("product")??"wealth";
 const candidate=buildConversionDesignModel(requested,requested==="new-year-fortune"?2027:undefined);
 const model=candidate??buildConversionDesignModel("wealth")!;
 const product=model.id;
 const view=query.get("view")??"list";
 const href=(v:string,id=product)=>"/?shell=1&view="+v+"&product="+id;
 const catalogHref="/?shell=1&view=list";
 const relation=product==="compatibility-workplace"?{workplaceRelation:"peer" as const}:product==="compatibility-family-parent-child"?{userRole:"parent"}:product==="compatibility-family-other"?{relationshipKind:"cousins",userRole:"cousin"}:{};
 const partner={label:"합성 상대",birthDate:"1992-02-11",birthTimeKnown:true,birthTime:"10:00",gender:"여성" as const,calendarType:"양력" as const,isLeapMonth:false,...(relation.workplaceRelation?{workplaceRelation:relation.workplaceRelation}:{})};
 const items=["wealth","money-shared-finance"].map(id=>({model:buildConversionDesignModel(id)!,href:href("intro",id)}));
 return <AppShell purchaseConversionPilot={{catalogHref,guest:view==="guest"||view==="guest-readonly"||view==="guest-inline"||view==="compatibility-guest"}}><main className="min-h-screen bg-[#f7f2fc] px-3 py-5 sm:px-6 sm:py-8">
  {view==="compatibility-guest"?<CompatibilityGuestJourney model={model} beginPurchase={async input=>{if(input.productId!==product||!input.consent)throw Error("incorrect pair intent");document.documentElement.dataset.compatibilityIntent="confirmed";return {ok:false};}}/>:view==="compatibility-resume"?<CompatibilityGuestResume slug={COMPATIBILITY_GUIDE_SLUGS.find(s=>getCompatibilityPublicGuide(s)?.product.id===product)!} revision="synthetic" mine={self} partner={partner} context={relation} matches={query.get("new")==="1"?[]:[{id:self.id,label:self.label}]} firstProfile={query.get("new")==="1"} continuePurchase={async input=>{if(!input.consent||(!query.get("new")&&input.profileId!==self.id))return {ok:false};const p=compatibilityGuestCheckoutPayload(product,partner,relation);return p?{ok:true,href:href("compatibility-checkout"),...p}:{ok:false};}} clearCompleted={async()=>{}}/>:view==="compatibility-checkout"?<section data-pair-checkout-ready={String(!!window.sessionStorage.getItem(compatibilityGuestCheckoutPayload(product,partner,relation)?.sessionKey??""))}>격리 결제 준비 완료</section>:view==="public-catalog"?<div className="mx-auto w-full max-w-6xl"><ConversionPilotCatalog publicStorefront items={[...getLaunchProductIds(),...COMPATIBILITY_GUIDE_SLUGS.map(s=>getCompatibilityPublicGuide(s)!.product.id)].map(id=>buildConversionDesignModel(id,id==="new-year-fortune"?2027:undefined)!).filter(m=>m.kind===query.get("kind")&&m.id!=="new-year-fortune").map(model=>({model,href:href("intro",model.id)}))}/></div>:view==="pair-reading"?(()=>{const a=buildConversionChart(self,"wealth"),b=buildConversionChart(spouse,"wealth");const reading=a&&b?buildPairPersonalPreview(product,a,b):null;return reading?<ConversionPersonalPreviewCard reading={reading} heading={"두 사람의 사주 · "+reading.topic}/>:null;})():view==="first-profile"?<ConversionFirstProfileReview productId={product} revision="synthetic-revision" register={async input=>{const dataset=document.documentElement.dataset;const attempt=Number(dataset.firstProfileAttempts??"0")+1;dataset.firstProfileAttempts=String(attempt);dataset.firstProfileInput=JSON.stringify(input);return query.get("fail")==="1"&&attempt===1?{ok:false}:{ok:true,href:href(query.get("fallback")==="1"?"preview":"checkout-ready")};}}/>:view==="checkout-ready"?<section aria-label="결제 준비 완료"><h1>{model.title}</h1><p>합성 결제 준비 완료 · 실제 결제 없음</p></section>:view==="guest-resume"?<ConversionGuestResume productId={product} title={model.title} previewHref={href("preview")} resume={async()=>({ok:true,birth:self,decision:query.get("new")==="1"?"new-profile-review":"choose-existing",matches:query.get("new")==="1"?[]:[{id:self.id,label:self.label},{id:spouse.id,label:spouse.label}]})} linkCheckout={async input=>{document.documentElement.dataset.guestLink=JSON.stringify(input);return {ok:false};}}/>:view==="member-checkout"?<ConversionMemberJourney model={model} profile={spouse} initialOwnedHref={query.get("owned")==="1"?`/paid-analysis/${product}/report?profileId=${spouse.id}&edition=YEAR%3A2026`:undefined} introHref={href("intro")} confirm={fixtureConfirm} checkout={async input=>{document.documentElement.dataset.checkoutProfile=input.profileId;document.documentElement.dataset.checkoutProduct=input.productId;return {ok:false,reason:"ALREADY_OWNED",reportHref:`/paid-analysis/${product}/report?profileId=${spouse.id}&edition=YEAR%3A2026`};}}/>:view==="guest-readonly"?<ConversionGuestJourney model={model} catalogHref={catalogHref}/>:view==="guest-inline"?<ConversionGuestJourney model={model} catalogHref={catalogHref} selfOnly renderIntro={entry=><ConversionIntroDesign model={model} pilotCatalogHref={catalogHref} beforePurchase={<div>구매 인증 후기</div>} birthEntry={<>{entry}<button type="button">관심 분석에 저장</button></>}/>} beginPurchase={async input=>{if(input.productId!==product||!input.consent)throw Error("incorrect purchase intent");document.documentElement.dataset.purchaseIntent="confirmed";return {ok:false};}}/>:view==="guest"?<ConversionGuestJourney model={model} catalogHref={catalogHref} beginPurchase={async input=>{if(input.productId!==product||!input.consent)throw Error("incorrect purchase intent");document.documentElement.dataset.purchaseIntent="confirmed";return {ok:false};}}/>:view==="list"?<ConversionPilotCatalog items={items}/>:view==="intro"?<ConversionIntroDesign model={model} pilotCatalogHref={catalogHref} pilotPreviewHref={href("preview")}/>:<ConversionPreviewDesign model={model} activeProfile={self} pilotIntroHref={href("intro")} confirmOnServer={fixtureConfirm}/>}
 </main></AppShell>;
}
createRoot(document.getElementById("root")!).render(new URLSearchParams(window.location.search).get("shell")==="1"?<ShellHarness/>:<Harness/>);
