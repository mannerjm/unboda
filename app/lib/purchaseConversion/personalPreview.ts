import {stemElementMap,type Element} from "../elements";
import {getAnalysisEditionPolicy} from "../analysisEditionPolicy";
import {buildReferencePeriodSnapshot} from "../analysisReferencePeriod";
import type {ConversionChart} from "./chartPreview";
const order:Element[]=["목","화","토","금","수"];
const readings:Record<string,string>={甲:"갑",乙:"을",丙:"병",丁:"정",戊:"무",己:"기",庚:"경",辛:"신",壬:"임",癸:"계"};
const productFocus:Readonly<Record<string,{offset:number;topic:string;advice:string}>>={
 "career":{offset:3,topic:"업무·책임의 균형",advice:"업무의 우선순위와 감당할 책임의 범위를 점검해 보세요."},
 "career-job-change":{offset:4,topic:"이직 준비",advice:"현재 일을 떠나는 이유와 새 직장에서 필요한 조건을 구분해 보세요."},
 "career-job-fit":{offset:1,topic:"직업 적성",advice:"흥미를 느끼는 일과 꾸준히 수행할 수 있는 일을 구분해 보세요."},
 "career-specialization":{offset:4,topic:"전문성",advice:"이미 가진 기술과 앞으로 깊게 배울 분야를 정리해 보세요."},
 "career-promotion-readiness":{offset:3,topic:"승진 준비",advice:"성과를 보여주는 방식과 늘어날 책임을 함께 점검해 보세요."},
 "career-workplace-adaptation":{offset:0,topic:"직장 적응",advice:"새 환경의 규칙과 자신이 편하게 일하는 방식을 비교해 보세요."},
 "career-leadership-readiness":{offset:3,topic:"리더십",advice:"직접 해결할 일과 위임할 일을 나누어 보세요."},
 "career-freelance-transition":{offset:1,topic:"독립·프리랜서 준비",advice:"일감을 확보하는 방식과 고정비를 감당할 계획을 함께 점검해 보세요."},
 "career-workload-recovery":{offset:4,topic:"업무 부담과 회복",advice:"업무량과 쉬는 시간을 기록하고 조정할 일을 찾아보세요."},
 "career-workplace-relationships":{offset:0,topic:"직장 인간관계",advice:"협업에서 필요한 연락 방식과 의견을 전달하는 방법을 돌아보세요."},
 "money-wealth-accumulation":{offset:2,topic:"재산 형성",advice:"수입과 지출 사이에 남길 수 있는 금액을 현실적으로 확인해 보세요."},
 "money-leak-risk":{offset:2,topic:"새는 돈",advice:"반복 지출과 계획에 없던 지출을 구분해 보세요."},
 "money-saving-discipline":{offset:2,topic:"저축 습관",advice:"실제로 유지할 수 있는 저축 기준과 예외 상황을 정리해 보세요."},
 "money-income-stability":{offset:2,topic:"수입 안정",advice:"고정 수입과 변동 수입의 차이를 확인하고 필수 지출을 점검해 보세요."},
 "money-debt-repayment":{offset:2,topic:"부채 상환",advice:"상환 일정과 실제 부담을 기록하고 필요한 경우 전문가와 상의해 보세요."},
 "money-emergency-buffer":{offset:2,topic:"비상자금",advice:"갑작스러운 지출에 대비하는 방법과 현재 확보한 여유 자금을 점검해 보세요."},
 "money-contract-commitment":{offset:3,topic:"계약 전 확인",advice:"비용, 책임, 해지 조건을 실제 계약서에서 확인해 보세요."},
 "money-spending-decision":{offset:2,topic:"큰 지출 판단",advice:"필요성과 예산, 구매 후 부담을 나누어 생각해 보세요."},
 "relationship":{offset:0,topic:"연애·관계 성향",advice:"가까워질 때 편한 표현과 혼자 쉴 필요가 있는 순간을 돌아보세요."},
 "relationship-long-distance":{offset:1,topic:"장거리 관계",advice:"연락 빈도와 만나는 일정에서 서로 기대하는 기준을 확인해 보세요."},
 "relationship-unrequited":{offset:1,topic:"짝사랑",advice:"자신의 마음과 상대가 실제로 표현한 의사를 구분해 보세요."},
 "relationship-current":{offset:0,topic:"현재 연애",advice:"서로에게 편안한 대화 방식과 바라는 점을 확인해 보세요."},
 "relationship-marriage":{offset:3,topic:"결혼과 생활",advice:"생활비, 가족 역할, 장기 계획에 대한 합의를 점검해 보세요."},
 "relationship-partner-pattern":{offset:4,topic:"관계에서 반복되는 모습",advice:"이전 관계에서 반복된 기대와 반응을 돌아보세요."},
 "relationship-new-connection":{offset:1,topic:"새로운 인연",advice:"새 사람을 만날 때 자신이 편안하게 느끼는 속도를 생각해 보세요."},
 "relationship-intimacy":{offset:1,topic:"친밀감과 표현",advice:"서로 편안한 애정 표현과 동의·경계의 기준을 확인해 보세요."},
 "relationship-conflict":{offset:3,topic:"연애 갈등",advice:"의견이 다를 때 대화를 멈추거나 다시 시작하는 방법을 정해 보세요."},
 "relationship-boundary":{offset:0,topic:"관계의 경계",advice:"어떤 부탁을 받아들이고 어떤 부탁을 거절할지 기준을 돌아보세요."},
 "relationship-reunion":{offset:4,topic:"재회와 관계 회복",advice:"이전 갈등이 해결되었는지, 서로의 의사가 일치하는지 확인해 보세요."},
 "relationship-friendship":{offset:0,topic:"친구 관계",advice:"서로 기대하는 연락과 도움의 범위를 돌아보세요."},
 "relationship-family-role":{offset:3,topic:"가족 역할",advice:"가족 안에서 당연하게 여기던 역할과 책임을 다시 살펴보세요."},
 "social-helper":{offset:4,topic:"도움과 귀인",advice:"도움이 필요할 때 부탁할 수 있는 사람과 자신이 제공할 도움을 생각해 보세요."},
 "social-conflict":{offset:3,topic:"대인 갈등",advice:"불편함을 느낀 구체적인 상황과 해결할 수 있는 부분을 구분해 보세요."},
 "social-network-expansion":{offset:1,topic:"인맥 확장",advice:"새 관계를 맺는 목적과 유지할 수 있는 시간을 점검해 보세요."},
 "health-energy-recovery":{offset:4,topic:"생활 에너지와 휴식",advice:"일상에서 쉬는 시간과 활동량을 돌아보세요. 사주는 건강 상태를 진단하지 않아요."},
 "health-sleep-rhythm":{offset:4,topic:"수면 리듬",advice:"취침·기상 시간과 생활 습관을 기록해 보세요. 수면 문제가 지속되면 의료진과 상의하세요."},
 "health-stress-regulation":{offset:3,topic:"스트레스 관리",advice:"부담을 느낀 상황과 휴식에 도움이 된 활동을 구분해 보세요."},
 "health-burnout-risk":{offset:4,topic:"과부하와 회복",advice:"일과 휴식의 균형을 점검하세요. 사주로 번아웃이나 질환을 판정할 수 없어요."},
 "health-habit-continuity":{offset:0,topic:"생활 습관 유지",advice:"부담 없이 지속할 수 있는 생활 습관 하나를 정해 보세요."},
 "health-body-signal-review":{offset:4,topic:"몸의 신호와 일상",advice:"실제 몸의 변화는 기록하고 필요한 경우 진료받으세요. 오행 수치는 의학적 지표가 아니에요."},
 "study-learning-strategy":{offset:4,topic:"학습 전략",advice:"이해하기 편한 학습 방식과 복습 주기를 비교해 보세요."},
 "study-exam-preparation":{offset:3,topic:"시험 준비",advice:"남은 학습량과 실제 준비 시간을 나누어 점검해 보세요."},
 "study-focus-routine":{offset:1,topic:"집중 습관",advice:"집중하기 좋은 환경과 방해 요인을 기록해 보세요."},
 "study-credential-decision":{offset:4,topic:"자격증과 성장",advice:"필요한 역량과 준비 비용, 학습 시간을 함께 확인해 보세요."},
 "business-startup-readiness":{offset:2,topic:"창업 준비",advice:"수요, 비용, 자금 계획을 실제 자료로 검토해 보세요."},
 "business-expansion-control":{offset:3,topic:"사업 확장",advice:"확장에 필요한 자원과 현재 감당할 수 있는 책임을 비교해 보세요."},
 "business-client-relationship":{offset:1,topic:"고객 관계",advice:"고객의 실제 요구와 약속할 수 있는 서비스 범위를 확인해 보세요."},
 "business-team-management":{offset:0,topic:"팀 운영",advice:"업무 분담과 의사소통 기준을 구성원과 합의해 보세요."},
 "monthly-current":{offset:1,topic:"이번 달 흐름",advice:"이번 달의 일정과 우선순위에서 먼저 조정할 일을 생각해 보세요."},
 "monthly-next":{offset:3,topic:"다음 달 흐름",advice:"다음 달의 계획과 이번 달에 남은 일을 구분해 보세요."},
 "yearly-current":{offset:0,topic:"올해 흐름",advice:"올해 유지할 일과 정리할 일을 돌아보세요."},
 "annual-next":{offset:4,topic:"내년 흐름",advice:"내년에 준비할 목표와 현재 필요한 자원을 정리해 보세요."},
 "new-year-fortune":{offset:1,topic:"신년운세",advice:"새해에 집중할 생활 영역과 준비할 목표를 정리해 보세요."},
 "annual-3years":{offset:2,topic:"향후 3년 흐름",advice:"장기 목표를 단계별로 나누고 해마다 확인할 기준을 정해 보세요."},
 "daeun-current":{offset:3,topic:"대운·10년 흐름",advice:"긴 기간에 달라진 역할과 책임을 돌아보세요. 실제 대운의 시작과 간지는 전체 풀이에서 별도로 살펴봐요."},
 "lifetime-overview":{offset:4,topic:"평생운",advice:"삶의 여러 시기에 지속해서 중요하게 여겨 온 기준을 돌아보세요."},
};
const roles=["같은","내 기운이 생하는","내 기운이 극하는","내 기운을 극하는","내 기운을 생하는"];
export type PersonalPreview={fact:string;interpretation:string;question:string;topic:string};
/** A small traditional interpretation, not an AI-generated paid report or financial prediction.
 * The wealth element is the element controlled by the day stem in the five-element cycle.
 * Its share alone cannot determine actual wealth, timing or behavior. */
