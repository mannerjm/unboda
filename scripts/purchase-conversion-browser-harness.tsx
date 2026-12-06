import React,{useState} from "react";
import {createRoot} from "react-dom/client";
import {ConversionBirthInput} from "../app/components/purchaseConversion/ConversionBirthInput";
import {ConversionMemberProfileInput} from "../app/components/purchaseConversion/ConversionMemberProfileInput";
import {ConversionLockedTopics,ConversionPurchaseBar} from "../app/components/purchaseConversion/ConversionPurchaseOutline";
import {buildConversionDesignModel} from "../app/lib/purchaseConversion/designModel";
import type {ProfileDto} from "../app/lib/profiles/types";

const self:ProfileDto={id:"123e4567-e89b-42d3-a456-426614174000",label:"테스트 본인",relationshipType:"self",birthDate:"1990-01-15",birthTime:"12:00",birthTimeKnown:true,gender:"남성",calendarType:"양력",isLeapMonth:false,createdAt:"2026-01-01",updatedAt:"2026-01-01"};
const spouse:ProfileDto={...self,id:"123e4567-e89b-42d3-a456-426614174001",label:"테스트 배우자",relationshipType:"spouse",birthDate:"1992-05-20",gender:"여성"};
const legacy:ProfileDto={...self,id:"123e4567-e89b-42d3-a456-426614174002",label:"시간 미확인",relationshipType:"other",birthTimeKnown:null};
function Harness(){
 const [mode,setMode]=useState<"guest"|"member">("guest");
 const [product,setProduct]=useState("wealth");
 const [edited,setEdited]=useState(false);
 const model=buildConversionDesignModel(product)!;
 return <main className="mx-auto w-full max-w-[760px] min-w-0 p-4 text-[#382052]">
  <h1 className="text-xl font-bold">운보다 격리 브라우저 검사</h1>
  <p>합성 정보 전용 · 운영 서버 및 결제 연결 없음</p>
  <nav className="flex flex-wrap gap-3 py-3"><button type="button" onClick={()=>setMode("guest")}>비회원 시험</button><button type="button" onClick={()=>setMode("member")}>회원 시험</button><button type="button" onClick={()=>setProduct("wealth")}>재물운 시험</button><button type="button" onClick={()=>setProduct("daeun-current")}>대운 시험</button><button type="button" onClick={()=>setEdited(v=>!v)}>프로필 변경 시험</button></nav>
  {mode==="guest"?<ConversionBirthInput key={product} productId={product}/>:<ConversionMemberProfileInput key={product} productId={product} profiles={[edited?{...self,birthDate:"1990-01-16",updatedAt:"2026-01-02"}:self,spouse,legacy]}/>}
  <div className="mt-5"><ConversionLockedTopics model={model}/></div>
  <ConversionPurchaseBar amount={model.amount}/>
 </main>;
}
createRoot(document.getElementById("root")!).render(<Harness/>);
