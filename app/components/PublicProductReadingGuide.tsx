import Link from "next/link";
import type { PremiumProductDefinition } from "@/app/lib/premiumProductRegistry";
import { getPaidProductSeoGuide } from "@/app/lib/paidProductSeo";

/** Public editorial reading exercise, never a personalized result or a purchase step. */
export default function PublicProductReadingGuide({product}:{product:PremiumProductDefinition}) {
  const {example,relatedArticles}=getPaidProductSeoGuide(product);
  if(!example)return null;
  return <section data-public-reading-guide={product.id} className="hidden sm:block mx-auto mt-4 max-w-[760px] rounded-2xl border border-[#e8dcf5] bg-white p-5 text-[#382052] shadow-sm sm:p-6" aria-labelledby="public-reading-guide-heading">
    <h2 id="public-reading-guide-heading" className="text-lg font-black">이런 상황이라면 어떻게 읽을까요?</h2>
    <p className="mt-2 text-xs leading-5 text-[#6b5c7c]">이용 방법을 설명하기 위한 가상 사례이며 개인 분석 결과가 아닙니다.</p>
    <p className="mt-4 border-l-4 border-[#b89add] pl-3 text-sm font-bold leading-7">“{example.situation}”</p>
    <p className="mt-3 break-keep text-sm leading-7 text-[#5c506b]">{example.reading}</p>
    <h3 className="mt-4 text-sm font-black">함께 확인해볼 점</h3>
    <p className="mt-2 break-keep text-sm leading-7 text-[#5c506b]">{example.nextStep}</p>
    {relatedArticles.length>0?<nav className="mt-5 border-t border-[#eee7f5] pt-4" aria-label="관련 매거진">
      <h3 className="text-sm font-bold">함께 읽어볼 글</h3>
      <ul className="mt-3 grid gap-2">{relatedArticles.map(article=><li key={article.href}><Link href={article.href} prefetch={false} className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-[#e1d6ee] bg-[#faf7ff] px-3 py-2 text-sm font-semibold text-[#634194] hover:border-[#ad91d9]"><span>{article.title}</span><span aria-hidden="true">›</span></Link></li>)}</ul>
    </nav>:null}
  </section>;
}
