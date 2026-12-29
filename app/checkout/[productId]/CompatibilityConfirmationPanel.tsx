"use client";
import ProductPrice from "@/app/components/ProductPrice";
import {useState} from "react";
type Person={label:string;birthDate:string;birthTimeKnown?:boolean|null;birthTime:string|null;calendarType:string;isLeapMonth:boolean;gender:string;workplaceRelation?:string};
type Quote={token:string;summary:{mine:Person;partner:Person;relationship:string;userRole?:string;familyMemberRole?:string;amount:number;evaluationYear:number}};
const relationLabels:Record<string,string>={romantic_partner:"연인",workplace_colleague:"직장",friend_acquaintance:"친구",business_partner:"사업",family_parent_child:"부모·자녀",family_siblings:"형제·자매",grandparent_grandchild:"조부모·손주",aunt_uncle_niece_nephew:"삼촌·이모·고모·조카",cousins:"사촌",in_laws:"인척",other_relatives:"기타 친족",parent:"부모",child:"자녀",grandparent:"조부모",grandchild:"손주",aunt_uncle:"삼촌·이모·고모",niece_nephew:"조카",cousin:"사촌",in_law:"인척",relative:"가족",my_manager:"나의 상사",peer:"동등한 동료",my_report:"나의 후배·부하직원",collaborator:"업무 협업자"};
export function CompatibilityConfirmationPanel({input,onToken,onReset}:{input:Record<string,unknown>;onToken:(token:string)=>void;onReset:()=>void}){
  const [quote,setQuote]=useState<Quote|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function load(){
    setBusy(true);setError("");setQuote(null);onReset();
    try{
      const response=await fetch("/api/customer-entry/compatibility-confirmation",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(input),cache:"no-store"});
      const result=await response.json();
      if(!response.ok||typeof result.token!=="string"||!result.summary)throw new Error(result.error||"분석 정보를 확인하지 못했습니다.");
      setQuote(result as Quote);
    }catch(e){setError(e instanceof Error?e.message:"분석 준비에 실패했습니다.");}finally{setBusy(false);}
  }
  function person(p:Person){return <p>{p.label} · {p.birthDate} · {p.calendarType}{p.isLeapMonth?" 윤달":""} · {p.birthTimeKnown?p.birthTime:"출생시간 모름"} · {p.gender}</p>;}
  return <div className="mt-5 rounded-xl border border-[#d8d3ff] bg-[#f7f6ff] p-4 text-sm text-slate-700">
    <h3 className="font-bold">두 사람의 분석 정보 확인</h3>
    <button type="button" disabled={busy} onClick={()=>void load()} className="mt-3 rounded-xl border px-4 py-2 font-semibold">{busy?"확인 중...":quote?"다시 확인":"분석 정보 불러오기"}</button>
    {error?<p role="alert" className="mt-2 text-red-700">{error}</p>:null}
    {quote?<div className="mt-3 space-y-2">
      <p className="font-bold">내 분석 대상</p>{person(quote.summary.mine)}
      <p className="font-bold">상대방</p>{person(quote.summary.partner)}
      <p>관계: {relationLabels[quote.summary.relationship]??quote.summary.relationship}{quote.summary.partner.workplaceRelation?" · "+(relationLabels[quote.summary.partner.workplaceRelation]??quote.summary.partner.workplaceRelation):""}</p>
      {quote.summary.userRole?<p>내 역할: {relationLabels[quote.summary.userRole]??quote.summary.userRole} / 상대 역할: {relationLabels[quote.summary.familyMemberRole??""]??quote.summary.familyMemberRole}</p>:null}
      <p>{quote.summary.evaluationYear}년 · <ProductPrice productId={typeof input.productId==="string" ? input.productId : undefined} amount={quote.summary.amount}/></p>
      <button type="button" onClick={()=>onToken(quote.token)} className="rounded-xl bg-[#6f5ce7] px-4 py-2 font-bold text-white">위 두 사람의 정보를 확인했습니다</button>
    </div>:null}
  </div>;
}
