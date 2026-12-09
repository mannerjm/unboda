import {getCompatibilityGuideEntryHref} from "../app/lib/compatibilityPublicGuides";
import {readFileSync} from "node:fs";
import React from "react";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { getLaunchProductIds } from "../app/lib/paidAnalysisTopicConfig";
import { COMPATIBILITY_GUIDE_SLUGS,getCompatibilityPublicGuide } from "../app/lib/compatibilityPublicGuides";
import { buildConversionDesignModel, CONVERSION_DESIGN_PILOT_ID } from "../app/lib/purchaseConversion/designModel";
import { ConversionIntroDesign,ConversionPreviewDesign } from "../app/components/purchaseConversion/ConversionDesign";
import { isSupportedDirectProduct } from "../app/lib/customerEntry/productPreparation";
import { parseEntryDestination } from "../app/lib/customerEntry/returnTo";
const ids=[...getLaunchProductIds(),...COMPATIBILITY_GUIDE_SLUGS.map(s=>getCompatibilityPublicGuide(s)!.product.id)];
assert.equal(new Set(ids).size,65);
for(const id of ids){
  const model=buildConversionDesignModel(id,id==="new-year-fortune"?2027:undefined);
  assert(model,id);assert(model.lockedTopics.length>0&&model.concerns.length>0,id);
  assert(model.amount>0&&model.teacher&&model.image.url.startsWith("/"),id);
}
for(const id of ["unknown-product","monthly-12months","money","", "__proto__"]) assert.equal(buildConversionDesignModel(id),null,id);
assert.equal(buildConversionDesignModel("new-year-fortune"),null);
assert.equal(buildConversionDesignModel("new-year-fortune",2028)?.title,"2028년 신년운세");
const pilot=buildConversionDesignModel(CONVERSION_DESIGN_PILOT_ID)!;
assert.equal(pilot.amount,9900);assert.equal(pilot.teacher,"금운");
const intro=renderToStaticMarkup(<ConversionIntroDesign model={pilot}/>);
const preview=renderToStaticMarkup(<ConversionPreviewDesign model={pilot}/>);
assert(intro.includes("내 분석 미리보기")&&intro.includes("금운 선생님")&&intro.includes("wealth.png"));
assert(intro.includes('data-conversion-hero="large"')&&intro.includes('data-conversion-price="hero"')&&intro.includes('data-conversion-preview-cta="true"')&&intro.includes('data-conversion-benefits="true"'));
assert(intro.indexOf("data-conversion-hero")<intro.indexOf("data-conversion-teacher")&&intro.indexOf("data-conversion-legacy-story")<intro.indexOf("data-conversion-preview-cta"));
assert(!intro.includes("내 분석 결과 결제하기")&&!intro.includes("사주팔자와 오행"));
assert(preview.includes("사주팔자와 오행")&&preview.includes("결제하면 볼 수 있는 이야기")&&preview.includes("9,900원"));
assert(preview.includes("sticky bottom-0")&&preview.includes('data-conversion-locked-cover="true"'));
assert(intro.includes("disabled")&&preview.includes("disabled"));
assert(!/<form|<input/.test(intro));
assert(preview.includes('data-conversion-birth-draft="true"')&&preview.includes("사주 미리 보기"));
for(const html of [intro,preview]) assert(!/href="\/(checkout|api|auth)\/|개인별 분석 완료/.test(html));
for(const id of ids){
 const model=buildConversionDesignModel(id,id==="new-year-fortune"?2027:undefined)!;
 const markup=renderToStaticMarkup(<ConversionPreviewDesign model={model}/>);
 assert.equal(markup.includes('data-conversion-birth-draft="true"'),model.kind!=="compatibility",id);
 if(model.kind!=="compatibility")for(const label of ["이름 또는 별명","누구의 사주인가요?","생년월일","성별","양력 · 음력","태어난 시각","태어난 시간 모름","다시 입력","사주 미리 보기"])assert(markup.includes(label),id+" "+label);
 assert(!/name="(birthDate|birthTime|label)"|action="\/(api|checkout)/.test(markup),id);
}
for(const topic of pilot.lockedTopics) assert(preview.includes(topic));
console.log("purchase conversion design: PASS 65 public models; 2 wealth layouts rendered as static markup, no runtime integration");

import type { ProfileDto } from "../app/lib/profiles/types";
const syntheticSelf:ProfileDto={id:"123e4567-e89b-42d3-a456-426614174000",label:"테스트 본인",relationshipType:"self",birthDate:"1990-01-15",birthTime:"12:00",birthTimeKnown:true,gender:"남성",calendarType:"양력",isLeapMonth:false,createdAt:"2026-01-01",updatedAt:"2026-01-01"};
const syntheticSpouse:ProfileDto={...syntheticSelf,id:"123e4567-e89b-42d3-a456-426614174001",label:"테스트 배우자",relationshipType:"spouse",gender:"여성"};
for(const id of ids){
 const model=buildConversionDesignModel(id,id==="new-year-fortune"?2027:undefined)!;
 const member=renderToStaticMarkup(<ConversionPreviewDesign model={model} activeProfile={syntheticSelf}/>);
 assert.equal(member.includes('data-conversion-member-profile="true"'),model.kind!=="compatibility",id);
 assert(!member.includes('data-conversion-birth-draft="true"'),id);
 if(model.kind!=="compatibility"){
   assert(member.includes("테스트 본인")&&member.includes("현재 선택한 사주")&&member.includes("1990-01-15")&&!member.includes('href="/mypage"'),id);
   assert(!member.includes("테스트 배우자")&&!member.includes("이 사람 사주 보기")&&!member.includes("다른 사람 보기")&&!member.includes("aria-pressed="),id+" active profile only");
 }else assert(!member.includes("테스트 본인"),id);
 assert(!/href="\/(checkout|api|auth)\//.test(member),id);
}
const emptyMember=renderToStaticMarkup(<ConversionPreviewDesign model={pilot} activeProfile={null}/>);
assert(emptyMember.includes("마이페이지에서 사주를 선택해 주세요.")&&!emptyMember.includes('data-conversion-birth-draft="true"'));
console.log("purchase conversion member prototype: PASS 58 member previews, 7 separate compatibility previews, empty state and My Page active profile only (static markup only)");

import {ConversionChartPreview} from "../app/components/purchaseConversion/ConversionChartPreview";
import {buildConversionChart} from "../app/lib/purchaseConversion/chartPreview";
const emptyChart=renderToStaticMarkup(<ConversionChartPreview chart={null}/>);
assert(emptyChart.includes('data-conversion-chart="empty"')&&!emptyChart.includes("가중치 기준"));
const computed=buildConversionChart(syntheticSelf,"wealth",new Date("2026-12-05T12:00:00Z"));assert(computed);
const resultMarkup=renderToStaticMarkup(<ConversionChartPreview chart={computed}/>);
assert(resultMarkup.includes('data-conversion-chart="calculated"')&&resultMarkup.includes("나의 오행 구성"));
for(const word of ["숫자를 반올림해서","지금은 사주를 미리 보는 화면이에요.","자세한 풀이는 아직 볼 수 없어요."])assert(!resultMarkup.includes(word),word);
for(const pillar of Object.values(computed.pillars))if(pillar)assert(resultMarkup.includes(pillar));
for(const percentage of Object.values(computed.percentages))assert(resultMarkup.includes(percentage.toFixed(1)+"%"));
const unknownChart=buildConversionChart({...syntheticSelf,birthTimeKnown:false},"wealth",new Date("2026-12-05T12:00:00Z"));assert(unknownChart);
const unknownMarkup=renderToStaticMarkup(<ConversionChartPreview chart={unknownChart}/>);
assert(unknownMarkup.includes("시간 모름")&&unknownMarkup.includes("시간에 해당하는 두 글자는 빼고 계산했어요"));
for(const id of ids){
 const model=buildConversionDesignModel(id,id==="new-year-fortune"?2027:undefined)!;
 for(const activeProfile of [undefined,syntheticSelf]){
  const html=renderToStaticMarkup(<ConversionPreviewDesign model={model} activeProfile={activeProfile}/>);
  const calculated=activeProfile&&model.kind!=="compatibility"&&Boolean(buildConversionChart(activeProfile,id));
  assert.equal((html.match(/data-conversion-chart="empty"/g)??[]).length,model.kind==="compatibility"||calculated?0:1,id);
  assert.equal(html.includes('data-conversion-chart="calculated"'),Boolean(calculated),id);
 }
}
console.log("purchase conversion natal rendering: PASS calculated/empty/unknown-time states and automatic active profile preview");

import {ConversionLockedTopics,ConversionPurchaseBar} from "../app/components/purchaseConversion/ConversionPurchaseOutline";
for(const id of ids){
 const model=buildConversionDesignModel(id,id==="new-year-fortune"?2027:undefined)!;
 const outline=renderToStaticMarkup(<ConversionLockedTopics model={model}/>);
 const bar=renderToStaticMarkup(<ConversionPurchaseBar amount={model.amount}/>);
 assert.equal((outline.match(/data-locked-topic="true"/g)??[]).length,model.lockedTopics.length,id);
 assert(outline.includes("나만의 풀이는 결제 후에 볼 수 있어요."),id);
 assert(!/<button|<input|<form|<a\s/.test(outline),id);
 assert(bar.includes(model.amount.toLocaleString("ko-KR")+"원"),id);
 assert(/<button[^>]*disabled/.test(bar),id);
}
console.log("purchase conversion public locked outline and disabled purchase bar: PASS all 65 public catalog models (static rendering)");

import {isConversionMemberPilotEnvironment,isConversionMemberPilotAccount,MEMBER_PILOT_PATH} from "../app/lib/purchaseConversion/memberPilot";
const pilotUser="123e4567-e89b-42d3-a456-426614174001";
const pilotEnv={PURCHASE_CONVERSION_MEMBER_PILOT_ENABLED:"true",CUSTOMER_ENTRY_PREPARE_ENABLED:"true",VERCEL_ENV:"preview",NEXT_PUBLIC_SUPABASE_URL:"https://xdiitqyysmhicjcytckm.supabase.co",NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"synthetic",SUPABASE_SERVICE_ROLE_KEY:"synthetic",TOSS_ENVIRONMENT:"sandbox",TOSS_REVIEW_MODE:"enabled",TOSS_CLIENT_KEY:"test_ck_fixture",TOSS_SECRET_KEY:"test_sk_fixture",TOSS_REVIEW_ACCOUNT_IDS:pilotUser,TOSS_ALLOW_LIVE:"false",TOSS_HYBRID_ROUTING_ENABLED:"false",SOCIAL_PUBLISH_ENABLED:"false"};
assert(isConversionMemberPilotEnvironment(pilotEnv));
assert(isConversionMemberPilotAccount(pilotEnv,pilotUser));
for(const key of Object.keys(pilotEnv))assert(!isConversionMemberPilotEnvironment({...pilotEnv,[key]:undefined}),key);
assert(!isConversionMemberPilotAccount(pilotEnv,null));
assert(!isConversionMemberPilotAccount(pilotEnv,syntheticSelf.id));
assert(!isConversionMemberPilotEnvironment({...pilotEnv,VERCEL_ENV:"production"}));
assert(!isConversionMemberPilotEnvironment({...pilotEnv,NEXT_PUBLIC_SUPABASE_URL:"https://eiyvdmorqclirvidihlm.supabase.co"}));
assert(!isConversionMemberPilotEnvironment({...pilotEnv,CUSTOMER_ENTRY_PUBLIC_ENABLED:"true"}));
assert(!isConversionMemberPilotEnvironment({...pilotEnv,TOSS_ALLOW_LIVE:"true"}));
assert(!isConversionMemberPilotEnvironment({...pilotEnv,SOCIAL_PUBLISH_ENABLED:"true"}));
const linkedIntro=renderToStaticMarkup(<ConversionIntroDesign model={pilot} pilotPreviewHref={MEMBER_PILOT_PATH+"?view=preview"}/>);
assert(linkedIntro.includes('href="'+MEMBER_PILOT_PATH+'?view=preview"'));
assert(!intro.includes('href="'+MEMBER_PILOT_PATH));
assert(!linkedIntro.includes("/checkout/"));
console.log("purchase conversion member pilot: PASS default-deny staging/account gate, linked intro CTA, no checkout link");

for(const id of ids){
 const model=buildConversionDesignModel(id,id==="new-year-fortune"?2027:undefined)!;
 const a=renderToStaticMarkup(<ConversionIntroDesign model={model}/>), b=renderToStaticMarkup(<ConversionPreviewDesign model={model}/>);
 assert(!a.includes("data-conversion-recommendations")&&!a.includes("이런 분들께 추천드려요"),id);
 assert(a.includes("data-conversion-legacy-story"),id);
 assert(!b.includes("AI 상담에는 질문권이 따로 필요할 수 있어요.")&&!b.includes(model.disclaimer)&&!b.includes("결제 후 이런 내용을 모두 확인할 수 있어요!"),id);
 assert(b.includes('data-conversion-steps="true" aria-label="구매 진행 단계" class="sr-only"')&&b.includes("내 사주 확인")&&b.includes("풀이 미리보기")&&b.includes("결제하고 보기"),id);
 const stageMarkup=b.match(/<nav data-conversion-steps="true"[^>]*>.*?<\/nav>/)?.[0];
 assert(stageMarkup&&!/>[123]</.test(stageMarkup)&&!stageMarkup.includes("before:"),id+" no visual progress digits or line");
 assert(b.includes(">1</span>내 사주 정보")&&b.includes(">2</span>풀이 미리보기"),id+" preserve body sections");
 assert.equal((b.match(/<details\b/g)??[]).length,model.lockedTopics.length,id);
 assert(b.includes("결제하고 전체 풀이 보기")&&b.includes("나만의 풀이는 결제 후에 볼 수 있어요."),id);
 assert(!b.includes("/checkout/"),id);
}
console.log("reference layout: PASS all 65 public models, no duplicate recommendations, screen-reader-only stages, accordion and locked purchase bar");

// Customer-facing new common UI should avoid internal engineering terms.
const easyChart=renderToStaticMarkup(<ConversionChartPreview chart={computed}/>);
for(const word of ["명식","가중치","천간","지장간","미상","명리 엔진"])assert(!easyChart.includes(word),word);
for(const word of ["태어난 해","태어난 시간","오행은 목·화·토·금·수"])assert(easyChart.includes(word),word);
assert.deepEqual([...easyChart.matchAll(/data-conversion-element="([^"]+)"/g)].map(m=>m[1]),["목","화","토","금","수"]);
for(const [name,hanja] of [["목","木"],["화","火"],["토","土"],["금","金"],["수","水"]])assert(easyChart.includes(name+' <span class="font-normal">'+hanja+"</span>"),name);
assert(!easyChart.includes("태어난 해, 달, 날, 시간을 여덟 글자로 나타낸 거예요."));
for(const label of ["태어난 시간","태어난 날","태어난 달","태어난 해"]){assert(easyChart.includes(`aria-label="${label} `),label);assert(!easyChart.includes(`>${label}</p>`),label);}
console.log("requested chart wording removed; accessibility labels retained: PASS");

import {ConversionPilotCatalog} from "../app/components/purchaseConversion/ConversionPilotCatalog";
const financePilot=buildConversionDesignModel("money-shared-finance")!;
const pilotCatalogHref=MEMBER_PILOT_PATH+"?view=list";
const pilotCatalog=renderToStaticMarkup(<ConversionPilotCatalog items={[{model:pilot,href:MEMBER_PILOT_PATH},{model:financePilot,href:MEMBER_PILOT_PATH+"?product=money-shared-finance"}]}/>);
assert.equal((pilotCatalog.match(/data-conversion-pilot-product=/g)??[]).length,2);
assert(pilotCatalog.includes(pilot.title)&&pilotCatalog.includes(financePilot.title));
assert(pilotCatalog.includes(pilot.amount.toLocaleString("ko-KR")+"원")&&pilotCatalog.includes(financePilot.amount.toLocaleString("ko-KR")+"원"));
assert(!/href="\/(checkout|auth|api)\//.test(pilotCatalog));
const returnToCatalog=renderToStaticMarkup(<ConversionIntroDesign model={pilot} pilotCatalogHref={pilotCatalogHref}/>);
assert(returnToCatalog.includes('href="'+pilotCatalogHref+'"'));
assert(!intro.includes(pilotCatalogHref));
console.log("private catalog and return link: PASS canonical titles/prices and default intro unchanged");

import {confirmOwnedMemberPreview} from "../app/lib/purchaseConversion/memberPreviewContract";
import {conversionPilotHref,conversionPilotLoginHref} from "../app/lib/purchaseConversion/memberPilot";
import {getSafeReturnTo} from "../app/lib/auth";
for(const product of ["wealth","money-shared-finance"])for(const view of [undefined,"preview","list"]){
 const path=conversionPilotHref(product,view);assert(path);
 const login=conversionPilotLoginHref(product,view);assert(login);
 assert.equal(getSafeReturnTo(new URL(login,"https://internal.invalid").searchParams.get("returnTo")??undefined),path);
}
for(const product of ["unknown","../checkout","//external.invalid",["wealth"],null])assert.equal(conversionPilotHref(product),null);
for(const view of ["checkout","preview&profileId=bad",["preview"],null])assert.equal(conversionPilotHref("wealth",view),null);
async function memberServerPreviewRegression(){
 const input={productId:"wealth",profileId:syntheticSelf.id,updatedAt:syntheticSelf.updatedAt};
 const clock=new Date("2026-12-05T12:00:00Z");
 const own=async(id:string)=>id===syntheticSelf.id?syntheticSelf:null;
 assert.deepEqual(await confirmOwnedMemberPreview(input,own,clock),{ok:true,chart:computed});
 assert.deepEqual(await confirmOwnedMemberPreview({...input,profileId:syntheticSpouse.id},own,clock),{ok:false,reason:"UNAVAILABLE"});
 assert.deepEqual(await confirmOwnedMemberPreview({...input,updatedAt:"old"},own,clock),{ok:false,reason:"PROFILE_CHANGED"});
 assert.deepEqual(await confirmOwnedMemberPreview({...input,productId:"unknown"},own,clock),{ok:false,reason:"UNAVAILABLE"});
 let calls=0;
 assert.deepEqual(await confirmOwnedMemberPreview(input,async()=>++calls===1?syntheticSelf:{...syntheticSelf,birthDate:"1990-01-16"},clock),{ok:false,reason:"PROFILE_CHANGED"});
 assert.deepEqual(await confirmOwnedMemberPreview(input,async()=>({...syntheticSelf,birthTimeKnown:null}),clock),{ok:false,reason:"INVALID_PROFILE"});
 assert.deepEqual(await confirmOwnedMemberPreview(input,async()=>syntheticSpouse,clock),{ok:false,reason:"UNAVAILABLE"});
 const finance=await confirmOwnedMemberPreview({...input,productId:"money-shared-finance"},own,clock);assert(finance.ok);
 assert.deepEqual(finance.chart,computed);
 console.log("member preview contract: PASS exact auth return, server-owned calculation, foreign or stale profile denied");
}
memberServerPreviewRegression().catch(error=>{console.error(error);process.exitCode=1;});

import {isConversionGuestPilotEnvironment} from "../app/lib/purchaseConversion/memberPilot";
import {ConversionGuestResume} from "../app/components/purchaseConversion/ConversionGuestResume";
const guestPilotEnv={...pilotEnv,PURCHASE_CONVERSION_GUEST_PILOT_ENABLED:"true",PURCHASE_CONVERSION_GUEST_RETENTION_READY:"true",PURCHASE_CONVERSION_GUEST_ACCESS_PROTECTED:"true"};
assert(!isConversionGuestPilotEnvironment(pilotEnv));
assert(isConversionGuestPilotEnvironment(guestPilotEnv));
for(const key of Object.keys(guestPilotEnv))assert(!isConversionGuestPilotEnvironment({...guestPilotEnv,[key]:undefined}),key);
assert(!isConversionGuestPilotEnvironment({...guestPilotEnv,VERCEL_ENV:"production"}));
assert(!isConversionGuestPilotEnvironment({...guestPilotEnv,CUSTOMER_ENTRY_PUBLIC_ENABLED:"true"}));
const resumePath=conversionPilotHref("money-shared-finance","resume")!;
assert.equal(resumePath,MEMBER_PILOT_PATH+"?product=money-shared-finance&view=resume");
assert.equal(getSafeReturnTo(new URL(conversionPilotLoginHref("money-shared-finance","resume")!,"https://internal.invalid").searchParams.get("returnTo")??undefined),resumePath);
const resumeMarkup=renderToStaticMarkup(<ConversionGuestResume productId="money-shared-finance" title={financePilot.title} previewHref={conversionPilotHref("money-shared-finance","preview")!} resume={async()=>({ok:false})}/>);
assert(resumeMarkup.includes("전에 입력한 사주 확인하기"));
assert(!resumeMarkup.includes("1990-01-15")&&!resumeMarkup.includes("/checkout/"));
console.log("guest pilot: PASS separate default-deny gate, exact login resume path, explicit review only");

import {ConversionGuestJourney} from "../app/components/purchaseConversion/ConversionGuestJourney";
for(const model of [pilot,financePilot]){
 const html=renderToStaticMarkup(<ConversionGuestJourney model={model} catalogHref={pilotCatalogHref} beginPurchase={async()=>({ok:false})}/>);
 assert(html.includes('data-conversion-design="intro"')&&html.includes('data-conversion-birth-draft="true"'));
 assert(html.indexOf("data-conversion-legacy-story")<html.indexOf("data-conversion-birth-draft"));
 assert(!html.includes("로그인하고 이어서 보기")&&!html.includes("임시 보관하는 데 동의")&&!html.includes("data-conversion-chart"));
 const locked=renderToStaticMarkup(<ConversionLockedTopics model={model}/>);
 assert(locked.includes('data-conversion-locked-cover="true"')&&locked.includes("결제 후 전체 내용을 볼 수 있어요."));
}
console.log("purchase-first guest introduction and masked public report scope: PASS static markup");

import {buildPersonalPreview,buildPairPersonalPreview} from "../app/lib/purchaseConversion/personalPreview";
import {ConversionPersonalPreview,ConversionPersonalPreviewCard} from "../app/components/purchaseConversion/ConversionPersonalPreview";
for(const [stem,day,wealth] of [["甲","목","토"],["乙","목","토"],["丙","화","금"],["丁","화","금"],["戊","토","수"],["己","토","수"],["庚","금","목"],["辛","금","목"],["壬","수","화"],["癸","수","화"]]){
 const chart={...computed,pillars:{...computed.pillars,day:stem+"子"}};
 const a=buildPersonalPreview("wealth",chart),b=buildPersonalPreview("money-shared-finance",chart);
 assert(a&&b);assert(a.fact.includes(day+" 기운"));assert(a.fact.includes("돈과 관련된 "+wealth+" 기운"));
 const value=chart.percentages[wealth as keyof typeof chart.percentages];
 assert(a.interpretation.includes(value.toFixed(1)+"%"));assert.notEqual(a.interpretation,b.interpretation);assert.notEqual(a.question,b.question);
 assert(!a.interpretation.includes("반드시"));
}
assert.equal(buildPersonalPreview("unknown",computed),null);
assert(buildPersonalPreview("wealth",unknownChart)?.interpretation.includes("태어난 시간을 뺀 사주"));
const personal=renderToStaticMarkup(<ConversionPersonalPreview productId="money-shared-finance" chart={computed} label="테스트 본인"/>);
assert(personal.includes("테스트 본인님의 사주")&&personal.includes("함께 쓰는 돈")&&personal.includes("data-conversion-preview-reading"));
assert(!personal.includes("AI가 생성")&&!personal.includes("결제 완료"));
console.log("personal preview: PASS ten day stems, exact computed wealth element share, distinct two-product reading and unknown-hour scope");

import {isConversionCheckoutPilotEnabled,prepareMemberCheckoutHandoff,preparePublicMemberCheckoutHandoff,conversionCheckoutBackHref} from "../app/lib/purchaseConversion/memberCheckoutContract";
const checkoutEnv={...pilotEnv,PURCHASE_CONVERSION_CHECKOUT_PILOT_ENABLED:"true",DIRECT_PRODUCT_ENTRY_ENABLED:"true",DIRECT_PRODUCT_CONFIRMATION_SECRET:"synthetic-secret-only-for-regression-123456"};
assert(!isConversionCheckoutPilotEnabled(pilotEnv));
assert(isConversionCheckoutPilotEnabled(checkoutEnv));
for(const key of Object.keys(checkoutEnv))assert(!isConversionCheckoutPilotEnabled({...checkoutEnv,[key]:undefined}),key);
assert(!isConversionCheckoutPilotEnabled({...checkoutEnv,VERCEL_ENV:"production"}));
assert(!isConversionCheckoutPilotEnabled({...checkoutEnv,TOSS_ALLOW_LIVE:"true"}));
async function checkoutHandoffRegression(){
 const input={productId:"wealth",profileId:syntheticSelf.id,updatedAt:syntheticSelf.updatedAt};
 const deps={loadOwned:async(id:string)=>id===syntheticSelf.id?syntheticSelf:null,loadActive:async()=>syntheticSelf,checkSale:async()=> "ready" as const};
 assert.deepEqual(await prepareMemberCheckoutHandoff(input,checkoutEnv,pilotUser,deps),{ok:true,href:"/checkout/wealth?profileId="+syntheticSelf.id+"&source=conversion"});
 assert.deepEqual(await prepareMemberCheckoutHandoff({...input,productId:"money-shared-finance"},checkoutEnv,pilotUser,deps),{ok:true,href:"/checkout/money-shared-finance?profileId="+syntheticSelf.id+"&source=conversion"});
 assert.deepEqual(await prepareMemberCheckoutHandoff(input,pilotEnv,pilotUser,deps),{ok:false,reason:"UNAVAILABLE"});
 assert.deepEqual(await prepareMemberCheckoutHandoff(input,checkoutEnv,syntheticSelf.id,deps),{ok:false,reason:"UNAVAILABLE"});
 assert.deepEqual(await prepareMemberCheckoutHandoff({...input,profileId:syntheticSpouse.id},checkoutEnv,pilotUser,deps),{ok:false,reason:"UNAVAILABLE"});
 assert.deepEqual(await prepareMemberCheckoutHandoff({...input,updatedAt:"old"},checkoutEnv,pilotUser,deps),{ok:false,reason:"PROFILE_CHANGED"});
 assert.deepEqual(await prepareMemberCheckoutHandoff(input,checkoutEnv,pilotUser,{...deps,loadActive:async()=>syntheticSpouse}),{ok:false,reason:"ACTIVE_PROFILE_REQUIRED"});
 assert.deepEqual(await prepareMemberCheckoutHandoff(input,checkoutEnv,pilotUser,{...deps,checkSale:async()=> ({ownedEdition:"YEAR:2026"})}),{ok:false,reason:"ALREADY_OWNED",reportHref:"/paid-analysis/wealth/report?profileId="+syntheticSelf.id+"&edition=YEAR%3A2026"});
 assert.deepEqual(await prepareMemberCheckoutHandoff(input,checkoutEnv,pilotUser,{...deps,checkSale:async()=> "blocked"}),{ok:false,reason:"UNAVAILABLE"});
 let reads=0;
 assert.deepEqual(await prepareMemberCheckoutHandoff(input,checkoutEnv,pilotUser,{...deps,loadOwned:async()=>++reads===1?syntheticSelf:{...syntheticSelf,birthDate:"1990-01-16"}}),{ok:false,reason:"PROFILE_CHANGED"});
 console.log("checkout handoff: PASS both products, default-deny, owner/active/revision checks, duplicate entitlement blocked");
}
checkoutHandoffRegression().catch(e=>{console.error(e);process.exitCode=1;});

import {isConversionProductionTestEnvironment} from "../app/lib/purchaseConversion/memberPilot";
const productionTestEnv={VERCEL_ENV:"production",NEXT_PUBLIC_SUPABASE_URL:"https://eiyvdmorqclirvidihlm.supabase.co",NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"synthetic",SUPABASE_SERVICE_ROLE_KEY:"synthetic",TOSS_HYBRID_ROUTING_ENABLED:"true",TOSS_ENVIRONMENT:"sandbox",TOSS_REVIEW_MODE:"enabled",TOSS_ALLOW_LIVE:"false",TOSS_CLIENT_KEY:"test_ck_fixture",TOSS_SECRET_KEY:"test_sk_fixture",TOSS_TEST_ACCOUNT_ID:pilotUser,TOSS_REVIEW_ACCOUNT_IDS:pilotUser,SOCIAL_PUBLISH_ENABLED:"true",TOSS_LIVE_CHECKOUT_ENABLED:"true"};
assert(isConversionProductionTestEnvironment(productionTestEnv));
assert(isConversionMemberPilotEnvironment(productionTestEnv));
assert(isConversionMemberPilotAccount(productionTestEnv,pilotUser));
assert(!isConversionMemberPilotAccount(productionTestEnv,syntheticSelf.id));
const newConversionTestId="a1b2c3d4-1234-4abc-8def-123456789abc";
const twoTestEnv={...productionTestEnv,TOSS_CONVERSION_NEW_TEST_ACCOUNT_ID:newConversionTestId};
assert(isConversionMemberPilotAccount(twoTestEnv,pilotUser));
assert(isConversionMemberPilotAccount(twoTestEnv,newConversionTestId));
assert(!isConversionMemberPilotAccount(twoTestEnv,syntheticSelf.id));
assert(!isConversionMemberPilotAccount({...twoTestEnv,TOSS_REVIEW_MODE:"disabled"},newConversionTestId));
assert(!isConversionMemberPilotAccount(productionTestEnv,null));
assert(isConversionCheckoutPilotEnabled(productionTestEnv));
assert(!isConversionGuestPilotEnvironment({...productionTestEnv,PURCHASE_CONVERSION_GUEST_PILOT_ENABLED:"true",PURCHASE_CONVERSION_GUEST_RETENTION_READY:"true",PURCHASE_CONVERSION_GUEST_ACCESS_PROTECTED:"true"}));
for(const key of ["VERCEL_ENV","NEXT_PUBLIC_SUPABASE_URL","NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY","SUPABASE_SERVICE_ROLE_KEY","TOSS_HYBRID_ROUTING_ENABLED","TOSS_ENVIRONMENT","TOSS_REVIEW_MODE","TOSS_CLIENT_KEY","TOSS_SECRET_KEY","TOSS_TEST_ACCOUNT_ID","TOSS_REVIEW_ACCOUNT_IDS"])assert(!isConversionProductionTestEnvironment({...productionTestEnv,[key]:undefined}),key);
assert(!isConversionProductionTestEnvironment({...productionTestEnv,TOSS_ALLOW_LIVE:"true"}));
assert(!isConversionProductionTestEnvironment({...productionTestEnv,TOSS_CLIENT_KEY:"live_ck_fixture"}));
assert(!isConversionProductionTestEnvironment({...productionTestEnv,TOSS_SECRET_KEY:"live_sk_fixture"}));
assert(!isConversionProductionTestEnvironment({...productionTestEnv,TOSS_REVIEW_ACCOUNT_IDS:syntheticSelf.id}));
console.log("production named TEST pilot: PASS exact account, sandbox only, no global social/live flag changes, production guest writes denied");

assert.deepEqual(pilot.lockedTopics,["나는 돈을 어떻게 벌고 쓰는 사람일까요?","언제 돈이 잘 모이고, 언제 새기 쉬울까요?","지금 내게 맞는 돈 관리 방법은 무엇일까요?"]);
for(const word of ["재정 운영 구조","통제 압력","축적·손실 통제","AI 상담에는 질문권이 따로 필요할 수 있어요."])assert(!preview.includes(word),word);
console.log("customer corrections: PASS plain preview questions, no repeated sections or product profile selector");

for(const id of ["wealth","money-shared-finance"]){
 const model=buildConversionDesignModel(id)!;
 const introHtml=renderToStaticMarkup(<ConversionIntroDesign model={model}/>);
 assert(!introHtml.includes(model.disclaimer)&&!introHtml.includes("AI 상담에는 질문권이 따로 필요할 수 있어요."));
 const ownedHtml=renderToStaticMarkup(<ConversionPreviewDesign model={model} activeProfile={syntheticSelf} owned ownedHref={`/paid-analysis/${id}/report?profileId=${syntheticSelf.id}&edition=YEAR%3A2026`}/>);
 assert(ownedHtml.includes("구매 완료")&&ownedHtml.includes("구매한 풀이 보기")&&ownedHtml.includes(`/paid-analysis/${id}/report?profileId=${syntheticSelf.id}&amp;edition=YEAR%3A2026`));
 assert(!ownedHtml.includes("결제하고 전체 풀이 보기")&&!ownedHtml.includes("결제할 금액")&&!ownedHtml.includes("data-conversion-locked-cover"));
 const newHtml=renderToStaticMarkup(<ConversionPreviewDesign model={model} activeProfile={syntheticSelf}/>);
 assert(newHtml.includes("결제하고 전체 풀이 보기")&&newHtml.includes("결제할 금액")&&!newHtml.includes("구매 완료"));
}
console.log("owned purchase presentation: PASS purchased vs unpaid, no duplicate purchase price or lock; intro footer removed");

assert.equal(conversionCheckoutBackHref("conversion","wealth",productionTestEnv,pilotUser),"/internal/purchase-conversion/wealth?view=preview");
assert.equal(conversionCheckoutBackHref("conversion","money-shared-finance",productionTestEnv,pilotUser),"/internal/purchase-conversion/wealth?product=money-shared-finance&view=preview");
assert.equal(conversionCheckoutBackHref(undefined,"wealth",productionTestEnv,pilotUser),null);
assert.equal(conversionCheckoutBackHref("conversion","wealth",productionTestEnv,syntheticSelf.id),null);
assert.equal(conversionCheckoutBackHref("https://outside.invalid","wealth",productionTestEnv,pilotUser),null);
assert.equal(conversionCheckoutBackHref("conversion","unknown",productionTestEnv,pilotUser),null);
console.log("navigation contract: PASS exact report edition, pilot checkout origin and no arbitrary or non-TEST return");

import {getConversionResumeProduct,getCustomerContinuation} from "../app/lib/customerEntry/returnTo";
import {getAuthBackHref} from "../app/lib/auth";
import {ConversionAuthContext} from "../app/components/purchaseConversion/ConversionAuthContext";
import {emptyConversionBirthDraft,validateConversionBirthDraft} from "../app/lib/purchaseConversion/birthDraft";
import {prepareConversionBirthRecord} from "../app/lib/purchaseConversion/birthProvenance";
const exactDraft={...emptyConversionBirthDraft(),label:"합성 검증",birthDate:syntheticSelf.birthDate,gender:syntheticSelf.gender,range:"",rangeOnly:false,birthTime:"12:11"};
const rangeDraft={...exactDraft,rangeOnly:true,birthTime:"12:30"};
assert(!prepareConversionBirthRecord(rangeDraft,"wealth",new Date("2026-12-06T03:00:00Z")).valid);
assert(!validateConversionBirthDraft(rangeDraft,"wealth",new Date("2026-12-06T03:00:00Z")).valid);
for(const productId of ["wealth","money-shared-finance"]){
 const resume=conversionPilotHref(productId,"resume")!;
 assert.equal(getConversionResumeProduct(resume),productId);
 assert.equal(getCustomerContinuation(resume),resume);
 assert.equal(getAuthBackHref(resume),conversionPilotHref(productId,"preview"));
 assert.equal(getCustomerContinuation(resume+"&unexpected=1"),null);
 const checkout="/checkout/"+productId+"?profileId="+syntheticSelf.id+"&source=conversion";
 assert.equal(getCustomerContinuation(checkout),checkout);
 const authMarkup=renderToStaticMarkup(<ConversionAuthContext returnTo={resume}/>);
 assert(authMarkup.includes("구매 진행 중")&&authMarkup.includes("9,900원"));
}
console.log("guest authentication return paths and range provenance: PASS");

import {isConversionProductionDirectHandoffReady,isConversionFirstProfileReady,isConversionCatalogCheckoutReady,isPublicConversionMemberReady,buildPublicConversionMemberPreviewHref,isPublicConversionPreviewProfileMatch} from "../app/lib/purchaseConversion/entryReadiness";
import {sealGuestPreview,openGuestPreview,guestPreviewRevision,planProductionFirstProfile} from "../app/lib/purchaseConversion/productionGuestContinuation";
import {ConversionFirstProfileReview} from "../app/components/purchaseConversion/ConversionFirstProfileReview";
const readyEnv={...twoTestEnv,CUSTOMER_ENTRY_PUBLIC_ENABLED:"true",CUSTOMER_ENTRY_PREPARE_ENABLED:"true",DIRECT_PRODUCT_ENTRY_ENABLED:"true",DIRECT_PRODUCT_CONFIRMATION_SECRET:"synthetic-secret-only-for-regression-123456",PURCHASE_CONVERSION_DIRECT_HANDOFF_READY:"true",PURCHASE_CONVERSION_FIRST_PROFILE_READY:"true",PURCHASE_CONVERSION_TEST_ORDER_RAIL_READY:"true",PURCHASE_CONVERSION_SIGNUP_RECOVERY_READY:"true",PURCHASE_CONVERSION_SIGNUP_RETENTION_READY:"true",PURCHASE_CONVERSION_SIGNUP_APPROVAL_KEY:"b".repeat(64),PURCHASE_CONVERSION_SIGNUP_EMAIL_DIGEST:"a".repeat(64),SUPABASE_SERVICE_ROLE_KEY:"synthetic-secret-only-for-regression-123456"};
assert(isConversionProductionDirectHandoffReady(readyEnv,pilotUser,"wealth"));
assert(isConversionProductionDirectHandoffReady(readyEnv,newConversionTestId,"money-shared-finance"));
assert(isConversionFirstProfileReady(readyEnv,newConversionTestId,"wealth"));
assert(!isConversionFirstProfileReady(readyEnv,pilotUser,"wealth"));
assert(!isConversionFirstProfileReady(readyEnv,syntheticSelf.id,"wealth"));
assert(!isConversionProductionDirectHandoffReady(readyEnv,newConversionTestId,"invalid"));
assert(isConversionProductionDirectHandoffReady({...readyEnv,PURCHASE_CONVERSION_TEST_ORDER_RAIL_READY:undefined},pilotUser,"wealth"));
assert(!isConversionProductionDirectHandoffReady({...readyEnv,PURCHASE_CONVERSION_TEST_ORDER_RAIL_READY:undefined},newConversionTestId,"wealth"));
for(const key of ["CUSTOMER_ENTRY_PUBLIC_ENABLED","CUSTOMER_ENTRY_PREPARE_ENABLED","DIRECT_PRODUCT_ENTRY_ENABLED","DIRECT_PRODUCT_CONFIRMATION_SECRET","PURCHASE_CONVERSION_DIRECT_HANDOFF_READY","PURCHASE_CONVERSION_FIRST_PROFILE_READY","PURCHASE_CONVERSION_TEST_ORDER_RAIL_READY","PURCHASE_CONVERSION_SIGNUP_RECOVERY_READY","PURCHASE_CONVERSION_SIGNUP_RETENTION_READY","PURCHASE_CONVERSION_SIGNUP_APPROVAL_KEY","PURCHASE_CONVERSION_SIGNUP_EMAIL_DIGEST","TOSS_CONVERSION_NEW_TEST_ACCOUNT_ID"])assert(!isConversionFirstProfileReady({...readyEnv,[key]:undefined},newConversionTestId,"wealth"),key);
const firstNow=new Date("2026-12-06T03:00:00Z"),firstSecret="synthetic-cookie-secret-for-regression-123456";
assert.equal(sealGuestPreview(firstSecret,"wealth",rangeDraft,undefined,firstNow),null);
const sealedFirst=sealGuestPreview(firstSecret,"wealth",exactDraft,undefined,firstNow)!;
const firstIntent=openGuestPreview(firstSecret,sealedFirst,"wealth",firstNow)!;
assert(firstIntent);
assert(!planProductionFirstProfile(firstIntent,[],null,true,"12:12",firstNow).ok);
assert(!planProductionFirstProfile(firstIntent,[],null,true,"13:31",firstNow).ok);
assert(!planProductionFirstProfile(firstIntent,[],null,false,undefined,firstNow).ok);
assert(!planProductionFirstProfile(firstIntent,[syntheticSelf],null,true,undefined,firstNow).ok);
assert(!planProductionFirstProfile(firstIntent,[],syntheticSelf,true,undefined,firstNow).ok);
assert(!planProductionFirstProfile(firstIntent,[],null,true,undefined,new Date(firstNow.getTime()+3600000)).ok);
const firstPlan=planProductionFirstProfile(firstIntent,[],null,true,undefined,firstNow);
assert(firstPlan.ok&&firstPlan.input.birthTime==="12:11"&&firstPlan.input.birthTimeKnown===true);
const unknownFirst=sealGuestPreview(firstSecret,"wealth",{...exactDraft,birthTimeKnown:false,birthTime:"",range:"",rangeOnly:false},undefined,firstNow)!;
const unknownIntent=openGuestPreview(firstSecret,unknownFirst,"wealth",firstNow)!;
const unknownPlan=planProductionFirstProfile(unknownIntent,[],null,true,undefined,firstNow);
assert(unknownPlan.ok&&unknownPlan.input.birthTimeKnown===false&&unknownPlan.input.birthTime==="12:00");
assert(!planProductionFirstProfile(unknownIntent,[],null,true,"12:11",firstNow).ok);
assert.notEqual(guestPreviewRevision(sealedFirst),guestPreviewRevision(unknownFirst));
const firstMarkup=renderToStaticMarkup(<ConversionFirstProfileReview productId="wealth" revision={guestPreviewRevision(sealedFirst)} register={async()=>({ok:false})}/>);
assert(firstMarkup.includes("최초 사주 등록")&&!firstMarkup.includes("정확한 시각 선택")&&firstMarkup.includes("disabled")&&!firstMarkup.includes(sealedFirst));
console.log("first-profile candidate and direct handoff: PASS synthetic exact/unknown, explicit consent, stale/changed account blocked; no database writes");

import {getConversionNiceContinuation} from "../app/lib/customerEntry/returnTo";
import {issueConversionNiceRecovery,recoverConversionNicePath,conversionNiceAccountFallback,CONVERSION_NICE_COOKIE_OPTIONS} from "../app/lib/purchaseConversion/niceRecovery";
const niceNow=Date.parse("2026-12-06T03:00:00Z"),niceState="a".repeat(64),niceOtherState="b".repeat(64);
for(const id of ["wealth","money-shared-finance"]){
 for(const path of [conversionPilotHref(id,"resume")!,`/checkout/${id}?profileId=${syntheticSelf.id}&source=conversion`]){
  assert.equal(getConversionNiceContinuation(path)?.productId,id);
  const recovery=issueConversionNiceRecovery(readyEnv,newConversionTestId,niceState,path,niceNow+300000,niceNow);
  assert(recovery);
  assert.equal(recoverConversionNicePath(readyEnv,newConversionTestId,niceState,recovery,niceNow+1),path);
  assert.equal(recoverConversionNicePath(readyEnv,pilotUser,niceState,recovery,niceNow+1),null);
  assert.equal(recoverConversionNicePath(readyEnv,newConversionTestId,niceOtherState,recovery,niceNow+1),null);
  assert.equal(recoverConversionNicePath(readyEnv,newConversionTestId,niceState,recovery,niceNow+300000),null);
  assert.equal(recoverConversionNicePath({...readyEnv,PURCHASE_CONVERSION_DIRECT_HANDOFF_READY:undefined},newConversionTestId,niceState,recovery,niceNow+1),null);
  const tampered=recovery.slice(0,-1)+(recovery.endsWith("0")?"1":"0");
  assert.equal(recoverConversionNicePath(readyEnv,newConversionTestId,niceState,tampered,niceNow+1),null);
  for(const status of ["success","error","underage","cancelled"] as const){
   const url=new URL(conversionNiceAccountFallback(status,path),"https://example.invalid");
   assert.equal(url.pathname,"/account");assert.equal(url.searchParams.get("nice"),status);assert.equal(url.searchParams.get("entryReturnTo"),path);
  }
  assert.equal(issueConversionNiceRecovery(readyEnv,syntheticSelf.id,niceState,path,niceNow+300000,niceNow),null);
 }
}
for(const path of ["/account","/checkout/wealth?profileId="+syntheticSelf.id,"/ai-consulting","//example.invalid","/checkout/wealth?profileId="+syntheticSelf.id+"&source=conversion&x=1","/checkout/wealth?birthDate=1990-01-01","/internal/purchase-conversion/wealth?view=preview"]){
 assert.equal(getConversionNiceContinuation(path),null);
 assert.equal(issueConversionNiceRecovery(readyEnv,newConversionTestId,niceState,path,niceNow+300000,niceNow),null);
 assert.equal(conversionNiceAccountFallback("success",path),"/account?nice=success");
}
assert(CONVERSION_NICE_COOKIE_OPTIONS.httpOnly&&CONVERSION_NICE_COOKIE_OPTIONS.secure&&CONVERSION_NICE_COOKIE_OPTIONS.sameSite==="lax");
assert.equal(CONVERSION_NICE_COOKIE_OPTIONS.path,"/api/identity/nice");
console.log("conversion NICE recovery: PASS both products, exact allowlist, same user/state, tamper/expiry/disabled rejection, ordinary fallback unchanged; no provider call");

import {conversionSignupEmailDigest,isApprovedConversionSignupEmail,prepareConversionSignupRecovery,bindConversionSignupRecovery,openConversionSignupRecovery} from "../app/lib/purchaseConversion/signupRecovery";
const recoveryEmail="synthetic-conversion@example.invalid";
const recoveryEnv={...readyEnv,SUPABASE_SERVICE_ROLE_KEY:firstSecret,PURCHASE_CONVERSION_SIGNUP_RECOVERY_READY:"true",PURCHASE_CONVERSION_SIGNUP_RETENTION_READY:"true",PURCHASE_CONVERSION_SIGNUP_EMAIL_DIGEST:conversionSignupEmailDigest({...readyEnv,SUPABASE_SERVICE_ROLE_KEY:firstSecret},recoveryEmail)!};
assert(isApprovedConversionSignupEmail(recoveryEnv,recoveryEmail));
assert(isApprovedConversionSignupEmail(recoveryEnv," SYNTHETIC-CONVERSION@EXAMPLE.INVALID "));
assert.equal(conversionSignupEmailDigest({...recoveryEnv,SUPABASE_SERVICE_ROLE_KEY:"different-synthetic-service-key-123456"},recoveryEmail),recoveryEnv.PURCHASE_CONVERSION_SIGNUP_EMAIL_DIGEST);
assert.equal(conversionSignupEmailDigest({...recoveryEnv,PURCHASE_CONVERSION_SIGNUP_APPROVAL_KEY:undefined},recoveryEmail),null);
assert.equal(conversionSignupEmailDigest({...recoveryEnv,PURCHASE_CONVERSION_SIGNUP_APPROVAL_KEY:"malformed"},recoveryEmail),null);
assert(!isApprovedConversionSignupEmail({...recoveryEnv,PURCHASE_CONVERSION_SIGNUP_APPROVAL_KEY:"c".repeat(64)},recoveryEmail));
assert(!isApprovedConversionSignupEmail({...recoveryEnv,PURCHASE_CONVERSION_SIGNUP_APPROVAL_KEY:undefined},recoveryEmail));
assert(!isApprovedConversionSignupEmail(recoveryEnv,"another@example.invalid"));
assert(!isApprovedConversionSignupEmail({...recoveryEnv,PURCHASE_CONVERSION_SIGNUP_RETENTION_READY:undefined},recoveryEmail));
for(const productId of ["wealth","money-shared-finance"]){
 const dest=conversionPilotHref(productId,"resume")!;
 const token=sealGuestPreview(firstSecret,productId,exactDraft,undefined,firstNow)!;
 const candidate=prepareConversionSignupRecovery(recoveryEnv,recoveryEmail,dest,token,firstNow);assert(candidate);
 assert.equal(prepareConversionSignupRecovery(recoveryEnv,"wrong@example.invalid",dest,token,firstNow),null);
 assert.equal(prepareConversionSignupRecovery(recoveryEnv,recoveryEmail,dest+"&x=1",token,firstNow),null);
 const bound=bindConversionSignupRecovery(recoveryEnv,newConversionTestId,recoveryEmail,candidate,firstNow);assert(bound);
 assert.equal(bound.expiresAt,firstNow.getTime()+3600000);
 assert(!bound.boundToken.includes(exactDraft.birthDate)&&!bound.boundToken.includes(recoveryEmail));
 const nextDevice=new Date(firstNow.getTime()+120000);
 assert.equal(openConversionSignupRecovery(recoveryEnv,newConversionTestId,recoveryEmail,productId,bound.boundToken,nextDevice),token);
 assert.equal(openConversionSignupRecovery(recoveryEnv,pilotUser,recoveryEmail,productId,bound.boundToken,nextDevice),null);
 assert.equal(openConversionSignupRecovery(recoveryEnv,newConversionTestId,"wrong@example.invalid",productId,bound.boundToken,nextDevice),null);
 assert.equal(openConversionSignupRecovery(recoveryEnv,newConversionTestId,recoveryEmail,productId==="wealth"?"money-shared-finance":"wealth",bound.boundToken,nextDevice),null);
 assert.equal(openConversionSignupRecovery(recoveryEnv,newConversionTestId,recoveryEmail,productId,bound.boundToken,new Date(bound.expiresAt)),null);
 assert.equal(openConversionSignupRecovery(recoveryEnv,newConversionTestId,recoveryEmail,productId,bound.boundToken.slice(0,-1)+(bound.boundToken.endsWith("0")?"1":"0"),nextDevice),null);
 assert.equal(openConversionSignupRecovery({...recoveryEnv,TOSS_CONVERSION_NEW_TEST_ACCOUNT_ID:undefined},newConversionTestId,recoveryEmail,productId,bound.boundToken,nextDevice),null);
}
console.log("signup recovery contract: PASS original expiry, same account/product, tamper, preapproved email, no URL birth data");

// Integration boundary: 65 presentation models do not imply 65 TEST-enabled
// purchases. Preserve the existing canonical product and compatibility routes.
{
 const ordinaryIds=getLaunchProductIds();
 const guides=COMPATIBILITY_GUIDE_SLUGS.map(slug=>getCompatibilityPublicGuide(slug)!);
 assert.equal(ordinaryIds.length,58);
 assert.equal(guides.length,7);
 for(const productId of ordinaryIds){
  assert(isSupportedDirectProduct(productId),productId);
  assert.deepEqual(parseEntryDestination("/checkout/"+productId),{kind:"product",productId});
  assert.equal(Boolean(conversionPilotHref(productId,"preview")),productId==="wealth"||productId==="money-shared-finance",productId);
 }
 for(const guide of guides){
  assert(!isSupportedDirectProduct(guide.product.id),guide.product.id);
  assert.equal(conversionPilotHref(guide.product.id,"preview"),null,guide.product.id);
  const formPath=guide.entryPath.split("#")[0];
  assert.deepEqual(parseEntryDestination(formPath),{kind:"compatibility",path:formPath});
  assert.equal(getCustomerContinuation(formPath),formPath);
  if(guide.isFamily)assert.equal(formPath,"/special-analysis/compatibility/family/parent-child");
 }
 assert.equal(new Set(guides.map(guide=>guide.entryPath.split("#")[0])).size,5);
 console.log("catalog integration boundary: PASS 58 direct-product contracts and 7 compatibility products on 5 existing forms; TEST payment allowlist stays at 2");
}

import {buildConversionCatalogPreviewHref,buildConversionCatalogPreviewModels,getConversionCompatibilityEntryHref,CONVERSION_CATALOG_PREVIEW_PATH} from "../app/lib/purchaseConversion/catalogPreview";
{
 const models=buildConversionCatalogPreviewModels(2027);
 assert.equal(models.length,65);
 assert.equal(new Set(models.map(model=>model.id)).size,65);
 for(const [kind,count] of [["topic",50],["period",8],["compatibility",7]] as const)assert.equal(models.filter(model=>model.kind===kind).length,count);
 for(const model of models){
  const link=buildConversionCatalogPreviewHref(model.id)!;
  assert.equal(new URL(link,"https://fixture.invalid").pathname,CONVERSION_CATALOG_PREVIEW_PATH);
  assert.equal(new URL(link,"https://fixture.invalid").searchParams.get("product"),model.id);
  const compatibilityHref=getConversionCompatibilityEntryHref(model.id);
  const previewHref=buildConversionCatalogPreviewHref(model.id,"preview");
  assert.equal(Boolean(compatibilityHref),model.kind==="compatibility",model.id);
  assert.equal(Boolean(previewHref),model.kind!=="compatibility",model.id);
  const html=renderToStaticMarkup(<ConversionIntroDesign model={model} pilotCatalogHref={CONVERSION_CATALOG_PREVIEW_PATH} pilotPreviewHref={compatibilityHref??previewHref??undefined}/>);
  if(compatibilityHref){assert(html.includes('href="'+compatibilityHref+'"'));assert(html.includes("기존 궁합 입력 화면 보기"));assert(html.includes("두 사람의 사주로 확인하는 궁합"));}
  else assert(html.includes("내 분석 미리보기"));
  for(const prefix of ["/checkout/","/api/","/auth/"])assert(!html.includes('href="'+prefix),model.id);
 }
 assert.equal(buildConversionCatalogPreviewHref("unknown"),null);
 assert.equal(getConversionCompatibilityEntryHref("wealth"),null);
 assert.equal(getConversionCompatibilityEntryHref("unknown"),null);
 for(const slug of COMPATIBILITY_GUIDE_SLUGS){const guide=getCompatibilityPublicGuide(slug)!;assert.equal(getConversionCompatibilityEntryHref(guide.product.id),getCompatibilityGuideEntryHref(guide));assert(parseEntryDestination(getCompatibilityGuideEntryHref(guide).split("#")[0]));}
 assert.equal(buildConversionCatalogPreviewHref("../checkout/wealth"),null);
 assert.equal(models.find(model=>model.id==="new-year-fortune")?.seasonalYear,2027);
 console.log("named-account catalog preview: PASS 65 grouped models, seasonal title and read-only destinations");
}

// No real account, provider or order IO. All expansion gates default closed.
const catalogCheckoutEnv={...readyEnv,PURCHASE_CONVERSION_CATALOG_CHECKOUT_READY:"true"};
for(const productId of getLaunchProductIds()){
 assert(isConversionCatalogCheckoutReady(catalogCheckoutEnv,pilotUser,productId),productId);
 assert(!isConversionCatalogCheckoutReady(readyEnv,pilotUser,productId),productId);
 assert(!isConversionCatalogCheckoutReady(catalogCheckoutEnv,newConversionTestId,productId),productId);
 assert(!isConversionCatalogCheckoutReady(catalogCheckoutEnv,syntheticSelf.id,productId),productId);
}
for(const key of ["PURCHASE_CONVERSION_CATALOG_CHECKOUT_READY","PURCHASE_CONVERSION_DIRECT_HANDOFF_READY","CUSTOMER_ENTRY_PUBLIC_ENABLED","CUSTOMER_ENTRY_PREPARE_ENABLED","DIRECT_PRODUCT_ENTRY_ENABLED","DIRECT_PRODUCT_CONFIRMATION_SECRET","TOSS_TEST_ACCOUNT_ID","TOSS_REVIEW_ACCOUNT_IDS","TOSS_HYBRID_ROUTING_ENABLED"])assert(!isConversionCatalogCheckoutReady({...catalogCheckoutEnv,[key]:undefined},pilotUser,"career"),key);
assert(!isConversionCatalogCheckoutReady({...catalogCheckoutEnv,TOSS_ALLOW_LIVE:"true"},pilotUser,"career"));
for(const slug of COMPATIBILITY_GUIDE_SLUGS)assert(!isConversionCatalogCheckoutReady(catalogCheckoutEnv,pilotUser,getCompatibilityPublicGuide(slug)!.product.id));
async function catalogCheckoutRegression(){
 const productId=getLaunchProductIds().find(id=>id!=="wealth"&&id!=="money-shared-finance"&&id!=="new-year-fortune")!;
 const input={productId,profileId:syntheticSelf.id,updatedAt:syntheticSelf.updatedAt};
 const deps={loadOwned:async(id:string)=>id===syntheticSelf.id?syntheticSelf:null,loadActive:async()=>syntheticSelf,checkSale:async()=> "ready" as const};
 assert.deepEqual(await prepareMemberCheckoutHandoff(input,catalogCheckoutEnv,pilotUser,deps),{ok:true,href:"/checkout/"+productId+"?profileId="+syntheticSelf.id});
 for(const [env,user] of [[readyEnv,pilotUser],[catalogCheckoutEnv,newConversionTestId],[catalogCheckoutEnv,syntheticSelf.id]] as const)assert.deepEqual(await prepareMemberCheckoutHandoff(input,env,user,deps),{ok:false,reason:"UNAVAILABLE"});
 assert.deepEqual(await prepareMemberCheckoutHandoff(input,catalogCheckoutEnv,pilotUser,{...deps,loadActive:async()=>syntheticSpouse}),{ok:false,reason:"ACTIVE_PROFILE_REQUIRED"});
 assert.deepEqual(await prepareMemberCheckoutHandoff({...input,updatedAt:"stale"},catalogCheckoutEnv,pilotUser,deps),{ok:false,reason:"PROFILE_CHANGED"});
 const owned=await prepareMemberCheckoutHandoff(input,catalogCheckoutEnv,pilotUser,{...deps,checkSale:async()=>({ownedEdition:"YEAR:2026"})});
 assert.deepEqual(owned,{ok:false,reason:"ALREADY_OWNED",reportHref:"/paid-analysis/"+productId+"/report?profileId="+syntheticSelf.id+"&edition=YEAR%3A2026"});
 assert.equal((await confirmOwnedMemberPreview(input,deps.loadOwned)).ok,false);
 assert.equal((await confirmOwnedMemberPreview(input,deps.loadOwned,new Date(),id=>isConversionCatalogCheckoutReady(catalogCheckoutEnv,pilotUser,id))).ok,true);
 console.log("catalog checkout expansion: PASS original TEST account only, canonical handoff, stale/other profile and duplicate checks; no provider IO");
}
catalogCheckoutRegression().catch(e=>{console.error(e);process.exitCode=1;});

// Public-member presentation is default-off and independent of TEST designation.
const publicMemberEnv={...catalogCheckoutEnv,PURCHASE_CONVERSION_PUBLIC_MEMBER_READY:"true",TOSS_LIVE_CHECKOUT_ENABLED:"true"};
for(const id of getLaunchProductIds()){
 assert(isPublicConversionMemberReady(publicMemberEnv,syntheticSelf.id,id),id);
 assert(!isPublicConversionMemberReady(catalogCheckoutEnv,syntheticSelf.id,id),id);
 assert(!isPublicConversionMemberReady(publicMemberEnv,pilotUser,id),id);
 assert(!isPublicConversionMemberReady(publicMemberEnv,newConversionTestId,id),id);
}
for(const key of ["PURCHASE_CONVERSION_PUBLIC_MEMBER_READY","CUSTOMER_ENTRY_PUBLIC_ENABLED","CUSTOMER_ENTRY_PREPARE_ENABLED","TOSS_LIVE_CHECKOUT_ENABLED","DIRECT_PRODUCT_ENTRY_ENABLED","DIRECT_PRODUCT_CONFIRMATION_SECRET","VERCEL_ENV","NEXT_PUBLIC_SUPABASE_URL"])assert(!isPublicConversionMemberReady({...publicMemberEnv,[key]:undefined},syntheticSelf.id,"wealth"),key);
for(const slug of COMPATIBILITY_GUIDE_SLUGS)assert(!isPublicConversionMemberReady(publicMemberEnv,syntheticSelf.id,getCompatibilityPublicGuide(slug)!.product.id));
async function publicMemberRegression(){
 const input={productId:"wealth",profileId:syntheticSelf.id,updatedAt:syntheticSelf.updatedAt};
 const deps={loadOwned:async(id:string)=>id===syntheticSelf.id?syntheticSelf:null,loadActive:async()=>syntheticSelf,checkSale:async()=> "ready" as const};
 assert.deepEqual(await preparePublicMemberCheckoutHandoff(input,publicMemberEnv,syntheticSelf.id,deps),{ok:true,href:"/checkout/wealth?profileId="+syntheticSelf.id});
 assert.deepEqual(await preparePublicMemberCheckoutHandoff(input,catalogCheckoutEnv,syntheticSelf.id,deps),{ok:false,reason:"UNAVAILABLE"});
 assert.deepEqual(await preparePublicMemberCheckoutHandoff(input,publicMemberEnv,newConversionTestId,deps),{ok:false,reason:"UNAVAILABLE"});
 assert.deepEqual(await preparePublicMemberCheckoutHandoff(input,publicMemberEnv,syntheticSelf.id,{...deps,loadActive:async()=>syntheticSpouse}),{ok:false,reason:"ACTIVE_PROFILE_REQUIRED"});
 assert.deepEqual(await preparePublicMemberCheckoutHandoff({...input,updatedAt:"old"},publicMemberEnv,syntheticSelf.id,deps),{ok:false,reason:"PROFILE_CHANGED"});
 assert.deepEqual(await preparePublicMemberCheckoutHandoff(input,publicMemberEnv,syntheticSelf.id,{...deps,checkSale:async()=>({ownedEdition:"YEAR:2026"})}),{ok:false,reason:"ALREADY_OWNED",reportHref:"/paid-analysis/wealth/report?profileId="+syntheticSelf.id+"&edition=YEAR%3A2026"});
 console.log("public member conversion: PASS default-off, TEST separation, canonical checkout, active profile and owned report; no provider IO");
}
publicMemberRegression().catch(e=>{console.error(e);process.exitCode=1;});

// Public detail -> preview must preserve the selected profile across navigation.
for(const productId of getLaunchProductIds()){
 const expected="/paid-analysis/"+productId+"/preview?profileId="+syntheticSelf.id;
 assert.equal(buildPublicConversionMemberPreviewHref(productId,syntheticSelf.id),expected);
 assert.equal(buildPublicConversionMemberPreviewHref(productId,syntheticSelf.id,syntheticSelf.id),expected);
 assert.equal(buildPublicConversionMemberPreviewHref(productId,syntheticSelf.id,syntheticSpouse.id),null);
}
assert(isPublicConversionPreviewProfileMatch(syntheticSelf.id,syntheticSelf.id));
for(const wrong of [undefined,null,"",syntheticSpouse.id,[syntheticSelf.id],"/admin"])assert(!isPublicConversionPreviewProfileMatch(syntheticSelf.id,wrong));
assert.equal(buildPublicConversionMemberPreviewHref("../checkout/wealth",syntheticSelf.id),null);
assert.equal(buildPublicConversionMemberPreviewHref("wealth","invalid"),null);
console.log("public preview navigation: PASS selected profile binding, reject missing, foreign and ambiguous profile IDs");

import {isPublicConversionGuestRecoveryReady} from "../app/lib/purchaseConversion/entryReadiness";
import {buildPublicGuestResumeHref,sealPublicGuestPreview,openPublicGuestPreview,preparePublicSignupRecovery,bindPublicSignupRecovery,openPublicSignupRecovery} from "../app/lib/purchaseConversion/publicGuestRecovery";
import {getPublicConversionResumeProduct} from "../app/lib/customerEntry/returnTo";
const publicGuestEnv={...publicMemberEnv,PURCHASE_CONVERSION_PUBLIC_GUEST_READY:"true",PURCHASE_CONVERSION_PUBLIC_GUEST_SCHEMA_READY:"true",PURCHASE_CONVERSION_PUBLIC_GUEST_RETENTION_READY:"true",PURCHASE_CONVERSION_PUBLIC_GUEST_KEY:"c".repeat(64),NEXT_PUBLIC_AUTH_CAPTCHA_ENABLED:"true",NEW_YEAR_LIVE_CHECKOUT_ENABLED:"true"};
const publicGuestNow=new Date("2026-12-08T03:00:00Z");
const fixtureEmail="public-guest@example.invalid";
for(const id of getLaunchProductIds()){
 assert(isPublicConversionGuestRecoveryReady(publicGuestEnv,id),id);
 const path=buildPublicGuestResumeHref(publicGuestEnv,id)!;
 assert.equal(getPublicConversionResumeProduct(path),id);
 assert.equal(getCustomerContinuation(path),path);
 const token=sealPublicGuestPreview(publicGuestEnv,id,exactDraft,undefined,publicGuestNow);
 assert(token,id);
 const intent=openPublicGuestPreview(publicGuestEnv,id,token,publicGuestNow);
 assert(intent,id);
 const candidate=preparePublicSignupRecovery(publicGuestEnv,fixtureEmail,path,token,publicGuestNow)!;
 assert(candidate,id);
 const bound=bindPublicSignupRecovery(publicGuestEnv,syntheticSelf.id,fixtureEmail,candidate,publicGuestNow)!;
 assert(bound,id);
 assert.equal(openPublicSignupRecovery(publicGuestEnv,syntheticSelf.id,fixtureEmail,id,bound.boundToken,publicGuestNow),token);
 assert.equal(openPublicSignupRecovery(publicGuestEnv,syntheticSpouse.id,fixtureEmail,id,bound.boundToken,publicGuestNow),null);
 assert.equal(openPublicSignupRecovery(publicGuestEnv,syntheticSelf.id,"different@example.invalid",id,bound.boundToken,publicGuestNow),null);
 assert.equal(openPublicSignupRecovery(publicGuestEnv,syntheticSelf.id,fixtureEmail,id,bound.boundToken,new Date(publicGuestNow.getTime()+3600000)),null);
 assert.equal(bindPublicSignupRecovery(publicGuestEnv,pilotUser,fixtureEmail,candidate,publicGuestNow),null);
 assert.equal(bindPublicSignupRecovery(publicGuestEnv,newConversionTestId,fixtureEmail,candidate,publicGuestNow),null);
 assert.equal(bindPublicSignupRecovery(publicGuestEnv,syntheticSelf.id,"different@example.invalid",candidate,publicGuestNow),null);
 assert.equal(openGuestPreview(publicGuestEnv.PURCHASE_CONVERSION_PUBLIC_GUEST_KEY,token,id,publicGuestNow),null);
 assert(planProductionFirstProfile(intent,[],null,true,undefined,publicGuestNow,"public").ok);
 assert(!planProductionFirstProfile(intent,[syntheticSelf],null,true,undefined,publicGuestNow,"public").ok);
}
for(const key of ["PURCHASE_CONVERSION_PUBLIC_GUEST_READY","PURCHASE_CONVERSION_PUBLIC_MEMBER_READY","PURCHASE_CONVERSION_PUBLIC_GUEST_SCHEMA_READY","PURCHASE_CONVERSION_PUBLIC_GUEST_RETENTION_READY","PURCHASE_CONVERSION_PUBLIC_GUEST_KEY","NEXT_PUBLIC_AUTH_CAPTCHA_ENABLED","TOSS_LIVE_CHECKOUT_ENABLED","DIRECT_PRODUCT_ENTRY_ENABLED"])assert(!isPublicConversionGuestRecoveryReady({...publicGuestEnv,[key]:undefined},"wealth"),key);
assert(!isPublicConversionGuestRecoveryReady({...publicGuestEnv,NEW_YEAR_LIVE_CHECKOUT_ENABLED:undefined},"new-year-fortune"));
assert(!isPublicConversionGuestRecoveryReady({...publicGuestEnv,PURCHASE_CONVERSION_PUBLIC_GUEST_KEY:publicGuestEnv.PURCHASE_CONVERSION_SIGNUP_APPROVAL_KEY},"wealth"));
assert.equal(sealPublicGuestPreview(publicGuestEnv,"wealth",{...exactDraft,relationshipType:"spouse"},undefined,publicGuestNow),null);
assert.equal(sealPublicGuestPreview(publicGuestEnv,"wealth",rangeDraft,undefined,publicGuestNow),null);
assert.equal(openPublicGuestPreview(publicGuestEnv,"wealth",sealGuestPreview(publicGuestEnv.PURCHASE_CONVERSION_PUBLIC_GUEST_KEY,"wealth",exactDraft,undefined,publicGuestNow),publicGuestNow),null);
for(const invalid of ["https://outside.invalid/paid-analysis/wealth/preview/resume","/paid-analysis/wealth/preview/resume?next=/admin","/paid-analysis/../preview/resume","/paid-analysis/wealth/preview/resume#x"])assert.equal(getPublicConversionResumeProduct(invalid),null);
for(const slug of COMPATIBILITY_GUIDE_SLUGS)assert(!isPublicConversionGuestRecoveryReady(publicGuestEnv,getCompatibilityPublicGuide(slug)!.product.id));
console.log("public guest recovery contract: PASS 58 products, separate scope, identity, expiry, profile and default-off checks; no auth/DB/provider IO");

// Source integration assertions: public recovery must bind only inside the
// authoritative new-signup branch, and persist only with distinct consent.
{
 const signup=readFileSync("app/api/auth/signup/route.ts","utf8");
 const store=readFileSync("app/lib/purchaseConversion/publicGuestRecoveryStore.ts","utf8");
 const schema=readFileSync("docs/purchase-conversion-public-guest-schema-candidate.sql","utf8");
 assert(signup.includes("if(publicCandidate)publicRecovery=bindPublicSignupRecovery(process.env,userId,signup.user.email,publicCandidate)"));
 assert(signup.indexOf("createdNewSignup = true;")<signup.indexOf("if(publicCandidate)publicRecovery=bindPublicSignupRecovery("));
 assert(signup.includes("if(policyComplete&&publicRecovery&&body.conversionRecoveryConsent===true)publicRecoverySaved=await savePublicSignupRecovery(publicRecovery)"));
 assert(signup.includes("response.cookies.set(PUBLIC_CONVERSION_BOUND_COOKIE,publicRecovery.boundToken")&&signup.includes("response.cookies.delete(PUBLIC_CONVERSION_GUEST_COOKIE)"));
 assert(store.includes('recovery_scope:"public"')&&store.includes('.eq("recovery_scope","public")'));
 assert(store.includes("requireVerifiedEmailAccount()")&&store.includes("isSignupPolicyComplete(user.id)")&&store.includes("openPublicSignupRecovery"));
 assert(!store.includes("PUBLIC_CONVERSION_GUEST_COOKIE"));
 assert(schema.includes("default 'pilot'")&&schema.includes("recovery_scope='pilot' and product_id in ('wealth','money-shared-finance')"));
 assert(!schema.includes("alter table public.orders")&&!schema.includes("grant "));
 console.log("public signup recovery wiring: PASS authoritative identity, consent, scoped storage and schema candidate only");
}

import {isPublicConversionGuestJourneyReady,buildPublicConversionGuestEntryHref} from "../app/lib/purchaseConversion/entryReadiness";
const publicJourneyEnv={...publicGuestEnv,PURCHASE_CONVERSION_PUBLIC_FIRST_PROFILE_READY:"true"};
for(const id of getLaunchProductIds()){
 assert(!isPublicConversionGuestJourneyReady(publicGuestEnv,id));
 assert.equal(buildPublicConversionGuestEntryHref(publicGuestEnv,id),undefined);
 assert(isPublicConversionGuestJourneyReady(publicJourneyEnv,id));
 assert.equal(buildPublicConversionGuestEntryHref(publicJourneyEnv,id),"/paid-analysis/"+id+"/preview/guest");
 const resume=buildPublicGuestResumeHref(publicJourneyEnv,id)!;
 assert(renderToStaticMarkup(<ConversionAuthContext returnTo={resume}/>).includes("구매 진행 중"),id);
}
assert.equal(buildPublicConversionGuestEntryHref(publicJourneyEnv,"../checkout/wealth"),undefined);
{
 const guest=readFileSync("app/paid-analysis/[productId]/preview/guest/actions.ts","utf8");
 const register=readFileSync("app/paid-analysis/[productId]/preview/resume/actions.ts","utf8");
 assert(guest.includes("isPublicConversionGuestJourneyReady")&&guest.includes("await getCurrentUser()")&&guest.includes('representation!=="as-entered"'));
 assert(register.includes("requireVerifiedEmailAccount()")&&register.includes("resolvePublicSignupPreview")&&register.includes("guestPreviewRevision(token)!==input.revision")&&register.includes('new Date(),"public"'));
 assert(register.indexOf("if(!plan.ok")<register.indexOf('.rpc("register_conversion_first_profile"'));
 assert(register.includes("matchesActiveGuestBirth(intent,profile)")&&register.includes("preparePublicConversionMemberCheckout"));
 assert(!register.includes('.from("orders")'));
 console.log("public guest journey wiring: PASS default-off first-profile gate, fixed routes, verified recovery and canonical checkout; no database/provider IO");
}

// Public NICE recovery reuses existing signed state and exact checkout path;
// no real provider or financial call. Pilot routes remain distinct.
import {getPublicConversionNiceContinuation} from "../app/lib/customerEntry/returnTo";
import {conversionNicePopupDestination} from "../app/lib/purchaseConversion/niceRecovery";
const publicNiceEnv={...publicMemberEnv,NEW_YEAR_LIVE_CHECKOUT_ENABLED:"true"};
for(const id of getLaunchProductIds()){
 const path="/checkout/"+id+"?profileId="+syntheticSelf.id;
 assert.equal(getPublicConversionNiceContinuation(path)?.productId,id);
 const token=issueConversionNiceRecovery(publicNiceEnv,syntheticSelf.id,niceState,path,niceNow+300000,niceNow);
 assert(token,id);
 assert.equal(recoverConversionNicePath(publicNiceEnv,syntheticSelf.id,niceState,token,niceNow+1),path);
 assert.equal(recoverConversionNicePath(publicNiceEnv,syntheticSpouse.id,niceState,token,niceNow+1),null);
 assert.equal(recoverConversionNicePath(publicNiceEnv,syntheticSelf.id,niceOtherState,token,niceNow+1),null);
 assert.equal(recoverConversionNicePath(publicNiceEnv,syntheticSelf.id,niceState,token,niceNow+300000),null);
 assert.equal(recoverConversionNicePath({...publicNiceEnv,PURCHASE_CONVERSION_PUBLIC_MEMBER_READY:undefined},syntheticSelf.id,niceState,token,niceNow+1),null);
 assert.equal(issueConversionNiceRecovery(publicNiceEnv,pilotUser,niceState,path,niceNow+300000,niceNow),null);
 assert.equal(issueConversionNiceRecovery(publicNiceEnv,newConversionTestId,niceState,path,niceNow+300000,niceNow),null);
 assert.equal(conversionNicePopupDestination("success",path),path);
 for(const status of ["error","underage","cancelled"] as const)assert.equal(new URL(conversionNicePopupDestination(status,path),"https://example.invalid").pathname,"/account");
}
for(const slug of COMPATIBILITY_GUIDE_SLUGS){const path="/checkout/"+getCompatibilityPublicGuide(slug)!.product.id+"?profileId="+syntheticSelf.id;assert.equal(issueConversionNiceRecovery(publicNiceEnv,syntheticSelf.id,niceState,path,niceNow+300000,niceNow),null);}
assert.equal(issueConversionNiceRecovery({...publicNiceEnv,NEW_YEAR_LIVE_CHECKOUT_ENABLED:undefined},syntheticSelf.id,niceState,"/checkout/new-year-fortune?profileId="+syntheticSelf.id,niceNow+300000,niceNow),null);
for(const path of ["https://outside.invalid/checkout/wealth?profileId="+syntheticSelf.id,"/checkout/wealth?profileId="+syntheticSelf.id+"&next=/admin","/checkout/wealth","/checkout/unknown-product?profileId="+syntheticSelf.id]){
 assert.equal(issueConversionNiceRecovery(publicNiceEnv,syntheticSelf.id,niceState,path,niceNow+300000,niceNow),null);
 assert.equal(conversionNicePopupDestination("success",path),"/account?nice=success");
}
console.log("public NICE recovery: PASS canonical 58 product destinations, account/state/expiry and TEST isolation, no provider IO");

// Keep selected family subtype in the existing form across auth and profile selection.
import {getFamilyCompatibilityEntryPath,parseFamilyRelationshipSelection,getFamilyRelationshipEntryPath,buildEntryProfileHref,buildEntryReturnPath} from "../app/lib/customerEntry/returnTo";
for(const [slug,selection] of [["parent-child","parent_child"],["siblings","siblings"],["other-family","other_family"]] as const){
 const guide=getCompatibilityPublicGuide(slug)!;
 const path=getFamilyCompatibilityEntryPath(guide.product.id)!;
 assert.equal(path,getFamilyRelationshipEntryPath(selection));
 assert.equal(getCompatibilityGuideEntryHref(guide),path+"#family-relationship-selector");
 assert.equal(getCustomerContinuation(path),path);
 const destination=parseEntryDestination(path)!;assert.equal(destination.kind,"compatibility");
 assert.equal(buildEntryReturnPath(destination,syntheticSelf.id),path);
 const profileHref=buildEntryProfileHref(destination);
 assert.equal(new URL(profileHref,"https://fixture.invalid").searchParams.get("entryReturnTo"),path);
 assert.equal(getCustomerContinuation(profileHref),profileHref);
 assert.equal(parseFamilyRelationshipSelection(selection),selection);
}
for(const bad of [undefined,null,["siblings"],"unknown","siblings&next=/admin"])assert.equal(parseFamilyRelationshipSelection(bad),null);
for(const bad of ["?relationship=unknown","?relationship=siblings&next=/admin","?relationship=siblings&relationship=other_family"])assert.equal(parseEntryDestination("/special-analysis/compatibility/family/parent-child"+bad),null);
console.log("family compatibility: PASS exact subtype guide/checkout/auth/profile return on existing form; no engine or payment changes");

// The public storefront must actually mount the approved design, not only link to a preview.
const publicIntro=renderToStaticMarkup(<ConversionIntroDesign model={pilot} pilotCatalogHref="/deep-analysis?category=money" birthEntry={<a href="/paid-analysis/wealth/preview/guest">내 분석 미리보기</a>} publicAction={{eyebrow:"맞춤 분석",heading:"내 분석 미리보기",description:"사주 확인 후 구매를 선택하세요."}}/>);
assert(publicIntro.includes('data-conversion-design="intro"')&&publicIntro.includes('href="/paid-analysis/wealth/preview/guest"'));
const publicCatalog=renderToStaticMarkup(<ConversionPilotCatalog publicStorefront heading="재물운" items={[{model:pilot,href:pilot.canonicalPath},{model:financePilot,href:financePilot.canonicalPath}]}/>);
assert(publicCatalog.includes('data-conversion-public-catalog="true"')&&publicCatalog.includes('href="/paid-analysis/wealth"'));
console.log("public storefront shared design mount: PASS");

// All 65 launch products: remove the duplicate detail usage notice; retain purchase disclosures at checkout.
{
 const detailSource=readFileSync("app/components/PremiumProductDetail.tsx","utf8");
 const guideSource=readFileSync("app/special-analysis/compatibility/guide/[slug]/page.tsx","utf8");
 const oldDetail=readFileSync("app/components/CustomerFirstPremiumDetail.tsx","utf8");
 const oldFinance=readFileSync("app/components/MoneySharedFinancePilotDetail.tsx","utf8");
 const checkout=readFileSync("app/checkout/[productId]/CheckoutAccessPanel.tsx","utf8");
 const noticeSource=detailSource.split("beforePurchase={")[1]?.split("birthEntry={")[0]??"";
 assert(noticeSource.trim()==='unpurchased?<ProductReviewSummary productId={product.id} compactWhenEmpty/>:null}',"shared storefront keeps only verified reviews in the former notice slot");
 assert(!detailSource.includes("상품 이용 안내")&&!guideSource.includes("궁합 분석 이용 방법"));
 for(const source of [oldDetail,oldFinance])assert(!source.includes("구매 전 확인할 내용")&&!source.includes("결제 후 이용 순서와 보관 기간")&&source.includes("<ProductReviewSummary"));
 assert(guideSource.includes("getCompatibilityGuideEntryHref(guide)")&&guideSource.includes("실제 분석을 시작할 때는 로그인과 프로필이 필요합니다."));
 assert(checkout.includes("결제 승인일부터 12개월")&&checkout.includes("결제 및 분석 생성 안내")&&checkout.includes("청약철회")&&checkout.includes("/refund"));
 for(const id of [...getLaunchProductIds(),...COMPATIBILITY_GUIDE_SLUGS.map(slug=>getCompatibilityPublicGuide(slug)!.product.id)]){
  const model=buildConversionDesignModel(id,id==="new-year-fortune"?2027:undefined)!;
  const html=renderToStaticMarkup(<ConversionIntroDesign model={model} beforePurchase={model.kind==="compatibility"?undefined:<div>구매 인증 후기</div>}/>);
  for(const label of ["상품 이용 안내","구매 전 확인할 내용","궁합 분석 이용 방법"])assert(!html.includes(label),id);
  assert(html.includes('data-conversion-legacy-story="')&&html.includes('data-conversion-preview-cta="true"'),id);
  if(model.kind!=="compatibility")assert(html.includes("구매 인증 후기")&&html.includes("구매 후 12개월 동안 다시 보기"),id);
 }
}

// Direct numeric input must replace the two-step traditional hour selection.
{
 const birthUI=readFileSync("app/components/purchaseConversion/ConversionBirthInput.tsx","utf8");
 assert(birthUI.includes('aria-label="태어난 시"') && birthUI.includes('aria-label="태어난 분"') && birthUI.includes('inputMode="numeric"') && !birthUI.includes("BIRTH_TIME_RANGES") && !birthUI.includes("getBirthTimeOptions"), "direct clock UI without traditional-hour dropdown");
}

// One visual time field; retain both accessible numeric inputs and their direct-entry behavior.
assert(readFileSync("app/components/purchaseConversion/ConversionBirthInput.tsx","utf8").includes('data-conversion-birth-clock="true"'), "birth clock must have a single shared field");

// Compact side-by-side date and clock; calendar remains anchored to the full row.
{
 const birthUI=readFileSync("app/components/purchaseConversion/ConversionBirthInput.tsx","utf8");
 const picker=readFileSync("app/components/GuestBirthDatePicker.tsx","utf8");
 assert(birthUI.includes('data-conversion-birth-row="true"') && birthUI.includes("w-[6.75rem]") && birthUI.includes("compact inlineRow") && (birthUI.match(/placeholder="__"/g)||[]).length===2);
 assert(picker.includes("inlineRow=false") && picker.includes('inlineRow?"static":"relative"'));
}

// Auto-advance only for a valid two-digit hour, preserving empty placeholders and correction.
{
 const birthUI=readFileSync("app/components/purchaseConversion/ConversionBirthInput.tsx","utf8");
 assert(birthUI.includes("index===0&&next[0].length===2&&Number(next[0])<=23")&&birthUI.includes("minuteRef.current?.focus()")&&birthUI.includes("aria-invalid={invalidHour}")&&birthUI.includes("aria-invalid={invalidMinute}"));
}

// Canonical detail uses the same already-tested guest form and purchase transition.
{
 const route=readFileSync("app/paid-analysis/[productId]/page.tsx","utf8");
 const detail=readFileSync("app/components/PremiumProductDetail.tsx","utf8");
 const legacyGuest=readFileSync("app/paid-analysis/[productId]/preview/guest/page.tsx","utf8");
 assert(route.includes('!user&&!profileId&&from!=="guest-recommendation"')&&route.includes("initialSelection:await getPublicGuestSelection(product.id)")&&route.includes("beginPurchase:savePublicGuestJourney"));
 assert.equal((route.match(/publicGuestJourney=\{publicGuestJourney\}/g)||[]).length,2);
 assert(detail.includes("publicGuestJourney&&unpurchased&&!pendingSale&&!profileId&&!guestRecommendation")&&detail.includes("selfOnly renderIntro={renderIntro}"));
 assert(legacyGuest.includes("getPublicGuestSelection(productId)")&&legacyGuest.includes("await getCurrentUser()"));
 for(const id of getLaunchProductIds()){
  const model=buildConversionDesignModel(id,id==="new-year-fortune"?2027:undefined)!;
  const html=renderToStaticMarkup(<ConversionGuestJourney model={model} catalogHref={model.canonicalPath} selfOnly beginPurchase={async()=>({ok:false})} renderIntro={entry=><ConversionIntroDesign model={model} birthEntry={entry} beforePurchase={<div>구매 인증 후기</div>}/>}/>);
  assert(html.includes('data-conversion-birth-draft="true"')&&html.includes("구매 인증 후기")&&!html.includes("내 분석 미리보기")&&!html.includes("data-conversion-guest-result"),id);
 }
}

// Preserve accessible stages without any visual numbers or connecting line, and use the same mobile purchase offset in public and pilot shells.
{
 const previewSource=readFileSync("app/components/purchaseConversion/ConversionDesign.tsx","utf8");
 const readingSource=readFileSync("app/components/purchaseConversion/ConversionPersonalPreview.tsx","utf8");
 const shellSource=readFileSync("app/components/AppShell.tsx","utf8");
 assert(previewSource.includes('data-conversion-steps="true" aria-label="구매 진행 단계" className="sr-only"'));
 assert(!previewSource.split("\n").find(line=>line.includes("data-conversion-steps"))?.includes("{i+1}"));
 assert(readingSource.includes('text-sm font-bold text-[#7951ab] sm:text-xs'));
 assert(shellSource.includes('className="unboda-detail-theme min-h-screen bg-[#f5f7fc] text-[#11162d] [--conversion-purchase-bottom:calc(5.5rem+env(safe-area-inset-bottom))] lg:[--conversion-purchase-bottom:0px]"'));
}

 // Exhaustive launch coverage, actual computed evidence, member markup, time uncertainty and pair direction.
 {
  const ordinary=getLaunchProductIds(),pairIds=COMPATIBILITY_GUIDE_SLUGS.map(s=>getCompatibilityPublicGuide(s)!.product.id);
  assert.equal(ordinary.length,58);assert.equal(pairIds.length,7);
  const distinct=new Set<string>();
  for(const productId of ordinary){
   const year=productId==="new-year-fortune"?2028:undefined;
   const reading=buildPersonalPreview(productId,computed,year);assert(reading,productId);
   assert(reading.fact&&reading.interpretation&&reading.question&&reading.topic,productId);
   assert(Object.values(computed.percentages).some(v=>reading.interpretation.includes(v.toFixed(1)+"%")),productId);
   assert(!distinct.has(reading.interpretation),productId);distinct.add(reading.interpretation);
   const other=buildPersonalPreview(productId,{...computed,pillars:{...computed.pillars,day:computed.pillars.day[0]==="甲"?"丙子":"甲子"}},year);
   assert(other&&other.fact!==reading.fact,productId);
   const unknown=buildPersonalPreview(productId,unknownChart,year);
   if(productId==="daeun-current")assert.equal(unknown,null);
   else assert(unknown?.interpretation.includes("태어난 시간을 뺀 사주"),productId);
   const model=buildConversionDesignModel(productId,year)!;
   const member=renderToStaticMarkup(<ConversionPreviewDesign model={model} activeProfile={syntheticSelf}/>);
   assert(member.includes('data-conversion-preview-reading="true"'),productId);
   const card=renderToStaticMarkup(<ConversionPersonalPreview productId={productId} chart={computed} label="합성 고객" seasonalYear={year}/>);
   assert(card.includes("내 사주 풀이 미리보기")&&card.includes('data-conversion-personal-fact="true"'),productId);
   if(year)assert(card.includes("2028년 신년운세"));
  }
  const second=buildConversionChart({...syntheticSpouse,birthDate:"1992-05-20"},"wealth");assert(second);
  for(const id of pairIds){
   const reading=buildPairPersonalPreview(id,computed,second);assert(reading,id);
   assert(!distinct.has(reading.interpretation),id);distinct.add(reading.interpretation);
   assert(reading.fact.includes(computed.pillars.day[0])&&reading.fact.includes(second.pillars.day[0]),id);
   assert(buildPairPersonalPreview(id,unknownChart,second)?.interpretation.includes("시주를 제외한"),id);
   const reversed=buildPairPersonalPreview(id,second,computed);assert(reversed,id);
   const card=renderToStaticMarkup(<ConversionPersonalPreviewCard reading={reading} heading={"두 사람의 사주 · "+reading.topic}/>);
   assert(card.includes("내 사주 풀이 미리보기")&&card.includes('data-conversion-preview-reading="true"'),id);
  }
  assert.equal(distinct.size,65);
  assert.equal(buildPairPersonalPreview("unknown",computed,second),null);
  for(const path of ["PaidCompatibilityAnalysisClient","PaidFamilyExtendedAnalysisClient","PaidFamilyParentChildAnalysisClient"]){
   const source=readFileSync("app/components/"+path+".tsx","utf8");
   assert(source.includes("personalInput={canSubmit&&myChart?")&&source.includes("partner:{...form,birthDate}"),path);
  }
  const pairPreview=readFileSync("app/components/CompatibilityReportValuePreview.tsx","utf8");
  assert(pairPreview.includes("buildPairPersonalPreview(coverId,personalInput.mine,partnerChart)")&&pairPreview.includes("<ConversionPersonalPreviewCard"));
  console.log("personal preview coverage: PASS 65 unique launch readings (58 single + 7 pair), known/unknown time, seasonal year, existing member markup and pair input wiring");
 }

 // Public horizontal card layouts: preserve all product identities, images, amounts and destinations.
 {
  const ids=[...getLaunchProductIds().filter(id=>id!=="new-year-fortune"&&buildConversionDesignModel(id)?.kind==="period"),...COMPATIBILITY_GUIDE_SLUGS.map(slug=>getCompatibilityPublicGuide(slug)!.product.id)];
  assert.equal(new Set(ids).size,14);
  for(const kind of ["period","compatibility"]){
   const items=ids.map(id=>buildConversionDesignModel(id,id==="new-year-fortune"?2027:undefined)!).filter(m=>m.kind===kind).map(model=>({model,href:model.canonicalPath}));
   assert.equal(items.length,7);
   const html=renderToStaticMarkup(<ConversionPilotCatalog publicStorefront items={items}/>);
   assert(html.includes('data-conversion-horizontal-grid="true"')&&html.includes("grid gap-3 sm:grid-cols-2"));
   assert(html.includes("grid-cols-[minmax(0,42%)_minmax(0,1fr)]")&&html.includes("sm:grid-cols-[minmax(0,44%)_minmax(0,1fr)]")&&html.includes("aspect-[4/3]"));
   assert(!html.includes("max-w-[760px]")&&!html.includes("상품 설명 보기"));
   for(const {model,href} of items){assert(html.includes('data-conversion-pilot-product="'+model.id+'"')&&html.includes('href="'+href+'"')&&html.includes(model.amount.toLocaleString("ko-KR")+"원"),model.id);}
  }
  const page=readFileSync("app/special-analysis/compatibility/page.tsx","utf8");
  assert(page.includes("max-w-6xl")&&page.includes("<ConversionPilotCatalog publicStorefront items={publicModels}"));
  const marketplace=readFileSync("app/components/PremiumCatalogMarketplace.tsx","utf8");
  const section=readFileSync("app/components/PremiumCatalogSection.tsx","utf8");
  assert(section.includes('separateCatalog ? listPeriodCatalogProducts().filter(p => p.id !== "new-year-fortune")'));
  assert(!marketplace.includes("seasonalModel")&&!marketplace.includes("publicModels.push("),"do not reinsert the standalone new-year product");
  assert(marketplace.includes("publicModels.length===(isPeriod?periodProducts.length:currentGroup?.products.length)"),"count equals the seven visible period products");
  assert(getLaunchProductIds().includes("new-year-fortune")&&buildConversionDesignModel("new-year-fortune",2027),"standalone new-year product remains registered");
  console.log("public horizontal catalog: PASS 7 period + 7 compatibility; standalone new-year product, topic list and pilot preserved");
 }


import {CompatibilityGuestJourney} from "../app/components/purchaseConversion/CompatibilityGuestJourney";
import {CompatibilityGuestResume} from "../app/components/purchaseConversion/CompatibilityGuestResume";
import {validateCompatibilityGuestRequest,compatibilityGuestCheckoutPayload,sameCompatibilityGuestBirth,type CompatibilityGuestRequest} from "../app/lib/purchaseConversion/compatibilityGuestContract";
import {sealCompatibilityGuest,openCompatibilityGuest,bindCompatibilityGuestSignup,openBoundCompatibilityGuest} from "../app/lib/purchaseConversion/compatibilityGuestRecovery";
import {prepareDirectCompatibilityInput} from "../app/lib/customerEntry/compatibilityPreparation";
for(const slug of COMPATIBILITY_GUIDE_SLUGS){
 const guide=getCompatibilityPublicGuide(slug)!;
 const id=guide.product.id,model=buildConversionDesignModel(id)!;
 const context=slug==="workplace"?{workplaceRelation:"peer"}:slug==="parent-child"?{userRole:"parent"}:slug==="other-family"?{relationshipKind:"cousins",userRole:"cousin"}:{};
 const input:CompatibilityGuestRequest={productId:id,mine:{draft:{...exactDraft,label:"합성 본인"}},partner:{draft:{...exactDraft,label:"합성 상대",birthDate:"1992-02-11",birthTime:"10:00",gender:"여성",calendarType:"음력"}},context};
 const checked=validateCompatibilityGuestRequest(input,publicGuestNow);
 assert(checked,id+" validated pair");
 for(const mineKnown of [true,false])for(const partnerKnown of [true,false]){
  const v=validateCompatibilityGuestRequest({...input,mine:{draft:{...input.mine.draft,birthTimeKnown:mineKnown,birthTime:mineKnown?"12:11":""}},partner:{draft:{...input.partner.draft,birthTimeKnown:partnerKnown,birthTime:partnerKnown?"10:00":""}}},publicGuestNow);
  assert(v,id+" known/unknown time");
  assert(prepareDirectCompatibilityInput({productId:id,profile:{...syntheticSelf,...v.mine},partner:v.partner,userRole:v.context.userRole,relationshipKind:v.context.relationshipKind,evaluationDate:"2026-12-08"}));
 }
 assert(sameCompatibilityGuestBirth(checked.mine,{...syntheticSelf,...checked.mine}));
 assert(!sameCompatibilityGuestBirth(checked.mine,{...checked.mine,birthDate:"1991-01-15"}));
 const handoff=compatibilityGuestCheckoutPayload(id,checked.partner,checked.context);assert(handoff);
 assert.deepEqual("familyMember" in handoff.payload?handoff.payload.familyMember:handoff.payload,checked.partner);
 const token=sealCompatibilityGuest(publicJourneyEnv,input,publicGuestNow);assert(token,id+" cookie");
 assert(token.length<=3400);
 assert(!Buffer.from(token.split(".")[0],"base64url").toString("utf8").includes("합성 상대"));
 assert.deepEqual(openCompatibilityGuest(publicJourneyEnv,id,token,publicGuestNow)?.checked.context,checked.context);
 assert.equal(openCompatibilityGuest(publicJourneyEnv,"wealth",token,publicGuestNow),null);
 assert.equal(openCompatibilityGuest(publicJourneyEnv,id,token+"x",publicGuestNow),null);
 assert.equal(openCompatibilityGuest(publicJourneyEnv,id,token,new Date(publicGuestNow.getTime()+3600000)),null);
 assert.equal(sealCompatibilityGuest({},input,publicGuestNow),null);
 assert.equal(sealCompatibilityGuest(publicJourneyEnv,{...input,context:{...context,workplaceRelation:"invalid"}},publicGuestNow),null);
 const resume="/special-analysis/compatibility/guide/"+slug+"/resume";
 const bound=bindCompatibilityGuestSignup(publicJourneyEnv,resume,token,syntheticSelf.id,fixtureEmail,publicGuestNow);assert(bound);
 assert(openBoundCompatibilityGuest(publicJourneyEnv,id,bound.token,syntheticSelf.id,fixtureEmail,publicGuestNow));
 assert.equal(openBoundCompatibilityGuest(publicJourneyEnv,id,bound.token,syntheticSpouse.id,fixtureEmail,publicGuestNow),null);
 assert.equal(openBoundCompatibilityGuest(publicJourneyEnv,id,bound.token,syntheticSelf.id,"other@example.invalid",publicGuestNow),null);
 assert.equal(bindCompatibilityGuestSignup(publicJourneyEnv,resume,token,pilotUser,fixtureEmail,publicGuestNow),null);
 assert.equal(bindCompatibilityGuestSignup(publicJourneyEnv,resume,token,newConversionTestId,fixtureEmail,publicGuestNow),null);
 assert.equal(getCustomerContinuation(resume),resume);
 assert.equal(getAuthBackHref(resume),resume.slice(0,-7));
 const markup=renderToStaticMarkup(<CompatibilityGuestJourney model={model} beginPurchase={async()=>({ok:false})}/>);
 assert.equal((markup.match(/data-conversion-birth-draft/g)||[]).length,2,id+" both input forms");
 assert(markup.includes("궁합 미리 보기")&&!markup.includes('href="/auth/login'));
 const restored=renderToStaticMarkup(<CompatibilityGuestJourney model={model} initialRequest={input} beginPurchase={async()=>({ok:false})}/>);
 assert(restored.includes('data-compatibility-guest-preview="true"')&&restored.includes("합성 상대"));
 const review=renderToStaticMarkup(<CompatibilityGuestResume slug={slug} revision="fixture" mine={checked.mine} partner={checked.partner} context={checked.context} firstProfile matches={[]} continuePurchase={async()=>({ok:false})} clearCompleted={async()=>{}}/>);
 assert(review.includes("내 사주 등록하고 결제 계속하기")&&review.includes("합성 상대"));
}
console.log("compatibility public guest contracts: 7 products, both birth-time modes, paid snapshot agreement, protected recovery, account isolation");
