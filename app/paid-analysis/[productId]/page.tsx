import type { Metadata } from "next";
import Link from "next/link";
import AppShell from "@/app/components/AppShell";
import { getActiveProfile } from "@/app/lib/profiles/activeServer";
import { isNewYearCheckoutAllowed, isNewYearPublicSaleEnabled } from "@/app/lib/toss/config";
import { newYearTargetYear } from "@/app/lib/newYearFortune";
import { getServerAnchorDate, parseAnchorDate } from "@/app/lib/analysisReferencePeriod";
import PaidAnalysisAccessPanel from "./PaidAnalysisAccessPanel";
import PremiumProductDetail from "@/app/components/PremiumProductDetail";
import StructuredData from "@/app/components/StructuredData";
import { buildBreadcrumbStructuredData } from "@/app/lib/structuredData";
import { getPremiumProduct } from "@/app/lib/premiumProductRegistry";
import { getPremiumProductDisplayTitle } from "@/app/lib/premiumPresentation";
import { getPaidProductSeoGuide } from "@/app/lib/paidProductSeo";
import PublicProductReadingGuide from "@/app/components/PublicProductReadingGuide";
import { resolveLaunchPurchasableProduct } from "@/app/lib/purchases/products";
import { getCurrentUser } from "@/app/lib/supabase/auth";
import { getUserProfile } from "@/app/lib/profiles/server";
import { isProfileId } from "@/app/lib/profiles/types";
import { isProductSaved } from "@/app/lib/interestedAnalyses/server";
import { notFound } from "next/navigation";
import { getPublicProductPreview } from "@/app/lib/publicProductPreview";
import { buildPublicMetadata, NOINDEX_METADATA } from "@/app/lib/seo";
import {getPublicConversionMemberPreviewHref} from "@/app/lib/purchaseConversion/publicMemberServer";
import {buildPublicConversionGuestEntryHref} from "@/app/lib/purchaseConversion/entryReadiness";
import {getPublicGuestSelection} from "@/app/lib/purchaseConversion/publicGuestSelectionServer";
import {savePublicGuestJourney,clearPublicGuestJourney} from "./preview/guest/actions";

type PaidAnalysisPageProps = {
  params: Promise<{
    productId: string;
  }>;
  searchParams: Promise<{ profileId?: string; from?: string }>;
};

export async function generateMetadata({
  params,
}: Pick<PaidAnalysisPageProps, "params">): Promise<Metadata> {
  const { productId } = await params;
  const resolved = resolveLaunchPurchasableProduct(productId);
  const canonicalProductId = resolved.ok ? resolved.productId : null;
  const product = canonicalProductId ? getPremiumProduct(canonicalProductId) : undefined;

  if (!product) {
    return NOINDEX_METADATA;
  }

  const displayTitle = getPremiumProductDisplayTitle(product.id, product.title);
  const seoGuide = getPaidProductSeoGuide(product);

  return buildPublicMetadata({
    title: product.id === "new-year-fortune" ? `${newYearTargetYear(parseAnchorDate(getServerAnchorDate()))}년 신년운세 · 나의 새해 총운과 월별 운세` : seoGuide.searchTitle,
    description: `${displayTitle}: ${product.description}`,
    path: `/paid-analysis/${product.id}`,
    image: getPublicProductPreview(product.id, product.id === "new-year-fortune" ? newYearTargetYear(parseAnchorDate(getServerAnchorDate())) : undefined),
  });
}

