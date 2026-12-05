import type { Metadata } from "next";

export const SITE_ORIGIN = "https://unboda.kr";
export const SITE_URL = new URL(SITE_ORIGIN);
export const SITE_NAME = "운보다";
export const DEFAULT_SITE_TITLE = "운보다 | 무료 사주·신년운세·궁합·AI 명리 상담";
export const DEFAULT_SITE_DESCRIPTION =
  "회원가입 없이 무료 사주를 확인하고, 신년운세·재물운·연애운·직업운과 궁합을 살펴보세요. 개인 맞춤 사주 리포트와 구매 결과 기반 AI 상담을 제공하는 운보다입니다.";

export const NOINDEX_METADATA: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

type PublicMetadataInput = {
  title: string;
  description: string;
  path: string;
  absoluteTitle?: boolean;
  image?: { url: string; alt: string };
};

export function buildPublicMetadata({
  title,
  description,
  path,
  absoluteTitle = false,
  image,
}: PublicMetadataInput): Metadata {
  const brandedTitle = title.includes(SITE_NAME) ? title : `${title} | ${SITE_NAME}`;

  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: {
      canonical: path,
    },
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true, "max-image-preview": "large" },
    },
    openGraph: {
      type: "website",
      locale: "ko_KR",
      siteName: SITE_NAME,
      url: path,
      title: absoluteTitle ? title : brandedTitle,
      description,
      images: image ? [{ url: image.url, alt: image.alt }] : [
        {
          url: "/opengraph-image",
          width: 1200,
          height: 630,
          alt: SITE_NAME,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: absoluteTitle ? title : brandedTitle,
      description,
      images: [image?.url ?? "/opengraph-image"],
    },
  };
}