export function buildPersonalPreview(productId:string,chart:ConversionChart,seasonalYear?:number):PersonalPreview|null{
 if(!getAnalysisEditionPolicy(productId))return null;
 if(productId==="daeun-current"&&!chart.birthTimeKnown)return null;
 const stem=chart.pillars.day[0],day=stemElementMap[stem];
 if(!day)return null;
 if(productId!=="wealth"&&productId!=="money-shared-finance"){
  const focus=productFocus[productId];if(!focus)return null;
  const element=order[(order.indexOf(day)+focus.offset)%5],amount=chart.percentages[element];
  if(!Number.isFinite(amount)||amount<0||amount>100)return null;
  const period=buildReferencePeriodSnapshot({productId});
  const topic=productId==="new-year-fortune"&&seasonalYear?seasonalYear+"년 신년운세":period?.labelSnapshot??focus.topic;
  const scope=chart.birthTimeKnown?"전체 사주에서":"태어난 시간을 뺀 사주에서";
  const fact="태어난 날의 첫 글자는 "+readings[stem]+"("+stem+"), "+day+" 기운이에요. 전통 명리에서는 "+roles[focus.offset]+" "+element+" 기운과의 관계도 함께 살펴봐요.";
  const interpretation=scope+" "+element+" 기운은 "+amount.toFixed(1)+"%예요. "+focus.advice+" 오행 비율만으로 실제 성향이나 결과를 단정할 수는 없어요."+(period?" 이 수치는 태어난 사주의 구성으로, 해당 기간에 일어날 일을 예측한 값은 아니에요.":"");
  return {fact,interpretation,question:topic+"에서 내 사주와 함께 살펴볼 기준은 무엇일까요?",topic};
 }
 const wealth=order[(order.indexOf(day)+2)%5];
 const amount=chart.percentages[wealth];
 if(!Number.isFinite(amount)||amount<0||amount>100)return null;
 const fact="태어난 날의 첫 글자는 "+readings[stem]+"("+stem+"), "+day+" 기운이에요. 전통 사주에서는 이 기운을 기준으로 돈과 관련된 "+wealth+" 기운을 살펴봐요.";
 const scope=chart.birthTimeKnown?"전체 사주에서":"태어난 시간을 뺀 사주에서";
 const interpretation=scope+" "+wealth+" 기운은 "+amount.toFixed(1)+"%예요. "+(productId==="wealth"?"돈을 벌고 관리하는 방식은 이 기운뿐 아니라 다른 기운과의 관계도 함께 살펴봐야 해요.":"함께 쓰는 돈을 살펴볼 때는 이 기운뿐 아니라 내가 돈을 결정하고 책임지는 방식도 함께 봐야 해요.");
 return {fact,interpretation,question:productId==="wealth"?"내 사주에 맞는 돈 관리 방법은 무엇일까요?":"함께 쓰는 돈, 나는 어떤 기준을 세우면 좋을까요?",topic:productId==="wealth"?"내 사주 속 돈의 흐름":"내 사주와 함께 쓰는 돈"};
}