export default async function PaidAnalysisPage({
  params,
  searchParams,
}: PaidAnalysisPageProps) {
  const { productId } = await params;
  const { profileId, from } = await searchParams;
  const user = await getCurrentUser();

  if (profileId && !isProfileId(profileId)) {
    notFound();
  }

  const profile = user ? (profileId ? await getUserProfile(profileId, user.id) : await getActiveProfile(user.id)) : null;

  if (user && profileId && !profile) {
    notFound();
  }

  const resolved = resolveLaunchPurchasableProduct(productId);
  const canonicalProductId = resolved.ok ? resolved.productId : null;
  const product = canonicalProductId ? getPremiumProduct(canonicalProductId) : undefined;

  if (!product) {
    notFound();
  }

  // Only the existing authorized, anonymous guest journey can be embedded here.
  // Member, purchased, recommendation and explicit profile routes remain unchanged.
  const guestEntryHref=!user&&!profileId&&from!=="guest-recommendation"&&(product.id!=="new-year-fortune"||isNewYearPublicSaleEnabled())?buildPublicConversionGuestEntryHref(process.env,product.id):undefined;
  const publicGuestJourney=guestEntryHref?{beginPurchase:savePublicGuestJourney,clearIntent:clearPublicGuestJourney,initialSelection:await getPublicGuestSelection(product.id)}:undefined;

  const publicReadingGuide = !user && !profileId && from !== "guest-recommendation" ? <PublicProductReadingGuide product={product}/> : undefined;

  if (product.id === "new-year-fortune") {
    const seasonalProfile = profile;
    const year = newYearTargetYear(parseAnchorDate(getServerAnchorDate()));
    return <AppShell activeProfileId={seasonalProfile?.id}>
      <main data-new-year-detail className="min-h-screen bg-[#f7f2fc] px-3 py-5 text-[#11162d] sm:px-6 sm:py-8">
        <div className="mx-auto max-w-5xl overflow-hidden rounded-2xl">
          {seasonalProfile ? <PaidAnalysisAccessPanel productId={product.id} profileId={seasonalProfile.id} newYearYear={year} /> : <PremiumProductDetail publicConversionDesign publicReadingGuide={publicReadingGuide} product={product} state="not_purchased" newYearCheckoutAllowed={user ? isNewYearCheckoutAllowed(user.id) : isNewYearPublicSaleEnabled()} newYearYear={year} publicGuestJourney={publicGuestJourney} isSaved={user ? await isProductSaved(user.id, product.id) : false} conversionPreviewHref={!user&&!profileId&&isNewYearPublicSaleEnabled()?buildPublicConversionGuestEntryHref(process.env,product.id):undefined} />}
        </div>
      </main>
    </AppShell>;
  }

  return (
    <AppShell activeProfileId={profile?.id}>
    <main className="min-h-screen bg-[#f5f7fc] px-5 py-10 text-[#11162d] sm:px-8 sm:py-14">
      <div className="mx-auto max-w-5xl">
        <Link
          href={`${product.kind === "PERIOD" ? "/period-analysis" : "/deep-analysis"}${profileId ? `?profileId=${encodeURIComponent(profileId)}` : ""}`}
          className="sr-only"
        >
          {product.kind === "PERIOD" ? "← 기간별 분석으로 돌아가기" : "← 심층 분석으로 돌아가기"}
        </Link>

        {!profileId ? <StructuredData data={buildBreadcrumbStructuredData([
          { name: "홈", path: "/" },
          { name: product.kind === "PERIOD" ? "기간별 분석" : "심층 분석", path: product.kind === "PERIOD" ? "/period-analysis" : "/deep-analysis" },
          { name: getPremiumProductDisplayTitle(product.id, product.title), path: `/paid-analysis/${product.id}` },
        ])} /> : null}

        {profileId || profile ? (
          <PaidAnalysisAccessPanel productId={product.id} profileId={profile?.id??profileId} />
        ) : (
          <PremiumProductDetail
            publicConversionDesign
            publicReadingGuide={publicReadingGuide}
            product={product}
            state="not_purchased"
            standaloneHeading
            publicGuestJourney={publicGuestJourney}
            guestRecommendation={!user && from === "guest-recommendation"}
            isSaved={user ? await isProductSaved(user.id, product.id) : false}
            conversionPreviewHref={user ? await getPublicConversionMemberPreviewHref(user.id, product.id) : from==="guest-recommendation"?undefined:buildPublicConversionGuestEntryHref(process.env,product.id)}
          />
        )}
      </div>
    </main>
    </AppShell>
  );
}
