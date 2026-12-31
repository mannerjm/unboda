import type { PremiumCatalogCategoryGroup } from "./premiumCatalog";
import { getPaidAnalysisTopicConfig, getLaunchProductIds } from "./paidAnalysisTopicConfig";
import { getPublicProductPreview } from "./publicProductPreview";
import { getWealthStorefrontCopy } from "./wealthStorefrontCopy";
import { getEditorialProductCover } from "./editorialProductCover";
import { SITE_ORIGIN } from "./seo";
import { buildPublicProductListStructuredData, type PublicProductListItem } from "./structuredData";

/** Exactly the currently visible, public topic cards. Never include a profile,
 * a private result, old fallback artwork, or a second hidden product list.
 * An incomplete or invalid list must not break the customer's storefront. */
export function buildPublicTopicCatalogStructuredData(group: PremiumCatalogCategoryGroup): Record<string, unknown> | null {
  if (group.products.length < 2) return null;
  const launchIds = new Set(getLaunchProductIds());
  const paths = new Set<string>();
  const images = new Set<string>();
  const items: PublicProductListItem[] = [];
  for (const product of group.products) {
    if (product.kind !== "TOPIC" || product.category !== group.category ||
        !launchIds.has(product.id) || !getPaidAnalysisTopicConfig(product.id) ||
        !/^[a-z0-9-]+$/.test(product.id)) return null;
    const preview = getPublicProductPreview(product.id);
    const wealth = group.category === "money" ? getWealthStorefrontCopy(product.id) : undefined;
    const cover = getEditorialProductCover(product.id);
    const name = wealth?.title ?? (cover?.category === group.category ? cover.title : undefined);
    // The catalogue's approved cover must be the source, not stock-photo fallback.
    if (!name || !preview || !/^\/images\/generated-covers\/approved-v2\/[a-z0-9-]+\.webp$/.test(preview.url)) return null;
    const path = "/paid-analysis/" + product.id;
    if (paths.has(path) || images.has(preview.url)) return null;
    paths.add(path);
    images.add(preview.url);
    items.push({ name, path, imagePath: preview.url });
  }
  return {
    ...buildPublicProductListStructuredData(group.label, items),
    "@id": SITE_ORIGIN + "/deep-analysis#catalog-products-" + encodeURIComponent(group.category),
  };
}
