"use client";
import ProductPrice from "@/app/components/ProductPrice";
import Link from "next/link";
import { calculateWeightedElements } from "../lib/elements";
import { createContext, startTransition, Suspense, useContext, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import ReactMarkdown from "react-markdown";
import type { getSaju } from "../lib/manse";
import { calculateSeun } from "../lib/seun";
import { restoreStoredResult } from "@/app/lib/restoreStoredResult";
import type {
  AnalyzeFreeResponse,
  AnalyzeProfileMetadata,
  AnalyzeSuccessResponse,
} from "@/app/lib/analyzeApiTypes";
import { MAX_MAIN_ANALYSIS_RETRY_COUNT } from "@/app/lib/analyzeApiTypes";
import type { AnalysisProductRecommendationResult } from "@/app/lib/analysisProductRecommendations";
import {
  getPremiumCategoryLabel,
  getPremiumProduct,
} from "@/app/lib/premiumProductRegistry";
import { resolveCanonicalRecommendationProduct } from "@/app/lib/analysisProductRecommendations";
import { getProductPricing } from "@/app/lib/productPricing";
import { getPaidAnalysisTopicConfig } from "@/app/lib/paidAnalysisTopicConfig";
import { getReadablePaidQuestion } from "@/app/lib/premiumQuestionDisplay";
import type {
  AnalysisRecommendationOutput,
} from "@/app/lib/analysisRecommendationOutput";
import { formatRecommendationPresentationText } from "@/app/lib/recommendationDisplay";
import {
  parseFreeAnalysisAIInterpretation,
  splitMemberOverview,
  type FreeAnalysisAIInterpretation,
} from "@/app/lib/freeAnalysisAIInterpretation";
import ProfileSelector from "@/app/components/ProfileSelector";
import AppShell from "@/app/components/AppShell";
import SajuRelationStarsSection from "@/app/components/SajuRelationStarsSection";
import FortuneCycleSections from "@/app/components/FortuneCycleSections";

type SajuResult = ReturnType<typeof getSaju>;

export type RetryMainAnalysisResult =
  | { result: string; generationMeta?: AnalyzeSuccessResponse["generationMeta"] }
  | { error: string; code?: string };

type ResultViewerContextValue = {
  analysis: AnalyzeSuccessResponse;
  onProductSelected?: (productId: string) => void;
  onRetryMainAnalysis?: () => Promise<RetryMainAnalysisResult>;
};

export const ResultViewerContext = createContext<ResultViewerContextValue | null>(null);

function formatProfileBirthDate(birthDate: string): string {
  return birthDate.replace(/-/g, ".");
}

const titleIcons: Record<string, string> = {
  "한눈에 보는 핵심": "✨",
  "성격과 강점": "💪",
  "보완하면 좋은 점": "⚠️",
  "직업과 일": "💼",
  재물운: "💰",
  인간관계: "❤️",
  "올해 실천하면 좋은 것": "🎯",
  "운보다 한마디": "💬",
};

function formatUnbodaMessage(text: string) {
  const headingPattern = /^#{1,6}\s*운보다 한마디\s*$/m;
  const match = headingPattern.exec(text);

  if (!match) {
    return text;
  }

  const headingEnd = match.index + match[0].length;
  const beforeMessage = text.slice(0, headingEnd);
  const message = text.slice(headingEnd).trim();

  if (!message) {
    return text;
  }

  const quotedMessage = message
    .split("\n")
    .map((line) => (line.trim() ? `> ${line.trim()}` : ">"))
    .join("\n");

  return `${beforeMessage}\n\n${quotedMessage}`;
}

function normalizeAIHighlightText(text: string): string {
  return text
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_>`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function splitAIOverviewHighlight(text: string): { lead: string; detail: string } {
  const plain = normalizeAIHighlightText(text);
  if (!plain) return { lead: "", detail: "" };

  const sentence = plain.match(/^(.+?[.!?])(?:\s|$)/u);
  if (!sentence) {
    return {
      lead: plain.length > 92 ? `${plain.slice(0, 92).trim()}…` : plain,
      detail: "",
    };
  }

  return {
    lead: sentence[1].trim(),
    detail: plain.slice(sentence[0].length).trim(),
  };
}

function AISummarySectionCard({
  title,
  text,
}: {
  title: string;
  text: string;
}) {
  return (
    <section className="rounded-[1.4rem] border border-[#dfe3ef] bg-[#f9faff] p-5">
      <h3 className="text-sm font-semibold text-stone-900">{title}</h3>
      <div className="mt-3 text-sm leading-7 text-stone-700">
        <ReactMarkdown
          components={{
            h1: ({ children }) => <p className="mb-3 font-semibold text-stone-900">{children}</p>,
            h2: ({ children }) => <p className="mb-3 font-semibold text-stone-900">{children}</p>,
            h3: ({ children }) => <p className="mb-3 font-semibold text-stone-900">{children}</p>,
            p: ({ children }) => <p className="mb-3 last:mb-0">{children}</p>,
            ul: ({ children }) => <ul className="mb-3 space-y-2 pl-5 last:mb-0">{children}</ul>,
            li: ({ children }) => <li className="list-disc">{children}</li>,
          }}
        >
          {text}
        </ReactMarkdown>
      </div>
    </section>
  );
}
type FiveElement = "wood" | "fire" | "earth" | "metal" | "water";

const fiveElementMap: Record<string, FiveElement> = {
  // 천간
  甲: "wood",
  乙: "wood",
  丙: "fire",
  丁: "fire",
  戊: "earth",
  己: "earth",
  庚: "metal",
  辛: "metal",
  壬: "water",
  癸: "water",

  // 지지
  寅: "wood",
  卯: "wood",
  巳: "fire",
  午: "fire",
  辰: "earth",
  戌: "earth",
  丑: "earth",
  未: "earth",
  申: "metal",
  酉: "metal",
  子: "water",
  亥: "water",

  목: "wood",
  화: "fire",
  토: "earth",
  금: "metal",
  수: "water",
};

const fiveElementStyles: Record<
  FiveElement,
  {
    label: string;
    normal: string;
    highlighted: string;
    badge: string;
    bar: string;
    barColor: string;
    tint: string;
  }
> = {
  wood: {
    label: "목",
    normal: "text-emerald-700",
    highlighted: "text-emerald-300",
    badge: "bg-emerald-100 text-emerald-800",
    bar: "bg-emerald-600",
    barColor: "#059669",
    tint: "border-emerald-100 bg-emerald-50/70",
  },
  fire: {
    label: "화",
    normal: "text-red-600",
    highlighted: "text-red-300",
    badge: "bg-red-100 text-red-700",
    bar: "bg-red-500",
    barColor: "#ef4444",
    tint: "border-red-100 bg-red-50/70",
  },
  earth: {
    label: "토",
    normal: "text-amber-700",
    highlighted: "text-amber-300",
    badge: "bg-amber-100 text-amber-800",
    bar: "bg-amber-500",
    barColor: "#f59e0b",
    tint: "border-amber-100 bg-amber-50/70",
  },
  metal: {
    label: "금",
    normal: "text-slate-600",
    highlighted: "text-slate-200",
    badge: "bg-slate-200 text-slate-700",
    bar: "bg-slate-500",
    barColor: "#64748b",
    tint: "border-slate-200 bg-slate-50/80",
  },
  water: {
    label: "수",
    normal: "text-blue-700",
    highlighted: "text-sky-300",
    badge: "bg-blue-100 text-blue-800",
    bar: "bg-blue-600",
    barColor: "#2563eb",
    tint: "border-blue-100 bg-blue-50/70",
  },
};

function getFiveElementStyle(
  character: string | undefined,
  highlighted = false
) {
  const element = character ? fiveElementMap[character] : undefined;

  if (!element) {
    return {
      label: "",
      textClass: highlighted ? "text-white" : "text-stone-900",
      badgeClass: "bg-stone-100 text-stone-800",
      barClass: "",
      barColor: "#52525b",
      tintClass: "border-stone-200 bg-stone-50",
    };
  }

  const style = fiveElementStyles[element];

  return {
    label: style.label,
    textClass: highlighted ? style.highlighted : style.normal,
    badgeClass: style.badge,
    barClass: style.bar,
    barColor: style.barColor,
    tintClass: style.tint,
  };
}

const fiveElementLabelCharacters: Record<string, string> = {
  목: "갑",
  화: "병",
  토: "무",
  금: "경",
  수: "임",
};

function getFiveElementLabelStyle(label: string) {
  return getFiveElementStyle(fiveElementLabelCharacters[label] ?? label);
}
function ganjiToHanja(ganji: string) {
  const stemMap: Record<string, string> = {
    갑: "甲",
    을: "乙",
    병: "丙",
    정: "丁",
    무: "戊",
    기: "己",
    경: "庚",
    신: "辛",
    임: "壬",
    계: "癸",
  };

  const branchMap: Record<string, string> = {
    자: "子",
    축: "丑",
    인: "寅",
    묘: "卯",
    진: "辰",
    사: "巳",
    오: "午",
    미: "未",
    신: "申",
    유: "酉",
    술: "戌",
    해: "亥",
  };

  const stem = ganji[0] ?? "";
  const branch = ganji[1] ?? "";

  return `${stemMap[stem] ?? stem}${branchMap[branch] ?? branch}`;
}

export function ResultPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const providedResult = useContext(ResultViewerContext);
  // The first anonymous result supplies context; retain its original UI and navigation.
  const memberResult = !providedResult;
  const [storedResultStale, setStoredResultStale] = useState(false);
  const [aiResult, setAiResult] = useState("");
const [sajuData, setSajuData] = useState<SajuResult | null>(null);
const [freeAnalysis, setFreeAnalysis] =
  useState<AnalyzeFreeResponse | null>(null);
const [profile, setProfile] = useState<AnalyzeProfileMetadata | null>(null);
const [
  recommendationExplanation,
  setRecommendationExplanation,
] = useState<AnalysisRecommendationOutput | null>(null);
 const [
  productRecommendations,
  setProductRecommendations,
] = useState<AnalysisProductRecommendationResult | null>(null);
const [generationMeta, setGenerationMeta] = useState<AnalyzeSuccessResponse["generationMeta"]>(undefined);
const [isRetryingMainAnalysis, setIsRetryingMainAnalysis] = useState(false);
const [retryMessage, setRetryMessage] = useState<string | null>(null);

const [isStorageChecked, setIsStorageChecked] = useState(false);
const [selectedPaidAnalysisId, setSelectedPaidAnalysisId] =
  useState<string | null>(null);
const [profileSelectionProductId, setProfileSelectionProductId] =
  useState<string | null>(null);

const currentProfileId = searchParams.get("profileId") ?? providedResult?.analysis.profile.id ?? "";
const profileLabel = profile?.label?.trim() || "분석 대상";
const birthDate = profile ? formatProfileBirthDate(profile.birthDate) : "입력 없음";
const birthTime = profile?.birthTimeKnown === false ? "출생 시간 모름" : profile?.birthTime ?? "입력 없음";
const gender = profile?.gender ?? "입력 없음";

const conversionGuidance =
  recommendationExplanation?.conversionGuidance ?? {
    whyNow: "",
    whatYouWillLearn: "",
    riskOfDelay: "",
  };

const aiInterpretation: FreeAnalysisAIInterpretation =
  parseFreeAnalysisAIInterpretation(aiResult);
const aiSummary = aiInterpretation.summary?.replace(/^#{1,6}\s+/gm, "").trim();
const aiSummarySections = [
  { title: "사주의 특성", text: aiInterpretation.strength },
  { title: "한눈에 보는 핵심", text: aiInterpretation.overview },
  { title: "오행 분석", text: aiInterpretation.fiveElements },
  { title: "용신 해석", text: aiInterpretation.yongshin },
  { title: "격국 해석", text: aiInterpretation.gyeokguk },
  { title: "현재 대운", text: aiInterpretation.daeun },
  { title: "현재 세운", text: aiInterpretation.seun },
  { title: "재물 흐름", text: aiInterpretation.wealth },
  { title: "관계 흐름", text: aiInterpretation.relationship },
  { title: "건강·생활 리듬", text: aiInterpretation.health },
].filter((section): section is { title: string; text: string } => Boolean(section.text));
const hasPrimaryAISummary = Boolean(aiInterpretation.strength && aiInterpretation.overview);
const aiOverviewHighlight = splitAIOverviewHighlight(aiInterpretation.overview ?? "");
const memberOverview = splitMemberOverview(aiInterpretation.overview ?? "");
const legacyAISummarySections = aiSummarySections.filter(
  (section) => section.title !== "사주의 특성" && section.title !== "한눈에 보는 핵심",
);

const [selectedDaeunOrder, setSelectedDaeunOrder] = useState<number | null>(null);
const defaultDaeunOrder = sajuData?.daeunAnalysis
  ? Math.min(
      10,
      Math.max(
        1,
        Math.floor(
          (new Date().getFullYear() - Number(birthDate.slice(0, 4)) + 1 -
            sajuData.daeunAnalysis.startAge) /
            10,
        ) + 1,
      ),
    )
  : null;
const effectiveDaeunOrder = selectedDaeunOrder ?? defaultDaeunOrder;
const selectedDaeunStartYear = effectiveDaeunOrder && (freeAnalysis?.daeunAnalysis ?? sajuData?.daeunAnalysis)
  ? Number(birthDate.slice(0, 4)) +
    (freeAnalysis?.daeunAnalysis?.startAge ?? sajuData?.daeunAnalysis?.startAge ?? 0) +
    (effectiveDaeunOrder - 1) * 10 - 1
  : null;

const displayedSeun =
  selectedDaeunStartYear !== null
    ? calculateSeun(
        Number(birthDate.slice(0, 4)),
        selectedDaeunStartYear,
         freeAnalysis?.dayStem ?? sajuData!.dayStem,
        10
      )
    : freeAnalysis?.seunAnalysis ?? sajuData?.seunAnalysis ?? null;

useEffect(() => {
  if (providedResult) {
    const provided = providedResult.analysis;
    const restored = restoreStoredResult(provided.result, JSON.stringify(provided.saju));
    if (!restored.ok) {
      startTransition(() => setAiResult(restored.message));
    } else {
      startTransition(() => {
        setAiResult(restored.result);
        setSajuData(restored.saju);
        setProfile(provided.profile);
        setFreeAnalysis(provided.freeAnalysis ?? null);
        setRecommendationExplanation(provided.recommendationExplanation);
        setProductRecommendations(provided.productRecommendations);
        setGenerationMeta(provided.generationMeta);
      });
    }
    startTransition(() => setIsStorageChecked(true));
    return;
  }

  if (!currentProfileId) {
    startTransition(() => setAiResult("분석할 프로필을 찾을 수 없습니다."));
    startTransition(() => setIsStorageChecked(true));
    return;
  }

  void fetch(`/api/free-analysis/${currentProfileId}`)
    .then(async (response) => {
      const body = await response.json() as {
        analysis?: AnalyzeSuccessResponse;
        freshness?: "CURRENT" | "STALE";
        error?: string;
      };

      if (!response.ok || !body.analysis) {
        throw new Error(body.error ?? "이 프로필의 분석 결과를 찾을 수 없습니다. 다시 분석해 주세요.");
      }

      const saved = body.analysis;
    const restored = restoreStoredResult(saved.result, JSON.stringify(saved.saju));

    if (!restored.ok || saved.profile?.id !== currentProfileId) {
      throw new Error("이 프로필의 분석 결과를 찾을 수 없습니다. 다시 분석해 주세요.");
    }

    sessionStorage.setItem(
      `freeAnalysisResult:${currentProfileId}`,
      JSON.stringify(saved),
    );
    setAiResult(restored.result);
    setSajuData(restored.saju);
    setProfile(saved.profile);
    setFreeAnalysis(saved.freeAnalysis ?? null);
    setRecommendationExplanation(saved.recommendationExplanation);
    setProductRecommendations(saved.productRecommendations);
    setGenerationMeta(saved.generationMeta);
    setStoredResultStale(body.freshness === "STALE");
    })
    .catch((error) => {
      setAiResult(
        error instanceof Error
          ? error.message
          : "분석 결과를 불러오지 못했습니다. 다시 분석해 주세요.",
      );
    })
    .finally(() => setIsStorageChecked(true));
}, [currentProfileId, providedResult]);


if (!isStorageChecked) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f5f7fc]">
      <p className="text-sm text-stone-500">
        사주 데이터를 불러오는 중입니다...
      </p>
    </main>
  );
}
if (!sajuData) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f5f7fc] px-6">
      <div className="rounded-3xl border border-stone-200 bg-white p-8 text-center shadow-sm">
        <p className="font-semibold text-stone-900">
          {aiResult || "AI 분석 결과를 찾을 수 없습니다."}
        </p>
      </div>
    </main>
  );
}

console.log("저장된 사주 데이터", sajuData);
console.log("신강신약", sajuData.strengthAnalysis);
console.log("오행해석", sajuData.elementInterpretation);


if (
  !sajuData.strengthAnalysis ||
  !sajuData.elementInterpretation ||
  !sajuData.elementRelations
) {

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f5f7fc] px-6">
      <div className="rounded-3xl border border-stone-200 bg-white p-8 text-center shadow-sm">
        <p className="font-semibold text-stone-900">
          새 분석 데이터가 없습니다.
        </p>

        <p className="mt-3 text-sm leading-6 text-stone-500">
          사주 입력 화면으로 돌아가서 다시 조회해 주세요.
        </p>
      </div>
    </main>
  );
}

const elementAnalysis =
  freeAnalysis?.elementAnalysis ??
  calculateWeightedElements(
    [
      sajuData.yearStem,
      sajuData.monthStem,
      sajuData.dayStem,
      sajuData.hourStem,
    ],
    [
      sajuData.yearBranch,
      sajuData.monthBranch,
      sajuData.dayBranch,
      sajuData.hourBranch,
    ],
  );
const strengthAnalysis =
  freeAnalysis?.strengthAnalysis ?? sajuData.strengthAnalysis;
const customerStrengthSummary = strengthAnalysis.summary.replace(
  /\s*현재\s+v\d+\s+기준으로\s+[^.]+범주입니다\.\s*$/i,
  "",
);
const elementInterpretation =
  freeAnalysis?.elementInterpretation ?? sajuData.elementInterpretation;
const yongshinAnalysis =
  freeAnalysis?.yongshinAnalysis ?? sajuData.yongshinAnalysis;
const gyeokgukAnalysis =
  freeAnalysis?.gyeokgukAnalysis ?? sajuData.gyeokgukAnalysis;
const daeunAnalysis =
  freeAnalysis?.daeunAnalysis ?? sajuData.daeunAnalysis;
const elementRelations = sajuData.elementRelations;
const storedEvaluation = sajuData.evaluationContext;
const memberMonthLabel = storedEvaluation ? `${storedEvaluation.evaluationYear}년 ${storedEvaluation.evaluationMonth}월` : "";
const relationStars =
  freeAnalysis?.relationStars ??
  (sajuData as SajuResult & { relationStars?: AnalyzeFreeResponse["relationStars"] }).relationStars ??
  [];

const elementItems = [
  { key: "목", label: "목" },
  { key: "화", label: "화" },
  { key: "토", label: "토" },
  { key: "금", label: "금" },
  { key: "수", label: "수" },
] as const;

const elementBarColors: Record<(typeof elementItems)[number]["key"], string> = {
  목: "#059669",
  화: "#ef4444",
  토: "#f59e0b",
  금: "#64748b",
  수: "#2563eb",
};

const recommendedPaidAnalysisProducts =
  productRecommendations?.recommendations
    .map((recommendation) => resolveCanonicalRecommendationProduct(recommendation.productId))
    .filter((product): product is NonNullable<typeof product> => Boolean(product)) ?? [];
const fallbackPaidAnalysisProducts = ["career", "wealth", "relationship"]
  .map((id) => getPremiumProduct(id))
  .filter((product): product is NonNullable<typeof product> => Boolean(product));
const displayedPaidAnalysisProducts =
  recommendedPaidAnalysisProducts.length > 0
    ? recommendedPaidAnalysisProducts
    : fallbackPaidAnalysisProducts;

const recommendationQuestionPreviews = displayedPaidAnalysisProducts
  .slice(0, 3)
  .map((product) => ({
    id: product.id,
    title: product.title,
    question: getReadablePaidQuestion(
      product.id,
      getPaidAnalysisTopicConfig(product.id)?.purchaseDecision.decisionQuestion ?? product.description,
    ),
  }));

const selectedPaidAnalysis = displayedPaidAnalysisProducts.find(
  (product) => product.id === selectedPaidAnalysisId
)!;

function handlePaidAnalysisEntry(productId: string) {
  if (providedResult?.onProductSelected) {
    providedResult.onProductSelected(productId);
    return;
  }
  setProfileSelectionProductId(productId);
}

async function retryMainAnalysis() {
  if (isRetryingMainAnalysis) return;
  setIsRetryingMainAnalysis(true);
  setRetryMessage(null);
  try {
    const body: RetryMainAnalysisResult = providedResult?.onRetryMainAnalysis
      ? await providedResult.onRetryMainAnalysis()
      : await fetch(`/api/free-analysis/${currentProfileId}/retry-main-analysis`, { method: "POST" })
          .then((response) => response.json() as Promise<RetryMainAnalysisResult>);

    if ("error" in body || !body.result) {
      const message = "error" in body ? body.error : undefined;
      const code = "code" in body ? body.code : undefined;

      if (code === "RETRY_LIMIT_EXCEEDED") {
        // Force the local count to the cap so the JSX permanently switches to
        // the limit-exceeded message instead of re-enabling the button.
        setGenerationMeta((previous) => (previous ? { ...previous, mainAnalysisRetryCount: MAX_MAIN_ANALYSIS_RETRY_COUNT } : previous));
        return;
      }

      setRetryMessage(
        code === "RETRY_IN_PROGRESS"
          ? "이미 AI 해석을 다시 생성하는 중입니다."
          : message ?? "AI 해석을 다시 생성하지 못했습니다.",
      );
      return;
    }

    setAiResult(body.result);
    setGenerationMeta(body.generationMeta);
  } catch {
    setRetryMessage("AI 해석을 다시 생성하지 못했습니다.");
  } finally {
    setIsRetryingMainAnalysis(false);
  }
}

  return (
    <AppShell activeProfileId={currentProfileId}>
      <main className="min-h-screen bg-[#f5f7fc] px-5 py-10 text-stone-900 sm:py-12">
        <div className="mx-auto w-full max-w-6xl">
        <header className="relative mb-8 overflow-hidden rounded-[2.2rem] border border-[#e2d3f8] bg-[radial-gradient(circle_at_84%_20%,rgba(207,169,255,.46),transparent_33%),linear-gradient(140deg,#ffffff_0%,#f9f2ff_60%,#eae0ff_100%)] px-6 py-8 text-[#281744] shadow-[0_18px_50px_rgba(111,73,171,.13)] sm:px-9 sm:py-10">
          <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-[#7759db]/20 blur-3xl" />
          <div className="pointer-events-none absolute bottom-[-7rem] left-[18%] h-52 w-52 rounded-full bg-[#d36e9c]/10 blur-3xl" />
          <div className="relative flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <p className="text-xs font-black tracking-[0.16em] text-[#8950d0]">무료 분석 결과</p>
              <h1 className="mt-3 text-3xl font-black leading-tight tracking-[-0.05em] sm:text-4xl lg:text-[2.8rem]">
                지금 내 흐름을 읽는<br className="hidden sm:block" /> 첫 번째 리포트
              </h1>
              <p className="mt-4 max-w-2xl text-sm leading-7 text-[#665779] sm:text-base">
                태어났을 때의 사주를 바탕으로 나의 타고난 모습과 지금의 운세를 차근차근 알아봐요.
                {memberResult ? "결과 아래에서 지금 나에게 필요한 맞춤 분석을 살펴볼 수 있어요." : "궁금한 부분이 생기면 결과 아래의 다음 질문으로 이어갈 수 있습니다."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 lg:max-w-xs lg:justify-end">
              <span className="rounded-full border border-[#e0cef7] bg-white/80 px-4 py-2 text-xs font-bold text-[#644398]">{profileLabel}</span>
              <span className="rounded-full border border-[#e0cef7] bg-white/80 px-4 py-2 text-xs font-bold text-[#68577d]">무료 결과 · 참고용 분석</span>
              {memberResult ? <div className="flex flex-wrap gap-2 print:hidden"><Link href="/saju" className="rounded-full border border-[#e0cef7] bg-white px-4 py-2 text-xs font-bold text-[#68577d]">다시 분석하기</Link><button type="button" onClick={() => window.print()} className="rounded-full border border-[#e0cef7] bg-white px-4 py-2 text-xs font-bold text-[#68577d]">리포트 인쇄하기</button></div> : null}
            </div>
          </div>
        </header>

        <section className="mb-6 rounded-3xl border border-stone-200 bg-white p-7 shadow-sm">
          <p className="mb-5 text-sm font-semibold tracking-wider text-stone-500">
            입력 정보
          </p>

          <div className="grid gap-4 sm:grid-cols-5">
            <InfoCard label="이름 또는 구분" value={profileLabel} />
            <InfoCard label="생년월일" value={birthDate} />
            <InfoCard label="태어난 시간" value={birthTime} />
            <InfoCard label="성별" value={gender} />
            <InfoCard label="달력" value={profile?.calendarType ?? "입력 없음"} />
          </div>
        </section>
<section className="mb-8 rounded-3xl border border-stone-200 bg-white p-7 shadow-sm sm:p-9">
  <div className="mb-8 flex items-end justify-between">
    <div>
      <p className="mb-2 text-xs tracking-[0.3em] text-stone-500">
        FOUR PILLARS
      </p>

      <h2 className="text-2xl font-bold text-stone-900">
        사주팔자
      </h2>
    </div>

    <p className="text-sm text-stone-500">
      시 · 일 · 월 · 년
    </p>
  </div>

  <div className="grid grid-cols-4 gap-2 sm:gap-4">
    {[
      {
        label: "시주",
       stem: profile?.birthTimeKnown === false ? "" : freeAnalysis?.hourStem ?? sajuData.hourStem,
branch: profile?.birthTimeKnown === false ? "" : freeAnalysis?.hourBranch ?? sajuData.hourBranch,
tenGod: profile?.birthTimeKnown === false ? "" : freeAnalysis?.hourTenGod ?? sajuData.hourTenGod,
branchTenGod:
  profile?.birthTimeKnown === false ? "" : freeAnalysis?.hourBranchTenGod ?? sajuData.hourBranchTenGod,
  highlighted: false,
stage: freeAnalysis?.hourStage ?? sajuData.hourStage,
hiddenStems:
  freeAnalysis?.hourHiddenStems ?? sajuData.hourHiddenStems,
spirit: freeAnalysis?.hourSpirit ?? sajuData.hourSpirit,
noble: freeAnalysis?.hourNoble ?? sajuData.hourNoble,
nobles: freeAnalysis?.hourNobles ?? sajuData.hourNobles,
      },
      {
        label: "일주",
        stem: freeAnalysis?.dayStem ?? sajuData.dayStem,
branch: freeAnalysis?.dayBranch ?? sajuData.dayBranch,
tenGod: freeAnalysis?.dayTenGod ?? sajuData.dayTenGod,
branchTenGod:
  freeAnalysis?.dayBranchTenGod ?? sajuData.dayBranchTenGod,
  highlighted: true,
stage: freeAnalysis?.dayStage ?? sajuData.dayStage,
hiddenStems:
  freeAnalysis?.dayHiddenStems ?? sajuData.dayHiddenStems,
spirit: freeAnalysis?.daySpirit ?? sajuData.daySpirit,
noble: freeAnalysis?.dayNoble ?? sajuData.dayNoble,
nobles: freeAnalysis?.dayNobles ?? sajuData.dayNobles,
      },
      {
        label: "월주",
       stem: freeAnalysis?.monthStem ?? sajuData.monthStem,
  branch: freeAnalysis?.monthBranch ?? sajuData.monthBranch,
  tenGod: freeAnalysis?.monthTenGod ?? sajuData.monthTenGod,
  branchTenGod:
    freeAnalysis?.monthBranchTenGod ?? sajuData.monthBranchTenGod,
    highlighted: false,
  stage: freeAnalysis?.monthStage ?? sajuData.monthStage,
  hiddenStems:
    freeAnalysis?.monthHiddenStems ?? sajuData.monthHiddenStems,
  spirit: freeAnalysis?.monthSpirit ?? sajuData.monthSpirit,
  noble: freeAnalysis?.monthNoble ?? sajuData.monthNoble,
  nobles: freeAnalysis?.monthNobles ?? sajuData.monthNobles,
      },
      {
         label: "년주",
    stem: freeAnalysis?.yearStem ?? sajuData.yearStem,
  branch: freeAnalysis?.yearBranch ?? sajuData.yearBranch,
  tenGod: freeAnalysis?.yearTenGod ?? sajuData.yearTenGod,
  branchTenGod:
    freeAnalysis?.yearBranchTenGod ?? sajuData.yearBranchTenGod,
    highlighted: false,
  stage: freeAnalysis?.yearStage ?? sajuData.yearStage,
  hiddenStems:
    freeAnalysis?.yearHiddenStems ?? sajuData.yearHiddenStems,
  spirit: freeAnalysis?.yearSpirit ?? sajuData.yearSpirit,
  noble: freeAnalysis?.yearNoble ?? sajuData.yearNoble,
  nobles: freeAnalysis?.yearNobles ?? sajuData.yearNobles,
      },
    ].map((pillar) => {
  if (pillar.label === "시주" && profile?.birthTimeKnown === false) {
    return (
      <div key="시주" className="flex h-full min-h-[330px] flex-col overflow-hidden rounded-2xl border border-stone-200 bg-stone-50 text-center text-stone-900">
        <div className="border-b border-stone-200 bg-white px-2 py-3">
          <p className="text-sm font-semibold">시주</p>
        </div>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-3 py-8">
          <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-full border border-stone-200 bg-white text-xl font-light text-stone-400">?</span>
          <p className="text-sm font-semibold text-stone-600">출생 시간 미상</p>
          <p className="break-keep text-xs leading-5 text-stone-400">시주 정보 없음</p>
        </div>
      </div>
    );
  }

  const stemStyle = getFiveElementStyle(
    pillar.stem,
    pillar.highlighted
  );

  const branchStyle = getFiveElementStyle(
    pillar.branch,
    pillar.highlighted
  );

  return (
  <div
    key={pillar.label}
    className={`h-full overflow-hidden rounded-2xl border text-center ${
      pillar.highlighted
        ? "border-stone-900 bg-stone-900 text-white shadow-md"
        : "border-stone-200 bg-stone-50 text-stone-900"
    }`}
  >
    <div
      className={`border-b px-2 py-3 ${
        pillar.highlighted
          ? "border-white/20"
          : "border-stone-200"
      }`}
    >
      <p className="text-sm font-semibold">{pillar.label}</p>
    </div>

    <div className="flex min-h-[125px] flex-col items-center justify-center px-2 py-4">
      <p
        className={`mb-1 text-[11px] ${
          pillar.highlighted
            ? "text-white/50"
            : "text-stone-400"
        }`}
      >
        천간
      </p>

      <p
        className={`mb-1 text-xs ${
          pillar.highlighted
            ? "text-white/70"
            : "text-stone-500"
        }`}
      >
        {pillar.tenGod || ""}
      </p>

      <p
        className={`text-4xl font-bold sm:text-5xl ${stemStyle.textClass}`}
      >
        {pillar.stem || "-"}
      </p>

      {stemStyle.label && (
        <p
          className={`mt-1 text-[11px] ${
            pillar.highlighted
              ? "text-white/60"
              : "text-stone-400"
          }`}
        >
          {stemStyle.label}
        </p>
      )}
    </div>

    <div
      className={`flex min-h-[155px] flex-col items-center justify-center border-t px-2 py-4 ${
        pillar.highlighted
          ? "border-white/20"
          : "border-stone-200"
      }`}
    >
      <p
        className={`mb-1 text-[11px] ${
          pillar.highlighted
            ? "text-white/50"
            : "text-stone-400"
        }`}
      >
        지지
      </p>

      <p
        className={`mb-1 text-xs ${
          pillar.highlighted
            ? "text-white/70"
            : "text-stone-500"
        }`}
      >
        {pillar.branchTenGod || ""}
      </p>

      <p
        className={`text-4xl font-bold sm:text-5xl ${branchStyle.textClass}`}
      >
        {pillar.branch || "-"}
      </p>

      {branchStyle.label && (
        <p
          className={`mt-1 text-[11px] ${
            pillar.highlighted
              ? "text-white/60"
              : "text-stone-400"
          }`}
        >
          {branchStyle.label}
        </p>
      )}
      {Array.isArray(pillar.hiddenStems) &&
  pillar.hiddenStems.length > 0 && (
    <div className="mt-3">
      <p
        className={`mb-1 text-[10px] ${
          pillar.highlighted
            ? "text-white/50"
            : "text-stone-400"
        }`}
      >
        지장간
      </p>

      <div className="flex flex-wrap justify-center gap-1">
        {pillar.hiddenStems.map(
          (hiddenStem: string, index: number) => (
            <span
              key={`${hiddenStem}-${index}`}
              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                pillar.highlighted
                  ? "bg-white/10 text-white/75"
                  : "bg-stone-100 text-stone-600"
              }`}
            >
              {hiddenStem}
            </span>
          )
        )}
      </div>
    </div>
  )}

      {pillar.stage && (
        <span
          className={`mt-3 rounded-full px-3 py-1 text-[11px] font-medium ${
            pillar.highlighted
              ? "bg-white/10 text-white/75"
              : "bg-stone-100 text-stone-500"
          }`}
        >
          {pillar.stage}
        </span>
      )}
      {pillar.spirit && (
  <span
    className={`mt-2 rounded-full px-3 py-1 text-[11px] font-medium ${
      pillar.highlighted
        ? "bg-white/10 text-white/75"
        : "bg-stone-100 text-stone-500"
    }`}
  >
    {pillar.spirit}
  </span>
)}
{pillar.nobles?.map((noble: string, index: number) => (
  <span
    key={index}
    className={`mt-2 rounded-full px-3 py-1 text-[11px] font-semibold ${
      pillar.highlighted
        ? "bg-amber-300/20 text-amber-200"
        : "bg-amber-50 text-amber-700"
    }`}
  >
    {noble}
  </span>
))}
    </div>
  </div>
);
})}
</div>
    

  <p className="mt-6 text-center text-xs leading-6 text-stone-500">
    일주는 나 자신을 살펴보는 사주 기둥이에요. 쉽게 찾을 수 있도록 색으로 표시했어요.
    {profile?.birthTimeKnown === false ? <span className="mt-1 block text-stone-400">자시(23시 전후) 출생 여부에 따라 일주가 달라질 수 있습니다.</span> : null}
  </p>
