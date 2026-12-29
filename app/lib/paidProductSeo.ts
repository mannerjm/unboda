import { getPaidAnalysisTopicConfig } from "./paidAnalysisTopicConfig";
import { getPremiumProductDisplayTitle } from "./premiumPresentation";
import type { PremiumProductDefinition } from "./premiumProductRegistry";
import { getPublishedMagazineArticles } from "./magazine";

/**
 * Public, non-personalized search guidance only.
 * The paid product registry and the generation/purchase contracts remain
 * the sole sources of truth for each product's actual scope.
 */
const SEARCH_INTENTS: Readonly<Record<string, { term: string; question?: string }>> = {
  "career": { term: "직업운", question: "지금 내 일에서 유지할 부분과 조정할 부분은 무엇일까요?" },
  "career-job-change": { term: "이직운", question: "지금 이직을 준비할지, 현재 자리에 남을지 어떤 기준으로 판단할까요?" },
  "career-job-fit": { term: "직업 적성", question: "어떤 업무 방식과 환경에서 내 강점이 잘 발휘될까요?" },
  "career-promotion-readiness": { term: "승진운", question: "더 큰 역할을 맡기 전에 어떤 준비와 근거를 확인해야 할까요?" },
  "career-workplace-adaptation": { term: "직장운", question: "현재 직장에서 적응을 어렵게 하는 조건은 무엇일까요?" },
  "career-freelance-transition": { term: "프리랜서 전환", question: "독립적으로 일하기 전에 어떤 준비를 확인해야 할까요?" },
  "wealth": { term: "재물운", question: "수입과 지출, 책임과 비용을 어떤 순서로 점검하면 좋을까요?" },
  "money-wealth-accumulation": { term: "돈복·재물운", question: "돈을 모으기 위해 어떤 반복 패턴과 조건을 살펴봐야 할까요?" },
  "money-income-stability": { term: "수입운", question: "지금 수입이 안정적으로 이어지려면 무엇을 확인해야 할까요?" },
  "money-leak-risk": { term: "지출 관리", question: "반복해서 돈이 빠져나가는 상황에서 어떤 신호를 살펴봐야 할까요?" },
  "money-debt-repayment": { term: "부채 상환", question: "빚을 갚는 순서와 감당 가능한 부담을 어떻게 점검할까요?" },
  "relationship": { term: "연애운", question: "관계에서 반복되는 내 반응과 거리 조절을 어떻게 이해할까요?" },
  "relationship-new-connection": { term: "새 인연·연애운", question: "새로운 인연 앞에서 어떤 관계 패턴을 살펴봐야 할까요?" },
  "relationship-marriage": { term: "결혼운", question: "결혼을 고민할 때 어떤 관계와 생활 조건을 확인해야 할까요?" },
  "relationship-conflict": { term: "연애 갈등", question: "반복되는 갈등을 줄이려면 어떤 반응과 회복 방식을 살펴봐야 할까요?" },
  "relationship-reunion": { term: "재회운", question: "다시 만나는 관계에서 무엇을 먼저 점검해야 할까요?" },
  "health-energy-recovery": { term: "건강운", question: "일상에서 부담과 회복의 균형을 어떻게 살펴볼까요?" },
  "study-exam-preparation": { term: "시험운", question: "시험을 앞두고 준비 과정에서 무엇을 우선 확인해야 할까요?" },
  "business-startup-readiness": { term: "창업운", question: "창업을 시작하기 전에 어떤 준비 조건을 검토해야 할까요?" },
  "monthly-current": { term: "이번 달 운세", question: "이번 달에는 어떤 생활 영역부터 살펴보면 좋을까요?" },
  "monthly-next": { term: "다음 달 운세", question: "다음 달을 준비하면서 무엇을 미리 점검해야 할까요?" },
  "yearly-current": { term: "올해 운세", question: "올해의 전체 흐름에서 무엇을 우선하면 좋을까요?" },
  "new-year-fortune": { term: "신년운세", question: "새해의 총운과 분야별 흐름, 열두 달의 준비 방향은 무엇일까요?" },
  "annual-next": { term: "내년 운세", question: "내년을 준비하며 어떤 변화를 미리 살펴봐야 할까요?" },
  "annual-3years": { term: "3년 운세", question: "향후 3년의 흐름은 어떤 차이를 보일까요?" },
  "daeun-current": { term: "대운·10년 운세", question: "현재 장기 흐름은 어떤 국면에 있을까요?" },
  "lifetime-overview": { term: "평생운", question: "삶에서 반복되는 강점과 전환의 패턴을 어떻게 이해할까요?" },
  "career-specialization": { term: "직업 전문성" },
  "career-leadership-readiness": { term: "리더십·직업운" },
  "career-workload-recovery": { term: "업무 피로·직업운" },
  "career-workplace-relationships": { term: "직장 인간관계" },
  "money-saving-discipline": { term: "저축운·돈 모으기" },
  "money-emergency-buffer": { term: "비상자금" },
  "money-shared-finance": { term: "공동 생활비" },
  "money-contract-commitment": { term: "계약운·장기 지출" },
  "money-spending-decision": { term: "큰 지출" },
  "relationship-long-distance": { term: "장거리 연애" },
  "relationship-unrequited": { term: "짝사랑" },
  "relationship-current": { term: "현재 연애운" },
  "relationship-partner-pattern": { term: "연애 상대 유형" },
  "relationship-intimacy": { term: "연애 친밀감" },
  "relationship-boundary": { term: "연애 관계의 경계" },
  "relationship-friendship": { term: "친구 관계" },
  "relationship-family-role": { term: "가족관계운" },
  "social-helper": { term: "귀인운" },
  "social-conflict": { term: "대인관계 갈등" },
  "social-network-expansion": { term: "인맥운" },
  "health-sleep-rhythm": { term: "수면 리듬" },
  "health-stress-regulation": { term: "스트레스 관리" },
  "health-burnout-risk": { term: "번아웃" },
  "health-habit-continuity": { term: "생활 습관" },
  "health-body-signal-review": { term: "몸의 신호" },
  "study-learning-strategy": { term: "학업운·공부 방법" },
  "study-focus-routine": { term: "공부 집중" },
  "study-credential-decision": { term: "자격증운" },
  "business-expansion-control": { term: "사업 확장운" },
  "business-client-relationship": { term: "고객 관계" },
  "business-team-management": { term: "팀 운영" },
};

