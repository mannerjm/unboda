import { resolveLaunchPurchasableProduct } from "../purchases/products";
import { getSpecialAnalysisProduct } from "../specialAnalysisProducts";
import { getPremiumProduct } from "../premiumProductRegistry";
import { isProfileId, validateProfileInput, type ProfileDto } from "../profiles/types";
import { resolveAnalysisEditionForOrder } from "../analysisEditionForOrder";
import { getAnalysisEditionPolicy } from "../analysisEditionPolicy";
import { getServerAnchorDate } from "../analysisReferencePeriod";
import { resolveAnalysisInputProfileVersion } from "../analysisInputSnapshot";
import { buildPaidAnalysisInputFromProfile } from "../paidAnalysisProfileInput";
import { buildVerifiedConsultingChart } from "../aiConsulting/consultingFoundation";
import { EntryFoundationError, prepareFoundation } from "./foundation";
import { isIsolatedEntryPreparationEnabled } from "./isolation";

/** Stage 5 pilot remains disabled until the independently isolated environment is verified. */
export function isDirectProductPilotEnabled(env: Record<string, string | undefined>, userId: string): boolean {
  return isIsolatedEntryPreparationEnabled(env)
    && env.DIRECT_PRODUCT_ENTRY_ENABLED === "true"
    && isProfileId(userId)
    && (env.TOSS_REVIEW_ACCOUNT_IDS || "").split(",").some(id => id.trim().toLowerCase() === userId.toLowerCase());
}

export function isSupportedDirectProduct(productId: string): boolean {
  const product = resolveLaunchPurchasableProduct(productId);
  return product.ok && product.productId === productId && !getSpecialAnalysisProduct(productId) && Boolean(getPremiumProduct(productId));
}

export class DirectProductBirthTimeRequiredError extends Error {
  readonly code = "DIRECT_PRODUCT_BIRTH_TIME_REQUIRED";
  constructor() {
    super("대운 분석은 출생시간이 확인된 프로필에서 이용할 수 있습니다.");
    this.name = "DirectProductBirthTimeRequiredError";
  }
}

/**
 * Computation-only preflight using a trusted, server-fetched profile.
 * Not an authorization function, not a payment route, and never takes raw browser birth data.
 * Must be called only after the existing authenticated ownership/active-profile checks.
 * The checkout and order callers must independently enforce account, ownership, isolation and payment eligibility.
 */
export async function prepareDirectProductInput(input: {
  userId: string; profile: ProfileDto; productId: string; anchorDate?: string;
}) {
  if (!isSupportedDirectProduct(input.productId)) throw new Error("DIRECT_PRODUCT_UNSUPPORTED");
  if (!isProfileId(input.profile.id)) throw new EntryFoundationError("PROFILE_REQUIRED");
  // This fixture-backed dependency deliberately operates on a single immutable,
  // already authorized profile. Real callers must separately check current DB state.
  const profile = { ...input.profile };
  const foundation = await prepareFoundation({
    loadOwnedProfile: async id => id === profile.id ? profile : null,
    loadActiveProfile: async () => profile,
    validate: p => validateProfileInput(p).valid,
    calculate: buildVerifiedConsultingChart,
    fingerprint: p => JSON.stringify([p.birthDate, p.birthTime, p.birthTimeKnown, p.calendarType, p.isLeapMonth, p.gender]),
  }, profile.id, "product");
  // Existing engine deliberately withholds DAEUN facts when birth time is unknown.
  // Do not synthesize an edition or charge for an analysis the engine cannot produce.
  if (getAnalysisEditionPolicy(input.productId) === "DAEUN" && foundation.profile.birthTimeKnown !== true) {
    throw new DirectProductBirthTimeRequiredError();
  }
  const anchorDate = input.anchorDate ?? getServerAnchorDate();
  const edition = await resolveAnalysisEditionForOrder({
    userId: input.userId, profileId: profile.id, productId: input.productId, profile, anchorDate,
  });
  if (!edition.editionKey || resolveAnalysisInputProfileVersion(edition.inputSnapshot, foundation.profile) !== "current") {
    throw new EntryFoundationError("PROFILE_CHANGED");
  }
  const paidInput = buildPaidAnalysisInputFromProfile(foundation.profile, input.productId, anchorDate);
  if (paidInput.productId !== input.productId || !paidInput.birthData || !paidInput.originalChart || !paidInput.evidenceFacts) {
    throw new EntryFoundationError("CHART_UNAVAILABLE");
  }
  return { edition, paidInput };
}