/** Two validated natal calculations, never a compatibility score or a prediction of the other person's feelings. This is display-only, not purchase authorization. */
const pairFocus:Readonly<Record<string,{topic:string;advice:string}>>={
 "compatibility-romantic":{topic:"연인·배우자 궁합",advice:"애정 표현과 함께 보내는 시간에 대해 서로 기대하는 점을 이야기해 보세요."},
 "compatibility-workplace":{topic:"직장·동료 궁합",advice:"업무 속도와 보고 방식, 역할 분담에 대한 서로의 기대를 확인해 보세요."},
 "compatibility-friend":{topic:"친구·지인 궁합",advice:"연락 빈도와 도움을 주고받는 범위에서 서로 편한 기준을 찾아보세요."},
 "compatibility-business":{topic:"사업·동업 궁합",advice:"권한과 비용, 책임을 어떻게 나눌지 실제 합의 내용을 확인해 보세요."},
 "compatibility-family-parent-child":{topic:"부모·자녀 궁합",advice:"도움을 주려는 마음과 스스로 선택할 여지를 함께 존중해 보세요."},
 "compatibility-family-siblings":{topic:"형제·자매 궁합",advice:"비교나 경쟁보다 서로의 역할과 필요한 거리를 이야기해 보세요."},
 "compatibility-family-other":{topic:"기타 가족 궁합",advice:"실제 가족 관계와 역할에 맞는 연락, 도움, 경계의 기준을 확인해 보세요."},
};
export function buildPairPersonalPreview(productId:string,mine:ConversionChart,partner:ConversionChart):PersonalPreview|null{
 if(!Object.prototype.hasOwnProperty.call(pairFocus,productId))return null;
 const focus=pairFocus[productId];
 const a=mine.pillars.day[0],b=partner.pillars.day[0],ae=stemElementMap[a],be=stemElementMap[b];
 if(!ae||!be)return null;
 const offset=(order.indexOf(be)-order.indexOf(ae)+5)%5;
 const relation=["두 사람의 일간은 같은 오행이에요.","전통 오행 관계에서는 내 일간이 상대 일간을 생하는 관계예요.","전통 오행 관계에서는 내 일간이 상대 일간을 극하는 관계예요.","전통 오행 관계에서는 상대 일간이 내 일간을 극하는 관계예요.","전통 오행 관계에서는 상대 일간이 내 일간을 생하는 관계예요."][offset];
 const fact="내 일간은 "+readings[a]+"("+a+"), "+ae+" 기운이고 상대 일간은 "+readings[b]+"("+b+"), "+be+" 기운이에요. "+relation;
 const am=mine.percentages[ae],bm=partner.percentages[be];
 if(![am,bm].every(v=>Number.isFinite(v)&&v>=0&&v<=100))return null;
 const scope=mine.birthTimeKnown&&partner.birthTimeKnown?"두 명식의 오행 구성에서":"출생시간을 모르는 사람은 시주를 제외한 오행 구성에서";
 return {topic:focus.topic,fact,interpretation:scope+" 내 "+ae+" 기운은 "+am.toFixed(1)+"%, 상대의 "+be+" 기운은 "+bm.toFixed(1)+"%예요. "+focus.advice+" 일간과 오행 비율만으로 실제 관계의 좋고 나쁨이나 상대의 마음을 단정할 수 없어요.",question:focus.topic+"에서 서로에게 맞는 기준은 무엇일까요?"};
}