type PublicReadingExample = Readonly<{
  situation: string;
  reading: string;
  nextStep: string;
}>;

// Editorial examples explain how to use the existing product scope. They are
// fictional reading exercises, never a customer's result or a new deliverable.
const PUBLIC_READING_EXAMPLES: Readonly<Record<string, PublicReadingExample>> = {
  career: {
    situation: "회의와 실무가 겹쳐 늘 바쁘지만, 어떤 업무부터 줄일지 모르겠어요.",
    reading: "직업운의 전체 흐름을 읽을 때는 맡은 책임, 힘이 드는 업무 조합, 우선순위가 충돌하는 조건을 나누어 봅니다. 이 안내만으로 적합한 직업이나 퇴사 여부를 정하지는 않습니다.",
    nextStep: "일주일 동안 맡은 일과 소요 시간, 지친 순간을 기록한 뒤 유지할 일·조정할 일·먼저 처리할 일을 한 가지씩 골라보세요. 이직 자체가 질문이라면 이직 판단 분석의 범위를 확인하세요.",
  },
  "career-job-change": {
    situation: "지금 직장이 힘든데, 바로 옮길지 준비하며 기다릴지 고민돼요.",
    reading: "남기·준비하기·이동하기의 조건을 구별해 읽습니다. 일시적인 불만과 지속되는 문제를 나누고, 옮긴 뒤 역할과 환경에 적응할 준비가 있는지 확인하는 데 초점을 둡니다.",
    nextStep: "현재 업무에서 바꿀 수 있는 조건과 새 자리에서 확인할 역할·보상·근무 조건을 따로 적어 비교하세요. 분석의 시기 설명을 합격이나 이직 날짜의 보장으로 읽지 마세요.",
  },
  "career-job-fit": {
    situation: "혼자 집중할 때와 사람들과 조율할 때 중 어느 쪽이 나에게 맞는지 궁금해요.",
    reading: "직업 이름 하나를 정답으로 고르기보다, 강점이 드러나는 역할과 일하는 방식, 조직의 규칙과 자율성 같은 환경 조건을 구분해 읽습니다.",
    nextStep: "최근 잘 마친 업무 두 가지에서 집중 시간·협업 방식·도움이 된 환경을 비교하세요. 풀이와 실제 경험이 맞는 부분과 다른 부분을 표시하면 다음 업무를 고를 질문이 구체화됩니다.",
  },
  wealth: {
    situation: "수입은 있는데 여러 지출과 책임이 겹쳐 돈의 흐름이 잘 보이지 않아요.",
    reading: "재물운의 전체 안내에서는 수입·지출·책임·계약이 어떻게 연결되는지 살펴봅니다. 특정 투자 종목이나 수익을 예측하는 설명으로 사용하지 않습니다.",
    nextStep: "이번 달 수입, 정기 지출, 공동 부담, 계약 의무를 한 장에 나누어 적고 먼저 확인할 항목을 고르세요. 실제 금액과 계약 조건은 본인이 가진 자료로 확인해야 합니다.",
  },
  "money-income-stability": {
    situation: "월별 수입 차이가 커서 고정 지출을 늘려도 될지 걱정돼요.",
    reading: "수입원의 의존도, 지급 지연, 반복 수요와 고정비 부담을 구별해 읽습니다. 수입이 얼마까지 늘어난다는 예측보다 지속성을 점검하는 질문에 집중합니다.",
    nextStep: "최근 수입의 발생일·입금일과 매달 꼭 나가는 비용을 나란히 적어보세요. 분석이 제시한 관찰 신호를 실제 기록과 대조하고 새 고정비를 약속하기 전에 감당 범위를 확인하세요.",
  },
  "money-leak-risk": {
    situation: "작은 결제와 공동 비용이 쌓여 예상보다 돈이 많이 빠져나가요.",
    reading: "지출·계약·공동 부담 가운데 통제하기 어려워지는 조건과 충동적인 판단 신호를 살펴봅니다. 손실 금액이나 발생 날짜를 맞히는 방식으로 읽지 않습니다.",
    nextStep: "결제 내역에서 자동 결제, 해지 조건이 있는 계약, 공동 부담을 구분하고 확인하지 못한 조건부터 표시하세요. 손실을 만회하려는 추가 지출은 필요성과 비용을 다시 검토하세요.",
  },
  relationship: {
    situation: "상대가 달라져도 내가 먼저 맞추다가 지치는 일이 반복돼요.",
    reading: "여러 관계에서 반복되는 거리 조절·반응·정서적 부담과 상호성을 살펴봅니다. 특정 상대의 속마음이나 두 사람의 궁합을 대신 확정하는 분석은 아닙니다.",
    nextStep: "최근 관계 두세 곳에서 내가 맡은 부탁, 거절하기 어려웠던 순간, 상대의 반응을 따로 적어보세요. 다음 대화에서는 조정하고 싶은 경계를 한 문장으로 정리해볼 수 있습니다.",
  },
  "relationship-conflict": {
    situation: "같은 주제로 다투고 화해하지만 다음에는 또 반복돼요.",
    reading: "갈등을 촉발한 상황, 충돌을 키운 반응, 대화를 다시 시작할 신호를 나누어 읽습니다. 상대의 성격을 단정하거나 관계 유지 여부를 숫자로 결정하지 않습니다.",
    nextStep: "최근 다툼 한 번을 상황·내 반응·상대 반응·회복 행동 순서로 적어보세요. 다시 대화할 시간과 서로 지킬 행동을 하나씩 정하고 이후 실제로 달라졌는지 확인하세요.",
  },
  "career-specialization": {
    situation: "새로운 일을 계속 맡다 보니 잘하는 분야를 하나로 좁히기 어려워요.",
    reading: "깊이를 쌓을 전문 영역과 아직 더 탐색할 영역을 구분합니다. 단순히 일이 많아지는 것과 역량이 축적되는 일의 차이를 살펴봅니다.",
    nextStep: "최근 프로젝트에서 반복 요청받은 기술과 내가 해보고 싶은 기술을 나누고, 다음 한 달에 검증할 과제 하나를 정해보세요.",
  },
  "career-promotion-readiness": {
    situation: "직책 제안이 들어왔는데 책임은 커지고 평가 기준은 잘 모르겠어요.",
    reading: "직책의 이름보다 실제 책임 범위와 평가 근거, 맡은 일을 수행할 지원 조건을 살펴봅니다.",
    nextStep: "상사에게 기대하는 성과와 결정 권한을 확인하고 지금의 업무 기록과 비교하세요.",
  },
  "career-workplace-adaptation": {
    situation: "새 부서로 옮긴 뒤 같은 일을 해도 적응하는 데 시간이 오래 걸려요.",
    reading: "명확하지 않은 규칙이나 보고 방식, 업무 속도처럼 환경이 달라지며 생기는 부담과 적응 조건을 구별합니다.",
    nextStep: "업무 지시를 받는 채널과 피드백 시점을 확인하고, 도움이 필요한 규칙 두 가지를 동료에게 질문해보세요.",
  },
  "career-leadership-readiness": {
    situation: "작은 프로젝트를 이끌 기회가 생겼지만 다른 사람을 조율하는 일이 낯설어요.",
    reading: "성과를 직접 내는 역할과 팀을 안내하는 역할의 차이, 영향력과 피드백 방식의 준비도를 살펴봅니다.",
    nextStep: "회의 진행이나 작은 업무 조율을 맡아 맡은 역할, 팀의 반응, 수정할 행동을 기록하세요.",
  },
  "career-freelance-transition": {
    situation: "회사 일을 하면서 개인 의뢰가 들어오는데 독립할 준비가 됐는지 모르겠어요.",
    reading: "고객을 계속 확보할 수 있는 조건, 개인 업무 용량, 불안정한 수입과 책임 범위를 살펴봅니다.",
    nextStep: "실제 의뢰의 납품 시간과 반복 가능성을 기록하고 고용을 떠나기 전 확인할 조건을 목록으로 만드세요.",
  },
  "career-workload-recovery": {
    situation: "업무가 끝나도 일이 계속 생각나고 다음 날에도 지친 느낌이에요.",
    reading: "어떤 업무 조합과 책임의 경계가 일의 부담을 높이는지, 업무를 조정하고 회복을 확보할 조건을 살펴봅니다.",
    nextStep: "최근 일정에서 반복되는 과부하 업무를 표시하고 담당자와 우선순위나 분담을 다시 의논해보세요.",
  },
  "career-workplace-relationships": {
    situation: "동료와 업무를 나눴는데 마감 때마다 같은 부분에서 의견이 엇갈려요.",
    reading: "직장 안에서 일하는 사람들의 요구, 보고·피드백 방식, 책임 경계가 충돌하는 상황을 구분합니다.",
    nextStep: "공동 업무 하나의 완료 기준과 확인 시점을 먼저 합의하고 결과가 달라지는지 살펴보세요.",
  },
  "money-wealth-accumulation": {
    situation: "월급은 꾸준하지만 통장 잔액이 해마다 비슷해요.",
    reading: "들어오는 돈을 유지하는 조건과 자금이 남는 구조, 축적을 가로막는 반복 부담을 따로 살펴봅니다.",
    nextStep: "수입이 들어온 날과 월말의 잔액을 비교해 차이가 발생한 항목을 적어보세요. 사주가 자산 증가를 보장하는 것은 아닙니다.",
  },
  "money-saving-discipline": {
    situation: "처음에는 저축 계획을 세우지만 예상하지 못한 지출이 생기면 매번 멈춰요.",
    reading: "저축을 지속하기 어렵게 만드는 생활 조건과 계획이 깨진 뒤의 재시작 기준을 살펴봅니다.",
    nextStep: "필수 생활비와 목표 금액을 분리하고 계획을 무리 없이 다시 시작할 기준을 스스로 정해보세요.",
  },
  "money-debt-repayment": {
    situation: "결제일이 여러 개라 어느 상환부터 확인해야 할지 막막해요.",
    reading: "상환 의무와 생활비의 충돌, 부담이 집중되는 조건, 실제 확인해야 할 상환 자료를 구분합니다.",
    nextStep: "상환 일정과 계약별 잔액·비용을 확인해 목록으로 정리하세요. 구체적인 금융 결정은 실제 계약과 전문 상담을 우선하세요.",
  },
  "money-emergency-buffer": {
    situation: "갑작스러운 수리비가 생기면 다른 예정 지출까지 바뀌어요.",
    reading: "예상 밖의 비용이 반복 계획을 흔드는 조건과 비상 상황에서 필요한 준비 기준을 살펴봅니다.",
    nextStep: "지난해 갑자기 나간 비용을 유형별로 적고, 대응할 수 있는 생활 여건과 지원 경로를 확인해보세요.",
  },
  "money-shared-finance": {
    situation: "함께 사는 사람과 생활비를 나누지만 큰 지출을 누가 결정하는지 애매해요.",
    reading: "결정하는 사람과 부담하는 사람, 정산 시점이 어긋나는 공동 비용의 책임 구조를 살펴봅니다.",
    nextStep: "공동 비용 한 가지의 부담자·결정자·정산일을 함께 합의하고 다음번 변경 시 재논의할 조건을 적어보세요.",
  },
  "money-contract-commitment": {
    situation: "장기 구독이나 임대 계약을 맺기 전에 나중에 그만둘 수 있을지 걱정돼요.",
    reading: "반복 고정 의무의 기간, 자동 연장과 해지 비용 등 출구 조건을 확인하는 기준에 집중합니다.",
    nextStep: "계약서의 연장일, 해지 조건, 추가 부담 항목을 직접 확인하세요. 법률상 판단이 필요하면 전문 자문을 받으세요.",
  },
  "money-spending-decision": {
    situation: "오래 고민한 고가 제품인데 이미 계약금을 냈다는 생각 때문에 결정이 어려워요.",
    reading: "실제로 필요한 지출과 심리적 압박, 이미 쓴 비용을 구분하고 검토·보류 조건을 살펴봅니다.",
    nextStep: "앞으로 필요한 총비용과 대안을 같은 기준으로 적어 비교하세요. 사주만으로 큰 지출의 결정을 내리지 않습니다.",
  },
  "relationship-long-distance": {
    situation: "서로 다른 지역에서 지내다 보니 만나는 날을 정할 때마다 다퉈요.",
    reading: "연락·방문 일정과 이동 부담, 혼자 보내는 시간에 대한 기대의 차이를 살펴봅니다.",
    nextStep: "다음 만남의 일정과 이동 부담을 함께 확인하고 변경이 생겼을 때 알려줄 기준을 정해보세요.",
  },
  "relationship-unrequited": {
    situation: "좋아하는 사람에게 마음을 표현하고 싶은데 관심이 서로 통하는지 모르겠어요.",
    reading: "나의 기대와 상대가 실제로 보여준 행동을 분리하고, 상호성 및 상대의 경계를 존중하는 표현 조건을 살펴봅니다.",
    nextStep: "연락이나 약속의 실제 응답을 돌아보고 상대가 원하지 않을 때 물러설 기준을 먼저 정해보세요.",
  },
  "relationship-current": {
    situation: "좋아하는 마음은 있지만 지금 관계를 계속 이어갈지 고민돼요.",
    reading: "지금 관계에서 실제로 지켜지는 약속과 반복 부담, 서로 조정할 의사가 있는지를 살펴보는 분석입니다.",
    nextStep: "최근 함께한 상황에서 편안했던 점과 조정하기 어려웠던 점을 나누어 적고 대화할 문제를 한 가지 골라보세요. 안전하고 존중받는 관계가 우선입니다.",
  },
  "relationship-marriage": {
    situation: "결혼을 생각하지만 돈과 생활 방식에 대한 이야기를 충분히 나누지 못했어요.",
    reading: "결혼이라는 선택과 함께 생활할 때 필요한 기대 조정, 실제 책임과 생활 조건을 구분합니다.",
    nextStep: "주거·생활비·가사·가족 관계에 관한 생각을 서로 확인하세요. 결혼 시기나 성사 여부는 사주만으로 정하지 않습니다.",
  },
  "relationship-partner-pattern": {
    situation: "만나는 사람은 다른데 비슷한 불편함이 반복되는 것 같아요.",
    reading: "인연의 특징을 단정하기보다 내가 관계에서 끌리는 조건과 반복적으로 맡는 역할을 살펴봅니다.",
    nextStep: "과거 관계에서 처음 편했던 점과 나중에 힘들었던 점을 기록하고 다음 관계에서 확인할 기준을 정해보세요.",
  },
  "relationship-new-connection": {
    situation: "새로운 사람을 만나고 싶지만 기존 방식으로 관계를 시작하기가 어려워요.",
    reading: "새로운 접점에서 관계를 시작하는 방식과 서로 알아가는 속도, 부담 없는 교류의 조건을 살펴봅니다.",
    nextStep: "관심사가 맞는 활동에서 실제로 편하게 대화할 수 있었는지 돌아보고, 상대와 속도를 맞출 기준을 생각해보세요.",
  },
  "relationship-intimacy": {
    situation: "친해질수록 표현하고 싶은 마음과 혼자 있고 싶은 마음이 엇갈려요.",
    reading: "감정을 열어 보이는 속도, 친밀감이 편안해지는 조건과 서로 동의하는 거리의 기준을 살펴봅니다.",
    nextStep: "부담 없는 표현과 불편한 상황을 서로 이야기하고, 상대가 거절하거나 시간을 원하면 존중하세요.",
  },
  "relationship-boundary": {
    situation: "부탁을 거절하면 관계가 나빠질까 걱정돼 무리하게 맞춰줘요.",
    reading: "상대의 요청과 내가 감당할 수 있는 범위의 경계, 거절 이후 실제 반응을 구별합니다.",
    nextStep: "이번 주 어렵지만 수락했던 부탁 한 가지를 돌아보고 받아들일 수 있는 범위를 존중하는 문장으로 정리해보세요.",
  },
  "relationship-reunion": {
    situation: "헤어진 사람과 다시 연락하게 됐지만 예전 문제는 그대로인 것 같아요.",
    reading: "재회 여부를 예언하기보다 이전 관계에서 끝나지 않았던 문제와 지금 실제로 달라진 행동을 살펴봅니다.",
    nextStep: "다시 만나기 전 예전에 힘들었던 상황과 바뀐 점을 확인하세요. 상대가 연락을 원하지 않거나 관계가 안전하지 않다면 그 경계를 존중하세요.",
  },
  "relationship-friendship": {
    situation: "친구가 부탁할 때는 늘 연락하지만 내가 힘들 때는 대화가 어렵네요.",
    reading: "비연애 관계에서 도움과 관심이 오가는 방식, 한쪽 부담이 커지는 조건을 살펴봅니다.",
    nextStep: "최근 만남에서 서로 주고받은 도움을 떠올리고 부담스럽지 않은 연락과 부탁의 기준을 정해보세요.",
  },
  "relationship-family-role": {
    situation: "가족 모임이나 돌봄을 준비할 때 늘 내가 모든 역할을 맡는 느낌이에요.",
    reading: "오래 굳어진 가족의 기대와 실제 책임 배분, 부담을 나눌 수 있는 역할의 경계를 살펴봅니다.",
    nextStep: "다음 가족 일정에서 할 일과 담당자를 미리 나눠보고, 혼자 감당하기 어려운 부분을 말해보세요.",
  },
  "social-helper": {
    situation: "도움이 필요한데 누구에게 어떻게 부탁해야 부담이 없을지 모르겠어요.",
    reading: "막연한 귀인 예측이 아니라 신뢰를 확인할 수 있는 실제 교류, 지원 요청과 상호 책임의 조건을 살펴봅니다.",
    nextStep: "이미 약속을 지켜준 사람이나 도움을 주고받은 관계를 떠올리고 요청할 내용과 범위를 구체적으로 정리하세요.",
  },
  "social-conflict": {
    situation: "모임마다 의견 충돌이 생기고 집에 돌아와서도 대화가 생각나요.",
    reading: "일상 대인관계에서 갈등을 키우는 역할과 표현, 반복되는 거리 조절의 조건을 살펴봅니다.",
    nextStep: "최근 충돌을 사실과 해석으로 나누어 기록하고 다음 만남에서는 확인 질문 하나를 먼저 해보세요.",
  },
  "social-network-expansion": {
    situation: "사람을 많이 만나도 실제로 이어지는 관계가 별로 없어요.",
    reading: "교류의 수보다 관심사를 나누는 접점, 후속 연락과 관계의 깊이를 조절하는 조건을 살펴봅니다.",
    nextStep: "최근 만남에서 다시 연락하고 싶었던 접점 하나를 고르고, 무리하지 않는 후속 만남을 제안해보세요.",
  },
  "health-energy-recovery": {
    situation: "하루 일과 중 언제 가장 지치는지 몰라 쉬어도 개운하지 않아요.",
    reading: "일상의 부담과 회복 시간을 함께 살피는 문화적 사주 참고 분석이며 건강 상태를 진단하지 않습니다.",
    nextStep: "활동과 휴식, 느낀 피로를 기록해 반복 조건을 살펴보세요. 피로가 지속되거나 일상에 지장을 준다면 의료 전문가와 상의하세요.",
  },
  "health-sleep-rhythm": {
    situation: "자고 일어나는 시간이 날마다 달라서 생활 리듬을 돌아보고 싶어요.",
    reading: "수면에 앞선 생활 조건과 기상 시간, 다음 날의 느낌을 기록하는 점검 관점을 제공합니다. 수면 질환의 진단이나 치료는 아닙니다.",
    nextStep: "취침·기상 시간과 하루 중 불편함을 기록해 실제 생활과 비교해보세요. 문제가 지속되면 의료 상담을 받으세요.",
  },
  "health-stress-regulation": {
    situation: "일이 몰리는 날에는 사소한 일에도 마음이 쉽게 복잡해져요.",
    reading: "외부 요구가 늘어날 때 어떤 생활 조건과 반응이 부담을 쌓는지 돌아보는 참고 분석입니다.",
    nextStep: "부담이 커진 상황과 가능한 휴식 시간을 기록하고 주변에 도움을 요청할 부분을 정리해보세요. 치료적 조언이나 진단을 대신하지 않습니다.",
  },
  "health-burnout-risk": {
    situation: "오랫동안 바빠서 쉬는 날에도 일상에 활력이 돌아오지 않는 것 같아요.",
    reading: "누적된 업무와 생활 부담, 회복 시간이 부족해지는 조건을 확인하는 참고 분석입니다.",
    nextStep: "최근 일정과 휴식 시간을 기록하고 조정하거나 지원받을 수 있는 부담을 살펴보세요. 일상 기능 저하가 지속되면 전문적인 도움을 받으세요.",
  },
  "health-habit-continuity": {
    situation: "생활 습관을 시작해도 바빠지는 날엔 계획 전체를 포기하게 돼요.",
    reading: "습관이 끊기는 상황과 다시 시작하기 어려워지는 조건을 점검합니다. 식단이나 운동을 처방하는 분석은 아닙니다.",
    nextStep: "한 가지 생활 습관의 시작 조건과 중단 상황을 적고 다시 시작할 수 있는 실현 가능한 기준을 정해보세요.",
  },
  "health-body-signal-review": {
    situation: "평소와 다른 몸의 불편함이 반복될 때 어떤 정보를 정리해야 할지 모르겠어요.",
    reading: "몸의 느낌과 일상 조건을 기록해 실제 상담에 참고할 수 있는 자료를 만드는 관점이며, 사주로 증상의 원인을 판단하지 않습니다.",
    nextStep: "증상의 시작과 지속 양상, 일상에 미친 영향을 기록해 의료진에게 전달하세요. 심하거나 지속되는 증상은 진료를 미루지 마세요.",
  },
  "study-learning-strategy": {
    situation: "공부한 시간은 많은데 배운 내용을 설명하려면 기억이 잘 나지 않아요.",
    reading: "학습한 내용을 정리하고 떠올리는 방식, 이해와 적용으로 연결하는 학습 조건을 살펴봅니다.",
    nextStep: "같은 내용의 요약 설명과 스스로 푸는 문제를 비교해 어떤 방식에서 이해가 잘 드러나는지 확인하세요.",
  },
  "study-exam-preparation": {
    situation: "시험 날짜가 다가오는데 어디부터 복습할지 선택하기 어려워요.",
    reading: "시험 범위와 준비 공백, 반복해서 틀리는 유형, 검토 순서를 살펴봅니다. 합격 여부를 예언하지 않습니다.",
    nextStep: "최근 문제 풀이에서 취약한 범위를 유형별로 정리하고 남은 일정에 맞는 복습 순서를 정해보세요.",
  },
  "study-focus-routine": {
    situation: "책상에 앉아도 자꾸 다른 일을 시작해서 공부 시간이 잘 이어지지 않아요.",
    reading: "공부를 시작하고 다시 집중하는 환경과 반복 행동의 조건을 살펴봅니다. 주의력 관련 진단은 아닙니다.",
    nextStep: "집중이 흐트러진 시점과 주변 환경을 적고 다음 학습 시간에 방해 요소 한 가지를 줄여보세요.",
  },
  "study-credential-decision": {
    situation: "새 자격증을 준비할까 고민하지만 실제로 내 일에 도움이 될지 모르겠어요.",
    reading: "자격의 목적과 실무 활용 가능성, 준비에 필요한 시간과 비용을 구분하여 살펴봅니다.",
    nextStep: "공고나 자격증 활용 사례에서 실제 요구 조건을 확인하고 현재 준비 여력과 비교하세요.",
  },
  "business-startup-readiness": {
    situation: "좋은 아이디어가 있는데 무작정 사업을 시작하기에는 준비가 부족한 것 같아요.",
    reading: "고객이 필요로 하는 것과 내가 제공할 수 있는 것, 운영 가설을 작은 범위에서 확인할 조건을 살펴봅니다.",
    nextStep: "예상 고객의 요구와 실제 제공 과정에서 필요한 시간·역할을 기록하고 검증할 질문 하나를 정하세요. 사업 성과를 보장하지 않습니다.",
  },
  "business-expansion-control": {
    situation: "고객이 늘면서 업무 범위를 더 넓힐지 고민하고 있어요.",
    reading: "확장 요청과 현재 인력·시간·품질 관리 능력의 차이를 살펴봅니다. 매출이나 성공 시기를 예측하는 분석은 아닙니다.",
    nextStep: "최근 요청의 처리 시간과 지연 원인을 기록해 현재 용량과 확장 시 확인해야 할 조건을 비교해보세요.",
  },
  "business-client-relationship": {
    situation: "납품에 가까워질수록 고객의 추가 수정 요청이 많아져요.",
    reading: "처음 합의한 산출물과 실제 요청, 승인·수정·책임 경계가 어긋나는 상황을 살펴봅니다.",
    nextStep: "다음 의뢰의 산출물 범위와 수정 횟수, 최종 승인 담당자를 문서로 확인하세요. 계약 법률 판단은 별도의 전문 검토가 필요합니다.",
  },
  "business-team-management": {
    situation: "팀원이 늘었는데 최종 결정을 모두 내가 내려야 해서 업무가 밀려요.",
    reading: "팀 전체의 결정권과 위임 방식, 피드백 및 책임 배분이 반복 작업에 미치는 조건을 살펴봅니다.",
    nextStep: "반복되는 업무 한 가지에서 실행자·결정자·확인 시점을 기록하고 팀원과 권한의 범위를 맞춰보세요.",
  },
  "monthly-current": {
    situation: "이번 달 할 일이 겹쳐 어떤 일을 먼저 챙길지 모르겠어요.",
    reading: "한 달의 흐름을 참고해 일·돈·관계·생활 중 지금 점검할 우선순위를 살펴봅니다.",
    nextStep: "달력에서 이미 정해진 일정과 미룰 수 있는 일을 구분하고 이번 주에 먼저 확인할 질문을 적어보세요.",
  },
  "monthly-next": {
    situation: "다음 달에 새로운 일정이 시작되어 지금부터 준비하고 싶어요.",
    reading: "다음 달의 흐름과 달라질 생활 여건을 참고해 미리 확인할 부담과 준비 주제를 살펴봅니다.",
    nextStep: "예정된 일정과 필요한 준비물을 달력에 적고 이번 달에 미리 확인할 항목을 정리하세요.",
  },
  "yearly-current": {
    situation: "올해 계획을 돌아보니 마무리할 일과 미뤄둔 일이 많아요.",
    reading: "현재 한 해의 전반적 흐름과 분야별 우선순위를 살펴봅니다. 특정 날의 성패를 보장하지 않습니다.",
    nextStep: "실제로 진행된 계획과 아직 남은 일, 더 확인할 조건을 나누고 남은 기간에 맞게 목표를 조정해보세요.",
  },
  "annual-next": {
    situation: "내년에는 새로운 일을 준비할 생각인데 우선순위를 어떻게 세울지 고민돼요.",
    reading: "다가오는 한 해의 전체 흐름을 참고하여 올해와 다른 생활 여건과 준비 방향을 살펴봅니다.",
    nextStep: "내년에 확정된 일정과 희망하는 변화를 별도로 적고 준비에 필요한 시간과 정보를 먼저 확인해보세요.",
  },
  "new-year-fortune": {
    situation: "새해에 이직과 가족 일정이 겹쳐 어떤 일을 미리 준비하면 좋을지 궁금해요.",
    reading: "신년운세는 새해 총운과 일·재물·연애·가족 등 분야별 흐름 및 월별 관찰 주제를 함께 살펴보는 분석입니다.",
    nextStep: "열두 달 중 실제 예정된 일을 먼저 달력에 표시하고 신년 풀이에서 어떤 점을 점검할지 질문을 정해보세요. 사건의 발생을 보장하는 것은 아닙니다.",
  },
  "annual-3years": {
    situation: "앞으로 몇 년간 공부와 직장 변화를 함께 계획하고 싶어요.",
    reading: "서로 다른 세 해의 흐름을 비교해 변화와 준비가 필요한 주제를 구분합니다. 세 해의 구체적 사건을 확정하지 않습니다.",
    nextStep: "각 해에 이미 예정된 일과 준비할 일이 무엇인지 표로 만들어 풀이에 나온 관찰 주제와 비교해보세요.",
  },
  "daeun-current": {
    situation: "요즘 삶의 방향이 달라지는 것 같은데 장기 흐름이 어떤 의미인지 궁금해요.",
    reading: "전통 명리의 대운을 현재 몇 년에 걸친 장기적 흐름과 전환 국면을 읽는 관점으로 활용합니다.",
    nextStep: "지난 몇 년의 실제 전환점과 현재 환경을 기록하고 장기 설명 중 자신에게 참고할 질문을 골라보세요.",
  },
  "lifetime-overview": {
    situation: "지나온 생활에서 반복해 겪었던 일과 앞으로 중요한 선택을 한 번 정리하고 싶어요.",
    reading: "인생 전체의 흐름을 전통 명리 관점에서 살펴보되 삶의 결과와 수명을 확정하지 않습니다.",
    nextStep: "삶에서 기억나는 변화와 반복한 강점, 앞으로 지키고 싶은 기준을 세 시기로 나누어 적어보세요.",
  },
};

