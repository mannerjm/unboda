import { isNewYearCheckoutAllowed } from "@/app/lib/toss/config";
import PremiumProductDetail from "@/app/components/PremiumProductDetail";
import {
  getCanonicalPremiumProductId,
  getPremiumProduct,
} from "@/app/lib/premiumProductRegistry";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/app/lib/supabase/auth";
import { getUserProfile } from "@/app/lib/profiles/server";
import { isProfileId } from "@/app/lib/profiles/types";
import { getCurrentEditionEntitlementForProfile } from "@/app/lib/purchases/server";
import { getPaidReport } from "@/app/lib/paidReports/server";
import { isProductSaved } from "@/app/lib/interestedAnalyses/server";
import {getPublicConversionMemberPreviewHref} from "@/app/lib/purchaseConversion/publicMemberServer";

type PaidAnalysisAccessPanelProps = {
  productId: string;
  profileId?: string;
  newYearYear?: number;
};

export default async function PaidAnalysisAccessPanel({
  productId,
  profileId,
  newYearYear,
}: PaidAnalysisAccessPanelProps) {
  const canonicalProductId = getCanonicalPremiumProductId(productId);

  const user = await getCurrentUser();

  if (!profileId || !isProfileId(profileId)) {
    notFound();
  }

  const profile = user ? await getUserProfile(profileId, user.id) : null;

  if (user && !profile) {
    notFound();
  }

  const currentEditionOwnership = user && profile
    ? await getCurrentEditionEntitlementForProfile({
      userId: user.id,
      profile,
      productId: canonicalProductId,
    })
    : null;
  const entitlement = currentEditionOwnership?.entitlement ?? null;
  const hasAccess = entitlement !== null;
  const product = getPremiumProduct(canonicalProductId);

  if (!product) {
    notFound();
  }

  const report = hasAccess && user && profile && currentEditionOwnership
    ? await getPaidReport(user.id, profile.id, canonicalProductId, currentEditionOwnership.analysisEditionKey)
    : null;
  const state = hasAccess ? report?.status ?? "none" : "not_purchased";
  const isSaved = user ? await isProductSaved(user.id, canonicalProductId) : false;

  const conversionPreviewHref = state === "not_purchased" && user ? await getPublicConversionMemberPreviewHref(user.id,canonicalProductId,profileId) : undefined;
  return <PremiumProductDetail publicConversionDesign standaloneHeading product={product} state={state} conversionPreviewHref={conversionPreviewHref} profileId={profileId} isSaved={isSaved} newYearCheckoutAllowed={canonicalProductId === "new-year-fortune" && isNewYearCheckoutAllowed(user?.id)} newYearYear={newYearYear} />;
}