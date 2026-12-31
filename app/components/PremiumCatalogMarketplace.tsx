"use client";
import ProductPrice from "@/app/components/ProductPrice";

import { useEffect, useId, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import NewYearTeacherCard from "@/app/components/NewYearTeacherCard";
import EditorialProductCover from "@/app/components/EditorialProductCover";
import { getEditorialProductCover } from "@/app/lib/editorialProductCover";
import { getWealthStorefrontCopy } from "@/app/lib/wealthStorefrontCopy";
import { PREMIUM_PRODUCT_PHOTOS } from "@/app/lib/premiumProductPhotos";
import type { PremiumCatalogCategoryGroup } from "@/app/lib/premiumCatalog";
import type { PremiumProductDefinition } from "@/app/lib/premiumProductRegistry";
import type { PremiumAnalysisProductState } from "@/app/lib/premiumAnalysisNavigation";
import { getPaidAnalysisTopicConfig, getLaunchProductIds } from "@/app/lib/paidAnalysisTopicConfig";
import { getReadablePaidQuestion } from "@/app/lib/premiumQuestionDisplay";
import { getProductPricing } from "@/app/lib/productPricing";
import PremiumProductDetail from "@/app/components/PremiumProductDetail";
import WealthTeacherCard from "@/app/components/WealthTeacherCard";
import TopicTeacherCard from "@/app/components/TopicTeacherCard";
import {ConversionPilotCatalog} from "@/app/components/purchaseConversion/ConversionPilotCatalog";
import {buildConversionDesignModel} from "@/app/lib/purchaseConversion/designModel";
import StructuredData from "@/app/components/StructuredData";
import {buildPublicTopicCatalogStructuredData} from "@/app/lib/publicTopicCatalogStructuredData";

type Mode = "topic" | "period";
type Props = {
  topicGroups: readonly PremiumCatalogCategoryGroup[];
  periodProducts: readonly PremiumProductDefinition[];
  mode: Mode;
  separateCatalog?: boolean;
  onModeChange: (mode: Mode) => void;
  selectedCategory: string | null;
  onSelectCategory: (category: string) => void;
  selectedProductId: string | null;
  onSelectProduct: (productId: string | null) => void;
  profileId?: string;
  stateByProductId: ReadonlyMap<string, PremiumAnalysisProductState>;
  savedProductIds: ReadonlySet<string>;
  recommendedIdSet: ReadonlySet<string>;
};

const COLORS: Record<string, {start:string;end:string;dark:string;light:string}> = {
  money: {start:"#fff8e7", end:"#dfceff",dark:"#9d7128",light:"#f7dd91"},
  career: {start:"#f2f4ff",end:"#d9c8ff",dark:"#6656b1",light:"#f3d3a1"},
  business: {start:"#fff5f0",end:"#ddccff",dark:"#9e654f",light:"#f4cf95"},
  growth: {start:"#f4fff9",end:"#dacfff",dark:"#458779",light:"#d6edab"},
  health: {start:"#f0fff9",end:"#d8d2ff",dark:"#3c877e",light:"#bde8c6"},
  social: {start:"#fff5fa",end:"#dcd2ff",dark:"#a06a91",light:"#f3c7da"},
  relationship: {start:"#fff5fb",end:"#e1c9ff",dark:"#ae6196",light:"#f4c0d4"},
  period: {start:"#fbf7ff",end:"#e5d6ff",dark:"#795bb6",light:"#f6d9a2"},
};
const STATUS: Record<PremiumAnalysisProductState,string> = {
  not_purchased:"",
  none:"구매 완료",
  generating:"분석 중",
  completed:"리포트 완료",
  failed:"생성 재시도",
};
/** Short artwork labels are marketing-facing; official question/title and checkout stay unchanged. */
const STUDY_THUMBNAIL_TITLES: Readonly<Record<string,string>> = {
  "study-learning-strategy": "공부법 찾기",
  "study-exam-preparation": "시험 준비",
  "study-focus-routine": "집중 루틴",
  "study-credential-decision": "자격증 도전",
};
const BUSINESS_THUMBNAIL_TITLES: Readonly<Record<string,string>> = {
  "business-startup-readiness": "창업 준비",
  "business-expansion-control": "사업 확장",
  "business-client-relationship": "고객 관계",
  "business-team-management": "팀 운영",
};
const HEALTH_THUMBNAIL_TITLES: Readonly<Record<string,string>> = {
  "health-energy-recovery": "에너지 회복",
  "health-sleep-rhythm": "수면 리듬",
  "health-stress-regulation": "스트레스 조절",
  "health-burnout-risk": "과부하 점검",
  "health-habit-continuity": "생활 습관",
  "health-body-signal-review": "몸의 신호",
};
const MONEY_THUMBNAIL_TITLES: Readonly<Record<string,string>> = {
  "wealth": "재물 흐름",
  "money-wealth-accumulation": "돈 모으기",
  "money-leak-risk": "새는 돈 점검",
  "money-saving-discipline": "저축 습관",
  "money-income-stability": "수입 안정",
  "money-debt-repayment": "상환 부담",
  "money-emergency-buffer": "비상자금",
  "money-shared-finance": "공동 재정",
  "money-contract-commitment": "계약 전 점검",
  "money-spending-decision": "큰 지출 판단",
};
const CAREER_THUMBNAIL_TITLES: Readonly<Record<string,string>> = {
  "career": "직업 방향",
  "career-job-change": "이직 고민",
  "career-job-fit": "업무 적성",
  "career-specialization": "전문성 강화",
  "career-promotion-readiness": "승진 준비",
  "career-workplace-adaptation": "직장 적응",
  "career-leadership-readiness": "리더십 역량",
  "career-freelance-transition": "프리랜서 전환",
  "career-workload-recovery": "업무 과부하",
  "career-workplace-relationships": "직장 관계",
};
const SOCIAL_THUMBNAIL_TITLES: Readonly<Record<string,string>> = {
  "relationship-friendship": "친구 관계",
  "relationship-family-role": "가족 역할",
  "social-helper": "도움과 신뢰",
  "social-conflict": "대인 갈등",
  "social-network-expansion": "새 인맥 만들기",
};
const RELATIONSHIP_THUMBNAIL_TITLES: Readonly<Record<string,string>> = {
  "relationship": "연애·관계",
  "relationship-long-distance": "장거리 연애",
  "relationship-unrequited": "짝사랑 고민",
  "relationship-current": "현재 관계",
  "relationship-new-connection": "새 인연 만나기",
  "relationship-marriage": "결혼 준비",
  "relationship-partner-pattern": "상대 선택",
  "relationship-conflict": "연애 갈등",
  "relationship-boundary": "거리 조절",
  "relationship-reunion": "재회 판단",
  "relationship-intimacy": "친밀감 속도",
};

/** Period storefront artwork uses the same first-party 4:3 photo crop and short label as topic cards. */
const PERIOD_THUMBNAIL_TITLES: Readonly<Record<string,string>> = {
  "monthly-current": "이번달 운",
  "monthly-next": "다음달 운",
  "yearly-current": "올해 흐름",
  "annual-next": "내년 운",
  "annual-3years": "향후 3년",
  "monthly-12months": "앞으로 12개월",
  "daeun-current": "10년 흐름",
  "lifetime-overview": "평생운",
};


function getKstNextYear(): number {
  return Number(new Intl.DateTimeFormat("en-US",{timeZone:"Asia/Seoul",year:"numeric"}).format(new Date()))+1;
}

const LAUNCHED_CUSTOMER_FIRST_IDS = new Set(getLaunchProductIds());

function money(productId:string) {
  return <ProductPrice price={getProductPricing(productId)}/>;
}
function stableIndex(value:string) {
  let h=7;
  for(const ch of value) h=(h*31+ch.charCodeAt(0))>>>0;
  return h%4;
}

/** Self-contained first-party SVG artwork, never third-party image tracking or copyrighted marketplace thumbnails. */
function CatalogArt({category,seed,wide=false}:{category:string;seed:string;wide?:boolean}) {
  const id=useId().replace(/:/g,"");
  const c=COLORS[category]??COLORS.period;
  const v=stableIndex(seed);
  const shift=[0,12,-12,20][v];
  const fill="url(#fill-"+id+")";
  const shine="url(#shine-"+id+")";
  return (
    <svg viewBox="0 0 480 270" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="h-full w-full">
      <defs>
        <linearGradient id={"fill-"+id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={c.start}/><stop offset="100%" stopColor={c.end}/>
        </linearGradient>
        <linearGradient id={"shine-"+id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fff9df"/><stop offset="55%" stopColor="#f8d58a"/><stop offset="100%" stopColor="#bd8f47"/>
        </linearGradient>
        <radialGradient id={"glow-"+id}><stop offset="0%" stopColor="#fff" stopOpacity=".92"/><stop offset="100%" stopColor="#fff" stopOpacity="0"/></radialGradient>
      </defs>
      <rect width="480" height="270" fill={fill}/>
      <circle cx={wide?362:350} cy="44" r="118" fill={"url(#glow-"+id+")"}/>
      <path d="M-30 227C93 138 171 252 273 178S421 113 508 149V280H-30Z" fill="#fff" opacity=".4"/>
      <path d="M-30 250C96 171 189 270 308 188S437 164 508 191V290H-30Z" fill="#fff" opacity=".23"/>
      <path d="M42 104C138 3 309 6 416 88" stroke="#f8d991" strokeWidth="3.5" opacity=".8" fill="none"/>
      <path d="M53 103C159 8 311 13 409 91" stroke="#fff" strokeWidth="1" opacity=".9" fill="none"/>
      <g opacity=".84" fill="#fff5ce">
        <path d={"M"+(66+shift)+" 52l5 11 11 5-11 5-5 11-5-11-11-5 11-5Z"}/>
        <path d="M415 160l3 7 7 3-7 3-3 7-3-7-7-3 7-3Z"/>
        <circle cx="405" cy="43" r="3"/><circle cx="124" cy="28" r="2"/>
      </g>
      <g transform={"translate("+shift+" 0)"} strokeLinecap="round" strokeLinejoin="round">
        {category==="money" ? (
          <g>
            <ellipse cx="249" cy="208" rx="121" ry="19" fill="#84599e" opacity=".13"/>
            {[0,1,2,3].map((i)=><g key={i}>
              <rect x={157+i*45} y={174-i*24} width="34" height={38+i*24} rx="9" fill={shine} stroke="#e6b95d" strokeWidth="2"/>
              {[0,1,2].map(j=><path key={j} d={"M"+(159+i*45)+" "+(189-i*20+j*9)+"h30"} stroke="#fff7db" strokeWidth="2" opacity=".8"/>)}
              <ellipse cx={174+i*45} cy={174-i*24} rx="17" ry="7" fill="#fff3bd" stroke="#ce9a48" strokeWidth="2"/>
            </g>)}
            <circle cx="275" cy="202" r="31" fill={shine} stroke="#c9964e" strokeWidth="3"/>
            <circle cx="275" cy="202" r="19" fill="none" stroke="#fff9df" strokeWidth="3"/>
            <path d="M267 202h16m-8-8v16" stroke="#a8763a" strokeWidth="3"/>
          </g>
        ):null}
        {category==="growth" ? (
          <g>
            <path d="M126 184q51-24 99 5v48q-48-28-99-5Zm99 5q53-31 110-5v48q-56-22-110 5Z" fill="#fff9ef" stroke="#a88dcc" strokeWidth="4"/>
            <path d="M225 190v47m-81-40q30-11 62 2m38 0q34-12 69-3" fill="none" stroke="#d4b4cf" strokeWidth="3"/>
            <path d="M225 182v-46" stroke="#648e69" strokeWidth="6"/>
            <path d="M226 150q-58-2-53-45 37-4 53 45Zm3-13q1-42 47-42 0 37-47 42Z" fill="#8ac395" stroke="#549c80" strokeWidth="3"/>
            <circle cx="229" cy="109" r="10" fill="#f7d390" opacity=".7"/>
          </g>
        ):null}
        {category==="health" ? (
          <g>
            <ellipse cx="233" cy="226" rx="91" ry="15" fill="#8b77a5" opacity=".14"/>
            <path d="M169 135h141v62q-4 29-32 29h-79q-30-1-30-29Z" fill="#fff" opacity=".83" stroke="#b2d5cb" strokeWidth="4"/>
            <path d="M310 145q48-7 44 30t-46 25" fill="none" stroke="#b2d5cb" strokeWidth="8"/>
            <path d="M196 132q-10-20 6-30m42 30q-10-20 6-30" stroke="#f4c778" strokeWidth="4" fill="none"/>
            <path d="M215 184q-36-35-1-65 25 20 1 65Zm21 0q2-40 43-51-3 37-43 51Z" fill="#8bcbb4" stroke="#5c9d94" strokeWidth="3"/>
          </g>
        ):null}
        {category==="relationship" ? (
          <g>
            <path d="M237 219C149 165 145 128 178 110q34-17 59 18 25-36 60-18 53 32-60 109Z" fill="#ffe2ee" stroke="#c98da9" strokeWidth="5"/>
            <path d="M237 210C170 163 170 143 190 127q24-14 47 18 23-32 48-18 37 25-48 83Z" fill="none" stroke="#fff" strokeWidth="4" opacity=".85"/>
            <circle cx="183" cy="123" r="8" fill="#f8d79c"/><circle cx="296" cy="123" r="8" fill="#f8d79c"/>
          </g>
        ):null}
        {category==="social" ? (
          <g>
            <path d="M142 222v-16q0-31 37-36h127q38 7 38 36v16" fill="#f7e5fc" stroke="#b98db3" strokeWidth="5"/>
            <circle cx="175" cy="149" r="26" fill="#ffe7d5" stroke="#b78c9f" strokeWidth="4"/>
            <circle cx="304" cy="149" r="26" fill="#ffe7d5" stroke="#b78c9f" strokeWidth="4"/>
            <path d="M186 220v-27q0-35 54-42 54 7 54 42v27" fill="#fff9ff" stroke="#ae8ac4" strokeWidth="5"/>
            <circle cx="240" cy="119" r="34" fill="#ffe5d8" stroke="#ae8ac4" strokeWidth="5"/>
            <path d="M191 102q14-28 42-27m32 0q23 2 35 22" fill="none" stroke="#f5d58b" strokeWidth="4"/>
          </g>
        ):null}
        {category==="career" ? (
          <g>
            <rect x="145" y="115" width="191" height="109" rx="17" fill="#fff9f1" stroke="#b5a0d3" strokeWidth="5"/>
            <rect x="204" y="98" width="73" height="26" rx="11" fill="none" stroke="#aa8ccd" strokeWidth="6"/>
            <path d="M145 162q92 62 191 0" fill="none" stroke="#c4a6d9" strokeWidth="5"/>
            <rect x="225" y="159" width="32" height="24" rx="5" fill={shine} stroke="#bd9155" strokeWidth="2"/>
            <path d="M300 107l33-41m-3 25 3-25-25 3" stroke="#c9a057" strokeWidth="6" fill="none"/>
          </g>
        ):null}
        {category==="business" ? (
          <g>
            <path d="M131 218h218" stroke="#9f8cc4" strokeWidth="5"/>
            {[38,61,90,125].map((h,i)=><rect key={i} x={149+i*49} y={216-h} width="31" height={h} rx="6" fill={i%2===0?"#bc9ae3":"#f0c47a"} stroke="#fff" strokeWidth="3"/>)}
            <path d="M149 146l64-25 53-15 61-50m-25 0h25v25" fill="none" stroke="#b78a4e" strokeWidth="7"/>
            <circle cx="150" cy="146" r="8" fill="#f8d99a"/><circle cx="213" cy="121" r="8" fill="#f8d99a"/><circle cx="266" cy="106" r="8" fill="#f8d99a"/>
          </g>
        ):null}
        {category==="period" ? (
          <g>
            <circle cx="236" cy="160" r="77" fill="#fffdf8" stroke="#d2b3e9" strokeWidth="8"/>
            <circle cx="236" cy="160" r="63" fill="none" stroke="#f1d295" strokeWidth="4" strokeDasharray="3 12"/>
            <path d="M236 114v51l35 24" stroke="#9074ba" strokeWidth="8" fill="none"/>
            <circle cx="236" cy="160" r="8" fill="#d2a668"/>
            <path d="M319 87q30-8 51 15" stroke="#d3a35e" strokeWidth="5" fill="none"/>
            <path d="M369 87v15h-17" stroke="#d3a35e" strokeWidth="5" fill="none"/>
          </g>
        ):null}
      </g>
      <path d="M19 249q98-26 198-2 139-17 246-9" fill="none" stroke="#fff" strokeWidth="2" opacity=".64"/>
      <rect x="0" y="0" width="480" height="270" fill="#fff" opacity={wide?".03":".01"}/>
    </svg>
  );
}

/** Replaces shared icon art with product-meaningful photography where vetted imagery exists.
 * A failed remote asset gracefully falls back to the original first-party art. */
function ProductArtwork({category,productId,wide=false}: {category:string;productId:string;wide?:boolean}) {
  const photo=PREMIUM_PRODUCT_PHOTOS[productId];
  const [photoUnavailable,setPhotoUnavailable]=useState(false);
  useEffect(()=>{setPhotoUnavailable(false);},[productId]);
  if(!photo || photoUnavailable) return <CatalogArt category={category} seed={productId} wide={wide}/>;
  return <Image
    src={photo.src}
    alt={photo.alt}
    fill
    unoptimized
    sizes={wide?"(max-width: 640px) 90vw, 180px":"(max-width: 640px) 116px, 132px"}
    className={category==="period" ? "object-contain object-center" : "object-cover object-center"}
    loading="lazy"
    onError={()=>setPhotoUnavailable(true)}
  />;
}

/** Pilot covers already include their own title; keep them uncropped and serve optimized sizes. */
function WealthCover({productId,title}:{productId:string;title:string}) {
  const [failed,setFailed]=useState(false);
  useEffect(()=>setFailed(false),[productId]);
  if(failed) return <><ProductArtwork category="money" productId={productId}/><span className="absolute inset-x-0 bottom-0 bg-black/70 p-2 text-sm font-bold text-white">{title}</span></>;
  return <Image src={`/images/generated-covers/approved-v2/${productId}.webp`} alt={title+" 재물운 썸네일"} fill sizes="(max-width: 640px) 44vw, (max-width: 1024px) 22vw, 240px" quality={75} className="object-contain object-center" loading="lazy" onError={()=>setFailed(true)}/>;
}

type ReviewSummary = {count:number;averageRating:number|null};
const reviewCache=new Map<string,ReviewSummary|null>();
function VerifiedRating({productId}:{productId:string}) {
  const [summary,setSummary]=useState<ReviewSummary|null>(reviewCache.get(productId)??null);
  useEffect(()=>{
    let live=true;
    if(reviewCache.has(productId)){setSummary(reviewCache.get(productId)??null);return()=>{live=false;};}
    void fetch("/api/reviews?productId="+encodeURIComponent(productId),{cache:"no-store"})
      .then(async r=>r.ok?await r.json() as {summary?:ReviewSummary}:null)
      .then(data=>{
        if(!live)return;
        const next=data?.summary??null;
        reviewCache.set(productId,next);setSummary(next);
      }).catch(()=>undefined);
    return()=>{live=false;};
  },[productId]);
  if(!summary || summary.count<=0 || summary.averageRating===null) return null;
  return <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#7b547f]" aria-label={"구매 인증 후기 "+summary.averageRating.toFixed(1)+"점, "+summary.count+"개"}>
    <span aria-hidden="true" className="text-[#d59e39]">★</span>{summary.averageRating.toFixed(1)} <span className="text-[#877995]">({summary.count})</span>
  </span>;
}

/** Public catalog navigation is an actual anchor; embedded result selection stays a button. */
function TopicProductCard({href,onSelect,children,...props}:{href?:string;onSelect:()=>void;children:ReactNode;className:string;"aria-label":string;"data-wealth-cover"?:string;"data-standard-cover"?:string}) {
  return href ? <Link href={href} prefetch={false} {...props}>{children}</Link> : <button type="button" onClick={onSelect} {...props}>{children}</button>;
}

// Compact content-width mobile chips wrap without hiding any catalog choices.
const MOBILE_CATALOG_CHOICES_CLASS = "flex flex-wrap items-start gap-1.5 pb-2";
const MOBILE_CATALOG_SWITCH_CLASS = "mb-2.5 inline-flex min-h-10 w-36 max-w-full items-center justify-center rounded-xl border border-[#e5d7f5] bg-white px-3 text-center text-sm font-bold text-[#69449c]";
function mobileCatalogChoiceClass(active: boolean) {
  return "inline-flex min-h-10 min-w-0 max-w-full items-center justify-center rounded-full border px-2.5 py-1.5 text-center text-xs font-bold leading-4 whitespace-normal break-keep " +
    (active ? "border-[#ad84e8] bg-[#edddff] text-[#542d91]" : "border-[#e5d7f5] bg-white text-[#756384]");
}

export default function PremiumCatalogMarketplace({
  topicGroups,periodProducts,mode,onModeChange,selectedCategory,onSelectCategory,selectedProductId,
  onSelectProduct,profileId,stateByProductId,savedProductIds,recommendedIdSet,separateCatalog=false,
}:Props) {
  const router = useRouter();
  const defaultGroup=topicGroups.find(g=>g.category==="money")??topicGroups[0];
  const currentGroup=topicGroups.find(g=>g.category===selectedCategory)??defaultGroup;
  const selected=mode==="topic"
    ? currentGroup?.products.find(p=>p.id===selectedProductId)
    : periodProducts.find(p=>p.id===selectedProductId);
  const isPeriod=mode==="period";
  const headerTitle=isPeriod?"기간별 분석":(currentGroup?.label??"주제별 분석");
  const nextYear=getKstNextYear();
  const publicDetailHref=(id:string)=>"/paid-analysis/"+encodeURIComponent(id)+(profileId?"?profileId="+encodeURIComponent(profileId):"");
  // New-year fortune has its own storefront entry; do not append it to the period catalog.
  const publicModels=(isPeriod?periodProducts:currentGroup?.products??[]).flatMap(product=>{
    const model=buildConversionDesignModel(product.id,product.id==="new-year-fortune"?nextYear:undefined);
    return model?[{model,href:publicDetailHref(product.id)}]:[];
  });
  const publicMeta=(model:{id:string})=><div className="flex flex-wrap items-center gap-2 text-xs">{recommendedIdSet.has(model.id)?<span className="font-bold text-[#6c3ab7]">내 추천</span>:null}{stateByProductId.get(model.id)&&stateByProductId.get(model.id)!=="not_purchased"?<span className="font-bold text-[#5b4481]">{STATUS[stateByProductId.get(model.id)!]}</span>:null}<VerifiedRating productId={model.id}/></div>;
  const publicListReady=separateCatalog&&publicModels.length>0&&publicModels.length===(isPeriod?periodProducts.length:currentGroup?.products.length);
  const publicTopicList=separateCatalog&&!profileId&&!isPeriod&&!selected&&currentGroup
    ? buildPublicTopicCatalogStructuredData(currentGroup) : null;

  const chooseTopic=(category:string)=>{
    if(mode!=="topic")onModeChange("topic");
    onSelectCategory(category);
  };
  const choosePeriod=(id:string)=>{
    if (separateCatalog) { router.push(`/period-analysis?productId=${encodeURIComponent(id)}${profileId ? `&profileId=${encodeURIComponent(profileId)}` : ""}`); return; }
    if(mode!=="period")onModeChange("period");
    onSelectProduct(id);
  };
  return <section id="premium-analysis" aria-label="심층분석 상품 찾기" className="py-5 sm:py-7">
    <div className="min-w-0">
        <div className="mb-3 lg:hidden" aria-label="모바일 심층분석 카테고리">
          {separateCatalog ? <Link href={`${isPeriod ? "/deep-analysis" : "/period-analysis"}${profileId ? `?profileId=${encodeURIComponent(profileId)}` : ""}`} data-mobile-catalog-switch className={MOBILE_CATALOG_SWITCH_CLASS}>{isPeriod ? "심층 분석 보기" : "기간별 분석 보기"}</Link> : null}
          {!separateCatalog || !isPeriod ? <><p className="mb-2 text-xs font-black text-[#69449c]">주제별 분석</p>
          <div data-mobile-catalog-choices="topic" role="group" aria-label="주제별 분석 선택" className={MOBILE_CATALOG_CHOICES_CLASS}>
            {topicGroups.map(group=>{
              const active=mode==="topic"&&currentGroup?.category===group.category;
              const className=mobileCatalogChoiceClass(active);
              return separateCatalog?<Link key={group.category} href={`/deep-analysis?category=${encodeURIComponent(group.category)}${profileId?"&profileId="+encodeURIComponent(profileId):""}`} prefetch={false} aria-current={active?"page":undefined} className={className}>{group.label}</Link>:<button key={group.category} type="button" aria-pressed={active} onClick={()=>chooseTopic(group.category)} className={className}>{group.label}</button>;
            })}
          </div>
          </> : null}
          {!separateCatalog || isPeriod ? <><p className="mb-2 mt-1 text-xs font-black text-[#69449c]">기간별 분석</p>
          <div data-mobile-catalog-choices="period" role="group" aria-label="기간별 분석 선택" className={MOBILE_CATALOG_CHOICES_CLASS}>
            {periodProducts.map(product=><button key={product.id} type="button" aria-pressed={isPeriod&&selectedProductId===product.id} onClick={()=>choosePeriod(product.id)} className={mobileCatalogChoiceClass(isPeriod&&selectedProductId===product.id)}>{product.title}</button>)}
          </div></> : null}
        </div>

        {selected ? (
          <div data-premium-detail-active="true" className="overflow-hidden rounded-[1.8rem] border border-[#e7daf8] bg-white shadow-[0_15px_40px_rgba(90,57,152,.08)]">
            <div className="flex items-center justify-between gap-3 border-b border-[#f0e8f9] px-5 py-4 sm:px-6">
              {separateCatalog && isPeriod ? <Link href={profileId ? `/period-analysis?profileId=${encodeURIComponent(profileId)}` : "/period-analysis"} className="rounded-full border border-[#e1d2f4] px-4 py-2 text-xs font-bold text-[#69449e]">상품 목록</Link> : <button type="button" onClick={()=>onSelectProduct(null)} className="rounded-full border border-[#e1d2f4] px-4 py-2 text-xs font-bold text-[#69449e] hover:bg-[#f6efff]">{LAUNCHED_CUSTOMER_FIRST_IDS.has(selected.id) ? (isPeriod ? "기간 선택" : "상품 목록") : <>← {isPeriod?"기간 선택":"상품 목록"}</>}</button>}
              <span className="text-xs font-semibold text-[#9a88aa]">{isPeriod?"기간별 분석":currentGroup?.label}</span>
            </div>
            {!LAUNCHED_CUSTOMER_FIRST_IDS.has(selected.id) ? (
            <div className={"grid gap-4 bg-[linear-gradient(130deg,#ffffff,#f8f0ff)] p-5 sm:items-center sm:p-6 "+(isPeriod?"sm:grid-cols-[216px_1fr]":"sm:grid-cols-[180px_1fr]")}>
              <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-white/80 shadow-[0_10px_25px_rgba(107,75,163,.13)]">
                <ProductArtwork category={isPeriod?"period":(currentGroup?.category??"period")} productId={selected.id} wide/>
                {isPeriod && PERIOD_THUMBNAIL_TITLES[selected.id] ? (
                  <div className="pointer-events-none absolute inset-0 flex items-end bg-gradient-to-t from-black/80 via-black/10 to-transparent p-3">
                    <span className="text-[17px] font-extrabold leading-tight text-white drop-shadow-[0_2px_5px_rgba(0,0,0,0.85)]">
                      {PERIOD_THUMBNAIL_TITLES[selected.id]}
                    </span>
                  </div>
                ) : null}
                {isPeriod && selected.id==="annual-next" ? (
                  <span aria-label={"내년 운 연도 "+nextYear+"년"} className="pointer-events-none absolute right-2 top-2 z-20 rounded-lg border border-white/90 bg-white/95 px-2.5 py-1 text-xs font-black tracking-tight text-[#593a82] shadow-[0_3px_10px_rgba(53,33,75,0.15)]">{nextYear}년</span>
                ) : null}
              </div>
              <div>
                <p className="text-xs font-bold text-[#8b57bf]">{isPeriod?"기간별":"주제별"} · 심층분석</p>
                <h2 className="mt-2 text-xl font-black leading-snug text-[#2b1646] sm:text-2xl">{selected.title}</h2>
                <p className="mt-2 text-sm leading-6 text-[#645571]">{getReadablePaidQuestion(selected.id, (isPeriod?selected.purchaseDecision?.primaryQuestion:getPaidAnalysisTopicConfig(selected.id)?.purchaseDecision?.decisionQuestion) ?? selected.title)}</p>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <span className="text-lg font-black text-[#3a2059]">{money(selected.id)}</span>
                  <VerifiedRating productId={selected.id}/>
                </div>
              </div>
            </div>
            ) : null}
            <div className={LAUNCHED_CUSTOMER_FIRST_IDS.has(selected.id) ? "p-0" : "p-3 sm:p-5"}>
              <PremiumProductDetail
                key={selected.id}
                product={selected}
                state={stateByProductId.get(selected.id)??"not_purchased"}
                profileId={profileId}
                onClear={()=>onSelectProduct(null)}
                isSaved={savedProductIds.has(selected.id)}
                publicConversionDesign={separateCatalog}
                conversionDetailHref={publicDetailHref(selected.id)}
              />
            </div>
          </div>
        ) : !isPeriod && currentGroup ? (
          <div>
            {publicTopicList ? <StructuredData data={publicTopicList}/> : null}
            {currentGroup.category === "money" ? <WealthTeacherCard variant="list" /> : null}
            {currentGroup.category !== "money" ? <TopicTeacherCard category={currentGroup.category} variant="list" /> : null}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#e9dcf5] pb-4">
              <div>
                <p className="text-xs font-bold text-[#9265b6]">주제별 심층분석</p>
                <h2 className="mt-1 text-xl font-black text-[#2b1646]">{headerTitle}</h2>
              </div>
              <span className="rounded-full bg-white px-3 py-1.5 text-xs font-bold text-[#7148a2]">{currentGroup.products.length}개 상품</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {currentGroup.products.map(product=>{
                const config=getPaidAnalysisTopicConfig(product.id);
                const question=config?.purchaseDecision?.decisionQuestion;
                const state=stateByProductId.get(product.id)??"not_purchased";
                const thumbnailTitle=STUDY_THUMBNAIL_TITLES[product.id] ?? BUSINESS_THUMBNAIL_TITLES[product.id] ?? HEALTH_THUMBNAIL_TITLES[product.id] ?? MONEY_THUMBNAIL_TITLES[product.id] ?? CAREER_THUMBNAIL_TITLES[product.id] ?? SOCIAL_THUMBNAIL_TITLES[product.id] ?? RELATIONSHIP_THUMBNAIL_TITLES[product.id];
                const wealthCopy = getWealthStorefrontCopy(product.id);
                if(currentGroup.category==="money" && Object.prototype.hasOwnProperty.call(MONEY_THUMBNAIL_TITLES,product.id) && wealthCopy) return (
                  <TopicProductCard key={product.id} href={separateCatalog?publicDetailHref(product.id):undefined} onSelect={()=>onSelectProduct(product.id)} data-wealth-cover={product.id} className="group grid grid-cols-[minmax(0,42%)_minmax(0,1fr)] sm:grid-cols-[minmax(0,44%)_minmax(0,1fr)] items-center gap-2.5 sm:gap-3 rounded-[1.3rem] border border-[#eadff5] bg-white p-3 text-left shadow-sm transition hover:border-[#c49be8] hover:shadow-md focus-visible:ring-2 focus-visible:ring-[#9164d1]" aria-label={product.title+" 상세 정보 보기"}>
                    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-[#211b32]">
                      <WealthCover productId={product.id} title={wealthCopy.title}/>
                    </div>
                    <div className="flex h-full min-w-0 flex-col justify-center gap-1.5">
                      <p className="break-keep text-xs font-bold text-[#8054ad]">{wealthCopy.title}</p>
                      <h3 className="break-keep text-sm font-extrabold leading-snug text-[#302044] group-hover:text-[#753aba] sm:text-[16px]">{getReadablePaidQuestion(product.id,question??product.title)}</h3>
                      <p data-wealth-intro className="break-keep text-xs leading-relaxed text-[#6c6079] sm:text-[13px]">{wealthCopy.intro}</p>
                      <div className="flex flex-wrap items-center gap-1">
                        {recommendedIdSet.has(product.id)?<span className="rounded bg-[#f0e7ff] px-1.5 py-0.5 text-[10px] font-bold text-[#6c3ab7]">내 추천</span>:null}
                        {state!=="not_purchased"?<span className="rounded bg-[#f4effa] px-1.5 py-0.5 text-[10px] font-bold text-[#5b4481]">{STATUS[state]}</span>:null}
                      </div>
                      <div className="mt-auto flex flex-wrap items-center justify-between gap-1 pt-1">
                        <VerifiedRating productId={product.id}/>
                        <span className="text-sm font-black text-[#372049]">{money(product.id)}</span>
                      </div>
                    </div>
                  </TopicProductCard>
                );
                const editorial = getEditorialProductCover(product.id);
                if(editorial && editorial.category===currentGroup.category) return (
                  <TopicProductCard key={product.id} href={separateCatalog?publicDetailHref(product.id):undefined} onSelect={()=>onSelectProduct(product.id)} data-standard-cover={product.id} className="group grid grid-cols-[minmax(0,42%)_minmax(0,1fr)] sm:grid-cols-[minmax(0,44%)_minmax(0,1fr)] items-center gap-2.5 sm:gap-3 rounded-[1.3rem] border border-[#eadff5] bg-white p-3 text-left shadow-sm transition hover:border-[#c49be8] hover:shadow-md focus-visible:ring-2 focus-visible:ring-[#9164d1]" aria-label={editorial.title+" 상세 정보 보기"}>
                    <div className="relative w-full overflow-hidden rounded-xl"><EditorialProductCover productId={product.id}/></div>
                    <div className="flex h-full min-w-0 flex-col justify-center gap-1.5">
                      <p className="break-keep text-xs font-bold text-[#8054ad]">{editorial.title}</p>
                      <h3 className="break-keep text-sm font-extrabold leading-snug text-[#302044] group-hover:text-[#753aba] sm:text-[16px]">{getReadablePaidQuestion(product.id,question??product.title)}</h3>
                      <p className="break-keep text-xs leading-relaxed text-[#6c6079] sm:text-[13px]">{editorial.intro}</p>
                      <div className="flex flex-wrap items-center gap-1">
                        {recommendedIdSet.has(product.id)?<span className="rounded bg-[#f0e7ff] px-1.5 py-0.5 text-[10px] font-bold text-[#6c3ab7]">내 추천</span>:null}
                        {state!=="not_purchased"?<span className="rounded bg-[#f4effa] px-1.5 py-0.5 text-[10px] font-bold text-[#5b4481]">{STATUS[state]}</span>:null}
                      </div>
                      <div className="mt-auto flex flex-wrap items-center justify-between gap-1 pt-1"><VerifiedRating productId={product.id}/><span className="text-sm font-black text-[#372049]">{money(product.id)}</span></div>
                    </div>
                  </TopicProductCard>
                );
                return <TopicProductCard key={product.id} href={separateCatalog?publicDetailHref(product.id):undefined} onSelect={()=>onSelectProduct(product.id)} className="group grid min-h-[148px] grid-cols-[116px_minmax(0,1fr)] gap-3 rounded-[1.3rem] border border-[#eadff5] bg-white p-3 text-left shadow-[0_9px_25px_rgba(110,76,165,.07)] transition hover:-translate-y-0.5 hover:border-[#c49be8] hover:shadow-[0_14px_30px_rgba(110,76,165,.14)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9164d1] sm:grid-cols-[132px_minmax(0,1fr)]" aria-label={product.title+" 상세 정보 보기"}>
                  <div className="relative min-h-[122px] overflow-hidden rounded-xl bg-[#f8f1ff]">
                    <ProductArtwork category={currentGroup.category} productId={product.id}/>
                    {thumbnailTitle ? (
                      <>
                        <div className="pointer-events-none absolute inset-0 z-10 flex items-end bg-gradient-to-t from-black/85 via-black/20 to-transparent p-2">
                          <span className="line-clamp-2 text-[17px] font-extrabold leading-[1.2] tracking-tight text-white drop-shadow-[0_2px_5px_rgba(0,0,0,0.9)]">{thumbnailTitle}</span>
                        </div>
                        {recommendedIdSet.has(product.id)?<span className="absolute right-1.5 top-1.5 z-20 rounded-md bg-[#6c3ab7] px-1.5 py-1 text-[9px] font-bold text-white shadow">내 추천</span>:null}
                        {state!=="not_purchased"?<span className="absolute right-1.5 top-8 z-20 rounded-md bg-white/95 px-1.5 py-1 text-[9px] font-bold text-[#5b4481] shadow">{STATUS[state]}</span>:null}
                      </>
                    ) : (
                      <>
                        {recommendedIdSet.has(product.id)?<span className="absolute left-1.5 top-1.5 rounded-md bg-[#6c3ab7] px-1.5 py-1 text-[9px] font-bold text-white shadow">내 추천</span>:null}
                        {state!=="not_purchased"?<span className="absolute bottom-1.5 left-1.5 rounded-md bg-white/95 px-1.5 py-1 text-[9px] font-bold text-[#5b4481]">{STATUS[state]}</span>:null}
                      </>
                    )}
                  </div>
                  <div className="flex min-w-0 flex-col gap-1 py-0.5">
                    <p className="line-clamp-1 text-[11px] font-semibold text-[#9265b6]">{product.title}</p>
                    {LAUNCHED_CUSTOMER_FIRST_IDS.has(product.id) ? (
                      <h3 className="line-clamp-3 text-[16px] font-extrabold leading-[1.4] text-[#302044] transition group-hover:text-[#753aba]">{getReadablePaidQuestion(product.id,question??product.title)}</h3>
                    ) : (
                      <h3 className="line-clamp-2 text-[16px] font-extrabold leading-[1.4] text-[#302044] transition group-hover:text-[#753aba]">{getReadablePaidQuestion(product.id,question??product.title)}</h3>
                    )}
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
                      <VerifiedRating productId={product.id}/>
                      <span className="text-sm font-black text-[#372049]">{money(product.id)}</span>
                    </div>
                    
                  </div>
                </TopicProductCard>;
              })}
            </div>
          </div>
        ) : separateCatalog && isPeriod ? (
          <div data-period-product-list>
            <NewYearTeacherCard variant="list" scope="period" />
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#e9dcf5] pb-4">
              <div><p className="text-xs font-bold text-[#9265b6]">기간별 운세 분석</p><h1 className="mt-1 text-xl font-black text-[#2b1646]">어느 시기의 운이 궁금하세요?</h1></div>
              <span className="rounded-full bg-white px-3 py-1.5 text-xs font-bold text-[#7148a2]">{publicListReady?publicModels.length:periodProducts.length}개 상품</span>
            </div>
            {publicListReady?<ConversionPilotCatalog publicStorefront items={publicModels} heading="기간별 분석" category="시기별 흐름" renderMeta={publicMeta}/>:<div className="grid gap-3 sm:grid-cols-2">
              {periodProducts.map(product => {
                const state=stateByProductId.get(product.id)??"not_purchased";
                const editorial = getEditorialProductCover(product.id);
                if(editorial && editorial.category==="period") return (
                  <Link key={product.id} href={publicDetailHref(product.id)} prefetch={false} data-standard-cover={product.id} className="group grid grid-cols-[minmax(0,42%)_minmax(0,1fr)] sm:grid-cols-[minmax(0,44%)_minmax(0,1fr)] items-center gap-2.5 sm:gap-3 rounded-[1.3rem] border border-[#eadff5] bg-white p-3 text-left shadow-sm transition hover:border-[#c49be8] hover:shadow-md focus-visible:ring-2 focus-visible:ring-[#9164d1]" aria-label={editorial.title+" 상세 정보 보기"}>
                    <div className="relative w-full overflow-hidden rounded-xl"><EditorialProductCover productId={product.id}/></div>
                    <div className="flex h-full min-w-0 flex-col justify-center gap-1.5">
                      <p className="break-keep text-xs font-bold text-[#8054ad]">{editorial.title}</p>
                      <h3 className="break-keep text-sm font-extrabold leading-snug text-[#302044] group-hover:text-[#753aba] sm:text-[16px]">{getReadablePaidQuestion(product.id,product.purchaseDecision?.primaryQuestion??product.title)}</h3>
                      <p className="break-keep text-xs leading-relaxed text-[#6c6079] sm:text-[13px]">{editorial.intro}</p>
                      <div className="flex flex-wrap items-center gap-1">
                        {recommendedIdSet.has(product.id)?<span className="rounded bg-[#f0e7ff] px-1.5 py-0.5 text-[10px] font-bold text-[#6c3ab7]">내 추천</span>:null}
                        {state!=="not_purchased"?<span className="rounded bg-[#f4effa] px-1.5 py-0.5 text-[10px] font-bold text-[#5b4481]">{STATUS[state]}</span>:null}
                      </div>
                      <div className="mt-auto flex flex-wrap items-center justify-between gap-1 pt-1"><VerifiedRating productId={product.id}/><span className="text-sm font-black text-[#372049]">{money(product.id)}</span></div>
                    </div>
                  </Link>
                );
                return <Link key={product.id} href={publicDetailHref(product.id)} prefetch={false} className="group grid min-h-[148px] grid-cols-[116px_minmax(0,1fr)] gap-3 rounded-[1.3rem] border border-[#eadff5] bg-white p-3 text-left shadow-[0_9px_25px_rgba(110,76,165,.07)] transition hover:-translate-y-0.5 hover:border-[#c49be8] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9164d1] sm:grid-cols-[132px_minmax(0,1fr)]" aria-label={product.title+" 상세 정보 보기"}>
                  <div className="relative min-h-[122px] overflow-hidden rounded-xl bg-[#f8f1ff]">
                    <ProductArtwork category="period" productId={product.id}/>
                    <div className="pointer-events-none absolute inset-0 z-10 flex items-end bg-gradient-to-t from-black/85 via-black/20 to-transparent p-2"><span className="line-clamp-2 text-[17px] font-extrabold leading-[1.2] text-white">{PERIOD_THUMBNAIL_TITLES[product.id]??product.title}</span></div>
                    {state!=="not_purchased"?<span className="absolute right-1.5 top-1.5 z-20 rounded-md bg-white/95 px-1.5 py-1 text-[9px] font-bold text-[#5b4481]">{STATUS[state]}</span>:null}
                  </div>
                  <div className="flex min-w-0 flex-col gap-1 py-0.5">
                    <p className="line-clamp-1 text-[11px] font-semibold text-[#9265b6]">{product.title}</p>
                    <h3 className="line-clamp-3 text-[16px] font-extrabold leading-[1.4] text-[#302044] group-hover:text-[#753aba]">{getReadablePaidQuestion(product.id,product.purchaseDecision?.primaryQuestion??product.title)}</h3>
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2"><VerifiedRating productId={product.id}/><span className="text-sm font-black text-[#372049]">{money(product.id)}</span></div>
                  </div>
                </Link>;
              })}
            </div>}
          </div>
        ) : (
          <div className="overflow-hidden rounded-[1.7rem] border border-[#e8d8f9] bg-white text-center shadow-sm">
            <div className="h-44"><CatalogArt category="period" seed="time-chooser" wide/></div>
            <div className="px-6 pb-9 pt-5">
              <h2 className="text-xl font-black text-[#2b1646]">어느 시기의 운이 궁금하세요?</h2>
              <p className="mt-2 text-sm leading-7 text-[#665675]">기간을 선택하면 별도의 상품 목록 없이 해당 분석의 상세 정보가 바로 열립니다.</p>
              <p className="mt-3 text-xs text-[#8c72a1]">왼쪽 목록 또는 위 기간 메뉴에서 선택하세요.</p>
            </div>
          </div>
        )}
    </div>
  </section>;
}