</section>
<SajuRelationStarsSection relationStars={relationStars} />
<FortuneCycleSections
  daeunAnalysis={daeunAnalysis}
  displayedSeun={displayedSeun}
  dayStem={freeAnalysis?.dayStem ?? sajuData.dayStem}
  dayBranch={freeAnalysis?.dayBranch ?? sajuData.dayBranch}
  effectiveDaeunOrder={effectiveDaeunOrder}
  onSelectDaeun={setSelectedDaeunOrder}
/>

<section className="mt-6 rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
  <div className="mb-5 flex items-end justify-between gap-4">
    <div>
      <p className="mb-2 text-xs tracking-[0.3em] text-stone-500">
        FIVE ELEMENTS
      </p>

        <h2 className="text-2xl font-bold text-stone-900">
          오행 분석 결과
      </h2>
    </div>

    <p className="text-xs text-stone-500">
  천간·지지·지장간 반영
</p>
  </div>

  <div className="grid gap-7 lg:grid-cols-[0.9fr_1.1fr] lg:gap-8">
    <div>
  <div className="space-y-4">
    {elementItems.map((item) => {
      const score = elementAnalysis.counts[item.key];
      const percentage =
        elementAnalysis.percentages[item.key];

      return (
        <div key={item.key}>
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${getFiveElementLabelStyle(item.key).badgeClass}`}>
                {item.label}
              </span>

              <span className="text-sm font-semibold text-stone-800">
                {score}점
              </span>
            </div>

            <span className="text-sm font-bold text-stone-700">
              {percentage}%
            </span>
          </div>

          <div className="h-3 overflow-hidden rounded-full bg-stone-100">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${Math.min(percentage, 100)}%`,
                backgroundColor: elementBarColors[item.key],
              }}
            />
          </div>
        </div>
      );
    })}
  </div>

  <div className="mt-5 grid gap-3 sm:grid-cols-2">
    <div className="rounded-2xl bg-stone-50 p-4">
      <p className="mb-2 text-xs text-stone-500">
        가장 강한 오행
      </p>

      <p className="text-lg font-bold text-stone-900">
        {elementAnalysis.strongest.join(", ")}
      </p>
    </div>

    <div className="rounded-2xl bg-stone-50 p-4">
      <p className="mb-2 text-xs text-stone-500">
        가장 약한 오행
      </p>

      <p className="text-lg font-bold text-stone-900">
        {elementAnalysis.weakest.join(", ")}
      </p>
    </div>
  </div>

    </div>
    <div className="border-t border-stone-200 pt-5 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
    <p className="mb-4 text-xs font-semibold tracking-[0.2em] text-stone-500">오행 해석</p>
    <div className="space-y-2">
      {elementInterpretation.items.map((item: { element: string; level: string; description: string }) => (
        <div key={item.element} className={`rounded-xl border p-3 ${getFiveElementLabelStyle(item.element).tintClass}`}>
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-stone-900">{item.element}</h3>
            <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-stone-600">{item.level}</span>
          </div>
          <p className="mt-1.5 text-sm leading-6 text-stone-700">{item.description}</p>
        </div>
      ))}
    </div>
  </div>
  </div>
  <div className="mt-7 border-t border-stone-200 pt-5">
    <div className="mb-4">
      <p className="text-xs tracking-[0.25em] text-stone-500">ELEMENT RELATIONS</p>
      <h3 className="mt-1 text-xl font-bold text-stone-900">오행 상생·상극 분석</h3>
    </div>
    <p className="mb-5 text-sm leading-6 text-stone-600">{elementRelations.summary}</p>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {elementRelations.highlights.map(
        (relation: { source: string; target: string; type: string; strength: string; description: string }, index: number) => {
          const sourceStyle = getFiveElementLabelStyle(relation.source);
          const targetStyle = getFiveElementLabelStyle(relation.target);
          return (
            <div key={`${relation.source}-${relation.target}-${relation.type}-${index}`} className="rounded-2xl bg-stone-50 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-stone-900">
                  <span className={sourceStyle.textClass}>{relation.source}</span>
                  <span className="mx-1 text-stone-400">→</span>
                  <span className={targetStyle.textClass}>{relation.target}</span>
                </p>
                <span className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-stone-600">
                  {relation.type} · {relation.strength}
                </span>
              </div>
              <p className="mt-2 text-sm leading-6 text-stone-600">{relation.description}</p>
            </div>
          );
        }
      )}
    </div>
  </div>
