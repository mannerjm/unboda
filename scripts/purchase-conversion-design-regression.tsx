import React from "react";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { getLaunchProductIds } from "../app/lib/paidAnalysisTopicConfig";
import { COMPATIBILITY_GUIDE_SLUGS,getCompatibilityPublicGuide } from "../app/lib/compatibilityPublicGuides";
import { buildConversionDesignModel, CONVERSION_DESIGN_PILOT_ID } from "../app/lib/purchaseConversion/designModel";
import { ConversionIntroDesign,ConversionPreviewDesign } from "../app/components/purchaseConversion/ConversionDesign";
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
 assert(b.includes('data-conversion-steps="true"')&&b.includes("내 사주 확인")&&b.includes("풀이 미리보기")&&b.includes("결제하고 보기"),id);
 assert.equal((b.match(/<details\b/g)??[]).length,model.lockedTopics.length,id);
 assert(b.includes("결제하고 전체 풀이 보기")&&b.includes("나만의 풀이는 결제 후에 볼 수 있어요."),id);
 assert(!b.includes("/checkout/"),id);
}
console.log("reference layout: PASS all 65 public models, no duplicate recommendations, stage indicators, accordion and locked purchase bar");

// Customer-facing new common UI should avoid internal engineering terms.
const easyChart=renderToStaticMarkup(<ConversionChartPreview chart={computed}/>);
for(const word of ["명식","가중치","천간","지장간","미상","명리 엔진"])assert(!easyChart.includes(word),word);
for(const word of ["태어난 해","태어난 시간","오행은 목·화·토·금·수"])assert(easyChart.includes(word),word);
assert.deepEqual([...easyChart.matchAll(/data-conversion-element="([^"]+)"/g)].map(m=>m[1]),["목","화","토","금","수"]);
for(const [name,hanja] of [["목","木"],["화","火"],["토","土"],["금","金"],["수","水"]])assert(easyChart.includes(name+' <span class="font-normal">'+hanja+"</span>"),name);
assert(easyChart.includes("여덟 글자"));
console.log("plain Korean shared chart labels: PASS");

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

import {buildPersonalPreview} from "../app/lib/purchaseConversion/personalPreview";
import {ConversionPersonalPreview} from "../app/components/purchaseConversion/ConversionPersonalPreview";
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

import {isConversionCheckoutPilotEnabled,prepareMemberCheckoutHandoff,conversionCheckoutBackHref} from "../app/lib/purchaseConversion/memberCheckoutContract";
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
assert(!isConversionMemberPilotAccount(productionTestEnv,null));
const newSignupTestId="fbfa7532-205c-4346-bf06-0123456789ab";
const newSignupTestEnv={...productionTestEnv,TOSS_NEW_SIGNUP_TEST_ACCOUNT_ID:newSignupTestId};
assert(!isConversionMemberPilotAccount(productionTestEnv,newSignupTestId));
assert(isConversionMemberPilotAccount(newSignupTestEnv,newSignupTestId));
assert(isConversionMemberPilotAccount(newSignupTestEnv,pilotUser));
assert(!isConversionMemberPilotAccount(newSignupTestEnv,syntheticSelf.id));
assert(!isConversionMemberPilotAccount({...newSignupTestEnv,TOSS_REVIEW_ACCOUNT_IDS:undefined},newSignupTestId));
assert(!isConversionMemberPilotAccount({...newSignupTestEnv,TOSS_NEW_SIGNUP_TEST_ACCOUNT_ID:"invalid"},newSignupTestId));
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
import {conversionRangePreviewTime,emptyConversionBirthDraft} from "../app/lib/purchaseConversion/birthDraft";
import {prepareConversionBirthRecord} from "../app/lib/purchaseConversion/birthProvenance";
assert.equal(conversionRangePreviewTime("wu"),"12:30");
assert.equal(conversionRangePreviewTime("unknown"),"");
const rangeDraft={...emptyConversionBirthDraft(),label:"합성 검증",birthDate:syntheticSelf.birthDate,gender:syntheticSelf.gender,range:"wu",rangeOnly:true,birthTime:conversionRangePreviewTime("wu")};
assert(!prepareConversionBirthRecord(rangeDraft,"wealth",new Date("2026-12-06T03:00:00Z")).valid);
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

import {planFirstConversionProfile} from "../app/lib/purchaseConversion/firstProfilePlan";
import {sealGuestPreview as sealFirstProfilePreview,openGuestPreview as openFirstProfilePreview} from "../app/lib/purchaseConversion/productionGuestContinuation";
const firstProfileClock=new Date("2026-12-06T03:00:00Z");
const firstProfileSecret="synthetic-first-profile-secret-not-a-real-credential";
function firstProfileIntent(draft:typeof rangeDraft,productId="wealth"){
 const token=sealFirstProfilePreview(firstProfileSecret,productId,draft,undefined,firstProfileClock);
 assert(token);
 const intent=openFirstProfilePreview(firstProfileSecret,token,productId,firstProfileClock);
 assert(intent);
 return intent;
}
for(const productId of ["wealth","money-shared-finance"]){
 const rangeIntent=firstProfileIntent(rangeDraft,productId);
 assert.deepEqual(planFirstConversionProfile(rangeIntent,[],null,undefined,firstProfileClock),{kind:"exact-time-required"});
 assert.deepEqual(planFirstConversionProfile(rangeIntent,[],null,"11:00",firstProfileClock),{kind:"blocked"});
 const confirmed=planFirstConversionProfile(rangeIntent,[],null,"12:10",firstProfileClock);
 assert(confirmed.kind==="create"&&confirmed.input.birthTime==="12:10"&&confirmed.input.birthTimeKnown===true);
 const unknownIntent=firstProfileIntent({...rangeDraft,range:"",rangeOnly:false,birthTime:"",birthTimeKnown:false},productId);
 const unknown=planFirstConversionProfile(unknownIntent,[],null,undefined,firstProfileClock);
 assert(unknown.kind==="create"&&unknown.input.birthTime==="12:00"&&unknown.input.birthTimeKnown===false);
 const exactIntent=firstProfileIntent({...rangeDraft,rangeOnly:false,birthTime:"12:00"},productId);
 const exact=planFirstConversionProfile(exactIntent,[],null,undefined,firstProfileClock);
 assert(exact.kind==="create"&&exact.input.birthTime==="12:00");
 assert.deepEqual(planFirstConversionProfile(rangeIntent,[syntheticSelf],null,undefined,firstProfileClock),{kind:"reuse",profile:syntheticSelf,activate:true});
 assert.deepEqual(planFirstConversionProfile(rangeIntent,[syntheticSelf],null,"12:10",firstProfileClock),{kind:"blocked"});
 assert.deepEqual(planFirstConversionProfile(rangeIntent,[syntheticSelf],syntheticSelf.id,"12:10",firstProfileClock),{kind:"blocked"});
 assert.deepEqual(planFirstConversionProfile(rangeIntent,[syntheticSelf,syntheticSpouse],syntheticSelf.id,undefined,firstProfileClock),{kind:"reuse",profile:syntheticSelf,activate:false});
 assert.deepEqual(planFirstConversionProfile(rangeIntent,[syntheticSelf,syntheticSpouse],syntheticSpouse.id,undefined,firstProfileClock),{kind:"blocked"});
 assert.deepEqual(planFirstConversionProfile(rangeIntent,[syntheticSelf,syntheticSpouse],null,undefined,firstProfileClock),{kind:"blocked"});
 assert.deepEqual(planFirstConversionProfile(rangeIntent,[{...syntheticSelf,birthDate:"1990-01-16"}],null,undefined,firstProfileClock),{kind:"blocked"});
 assert.deepEqual(planFirstConversionProfile(firstProfileIntent({...rangeDraft,relationshipType:"spouse"},productId),[],null,undefined,firstProfileClock),{kind:"blocked"});
}
console.log("first profile plan: PASS explicit exact-time confirmation, unknown time, retry reuse, no existing profile overwrite or activation switch");

import {issueConversionOrderConfirmation,verifyConversionOrderConfirmation} from "../app/lib/purchaseConversion/conversionOrderConfirmation";
import {buildAnalysisInputSnapshot as buildConversionOrderSnapshot} from "../app/lib/analysisInputSnapshot";
const conversionOrderEnv={...newSignupTestEnv,SUPABASE_SERVICE_ROLE_KEY:"synthetic-conversion-order-secret-32-bytes"};
const conversionOrderNow=firstProfileClock.getTime();
for(const userId of [pilotUser,newSignupTestId]){
 for(const productId of ["wealth","money-shared-finance"]){
  const expected={userId,productId,profileId:syntheticSelf.id,amount:9900,edition:{editionKey:"YEAR:2026",referenceSnapshot:{anchorDate:"2026-12-06"},inputSnapshot:buildConversionOrderSnapshot(syntheticSelf)}};
  const token=issueConversionOrderConfirmation(conversionOrderEnv,expected,syntheticSelf,syntheticSelf,conversionOrderNow);
  assert(token);
  const verify=(patch:Partial<typeof expected>={},active:ProfileDto|null=syntheticSelf,profile:ProfileDto=syntheticSelf,env=conversionOrderEnv,clock=conversionOrderNow)=>verifyConversionOrderConfirmation(env,token,{...expected,...patch},profile,active,clock);
  assert(verify());
  assert(!verify({},syntheticSpouse));assert(!verify({},null));
  assert(!verify({}, {...syntheticSelf,updatedAt:"2026-12-07"}));
  assert(!verify({}, {...syntheticSelf,updatedAt:"2026-12-07"},{...syntheticSelf,updatedAt:"2026-12-07"}));
  assert(!verify({profileId:syntheticSpouse.id},syntheticSpouse,syntheticSpouse));
  assert(!verify({userId:userId===pilotUser?newSignupTestId:pilotUser}));
  assert(!verify({amount:1}));assert(!verify({productId:productId==="wealth"?"money-shared-finance":"wealth"}));
  assert(!verify({edition:{...expected.edition,editionKey:"YEAR:2027"}}));
  assert(!verify({edition:{...expected.edition,inputSnapshot:buildConversionOrderSnapshot({...syntheticSelf,birthTime:"12:10"})}}));
  assert(!verify({},syntheticSelf,syntheticSelf,{...conversionOrderEnv,TOSS_ALLOW_LIVE:"true"}));
  assert(!verify({},syntheticSelf,syntheticSelf,conversionOrderEnv,conversionOrderNow+15*60*1000));
  assert(!verifyConversionOrderConfirmation(conversionOrderEnv,token+"x",expected,syntheticSelf,syntheticSelf,conversionOrderNow));
 }
}
console.log("conversion checkout confirmation: PASS named sandbox accounts, product/price/profile/version binding, stale active profile, tampering and expiry");

import {ConversionRangePreview,commonRangeChart} from "../app/components/purchaseConversion/ConversionRangePreview";
import {buildRangeAnalysisEvidence} from "../app/lib/purchaseConversion/rangeAnalysisEvidence";
for(const productId of ["wealth","money-shared-finance"]){
 const result=buildRangeAnalysisEvidence(rangeDraft,productId,firstProfileClock);assert(result.valid);
 const html=renderToStaticMarkup(<ConversionRangePreview evidence={result.evidence} productId={productId} label="시간대 테스트"/>);
 assert(html.includes('data-conversion-chart="range"'));
 assert(html.includes("정확한 출생 시각은 확인되지 않았으므로"));
 const stable=commonRangeChart(result.evidence);
 assert.equal(html.includes('data-conversion-personal-fact="true"'),Boolean(stable));
 const variable={...result.evidence,commonPillars:{...result.evidence.commonPillars,hour:null},possiblePillars:{...result.evidence.possiblePillars,hour:["甲子","乙丑"]},commonElementPercentages:null};
 const uncertain=renderToStaticMarkup(<ConversionRangePreview evidence={variable} productId={productId} label="시간대 테스트"/>);
 assert(!commonRangeChart(variable));
 assert(uncertain.includes("변동 가능")&&uncertain.includes("甲子")&&uncertain.includes("乙丑"));
 assert(uncertain.includes('data-range-elements-variable="true"')&&uncertain.includes('data-range-reading-limited="true"'));
 assert(!uncertain.includes('data-conversion-personal-fact="true"')&&!uncertain.includes('data-conversion-element='));
}
console.log("range preview UI: PASS common evidence only, uncertainty shown, no representative personal reading");
