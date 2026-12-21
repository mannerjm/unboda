import ProductPrice from "@/app/components/ProductPrice";
import Image from "next/image";
import Link from "next/link";
import EditorialProductCover from "@/app/components/EditorialProductCover";
import { getWealthStorefrontCopy } from "@/app/lib/wealthStorefrontCopy";
import { getPremiumProductDisplayTitle } from "@/app/lib/premiumPresentation";
import { getCustomerProductCopy } from "@/app/lib/customerProductCopy";
import { getProductPricing } from "@/app/lib/productPricing";
import { resolveCanonicalRecommendationProduct, toCanonicalRecommendations } from "@/app/lib/analysisProductRecommendations";
import type { AnalysisProductRecommendation } from "@/app/lib/analysisProductRecommendations";
import { getPaidAnalysisTopicConfig } from "@/app/lib/paidAnalysisTopicConfig";
import { getReadablePaidQuestion } from "@/app/lib/premiumQuestionDisplay";

type RecommendationTop3Props = {
  recommendations: readonly AnalysisProductRecommendation[];
  profileId: string;
  guestMode?: boolean;
};

type CanonicalRecommendation = {
  recommendation: AnalysisProductRecommendation;
  product: NonNullable<ReturnType<typeof resolveCanonicalRecommendationProduct>>;
};

function getReadableRecommendationReason(
  recommendation: AnalysisProductRecommendation | undefined,
): string {
  const readableReason = recommendation?.reasons.find((reason) =>
    !/^[a-z0-9_-]+:[a-zA-Z0-9_-]+$/.test(reason)
    && !/(fortuneFlowAnalysis|elementAnalysis|elementRelations|health_stress|wealth_risk|relationship_conflict)/.test(reason),
  );
  return readableReason ?? "무료 결과에서 이 주제와 연결되는 흐름을 살펴볼 수 있어요.";
}

function getShortRecommendationReason(
  recommendation: AnalysisProductRecommendation | undefined,
): string {
  const reason = getReadableRecommendationReason(recommendation);
  // Preserve the genuine ranking; do not present raw signal counts or technical
  // jargon as a consumer-facing promise. Do not expose raw signals in the list.
  if (reason.length <= 75 && !/(연·대운|[가-힣]·[가-힣]운|신호\s*\d|[가-힣]\s*\d+건|기준\s*\d|%|element|fortuneFlow)/i.test(reason)) {
    return reason;
  }
  return "무료 분석에서 확인한 흐름과 연결돼 더 자세히 살펴볼 질문이에요.";
}

function getRecommendationQuestion(productId: string, fallback: string): string {
  return getReadablePaidQuestion(productId, getPaidAnalysisTopicConfig(productId)?.purchaseDecision.decisionQuestion ?? fallback);
}

/** Resolve the same approved cover as the catalog for every canonical recommendation. */
function RecommendationPhoto({ productId }: { productId: string }) {
  const wealthCover = getWealthStorefrontCopy(productId);
  return (
    <div data-recommendation-product-cover={productId} className="relative aspect-[4/3] w-24 shrink-0 overflow-hidden rounded-2xl bg-[#e6ddf6] sm:w-36">
      {wealthCover ? (
        <Image
          src={wealthCover.coverSrc}
          alt={wealthCover.title + " 재물운 썸네일"}
          fill
          sizes="(max-width: 639px) 37vw, 144px"
          quality={75}
          className="object-contain object-center"
        />
      ) : (
        <EditorialProductCover productId={productId}/>
      )}
    </div>
  );
}

function RecommendationCard({
  entry,
  index,
  profileId,
  guestMode,
  primary = false,
}: {
  entry: CanonicalRecommendation;
  index: number;
  profileId: string;
  guestMode: boolean;
  primary?: boolean;
}) {
  const { recommendation, product } = entry;
  const href = `/paid-analysis/${encodeURIComponent(product.id)}${guestMode ? "?from=guest-recommendation" : `?profileId=${encodeURIComponent(profileId)}`}`;
  const displayTitle = getPremiumProductDisplayTitle(product.id, product.title);
  const question = getRecommendationQuestion(product.id, product.description);
  const price = getProductPricing(product.id);
  const cardStyle = primary
    ? "border-[#a789e9] bg-[#fcfaff] shadow-[0_12px_30px_rgba(112,76,163,0.10)]"
    : "border-[#e5daf2] bg-white shadow-[0_10px_28px_rgba(90,60,125,0.055)]";

  return (
    <Link
      href={href}
      prefetch={false}
      className={"group flex h-full w-full flex-col rounded-[1.5rem] border p-4 sm:p-5 text-left transition hover:-translate-y-0.5 hover:border-[#a789e9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8060ca] " + cardStyle}
    >
      <div className="flex flex-1 items-start gap-4">
        <RecommendationPhoto productId={product.id} />
        <div className="flex min-w-0 flex-1 flex-col self-stretch">
          <p className="text-xs font-extrabold tracking-[0.03em] text-[#7654b5]">
            {primary ? "01 · 가장 먼저 추천해요" : "0" + (index + 1) + " · 함께 살펴볼 분석"}
          </p>
          <p className="mt-1 text-xs font-semibold leading-5 text-[#7b718b]">{displayTitle}</p>
          <h3 className="mt-2 break-keep text-base font-black leading-6 tracking-[-0.025em] text-[#211737] sm:text-lg sm:leading-7">
            {question}
          </h3>
          <p className="mt-2 line-clamp-2 text-xs leading-5 text-[#655a75] sm:text-sm sm:leading-6">
            {getCustomerProductCopy(product.id)?.description ?? product.description}
          </p>
          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
            <span className="text-base font-extrabold text-[#211737]"><ProductPrice price={price}/></span>
            <span className="text-xs font-black text-[#7552b1]">
              상품 자세히 보기 →
            </span>
          </div>
        </div>
      </div>
      <div className="mt-4 rounded-xl bg-[#f4eefb] px-4 py-3 text-xs leading-5 text-[#594a73] sm:text-sm sm:leading-6">
        <span className="line-clamp-2"><span className="font-black text-[#6a4ca8]">추천 이유 </span>{getShortRecommendationReason(recommendation)}</span>
      </div>
    </Link>
  );
}

export default function RecommendationTop3({
  recommendations,
  profileId,
  guestMode = false,
}: RecommendationTop3Props) {
  // Keep canonical ranking; detail pages resolve purchase state authoritatively.
  const validRecommendations = toCanonicalRecommendations(recommendations)
    .map((recommendation) => ({
      recommendation,
      product: resolveCanonicalRecommendationProduct(recommendation.productId),
    }))
    .filter((entry): entry is CanonicalRecommendation => Boolean(entry.product));

  return (
    <section className="mt-7" aria-labelledby="recommendation-top3-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-black tracking-[0.10em] text-[#7552b1]">무료 분석 결과에서 이어보기</p>
          <h2 id="recommendation-top3-title" className="mt-2 text-2xl font-black tracking-[-0.035em] text-[#201634] sm:text-3xl">내 결과에서 이어지는 질문 3가지</h2>
        </div>
        <p className="text-xs font-medium text-[#766d85]">무료 분석과 같은 계산 근거로 선정</p>
      </div>

      <div className="mt-5 grid auto-rows-fr grid-cols-1 gap-3">
        {validRecommendations.map((entry, index) => (
          <RecommendationCard
            key={entry.product.id}
            entry={entry}
            index={index}
            primary={index === 0}
            profileId={profileId}
            guestMode={guestMode}
          />
        ))}
      </div>
    </section>
  );
}
