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
assert(preview.includes("사주팔자와 오행")&&preview.includes("구매 후 확인할 분석 내용")&&preview.includes("9,900원"));
assert(preview.includes("sticky bottom-0")&&preview.includes("결제 기능 미연결"));
assert(intro.includes("disabled")&&preview.includes("disabled"));
assert(!/<form|<input/.test(intro));
assert(preview.includes('data-conversion-birth-draft="true"')&&preview.includes("입력 확인"));
for(const html of [intro,preview]) assert(!/href="\/(checkout|api|auth)\/|개인별 분석 완료/.test(html));
for(const id of ids){
 const model=buildConversionDesignModel(id,id==="new-year-fortune"?2027:undefined)!;
 const markup=renderToStaticMarkup(<ConversionPreviewDesign model={model}/>);
 assert.equal(markup.includes('data-conversion-birth-draft="true"'),model.kind!=="compatibility",id);
 if(model.kind!=="compatibility")for(const label of ["이름 또는 구분","분석 대상","생년월일","성별","양력 · 음력","시간대","출생 시간 모름","초기화","입력 확인"])assert(markup.includes(label),id+" "+label);
 assert(!/name="(birthDate|birthTime|label)"|action="\/(api|checkout)/.test(markup),id);
}
for(const topic of pilot.lockedTopics) assert(preview.includes(topic));
console.log("purchase conversion design: PASS 65 public models; 2 wealth layouts rendered as static markup, no runtime integration");