</section>
<div className="mt-6 grid grid-cols-1 gap-6">
<section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
  <div className="mb-7 flex items-center gap-3">
    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-stone-900 text-lg text-white">
      ⚖
    </div>

    <div>
      <p className="text-xs tracking-[0.25em] text-stone-500">
        STRENGTH ANALYSIS
      </p>

      <h2 className="mt-1 text-2xl font-bold">
        신강·신약 분석
      </h2>
    </div>
  </div>

  <div className="rounded-2xl bg-stone-50 p-5">
    <p className="text-lg font-semibold">
      판정 :
      <span className="ml-2 text-indigo-600">
        {strengthAnalysis.level}
      </span>
    </p>

    <p className="mt-3 text-stone-700">
      {customerStrengthSummary}
    </p>
  </div>
</section>
<section className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
  <div className="mb-6">
    <p className="text-xs tracking-[0.25em] text-stone-500">
      YONGSHIN ANALYSIS
    </p>

    <h2 className="mt-1 text-2xl font-bold">
      용신 분석
    </h2>
  </div>

  <div className="grid gap-3 lg:grid-cols-2">
    <div className="rounded-2xl bg-stone-50 p-4">
      <p className="font-semibold">
        주 용신
      </p>

      <p className="mt-2 text-lg font-bold">
        {yongshinAnalysis.primary}
      </p>
    </div>

    <div className="rounded-2xl bg-stone-50 p-4">
      <p className="font-semibold">
        보조 용신
      </p>

      <p className="mt-2 text-stone-700">
        {yongshinAnalysis.secondary.length > 0
  ? yongshinAnalysis.secondary.join(", ")
  : "없음"}
      </p>
    </div>

    <div className="rounded-2xl bg-stone-50 p-4 lg:col-span-2">
      <p className="font-semibold">
        판단 근거
      </p>

      <p className="mt-2 leading-7 text-stone-700">
        {yongshinAnalysis.reason}
      </p>
    </div>
  </div>
