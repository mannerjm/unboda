import {isProfileId} from "../profiles/types";
export type StorePersonalCard={label:string;statusLabel:string;title:string;description:string;primary:string;primaryHref:string;secondary:string;secondaryHref:string};
export type StorePaidSignal={profileId:string;reportStatus:"completed"|"generating"|"failed"|"none"};
export type StoreCreditLot={profile_id:string;purchased_quantity:number;consumed_quantity:number;held_quantity:number;refunded_quantity:number;expired_quantity:number;expires_at:string|null};
export type StoreSignals={paid:readonly StorePaidSignal[];historyProfileId:string|null;lots:readonly StoreCreditLot[];now:number;lookupIncomplete?:boolean};
export function hasUnusedPurchasedLot(profileId:string,lots:readonly StoreCreditLot[],now:number):boolean {
  return lots.some(lot=>{
    if(lot.profile_id!==profileId || (lot.expires_at!==null && !(Date.parse(lot.expires_at)>now)))return false;
    const q=[lot.purchased_quantity,lot.consumed_quantity,lot.held_quantity,lot.refunded_quantity,lot.expired_quantity];
    return q.every(n=>Number.isSafeInteger(n)&&n>=0)&&q[0]-q[1]-q[2]-q[3]-q[4]>0;
  });
}
export function buildStorePersonalCard(input:{kind:string;profileId?:string;profileLabel?:string;freeStatus?:string;signals?:StoreSignals}):StorePersonalCard{
  if(input.kind==="guest")return {label:"처음 방문하셨나요?",statusLabel:"비회원",title:"원하는 운세부터 시작하세요",description:"무료 사주, 맞춤 분석, AI 상담 중 필요한 서비스를 선택해 보세요.",primary:"무료 사주 보기",primaryHref:"/guest-saju",secondary:"로그인",secondaryHref:"/auth/login?returnTo=/"};
  if(!isProfileId(input.profileId))return {label:"내 운보다",statusLabel:"분석 대상 설정",title:input.kind==="no_profiles"?"첫 분석 대상을 등록해 주세요":"분석 대상을 선택해 주세요",description:"등록한 프로필마다 분석과 상담 기록을 따로 관리할 수 있어요.",primary:"프로필 관리",primaryHref:"/mypage",secondary:"상품 둘러보기",secondaryHref:"/deep-analysis"};
  const id=input.profileId, label=input.profileLabel||"현재 분석 대상";
  const sig=input.signals;
  const paid=sig?.paid.filter(p=>p.profileId===id)??[];
  const history=sig?.historyProfileId===id;
  const unused=Boolean(sig&&hasUnusedPurchasedLot(id,sig.lots,sig.now));
  const base={label,secondary:"분석 대상 변경",secondaryHref:"/mypage"};
  // Purchased reports awaiting action take precedence; none of these labels grants access.
  if(paid.some(p=>p.reportStatus==="generating"||p.reportStatus==="none"))return {...base,statusLabel:"리포트 준비 중",title:"구매한 분석을 준비하고 있어요",description:"현재 분석 대상의 리포트 준비 상태를 확인하세요.",primary:"구매한 분석 보기",primaryHref:"/purchased-analyses"};
  if(paid.some(p=>p.reportStatus==="failed"))return {...base,statusLabel:"리포트 확인 필요",title:"구매한 분석 상태를 확인해 주세요",description:"보관함에서 생성 상태와 다시 진행할 수 있는 경로를 확인하세요.",primary:"구매한 분석 확인",primaryHref:"/purchased-analyses"};
  if(history)return {...base,statusLabel:"상담 이용 기록",title:"지난 상담에서 이어서 볼까요?",description:"현재 분석 대상의 상담 기록과 이용 가능한 질문권을 확인해 보세요.",primary:"AI 상담 이어가기",primaryHref:"/ai-consulting",secondary:paid.some(p=>p.reportStatus==="completed")?"구매한 분석":"분석 대상 변경",secondaryHref:paid.some(p=>p.reportStatus==="completed")?"/purchased-analyses":"/mypage"};
  if(unused)return {...base,statusLabel:"질문권 구매 내역",title:"AI 상담을 시작해 볼까요?",description:"현재 분석 대상의 질문권 이용 가능 여부는 상담 화면에서 확인할 수 있어요.",primary:"질문권 및 상담 확인",primaryHref:"/ai-consulting"};
  if(paid.some(p=>p.reportStatus==="completed"))return {...base,statusLabel:"구매한 분석",title:"구매한 리포트를 다시 볼까요?",description:"현재 분석 대상의 완성된 리포트를 읽고 AI 상담도 이용해 보세요.",primary:"구매한 분석 보기",primaryHref:"/purchased-analyses",secondary:"AI 상담",secondaryHref:"/ai-consulting"};
  if(input.kind==="analysis_in_progress")return {...base,statusLabel:"무료 분석 준비 중",title:"무료 분석을 준비하고 있어요",description:"결과가 준비되면 이어서 확인할 수 있어요.",primary:"진행 상태 확인",primaryHref:"/loading?profileId="+id};
  if(input.kind==="analysis_stale"||input.freeStatus==="needs_retry")return {...base,statusLabel:"무료 분석 확인 필요",title:"무료 사주 결과를 다시 확인해 주세요",description:"현재 출생정보에 맞는 분석을 확인할 수 있어요.",primary:"무료 분석 확인",primaryHref:input.freeStatus==="needs_retry"?"/result?profileId="+id:"/saju"};
  if(input.kind==="analysis_complete")return {...base,statusLabel:"무료 사주 이용",title:"궁금한 주제를 더 살펴보세요",description:"무료 결과와 맞춤 분석을 확인할 수 있어요.",primary:"내 무료 사주 보기",primaryHref:"/result?profileId="+id,secondary:"추천 분석",secondaryHref:"/recommendations?profileId="+id};
  return {...base,statusLabel:sig?.lookupIncomplete?"이용 내역 확인":"프로필 등록",title:"내 운보다를 이어가세요",description:"무료 사주, 상품 분석, AI 상담을 원하는 순서대로 선택해 보세요.",primary:"상품 둘러보기",primaryHref:"/deep-analysis",secondary:"AI 상담",secondaryHref:"/ai-consulting"};
}
