import { PREMIUM_PRODUCT_PHOTOS } from "./premiumProductPhotos";
import { getWealthStorefrontCopy } from "./wealthStorefrontCopy";
import { getEditorialProductCover } from "./editorialProductCover";
import { getNewYearArtwork } from "./newYearFortune";

// Same approved storefront artwork paths as EditorialProductCover.
// This server-safe map must remain in sync with that component.
const GENERATED: Readonly<Record<string, string>> = {
  "study-learning-strategy": "/images/generated-covers/approved-4x3/study-learning-strategy.webp",
  "study-exam-preparation": "/images/generated-covers/approved-4x3/study-exam-preparation.webp",
  "study-focus-routine": "/images/generated-covers/approved-4x3/study-focus-routine.webp",
  "study-credential-decision": "/images/generated-covers/approved-4x3/study-credential-decision.webp",
  "business-startup-readiness": "/images/generated-covers/approved-4x3/business-startup-readiness.webp",
  "business-expansion-control": "/images/generated-covers/approved-4x3/business-expansion-control.webp",
  "business-client-relationship": "/images/generated-covers/approved-4x3/business-client-relationship.webp",
  "business-team-management": "/images/generated-covers/approved-4x3/business-team-management.webp",
  "health-energy-recovery": "/images/generated-covers/health-energy-recovery.webp",
  "health-sleep-rhythm": "/images/generated-covers/health-sleep-rhythm.webp",
  "health-stress-regulation": "/images/generated-covers/health-stress-regulation.webp",
  "health-burnout-risk": "/images/generated-covers/health-burnout-risk.webp",
  "health-habit-continuity": "/images/generated-covers/health-habit-continuity.webp",
  "health-body-signal-review": "/images/generated-covers/health-body-signal-review.webp",
  "career": "/images/generated-covers/career.webp",
  "career-job-change": "/images/generated-covers/career-job-change.webp",
  "career-job-fit": "/images/generated-covers/career-job-fit.webp",
  "career-specialization": "/images/generated-covers/career-specialization.webp",
  "career-promotion-readiness": "/images/generated-covers/career-promotion-readiness.webp",
  "career-workplace-adaptation": "/images/generated-covers/career-workplace-adaptation.webp",
  "career-leadership-readiness": "/images/generated-covers/career-leadership-readiness.webp",
  "career-freelance-transition": "/images/generated-covers/career-freelance-transition.webp",
  "career-workload-recovery": "/images/generated-covers/career-workload-recovery.webp",
  "career-workplace-relationships": "/images/generated-covers/career-workplace-relationships.webp",
  "relationship-friendship": "/images/generated-covers/relationship-friendship.webp",
  "relationship-family-role": "/images/generated-covers/relationship-family-role.webp",
  "social-helper": "/images/generated-covers/social-helper.webp",
  "social-conflict": "/images/generated-covers/social-conflict.webp",
  "social-network-expansion": "/images/generated-covers/social-network-expansion.webp",
  "relationship": "/images/generated-covers/relationship.webp",
  "relationship-long-distance": "/images/generated-covers/relationship-long-distance.webp",
  "relationship-unrequited": "/images/generated-covers/relationship-unrequited.webp",
  "relationship-current": "/images/generated-covers/relationship-current.webp",
  "relationship-new-connection": "/images/generated-covers/relationship-new-connection.webp",
  "relationship-marriage": "/images/generated-covers/relationship-marriage.webp",
  "relationship-partner-pattern": "/images/generated-covers/relationship-partner-pattern.webp",
  "relationship-conflict": "/images/generated-covers/relationship-conflict.webp",
  "relationship-boundary": "/images/generated-covers/relationship-boundary.webp",
  "relationship-reunion": "/images/generated-covers/relationship-reunion.webp",
  "relationship-intimacy": "/images/generated-covers/relationship-intimacy.webp",
  "monthly-current": "/images/generated-covers/monthly-current.webp",
  "monthly-next": "/images/generated-covers/monthly-next.webp",
  "yearly-current": "/images/generated-covers/yearly-current.webp",
  "annual-next": "/images/generated-covers/annual-next.webp",
  "annual-3years": "/images/generated-covers/annual-3years.webp",
  "daeun-current": "/images/generated-covers/daeun-current.webp",
  "lifetime-overview": "/images/generated-covers/lifetime-overview.webp",
  "compatibility-romantic": "/images/generated-covers/compatibility-romantic.webp",
  "compatibility-workplace": "/images/generated-covers/compatibility-workplace.webp",
  "compatibility-friend": "/images/generated-covers/compatibility-friend.webp",
  "compatibility-business": "/images/generated-covers/compatibility-business.webp",
  "compatibility-family-parent-child": "/images/generated-covers/compatibility-family-parent-child.webp",
  "compatibility-family-siblings": "/images/generated-covers/compatibility-family-siblings.webp",
  "compatibility-family-other": "/images/generated-covers/compatibility-family-other.webp",
  "compatibility-family": "/images/generated-covers/compatibility-family.webp"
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
