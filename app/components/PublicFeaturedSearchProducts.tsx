import Image from "next/image";
import Link from "next/link";
import { FEATURED_SEARCH_PRODUCTS, getPublicProductPreview } from "@/app/lib/publicProductPreview";
import { newYearTargetYear } from "@/app/lib/newYearFortune";
import { getServerAnchorDate, parseAnchorDate } from "@/app/lib/analysisReferencePeriod";
import StructuredData from "@/app/components/StructuredData";
import { SITE_ORIGIN } from "@/app/lib/seo";

export default function PublicFeaturedSearchProducts() {
  const year = newYearTargetYear(parseAnchorDate(getServerAnchorDate()));
  const products = FEATURED_SEARCH_PRODUCTS.map(product => ({
    ...product,
    image: getPublicProductPreview(product.id, year),
    title: product.id === "new-year-fortune" ? `${year}년 신년운세` : product.label,
  }));
  return (
    <section className="mx-auto mb-6 mt-5 w-full max-w-[35rem] rounded-2xl border border-[#ebe1f8] bg-white p-4 sm:p-5 lg:max-w-[40rem]" aria-labelledby="featured-search-heading">
      <h2 id="featured-search-heading" className="text-lg font-black tracking-tight text-[#291747]">운보다 대표 사주 분석</h2>
      <p className="mt-1 text-xs leading-5 text-[#655773]">상품별 분석 내용과 이용 방법을 로그인 없이 둘러보세요.</p>
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {products.map(product => (
          <li key={product.id} className="min-w-0">
            <Link href={product.path} className="group block rounded-xl border border-[#ede4f6] p-1.5 transition hover:border-[#b89ae9] focus-visible:outline-2 focus-visible:outline-[#8755da]">
              {product.image ? <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-[#f5effb]">
                <Image src={product.image.url} alt={product.image.alt} fill unoptimized sizes="(max-width:639px) 42vw, 120px" className="object-contain" />
              </div> : null}
              <span className="mt-2 block break-keep text-center text-xs font-bold leading-5 text-[#291747]">{product.title}</span>
            </Link>
          </li>
        ))}
      </ul>
      <StructuredData data={{ "@context": "https://schema.org", "@type": "ItemList", name: "운보다 대표 사주 분석", itemListElement: products.map((p,i) => ({ "@type": "ListItem", position: i+1, name: p.title, url: SITE_ORIGIN + p.path, ...(p.image ? { image: SITE_ORIGIN + p.image.url } : {}) })) }} />
    </section>
  );
}
