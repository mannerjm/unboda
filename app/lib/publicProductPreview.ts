import { PREMIUM_PRODUCT_PHOTOS } from "./premiumProductPhotos";
import { getWealthStorefrontCopy } from "./wealthStorefrontCopy";
import { getEditorialProductCover } from "./editorialProductCover";
import { getNewYearArtwork } from "./newYearFortune";

// Same approved storefront artwork paths as EditorialProductCover.
// This server-safe map must remain in sync with that component.
const GENERATED: Readonly<Record<string, string>> = {
  "study-learning-strategy": "/images/generated-covers/approved-v2/study-learning-strategy.webp",
  "study-exam-preparation": "/images/generated-covers/approved-v2/study-exam-preparation.webp",
  "study-focus-routine": "/images/generated-covers/approved-v2/study-focus-routine.webp",
  "study-credential-decision": "/images/generated-covers/approved-v2/study-credential-decision.webp",
  "business-startup-readiness": "/images/generated-covers/approved-v2/business-startup-readiness.webp",
  "business-expansion-control": "/images/generated-covers/approved-v2/business-expansion-control.webp",
  "business-client-relationship": "/images/generated-covers/approved-v2/business-client-relationship.webp",
  "business-team-management": "/images/generated-covers/approved-v2/business-team-management.webp",
  "health-energy-recovery": "/images/generated-covers/approved-v2/health-energy-recovery.webp",
  "health-sleep-rhythm": "/images/generated-covers/approved-v2/health-sleep-rhythm.webp",
  "health-stress-regulation": "/images/generated-covers/approved-v2/health-stress-regulation.webp",
  "health-burnout-risk": "/images/generated-covers/approved-v2/health-burnout-risk.webp",
  "health-habit-continuity": "/images/generated-covers/approved-v2/health-habit-continuity.webp",
  "health-body-signal-review": "/images/generated-covers/approved-v2/health-body-signal-review.webp",
  "career": "/images/generated-covers/approved-v2/career.webp",
  "career-job-change": "/images/generated-covers/approved-v2/career-job-change.webp",
  "career-job-fit": "/images/generated-covers/approved-v2/career-job-fit.webp",
  "career-specialization": "/images/generated-covers/approved-v2/career-specialization.webp",
  "career-promotion-readiness": "/images/generated-covers/approved-v2/career-promotion-readiness.webp",
  "career-workplace-adaptation": "/images/generated-covers/approved-v2/career-workplace-adaptation.webp",
  "career-leadership-readiness": "/images/generated-covers/approved-v2/career-leadership-readiness.webp",
  "career-freelance-transition": "/images/generated-covers/approved-v2/career-freelance-transition.webp",
  "career-workload-recovery": "/images/generated-covers/approved-v2/career-workload-recovery.webp",
  "career-workplace-relationships": "/images/generated-covers/approved-v2/career-workplace-relationships.webp",
  "relationship-friendship": "/images/generated-covers/approved-v2/relationship-friendship.webp",
  "relationship-family-role": "/images/generated-covers/approved-v2/relationship-family-role.webp",
  "social-helper": "/images/generated-covers/approved-v2/social-helper.webp",
  "social-conflict": "/images/generated-covers/approved-v2/social-conflict.webp",
  "social-network-expansion": "/images/generated-covers/approved-v2/social-network-expansion.webp",
  "relationship": "/images/generated-covers/approved-v2/relationship.webp",
  "relationship-long-distance": "/images/generated-covers/approved-v2/relationship-long-distance.webp",
  "relationship-unrequited": "/images/generated-covers/approved-v2/relationship-unrequited.webp",
  "relationship-current": "/images/generated-covers/approved-v2/relationship-current-v3.webp",
  "relationship-new-connection": "/images/generated-covers/approved-v2/relationship-new-connection.webp",
  "relationship-marriage": "/images/generated-covers/approved-v2/relationship-marriage.webp",
  "relationship-partner-pattern": "/images/generated-covers/approved-v2/relationship-partner-pattern.webp",
  "relationship-conflict": "/images/generated-covers/approved-v2/relationship-conflict.webp",
  "relationship-boundary": "/images/generated-covers/approved-v2/relationship-boundary.webp",
  "relationship-reunion": "/images/generated-covers/approved-v2/relationship-reunion.webp",
  "relationship-intimacy": "/images/generated-covers/approved-v2/relationship-intimacy.webp",
  "monthly-current": "/images/generated-covers/approved-v2/monthly-current.webp",
  "monthly-next": "/images/generated-covers/approved-v2/monthly-next.webp",
  "yearly-current": "/images/generated-covers/approved-v2/yearly-current.webp",
  "annual-next": "/images/generated-covers/approved-v2/annual-next.webp",
  "annual-3years": "/images/generated-covers/approved-v2/annual-3years.webp",
  "daeun-current": "/images/generated-covers/approved-v2/daeun-current.webp",
  "lifetime-overview": "/images/generated-covers/approved-v2/lifetime-overview.webp",
  "compatibility-romantic": "/images/generated-covers/approved-v2/compatibility-romantic.webp",
  "compatibility-workplace": "/images/generated-covers/approved-v2/compatibility-workplace.webp",
  "compatibility-friend": "/images/generated-covers/approved-v2/compatibility-friend.webp",
  "compatibility-business": "/images/generated-covers/approved-v2/compatibility-business.webp",
  "compatibility-family-parent-child": "/images/generated-covers/approved-v2/compatibility-family-parent-child.webp",
  "compatibility-family-siblings": "/images/generated-covers/approved-v2/compatibility-family-siblings.webp",
  "compatibility-family-other": "/images/generated-covers/approved-v2/compatibility-family-other.webp",
  "compatibility-family": "/images/generated-covers/approved-v2/compatibility-family.webp"
};

export function getPublicProductPreview(id: string, seasonalYear?: number): { url: string; alt: string } | undefined {
  if (id === "new-year-fortune" && seasonalYear !== undefined) {
    const art = getNewYearArtwork(seasonalYear);
    return { url: art.src, alt: art.alt };
  }
  const wealth = getWealthStorefrontCopy(id);
  if (wealth) return { url: wealth.coverSrc, alt: wealth.title + " 재물운 썸네일" };
  const cover = getEditorialProductCover(id);
  const generated = Object.prototype.hasOwnProperty.call(GENERATED,id) ? GENERATED[id] : undefined;
  if (generated && cover) return { url: generated, alt: cover.title + " · " + cover.hook };
  const photo = Object.prototype.hasOwnProperty.call(PREMIUM_PRODUCT_PHOTOS,id) ? PREMIUM_PRODUCT_PHOTOS[id] : undefined;
  return photo ? { url: photo.src, alt: photo.alt } : undefined;
}

export const FEATURED_SEARCH_PRODUCTS = [
  { id: "new-year-fortune", label: "신년운세", path: "/paid-analysis/new-year-fortune" },
  { id: "wealth", label: "나의 재물운", path: "/paid-analysis/wealth" },
  { id: "relationship", label: "나의 연애운", path: "/paid-analysis/relationship" },
  { id: "career", label: "나의 직업운", path: "/paid-analysis/career" },
  { id: "compatibility-romantic", label: "연인·배우자 궁합", path: "/special-analysis/compatibility/guide/romantic" },
] as const;