</section>
</div>
<section className="mt-6 rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
  <div className="mb-6">
    <p className="text-xs tracking-[0.25em] text-stone-500">
      GYEOKGUK ANALYSIS
    </p>

    <h2 className="mt-1 text-2xl font-bold">
      격국 분석
    </h2>
  </div>

  <div className="grid gap-3 lg:grid-cols-2">
    <div className="rounded-2xl bg-stone-50 p-4">
      <p className="font-semibold">
        주 격국
      </p>

      <p className="mt-2 text-lg font-bold">
        {gyeokgukAnalysis.primary}
      </p>
    </div>

    <div className="rounded-2xl bg-stone-50 p-4">
      <p className="font-semibold">
        후보 격국
      </p>

      <p className="mt-2 text-stone-700">
        {gyeokgukAnalysis.candidates.length > 0
  ? gyeokgukAnalysis.candidates.join(", ")
  : "없음"}
      </p>
    </div>

    <div className="rounded-2xl bg-stone-50 p-4 lg:col-span-2">
      <p className="font-semibold">
        판단 근거
      </p>

      <p className="mt-2 leading-7 text-stone-700">
        {gyeokgukAnalysis.reason}
      </p>
    </div>
  </div>
</section>

        <section className="mt-6 overflow-hidden rounded-[2rem] border border-[#d8d3ff] bg-[linear-gradient(180deg,#ffffff_0%,#fbfaff_100%)] p-5 shadow-[0_18px_45px_rgba(58,48,120,0.08)] sm:p-7">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#171a3d] text-lg text-white shadow-sm">
                {memberResult ? <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-6 w-6"><path d="M12 2c1.2 6 3.8 8.8 10 10-6.2 1.2-8.8 4-10 10C10.8 16 8.2 13.2 2 12 8.2 10.8 10.8 8 12 2Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/></svg> : "運"}
              </div>

              <div>
                <p className="text-xs font-bold tracking-[0.25em] text-[#7768c7]">
                  {memberResult ? "나의 사주를 한눈에" : "AI ANALYSIS"}
                </p>
                <h2 className="mt-1 text-2xl font-black tracking-[-0.03em] text-[#11162d] sm:text-3xl">
                  {memberResult ? "운보다 종합 해석" : "운보다 AI 종합 해석"}
                </h2>
              </div>
            </div>
            {!memberResult ? <span className="rounded-full border border-[#d8d3ff] bg-[#f3f1ff] px-3 py-1.5 text-xs font-bold text-[#6657bd]">
              핵심만 빠르게
            </span> : null}
          </div>

          {generationMeta?.mainAnalysisStatus === "failed" ? (
            <div className="mt-4 rounded-2xl border border-stone-200 bg-stone-50 p-6 text-center">
              {(generationMeta.mainAnalysisRetryCount ?? 0) < MAX_MAIN_ANALYSIS_RETRY_COUNT ? (
                <>
                  <p className="text-sm leading-7 text-stone-700">
                    AI 종합 해석을 생성하지 못했습니다.<br />다시 시도할 수 있습니다.
                  </p>
                  <button
                    type="button"
                    onClick={() => void retryMainAnalysis()}
                    disabled={isRetryingMainAnalysis}
                    className="mt-4 rounded-xl bg-stone-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:bg-stone-400"
                  >
                    {isRetryingMainAnalysis ? "다시 생성하는 중..." : "AI 해석 다시 생성"}
                  </button>
                  {retryMessage ? <p className="mt-3 text-sm text-red-600">{retryMessage}</p> : null}
                </>
              ) : (
                <>
                  <p className="text-sm leading-7 text-stone-700">
                    AI 해석을 다시 생성하지 못했습니다.<br />재시도 가능 횟수를 모두 사용했습니다.
                  </p>
                  <p className="mt-3 text-sm leading-6 text-stone-600">
                    아래 사주·오행·대운·추천 결과는 그대로 확인할 수 있고,
                    <br />새 무료 분석을 시작하면 AI 해석을 처음부터 다시 만듭니다.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      router.push(
                        providedResult
                          ? "/guest-saju"
                          : `/loading?profileId=${currentProfileId}`,
                      )
                    }
                    className="mt-4 rounded-xl bg-stone-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-stone-800"
                  >
                    {providedResult ? "새 무료 사주 조회하기" : "새 무료 분석 시작하기"}
                  </button>
                </>
              )}
            </div>
          ) : (
            <>
              {hasPrimaryAISummary ? (
                <>
                  {memberResult ? (
                    <div data-member-summary className="space-y-4">
                      <div className="rounded-[1.7rem] bg-[linear-gradient(135deg,#171a3d_0%,#252053_58%,#3a285d_100%)] p-5 text-white sm:p-7">
                        <p className="text-sm font-bold text-[#d6caff]">{memberMonthLabel ? `${memberMonthLabel} · ` : ""}{storedResultStale ? "조회 당시 운세" : "지금 나의 운세"}</p>
                        <p className="mt-3 break-keep text-[22px] font-black leading-relaxed sm:text-[28px]">{memberOverview.lead}</p>
                      </div>
                      <section className="rounded-[1.5rem] border border-[#e6ddf6] bg-[#faf7ff] p-5 sm:p-6">
                        <h3 className="text-lg font-black text-[#392457]">나는 어떤 사람일까요?</h3>
                        <div className="mt-3 break-keep text-base leading-8 text-slate-700"><ReactMarkdown>{aiInterpretation.strength ?? ""}</ReactMarkdown></div>
                      </section>
                      {memberOverview.situation || memberOverview.focus ? <div className="grid gap-3 sm:grid-cols-2">
                        {memberOverview.situation ? <section className={`rounded-[1.5rem] border border-blue-100 bg-[#f1f6ff] p-5 ${!memberOverview.focus ? "sm:col-span-2" : ""}`}><h3 className="text-lg font-black text-[#34568b]">나의 현재 상황</h3><p className="mt-3 break-keep text-base leading-8 text-slate-700">{memberOverview.situation}</p></section> : null}
                        {memberOverview.focus ? <section className="rounded-[1.5rem] border border-orange-100 bg-[#fff6ee] p-5"><h3 className="text-lg font-black text-[#925f32]">지금 살펴볼 점</h3><p className="mt-3 break-keep text-base leading-8 text-slate-700">{memberOverview.focus}</p></section> : null}
                      </div> : null}
                    </div>
                  ) : <>
                  <div className="relative overflow-hidden rounded-[1.7rem] border border-[#8f7cff]/20 bg-[linear-gradient(135deg,#171a3d_0%,#252053_58%,#3a285d_100%)] px-5 py-6 text-white shadow-[0_20px_46px_rgba(29,25,72,0.18)] sm:px-7 sm:py-7">
                    <div className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full bg-[#8f7cff]/20 blur-3xl" />
                    <div className="pointer-events-none absolute -bottom-20 left-[20%] h-40 w-40 rounded-full bg-[#ff8fb8]/10 blur-3xl" />
                    <div className="relative">
                      <p className="text-xs font-black tracking-[0.16em] text-[#b9adff]">지금 결과의 핵심</p>
                      <p className="mt-3 max-w-4xl text-[22px] font-black leading-[1.5] tracking-[-0.035em] text-white sm:text-[28px]">
                        {aiOverviewHighlight.lead || normalizeAIHighlightText(aiInterpretation.overview ?? "")}
                      </p>
                      <p className="mt-3 text-sm leading-6 text-[#c5c9dc]">
                        내 사주에서 지금 눈여겨볼 이야기를 쉽고 짧게 정리했어요.
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 grid gap-4 lg:grid-cols-2">
                    <section className="rounded-[1.5rem] border border-[#e1e4ef] bg-white p-5 sm:p-6">
                      <div className="flex items-center gap-2">
                        <span className="grid h-8 w-8 place-items-center rounded-full bg-[#f3f1ff] text-sm font-black text-[#6657bd]">1</span>
                        <h3 className="text-base font-black text-[#11162d] sm:text-lg">나를 설명하는 핵심</h3>
                      </div>
                      <div className="mt-4 text-[16px] font-medium leading-8 text-slate-700 sm:text-[17px]">
                        <ReactMarkdown>{aiInterpretation.strength ?? ""}</ReactMarkdown>
                      </div>
                    </section>

                    <section className="rounded-[1.5rem] border border-[#e1e4ef] bg-white p-5 sm:p-6">
                      <div className="flex items-center gap-2">
                        <span className="grid h-8 w-8 place-items-center rounded-full bg-[#fff0f5] text-sm font-black text-[#b85f86]">2</span>
                        <h3 className="text-base font-black text-[#11162d] sm:text-lg">왜 이렇게 보이는지</h3>
                      </div>
                      <p className="mt-4 text-[16px] font-medium leading-8 text-slate-700 sm:text-[17px]">
                        {aiOverviewHighlight.detail || normalizeAIHighlightText(aiInterpretation.overview ?? "")}
                      </p>
                    </section>
                  </div>

                  <div className="mt-4 flex items-start gap-4 rounded-[1.45rem] border border-[#d8d3ff] bg-[#f5f3ff] px-5 py-4 sm:px-6 sm:py-5">
                    <span aria-hidden="true" className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-lg font-black text-[#6f5ce7] shadow-sm">↓</span>
                    <div>
                      <p className="text-base font-black text-[#262047]">여기서부터 질문이 갈립니다.</p>
                      <p className="mt-1 text-sm leading-6 text-[#665f83] sm:text-[15px]">
                        왜 반복되는지 · 언제 달라지는지 · 어떤 부분을 더 깊게 볼지는 바로 아래에서 가장 궁금한 질문을 골라보세요. 현재 결과를 바탕으로 추천 분석으로 이어집니다.
                      </p>
                    </div>
                  </div>

                  </>}

                  {legacyAISummarySections.length > 0 ? (
                    <div className="mt-4 grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {legacyAISummarySections.map((section) => (
                        <AISummarySectionCard
                          key={section.title}
                          title={section.title}
                          text={section.text}
                        />
                      ))}
                    </div>
                  ) : null}
                </>
              ) : aiSummarySections.length > 0 ? (
                <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {aiSummarySections.map((section) => (
                    <AISummarySectionCard
                      key={section.title}
                      title={section.title}
                      text={section.text}
                    />
                  ))}
                </div>
              ) : null}

              {aiSummary ? (
            <div className="mt-4 rounded-2xl border border-stone-200 bg-stone-50 p-6 text-[16px] leading-8 text-stone-700">
              <h3 className="text-sm font-semibold text-stone-900">종합 조언</h3>
              <div className="mt-3">
          {aiSummary ? (
    <ReactMarkdown
      components={{
        h1: ({ children }) => {
  const title = String(children);
  const icon = titleIcons[title] || "✦";

  return (
    <section className="mb-6 mt-12 border-t border-stone-200 pt-8 first:mt-0 first:border-t-0 first:pt-0">
      <h2 className="flex items-center gap-3 text-2xl font-bold text-stone-900">
        <span
          aria-hidden="true"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-stone-100 text-xl"
        >
          {icon}
        </span>
        <span>{children}</span>
      </h2>
    </section>
  );
},

h2: ({ children }) => {
  const title = String(children);
  const icon = titleIcons[title] || "✦";

  return (
    <section className="mb-6 mt-12 border-t border-stone-200 pt-8">
      <h2 className="flex items-center gap-3 text-2xl font-bold text-stone-900">
        <span
          aria-hidden="true"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-stone-100 text-xl"
        >
          {icon}
        </span>
        <span>{children}</span>
      </h2>
    </section>
  );
},

h3: ({ children }) => {
  const title = String(children);
  const icon = titleIcons[title] || "✦";

  return (
    <h3 className="mb-5 mt-10 flex items-center gap-3 text-xl font-bold text-stone-900">
      <span aria-hidden="true">{icon}</span>
      <span>{children}</span>
    </h3>
  );
},
        p: ({ children }) => (
          <p className="mb-6 leading-9">{children}</p>
        ),
        ul: ({ children }) => (
          <ul className="mb-6 space-y-3 pl-6">{children}</ul>
        ),
        li: ({ children }) => (
          <li className="list-disc">{children}</li>
        ),
        blockquote: ({ children }) => (
  <blockquote className="my-8 rounded-3xl border border-stone-200 bg-stone-50 px-7 py-6 text-lg font-medium leading-8 text-stone-800 shadow-sm">
    {children}
  </blockquote>
),
        strong: ({ children }) => (
          <strong className="font-bold text-stone-900">{children}</strong>
        ),
      }}
    >
      {formatUnbodaMessage(aiSummary)}
    </ReactMarkdown>
  ) : (
    null
  )}
              </div>
            </div>
              ) : aiSummarySections.length === 0 ? (
                <p className="text-sm text-stone-600">분석 결과를 불러오는 중입니다...</p>
              ) : null}
            </>
          )}
        </section>
{false && (<section id="legacy-recommendations" className="mt-8 rounded-3xl border border-stone-200 bg-white p-7 shadow-sm sm:p-10">
  <div className="mx-auto max-w-2xl text-center">
    <p className="text-xs font-semibold tracking-[0.25em] text-stone-500">
      NEXT ANALYSIS
    </p>

    <h2 className="mt-3 text-2xl font-bold text-stone-900">
      무료 분석에서 확인한 흐름을 더 깊게 살펴보세요
    </h2>

    <p className="mt-4 text-sm leading-7 text-stone-600">
      지금까지의 무료 분석은 당신의 사주 구조와 현재 운의 흐름을
      이해하기 위한 핵심 분석입니다. 더 깊은 분석에서는 같은 명리
      데이터를 바탕으로 변화의 이유와 중요한 시기, 기회와 주의 요인,
      현실적인 대응 방향까지 살펴볼 수 있습니다.
    </p>
  </div>
<div className="mt-8 rounded-3xl border border-stone-200 bg-stone-50 p-6 text-left sm:p-8">
  <p className="text-xs font-semibold tracking-[0.22em] text-stone-500">
    PERSONAL RECOMMENDATION
  </p>

  <h3 className="mt-3 text-xl font-bold leading-8 text-stone-900">
  {formatRecommendationPresentationText(
    recommendationExplanation?.headline ??
      "지금 가장 먼저 살펴볼 운의 흐름입니다",
  )}
</h3>

<p className="mt-4 text-sm leading-7 text-stone-600">
  {formatRecommendationPresentationText(
    recommendationExplanation?.summary ??
      "현재 사주와 운의 흐름에서 중요한 변화가 감지되었습니다.",
  )}
</p>


</div>
  <div className="mt-7">
  {conversionGuidance && (
  <section className="mb-6 rounded-3xl border border-stone-200 bg-white p-5 text-left sm:p-6">
    <p className="text-xs font-semibold tracking-[0.2em] text-stone-500">
      AI DEEP ANALYSIS BRIEFING
    </p>

    <h3 className="mt-2 text-xl font-bold leading-8 text-stone-900">
      지금 확인해야 할 심층 분석 포인트
    </h3>

    <div className="mt-5">
  {conversionGuidance?.whyNow && (
  <div className="mb-5 rounded-2xl border border-stone-200 bg-stone-50 px-5 py-4 text-left">
    <p className="text-xs font-semibold tracking-[0.16em] text-stone-500">
      WHY NOW
    </p>

    <h4 className="mt-2 text-base font-bold text-stone-900">
      왜 지금 심층 분석이 필요한가
    </h4>

    <p className="mt-2 text-sm leading-7 text-stone-600">
      {formatRecommendationPresentationText(conversionGuidance.whyNow)}
    </p>
  </div>
)}
{conversionGuidance?.whatYouWillLearn && (
  <div className="mb-5 rounded-2xl border border-stone-200 bg-white px-5 py-4 text-left">
    <p className="text-xs font-semibold tracking-[0.16em] text-stone-500">
      DEEP ANALYSIS
    </p>

    <h4 className="mt-2 text-base font-bold text-stone-900">
      심층 분석에서 확인할 수 있는 내용
    </h4>

    <p className="mt-2 text-sm leading-7 text-stone-600">
      {formatRecommendationPresentationText(conversionGuidance.whatYouWillLearn)}
    </p>
  </div>
)} 
{conversionGuidance?.riskOfDelay && (
  <div className="mb-6 rounded-2xl border border-stone-300 bg-stone-100 px-5 py-4 text-left">
    <p className="text-xs font-semibold tracking-[0.16em] text-stone-500">
      TIMING POINT
    </p>

    <h4 className="mt-2 text-base font-bold text-stone-900">
      지금 확인을 미루면 놓칠 수 있는 점
    </h4>

    <p className="mt-2 text-sm leading-7 text-stone-600">
      {formatRecommendationPresentationText(conversionGuidance.riskOfDelay)}
    </p>
  </div>
)}
  </div>
    </section>
  )}
 <div className="mt-12 mb-5 text-left">
  <p className="text-xs font-semibold tracking-[0.2em] text-stone-500">
    RECOMMENDED ANALYSIS
  </p>

  <h3 className="mt-2 text-2xl font-bold text-stone-900">
    지금 나에게 추천된 분석 TOP 3
  </h3>
</div>
<div className="grid gap-3 md:grid-cols-3">
  {displayedPaidAnalysisProducts.map((product, index) => {
  const isPrimaryRecommendation = index === 0;

 const recommendationReason =
  index === 0
    ? recommendationExplanation?.cardReasons.first
    : index === 1
      ? recommendationExplanation?.cardReasons.second
      : recommendationExplanation?.cardReasons.third;

  return (
    <button
      key={product.id}
      type="button"
      onClick={() => setSelectedPaidAnalysisId(product.id)}
      className={
  isPrimaryRecommendation
  ? "flex h-full flex-col rounded-xl border border-[#c9b68f] bg-[#fbf7ef] p-5 text-left transition hover:border-[#a99163]"
  : "flex h-full flex-col rounded-xl border border-stone-200 bg-white p-5 text-left transition hover:border-stone-300"
}
    >

    <p className="mb-2 text-xs font-semibold tracking-[0.18em] text-stone-500">
  {isPrimaryRecommendation
    ? "1순위 추천"
    : `${index + 1}순위 보조 추천`}
  {" · "}
  {getPremiumCategoryLabel(product.category)}
</p>
      <p className="text-sm font-bold text-stone-900">
        {product.title}
      </p>

      <p className="mt-2 text-xs leading-5 text-stone-500">
        {product.description}
      </p>

  {false &&
  isPrimaryRecommendation &&
  recommendationExplanation?.userMeaning && (
    <div className="mt-4 rounded-xl bg-stone-100 px-4 py-3">
      <p className="text-xs font-semibold text-stone-500">
        지금 이 분석이 필요한 이유
      </p>

      <p className="mt-2 text-sm leading-6 text-stone-700">
        {recommendationExplanation?.userMeaning}
      </p>
    </div>
  )}

{recommendationReason && (
  <div className="mt-3 border-t border-stone-200 pt-3">
    <p className="text-xs text-stone-500">
      {isPrimaryRecommendation ? "AI 판단 근거" : "추천 이유"}
    </p>

    <p className="mt-1 text-xs leading-5 text-stone-600">
      {formatRecommendationPresentationText(recommendationReason)}
    </p>
  </div>
)}

      <div className="mt-auto flex items-end justify-between gap-3 pt-5">
        <p className="text-xs font-medium text-stone-500">
          <ProductPrice price={getProductPricing(product.id)}/>
        </p>
        <p className="text-sm font-semibold text-stone-900">
  {isPrimaryRecommendation
    ? "1순위 심층 분석 확인하기"
    : "심층 분석 확인하기"}
        </p>
      </div>
       </button>
  );
})}
</div>
{selectedPaidAnalysis && (
  <div className="mt-6 rounded-2xl border border-stone-300 bg-stone-50 p-6">
    <p className="text-xs font-semibold tracking-[0.2em] text-stone-500">
      SELECTED ANALYSIS
    </p>

    <p className="mt-3 inline-flex rounded-full bg-stone-900 px-3 py-1 text-xs font-semibold text-white">
      {getPremiumCategoryLabel(selectedPaidAnalysis.category)}
    </p>

    <h3 className="mt-3 text-xl font-bold text-stone-900">
      {selectedPaidAnalysis.title}
    </h3>

    <p className="mt-3 text-sm leading-7 text-stone-600">
      {selectedPaidAnalysis.description}
    </p>

    <div className="mt-5 rounded-xl border border-stone-200 bg-white p-4">
      <p className="text-sm font-semibold text-stone-900">
        심층 분석에서 확인할 수 있는 내용
      </p>

      <ul className="mt-3 space-y-2 text-sm leading-6 text-stone-600">
  {(selectedPaidAnalysis.details ?? []).map((detail) => (
  <li key={detail}>• {detail}</li>
))}
</ul>
    </div>

    <button
  type="button"
  onClick={() => handlePaidAnalysisEntry(selectedPaidAnalysis.id)}
  className="mt-5 w-full rounded-2xl bg-stone-900 px-5 py-4 font-semibold text-white transition hover:bg-stone-800"
>
  이 분석 자세히 보기
</button>
  </div>
)}
{profileSelectionProductId && (
  <ProfileSelector
    productId={profileSelectionProductId ?? ""}
    currentProfileId={currentProfileId}
    destination="paid-analysis"
  />
)}
</div>
</section>
  )}
        {memberResult ? (
          <section data-member-recommendation className="mt-8 rounded-[2rem] border border-[#e0d5f3] bg-white p-6 text-center shadow-sm sm:p-9" aria-labelledby="member-next-analysis-title">
            <div aria-hidden="true" className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[#f0e8fc] text-[#8054c7]"><svg viewBox="0 0 24 24" fill="none" className="h-7 w-7"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.7"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"/></svg></div>
            <h2 id="member-next-analysis-title" className="mt-4 break-keep text-2xl font-black tracking-tight text-[#2b1e40] sm:text-3xl">지금 나에게 필요한 맞춤 분석</h2>
            <p className="mx-auto mt-3 max-w-xl break-keep text-base leading-7 text-[#625172]">{storedResultStale ? "저장된 사주 결과를 바탕으로 추천 분석을 확인할 수 있어요. 이번 달 운세는 위에서 갱신해 주세요." : "나의 타고난 사주와 이번 달 운의 흐름을 바탕으로 지금 더 자세히 살펴보면 좋은 분석을 추천해 드려요."}</p>
            <div className="mx-auto mt-6 grid max-w-xl gap-3 print:hidden">
              <Link href={`/recommendations?profileId=${currentProfileId}`} className="flex min-h-14 items-center justify-center gap-2 rounded-xl bg-[#7954d1] px-5 py-4 text-center text-base font-bold text-white transition hover:bg-[#6540ba] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700">나의 추천 분석 보기 <span aria-hidden="true">→</span></Link>
              <Link href="/" className="flex min-h-12 items-center justify-center rounded-xl border border-[#ded5eb] bg-white px-5 py-3 text-center text-base font-semibold text-[#625172] transition hover:bg-[#faf7ff]">홈으로 돌아가기</Link>
            </div>
          </section>
        ) : <>
        <section className="mt-8 overflow-hidden rounded-[2rem] border border-[#d9d2c5] bg-white shadow-[0_20px_55px_rgba(44,38,31,0.06)]" aria-labelledby="next-analysis-title">
          <div className="bg-[linear-gradient(135deg,#111936,#1c183d_55%,#262041)] px-6 py-7 text-white sm:px-8">
            <p className="text-xs font-black tracking-[0.14em] text-[#b2a3ff]">무료 결과에서 이어보기</p>
            <h2 id="next-analysis-title" className="mt-3 text-2xl font-black tracking-[-0.035em] sm:text-3xl">
              이번 결과를 보고,<br className="sm:hidden" /> 무엇이 더 궁금해졌나요?
            </h2>
            <p className="mt-3 max-w-3xl text-sm leading-7 text-[#b7bdd1]">
              내 사주와 지금의 운세를 바탕으로 더 궁금한 이야기를 찾아보세요.
              마음에 드는 질문부터 천천히 살펴보면 돼요.
            </p>
          </div>

          <div className="p-6 sm:p-8">
            {recommendationQuestionPreviews.length > 0 ? (
              <div className="grid gap-3 md:grid-cols-3">
                {recommendationQuestionPreviews.map((item, index) => (
                  <div key={item.id} className="rounded-[1.35rem] border border-stone-200 bg-[#fffdfa] p-5">
                    <p className="text-[11px] font-black tracking-[0.12em] text-[#7768c7]">0{index + 1} · {item.title}</p>
                    <p className="mt-3 text-base font-black leading-7 tracking-[-0.02em] text-stone-950">{item.question}</p>
                  </div>
                ))}
              </div>
            ) : null}

            {providedResult ? (
              <div className="mt-5 rounded-2xl bg-[#f4f6fb] px-5 py-4">
                <p className="text-sm font-semibold text-stone-900">무료 결과는 로그인 없이 계속 확인할 수 있어요.</p>
                <p className="mt-1.5 text-sm leading-6 text-stone-600">개인 추천을 저장하고 이어서 관리하려면 로그인해 주세요.</p>
              </div>
            ) : null}

            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <Link
                href={providedResult ? "/recommendations" : `/recommendations?profileId=${currentProfileId}`}
                className="rounded-xl bg-stone-950 px-5 py-4 text-center text-sm font-bold text-white transition hover:bg-[#25213d]"
              >
                내 결과에서 이어지는 질문 보기
              </Link>
              <Link
                href={`/deep-analysis?profileId=${currentProfileId}`}
                className="rounded-xl border border-stone-300 bg-white px-5 py-4 text-center text-sm font-bold text-stone-700 transition hover:bg-stone-50"
              >
                원하는 주제로 직접 찾기
              </Link>
            </div>
          </div>
        </section>
          <div className="mt-8 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => router.push(providedResult ? "/guest-saju" : "/saju")}
            className="rounded-2xl border border-stone-300 bg-white px-5 py-4 font-semibold transition hover:bg-stone-50"
          >
            다시 분석하기
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-2xl border border-stone-300 bg-white px-5 py-4 font-semibold text-stone-900 transition hover:bg-stone-50"
          >
            리포트 인쇄하기
          </button>
        </div>

        </>}
        <p className="mt-8 text-center text-xs leading-6 text-stone-500">
          본 리포트는 참고용 콘텐츠이며 중요한 건강·법률·투자 결정은
          관련 전문가와 상담해 주세요.
          </p>
        </div>
      </main>
    </AppShell>
);
}

function InfoCard({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl border border-[#dfe3ef] bg-[#f9faff] px-5 py-4">
      <p className="mb-2 text-xs text-stone-500">{label}</p>
      <p className="font-semibold text-stone-900">{value}</p>
    </div>
  );
}
export default function ResultPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#f5f7fc]">
          <p className="text-sm text-stone-500">
            사주 결과를 불러오는 중입니다...
          </p>
        </main>
      }
    >
      <ResultPageContent />
    </Suspense>
  );
}
