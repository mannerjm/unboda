import React from "react";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { getLaunchProductIds } from "../app/lib/paidAnalysisTopicConfig";
import { getCustomerProductCopy } from "../app/lib/customerProductCopy";
import { COMPATIBILITY_GUIDE_SLUGS,getCompatibilityPublicGuide } from "../app/lib/compatibilityPublicGuides";
import { NEW_YEAR_DOMAINS,NEW_YEAR_MONTHS } from "../app/lib/newYearFortune";
import { buildConversionDesignModel } from "../app/lib/purchaseConversion/designModel";
import { ConversionIntroDesign,ConversionPreviewDesign } from "../app/components/purchaseConversion/ConversionDesign";
import { ConversionLegacyStory } from "../app/components/purchaseConversion/ConversionLegacyStory";
const read=(path:string)=>readFileSync(path,"utf8");
function section(s:string,a:string,b:string){const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return s.slice(i,j).trimEnd();}
const legacy=read("app/components/CustomerFirstPremiumDetail.tsx");
const finance=read("app/components/MoneySharedFinancePilotDetail.tsx");
const guide=read("app/special-analysis/compatibility/guide/[slug]/page.tsx");
const snapshot=read("app/components/purchaseConversion/ConversionLegacyStory.tsx");
for(const [source,a,b] of [
  [legacy,"function getCustomerStory(","\n/**\n * The 56"],
  [legacy,"  const seasonalConcerns = [","\n\n  const handleSave"],
  [legacy,'        <section className="py-11 sm:py-14" aria-labelledby="customer-concerns">','        <section className="py-11 sm:py-14" aria-labelledby="customer-ai">'],
  [finance,"const WORRIES = [","\n/** These are customer-facing labels"],
  [finance,'        <section className="py-11 sm:py-14" aria-labelledby="finance-concerns">','        <section className="py-11 sm:py-14" aria-labelledby="finance-ai">'],
  [guide,'        <section className="mt-5 rounded-[1.75rem] border border-[#e2e4ee] bg-white p-6 shadow-sm sm:p-8">','        <section id="compatibility-guide-action"']
] as const)assert(snapshot.includes(section(source,a,b)),"existing source must match exactly: "+a);
const ids=[...getLaunchProductIds(),...COMPATIBILITY_GUIDE_SLUGS.map(s=>getCompatibilityPublicGuide(s)!.product.id)];
assert.equal(new Set(ids).size,65);
const counts={ordinary:0,finance:0,seasonal:0,compatibility:0};
const textOf=(html:string)=>html.replace(/<[^>]+>/g,"").replace(/\s+/g," ").trim();
for(const id of ids){
  const model=buildConversionDesignModel(id,id==="new-year-fortune"?2027:undefined);assert(model,id);
  const story=renderToStaticMarkup(<ConversionLegacyStory model={model}/>);
  const intro=renderToStaticMarkup(<ConversionIntroDesign model={model}/>);
  const preview=renderToStaticMarkup(<ConversionPreviewDesign model={model}/>);
  assert(story.length>100&&intro.includes(story),id);
  assert(intro.indexOf("data-conversion-legacy-story")<intro.indexOf("내 분석 미리보기"),id);
  assert(!preview.includes("data-conversion-legacy-story"),id);
  if(model.kind==="compatibility"){
    const g=COMPATIBILITY_GUIDE_SLUGS.map(getCompatibilityPublicGuide).find(g=>g?.product.id===id)!;
    for(const item of [g.audience,...g.questions,...g.focus])assert(textOf(story).includes(item),id+" "+item);
    assert(!story.includes("이 궁합 분석의 특징")&&!textOf(story).includes(g.distinction)&&!story.includes("궁합은 관계를 이해하고 대화를 준비하는 참고 자료입니다"),id+" redundant distinction card removed");
    counts.compatibility++;
  }else if(id==="money-shared-finance"){
    for(const item of ["생활비를 함께 쓰는데, 부담은 한쪽으로 쏠리나요?","누가 무엇을 내기로 했는지 애매할 때","큰 지출을 결정할 때, 서로의 의견이 엇갈리나요?","결정하는 사람과 비용을 내는 사람이 다를 때","수입이 달라졌는데도 예전 약속 그대로인가요?","상황이 바뀐 뒤에도 분담을 다시 정하지 못할 때","누가 맞는지보다,","무엇을 함께 정하면 좋을지","내 사주를 해석한 뒤 현실에서 확인해 볼 공동 지출의 기준을 정리합니다.","상대방의 행동이나 재정 상태를 미리 단정하는 분석은 아닙니다.","누가 결정하나요?","함께 쓰는 돈을 누가 정하는지","언제, 누가 부담하나요?","언제 돈을 나누고 누가 얼마나 내는지","상황이 달라지면 어떻게 하나요?","수입이나 상황이 달라질 때 다시 이야기할 부분"])assert(textOf(story).includes(item),item);
    assert(story.includes("bg-[#35224f]"));counts.finance++;
  }else if(id==="new-year-fortune"){
    for(const item of ["2027년, 나의 한 해를 알아보세요",...NEW_YEAR_DOMAINS,...NEW_YEAR_MONTHS])assert(story.includes(item),item);
    counts.seasonal++;
  }else{
    const copy=getCustomerProductCopy(id);
    assert(story.includes("bg-[#35224f]")&&story.includes("이 분석에서 살펴볼 이야기"),id);
    if(copy)for(const item of [copy.description,...copy.topics,"나의 성향","지금의 흐름","생활 속 작은 조언"])assert(textOf(story).includes(item),id+" "+item);
    counts.ordinary++;
  }
}
assert.deepEqual(counts,{ordinary:56,finance:1,seasonal:1,compatibility:7});
const later=buildConversionDesignModel("new-year-fortune",2028)!;
assert(renderToStaticMarkup(<ConversionLegacyStory model={later}/>).includes("2028년, 나의 한 해를 알아보세요"));
console.log("purchase conversion legacy story: PASS "+JSON.stringify(counts)+"; six exact source sections; all 65 introduction layouts preserve original narratives");
