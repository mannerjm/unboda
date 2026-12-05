import React from "react";
import { getPremiumProduct, type PremiumProductDefinition } from "../../lib/premiumProductRegistry";
import { getCustomerProductCopy } from "../../lib/customerProductCopy";
import { getPaidAnalysisTopicConfig } from "../../lib/paidAnalysisTopicConfig";
import { getWealthStorefrontCopy } from "../../lib/wealthStorefrontCopy";
import { getEditorialProductCover } from "../../lib/editorialProductCover";
import { NEW_YEAR_DOMAINS, NEW_YEAR_MONTHS } from "../../lib/newYearFortune";
import { COMPATIBILITY_GUIDE_SLUGS, getCompatibilityPublicGuide } from "../../lib/compatibilityPublicGuides";
import type { ConversionDesignModel } from "../../lib/purchaseConversion/designModel";

/** Stage 04 parity snapshot from current production detail components. Exact legacy
 * sections retained, including conditional copy. Source parity test prevents drift.
 * Existing routes remain untouched while this prototype is unmounted. */
function getCustomerStory(product: PremiumProductDefinition) {
  const copy = getCustomerProductCopy(product.id);
  const config = product.kind === "TOPIC" ? getPaidAnalysisTopicConfig(product.id) : undefined;
  const topic = config?.purchaseDecision;
  const period = product.purchaseDecision;
  const focus = copy?.topics ?? (product.kind === "PERIOD" ? period?.analysisScope : topic?.whatItAnalyzes)
    ?? product.details ?? [];
  const outcomes = copy?.topics ?? (product.kind === "PERIOD" ? period?.expectedUnderstanding : topic?.expectedUnderstanding)
    ?? product.details ?? [];
  const situations = copy?.topics ?? (product.kind === "PERIOD" ? period?.recommendedFor : topic?.recommendedFor)
    ?? product.recommendedFor ?? [];
  const concerns = [0, 1, 2].map((index) => ({
    icon: ["🔎", "💬", "🧭"][index],
    question: situations[index] ?? focus[index] ?? product.description,
    context: focus[index] ?? outcomes[index] ?? product.description,
  }));
  const insights = [0, 1, 2].map((index) => ({
    title: focus[index] ?? product.description,
    detail: outcomes[index] ?? focus[index] ?? product.description,
  }));
  const reportPoints = Array.from(new Set([
    ...focus, ...(copy ? [] : [...(config?.actionFocus ?? []), ...outcomes, ...(product.details ?? [])]),
  ].map((line) => line.trim()).filter(Boolean)));
  const headings = [
    "무엇부터 살펴볼까요?",
    "어떤 상황에서 차이가 생길까요?",
    "내 사주에서 무엇을 참고할까요?",
    "지금 어떤 변화를 점검할까요?",
    "현실에서 무엇을 확인할까요?",
    "추가로 확인할 점은 무엇일까요?",
  ];
  const reportSteps = headings.map((title, index) => ({
    title,
    description: reportPoints[index] ?? (copy ? ["지금의 나를 이해하는 이야기", "내 사주에서 읽은 변화와 그 이유", "일상에서 참고할 작은 조언"][index - 3] : product.description) ?? product.description,
  }));
  const disclaimer = product.kind === "PERIOD"
    ? "사주 흐름은 참고할 관점과 점검 기준을 제시하며, 특정 사건이나 결과를 확정하지 않습니다."
    : product.category === "health"
      ? "생활 흐름을 살펴보는 사주 해석이며 의학적 진단·치료나 전문 의료 상담을 대신하지 않습니다."
      : product.category === "money" || product.category === "business"
        ? "재정·사업상 결과를 단정하지 않으며 금융·법률 등 전문 자문을 대신하지 않습니다."
        : product.category === "relationship" || product.category === "social"
          ? "상대방의 마음이나 행동, 관계의 결말을 확정하거나 대신 판단하지 않습니다."
          : "사주 해석은 선택을 돕는 참고 자료이며 현실의 결과를 확정하지 않습니다.";
  return { concerns, insights, reportSteps, disclaimer, focus };
}