export type PaidProductSeoGuide = {
  searchTitle: string;
  headline: string;
  question: string;
  focus: readonly string[];
  distinction: string;
  description: string;
  example?: PublicReadingExample;
  relatedArticles: readonly { href: string; title: string }[];
};

export function getPaidProductSeoGuide(product: PremiumProductDefinition): PaidProductSeoGuide {
  const displayTitle = getPremiumProductDisplayTitle(product.id, product.title);
  const intent = SEARCH_INTENTS[product.id];
  const topic = product.kind === "TOPIC" ? getPaidAnalysisTopicConfig(product.id) : undefined;
  const periodDecision = product.kind === "PERIOD" ? product.purchaseDecision : undefined;
  const question = intent?.question ??
    (topic?.userQuestion ?? periodDecision?.primaryQuestion ?? displayTitle);
  const focus = topic?.analysisFocus.slice(0, 3) ??
    periodDecision?.analysisScope.slice(0, 3) ??
    product.details?.slice(0, 3) ?? [];
  const distinction = topic?.purchaseDecision.distinction ??
    periodDecision?.distinction ?? product.description;

  return {
    searchTitle: intent?.term && !displayTitle.includes(intent.term)
      ? `${intent.term} · ${displayTitle}`
      : displayTitle,
    headline: displayTitle,
    question,
    focus,
    distinction,
    description: product.description,
    example: PUBLIC_READING_EXAMPLES[product.id],
    relatedArticles: getPublishedMagazineArticles()
      .filter(article =>
        (product.kind === "PERIOD" && article.slug === "saju-four-pillars-basics") ||
        (product.category === "money" && article.slug === "money-fortune-budget-review") ||
        (["relationship", "social"].includes(product.category) && article.slug === "compatibility-conversation-first"))
      .map(article => ({ href: `/blog/${article.slug}`, title: article.title })),
  };
}
