import { SITE_NAME, SITE_ORIGIN } from "./seo";

export type PublicBreadcrumbItem = Readonly<{ name: string; path: string }>;

/** Static site identity only; never include profile, purchase or review data. */
export function getSiteStructuredData(): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${SITE_ORIGIN}/#organization`,
        name: SITE_NAME,
        alternateName: "UNBODA",
        url: `${SITE_ORIGIN}/`,
        logo: `${SITE_ORIGIN}/unboda-icon.svg`,
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_ORIGIN}/#website`,
        name: SITE_NAME,
        alternateName: "UNBODA",
        url: `${SITE_ORIGIN}/`,
        inLanguage: "ko-KR",
        publisher: { "@id": `${SITE_ORIGIN}/#organization` },
      },
    ],
  };
}

export function buildBreadcrumbStructuredData(items: readonly PublicBreadcrumbItem[]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => {
      // Breadcrumbs describe clean public pages, never personalized query URLs.
      if (!item.path.startsWith("/") || item.path.startsWith("//") || /[?#]/.test(item.path)) {
        throw new Error("Breadcrumb path must be a query-free local public path");
      }
      const url = new URL(item.path, SITE_ORIGIN);
      if (url.origin !== SITE_ORIGIN) {
        throw new Error("Breadcrumb path must stay on the public site origin");
      }
      return {
        "@type": "ListItem",
        position: index + 1,
        name: item.name,
        item: url.href,
      };
    }),
  };
}

export type PublicProductListItem = Readonly<{ name: string; path: string; imagePath: string }>;

/** Naver's carousel supports an ItemList with an explicit item node per ListItem.
 * Use one list per actual visible catalogue, not a second crawler-only list.
 * Images and destinations are the site's direct, public canonical URLs. */
export function buildPublicProductListStructuredData(name: string, items: readonly PublicProductListItem[]): Record<string, unknown> {
  function absolutePublicPath(path: string, isImage = false): string {
    if (!path.startsWith("/") || path.startsWith("//") || /[?#]/.test(path)) {
      throw new Error("Product carousel must use query-free local public paths");
    }
    const url = new URL(path, SITE_ORIGIN);
    if (url.origin !== SITE_ORIGIN || (isImage
      ? !url.pathname.startsWith("/images/")
      : !/^\/(paid-analysis\/[^/]+|special-analysis\/compatibility\/guide\/[^/]+)$/.test(url.pathname))) {
      throw new Error("Product carousel must link to public product details and artwork");
    }
    return url.href;
  }
  const seenUrls = new Set<string>();
  const seenImages = new Set<string>();
  const products = items.map(item => {
    const url = absolutePublicPath(item.path);
    const image = absolutePublicPath(item.imagePath, true);
    if (!item.name.trim() || seenUrls.has(url) || seenImages.has(image)) {
      throw new Error("Product carousel entries must have a name and distinct URLs and artwork");
    }
    seenUrls.add(url);
    seenImages.add(image);
    return { "@type": "Service", name: item.name, image, url };
  });
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "@id": `${SITE_ORIGIN}/#featured-products`,
    name,
    numberOfItems: products.length,
    itemListElement: products.map((item, index) => ({ "@type": "ListItem", position: index + 1, item })),
  };
}

/** Prevent a registry label from closing the HTML script element. */
export function serializeStructuredData(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