const WORRIES = [
  { icon: "🧾", question: "생활비를 함께 쓰는데, 부담은 한쪽으로 쏠리나요?", context: "누가 무엇을 내기로 했는지 애매할 때" },
  { icon: "💬", question: "큰 지출을 결정할 때, 서로의 의견이 엇갈리나요?", context: "결정하는 사람과 비용을 내는 사람이 다를 때" },
  { icon: "🔄", question: "수입이 달라졌는데도 예전 약속 그대로인가요?", context: "상황이 바뀐 뒤에도 분담을 다시 정하지 못할 때" },
] as const;

const INSIGHTS = [
  { title: "누가 결정하나요?", detail: "함께 쓰는 돈을 누가 정하는지" },
  { title: "언제, 누가 부담하나요?", detail: "언제 돈을 나누고 누가 얼마나 내는지" },
  { title: "상황이 달라지면 어떻게 하나요?", detail: "수입이나 상황이 달라질 때 다시 이야기할 부분" },
] as const;

export function ConversionLegacyStory({model}:{model:ConversionDesignModel}){
  if(model.kind==="compatibility"){
    const guide=COMPATIBILITY_GUIDE_SLUGS.map(getCompatibilityPublicGuide).find(g=>g?.product.id===model.id);
    if(!guide)return null;
    return <div data-conversion-legacy-story="compatibility">
        <section className="mt-5 rounded-[1.75rem] border border-[#e2e4ee] bg-white p-6 shadow-sm sm:p-8">
          <h2 className="text-xl font-black">이런 분들이 살펴보면 좋습니다</h2>
          <p className="mt-3 text-[15px] leading-8 text-slate-700">{guide.audience}</p>
        </section>

        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <section className="rounded-[1.75rem] border border-[#e2e4ee] bg-white p-6 shadow-sm sm:p-8">
            <h2 className="text-xl font-black">어떤 질문을 살펴보나요?</h2>
            <ul className="mt-5 space-y-4">
              {guide.questions.map((question, index) => (
                <li key={question} className="flex gap-3 text-[15px] leading-7 text-slate-700">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#f0edff] text-xs font-black text-[#5e4bd1]">{index + 1}</span>
                  <span>{question}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="rounded-[1.75rem] border border-[#e2e4ee] bg-white p-6 shadow-sm sm:p-8">
            <h2 className="text-xl font-black">분석에서 확인하는 내용</h2>
            <ul className="mt-5 space-y-4">
              {guide.focus.map((item) => (
                <li key={item} className="flex gap-3 text-[15px] leading-7 text-slate-700">
                  <span aria-hidden="true" className="mt-2.5 h-2 w-2 shrink-0 rounded-full bg-[#8b7cf0]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <section className="mt-5 rounded-[1.75rem] border border-[#dcd8f5] bg-[#f8f7ff] p-6 sm:p-8">
          <h2 className="text-xl font-black">이 궁합 분석의 특징</h2>
          <p className="mt-3 text-[15px] leading-8 text-slate-700">{guide.distinction}</p>
          <p className="mt-4 text-sm leading-7 text-slate-600">
            궁합은 관계를 이해하고 대화를 준비하는 참고 자료입니다. 상대의 마음이나 미래 결과를 확정하거나 보장하지 않습니다.
          </p>
        </section>
    </div>;
  }
  if(model.id==="money-shared-finance"){
    return <div data-conversion-legacy-story="finance">
        <section className="py-11 sm:py-14" aria-labelledby="finance-concerns">
          <p className="text-center text-xs font-extrabold tracking-widest text-[#926bc8]">내 이야기처럼 느껴지는 순간</p>
          <h3 id="finance-concerns" className="mt-3 break-keep text-center text-[25px] font-black tracking-tight text-[#2f1a48] sm:text-[30px]">
            혹시 이런 고민을 해본 적 있으신가요?
          </h3>
          <div className="mx-auto mt-7 max-w-[760px] divide-y divide-[#e7def1] border-y border-[#e7def1]">
            {WORRIES.map((item, index) => (
              <div key={item.question} className="flex min-w-0 items-start gap-3 py-5 sm:gap-6 sm:py-6">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#e6daf4] bg-[#f7f0ff] text-xl" aria-hidden="true">{item.icon}</div>
                <div className="min-w-0">
                  <span className="text-xs font-extrabold tracking-wide text-[#956fc9]">0{index + 1} · 나의 일상</span>
                  <h4 className="break-keep text-lg font-extrabold leading-7 text-[#302044] sm:text-xl">{item.question}</h4>
                  <p className="mt-1.5 break-keep text-sm leading-6 text-[#746581]">{item.context}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-[1.6rem] bg-[#35224f] px-5 py-9 text-white sm:px-8 sm:py-11" aria-labelledby="finance-value">
          <p className="text-xs font-bold tracking-widest text-[#d9c1ff]">이 분석에서 살펴볼 이야기</p>
          <h3 id="finance-value" className="mt-3 break-keep text-[25px] font-black leading-snug tracking-tight sm:text-[30px]">
            누가 맞는지보다,<br />
            <span className="text-[#e4d0ff]">무엇을 함께 정하면 좋을지</span> 살펴봐요.
          </h3>
          <p className="mt-3 max-w-[42rem] break-keep text-sm leading-7 text-[#e7dbee]">
            내 사주를 해석한 뒤 현실에서 확인해 볼 공동 지출의 기준을 정리합니다.
            상대방의 행동이나 재정 상태를 미리 단정하는 분석은 아닙니다.
          </p>
          <div className="mt-7 grid gap-5 border-t border-white/25 pt-7 md:grid-cols-3 md:gap-0">
            {INSIGHTS.map((item, index) => (
              <div key={item.title} className={index === 0 ? "md:pr-5" : "md:border-l md:border-white/25 md:px-5"}>
                <span className="text-xl font-black text-[#e0c5ff]">0{index + 1}</span>
                <h4 className="mt-2 break-keep text-lg font-extrabold">{item.title}</h4>
                <p className="mt-2 break-keep text-sm leading-6 text-[#e9dcf5]">{item.detail}</p>
              </div>
            ))}
          </div>
        </section>
    </div>;
  }
  const product=getPremiumProduct(model.id);
  if(!product)return null;
  const seasonalYear=model.id==="new-year-fortune"?model.seasonalYear:null;
  if(model.id==="new-year-fortune"&&!seasonalYear)return null;
  const wealthCopy=getWealthStorefrontCopy(product.id);
  const editorialCover=!seasonalYear?getEditorialProductCover(product.id):undefined;
  const displayTitle=wealthCopy?.title??editorialCover?.title??product.title;
  const story=getCustomerStory(product);
  const customerCopy=getCustomerProductCopy(product.id);
  const description=customerCopy?.description??product.description;
  const seasonalConcerns = [
    {icon:"💰",question:"올해는 돈을 더 모을 수 있을까요?",context:"수입과 지출, 돈을 관리할 때 살펴볼 시기"},
    {icon:"💼",question:"이직이나 새로운 일을 시작해도 될까요?",context:"일과 사업의 변화, 준비할 기회"},
    {icon:"💗",question:"좋은 인연은 언제 만날 수 있을까요?",context:"연애와 결혼, 소중한 사람들과의 관계"},
  ];
  const seasonalQuestions = ["수입과 지출은 어떤 흐름일까?","이직·승진, 어떤 준비가 필요할까?","새로운 사업과 확장은 어떻게 준비할까?","새 인연과 연애·결혼의 흐름은?","사람들과 어떻게 지내면 좋을까?","가족과의 관계에서 챙길 점은?","생활 습관과 휴식은 어떻게 관리할까?","공부와 목표에 집중할 때는?"];
  return <div data-conversion-legacy-story="standard">
        <section className="py-11 sm:py-14" aria-labelledby="customer-concerns">
          <p className="text-center text-xs font-extrabold tracking-widest text-[#926bc8]">내 이야기처럼 느껴지는 순간</p>
          <h3 id="customer-concerns" className="mt-3 break-keep text-center text-[25px] font-black tracking-tight text-[#2f1a48] sm:text-[30px]">
            {seasonalYear || !customerCopy ? "혹시 이런 고민을 해본 적 있으신가요?" : "이런 이야기가 궁금하신가요?"}
          </h3>
          <div className="mx-auto mt-7 max-w-[760px] divide-y divide-[#e7def1] border-y border-[#e7def1]">
            {(seasonalYear ? seasonalConcerns : story.concerns).map((item, index) => (
              <div key={index} className="flex min-w-0 items-start gap-3 py-5 sm:gap-6 sm:py-6">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#e6daf4] bg-[#f7f0ff] text-xl" aria-hidden="true">{item.icon}</div>
                <div className="min-w-0">
                  <span className="text-xs font-extrabold tracking-wide text-[#956fc9]">0{index + 1} · 나의 일상</span>
                  <h4 className="break-keep text-lg font-extrabold leading-7 text-[#302044] sm:text-xl">{item.question}</h4>
                  {seasonalYear || !customerCopy ? <p className="mt-1.5 break-keep text-sm leading-6 text-[#746581]">{item.context}</p> : null}
                </div>
              </div>
            ))}
          </div>
        </section>

        {seasonalYear ? <section id="customer-value" aria-labelledby="seasonal-value-heading" className="rounded-[1.6rem] border border-[#e8dcef] bg-[#fbf7ff] p-5 sm:p-7 scroll-mt-4">
          <h3 id="seasonal-value-heading" className="text-2xl font-black text-[#332047]">{seasonalYear}년, 나의 한 해를 알아보세요</h3>
          <p className="mt-2 text-sm leading-6 text-[#625471]">새해 총운과 8가지 생활 운세를 한 번에 확인할 수 있어요.</p>
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">{NEW_YEAR_DOMAINS.map((label,index)=><div key={label} className="rounded-xl border border-[#e8dcef] bg-white p-4"><h4 className="font-extrabold text-[#51358e]">{label}</h4><p className="mt-1 break-keep text-sm leading-6 text-[#655578]">{seasonalQuestions[index]}</p></div>)}</div>
          <h4 className="mt-7 text-lg font-black text-[#332047]">열두 달 월별 운세</h4>
          <p className="mt-2 text-sm leading-6 text-[#625471]">매달 주목할 흐름, 기회와 조심할 점, 실천할 일을 내 사주에 맞춰 살펴봅니다.</p>
          <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">{NEW_YEAR_MONTHS.map(month=><span key={month} className="rounded-lg bg-[#efe6f9] py-3 text-center text-sm font-bold text-[#644696]">{month}</span>)}</div>
          <p className="mt-4 text-sm font-bold leading-6 text-[#51358e]">중요한 기회와 주의 시기 · 나만의 새해 실천 계획</p>
          <p className="mt-2 text-xs leading-5 text-[#746581]">위 내용은 분석 항목이며 실제 개인별 결과는 구매 후 리포트에서 확인할 수 있어요.</p>
        </section> : <section className="rounded-[1.6rem] bg-[#35224f] px-5 py-9 text-white sm:px-8 sm:py-11" aria-labelledby="customer-value">
          <p className="text-xs font-bold tracking-widest text-[#d9c1ff]">이 분석에서 살펴볼 이야기</p>
          <h3 id="customer-value" className="mt-3 break-keep text-[25px] font-black leading-snug tracking-tight sm:text-[30px]">
            {displayTitle}에서<br />
            <span className="text-[#e4d0ff]">무엇을 살펴볼지</span> 확인해 보세요.
          </h3>
          <p className="mt-3 max-w-[42rem] break-keep text-sm leading-7 text-[#e7dbee]">
            {description} 실제 나의 사주에 맞춘 이야기는 구매 후 리포트에서 읽을 수 있어요.
          </p>
          <div className="mt-7 grid gap-5 border-t border-white/25 pt-7 md:grid-cols-3 md:gap-0">
            {(customerCopy ? [{title:"나의 성향",detail:"내 사주에서 읽은 나의 모습"},{title:"지금의 흐름",detail:"이 주제에서 눈여겨볼 변화와 이유"},{title:"생활 속 작은 조언",detail:"내 상황에 맞게 참고할 수 있는 이야기"}] : story.insights).map((item, index) => (
              <div key={index} className={index === 0 ? "md:pr-5" : "md:border-l md:border-white/25 md:px-5"}>
                <span className="text-xl font-black text-[#e0c5ff]">0{index + 1}</span>
                <h4 className="mt-2 break-keep text-lg font-extrabold">{item.title}</h4>
                <p className="mt-2 break-keep text-sm leading-6 text-[#e9dcf5]">{item.detail}</p>
              </div>
            ))}
          </div>
        </section>}
  </div>;
}
