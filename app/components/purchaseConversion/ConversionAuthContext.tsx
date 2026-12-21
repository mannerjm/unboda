import ProductPrice from "@/app/components/ProductPrice";
import React from "react";
import {getConversionResumeProduct,getPublicConversionResumeProduct,getCompatibilityGuestResumeSlug} from "../../lib/customerEntry/returnTo";
import {getCompatibilityPublicGuide} from "../../lib/compatibilityPublicGuides";
import {getPremiumProduct} from "../../lib/premiumProductRegistry";
import {resolveLaunchPurchasableProduct} from "../../lib/purchases/products";
export function ConversionAuthContext({returnTo}:{returnTo:string}){
 const slug=getCompatibilityGuestResumeSlug(returnTo);
 const guide=slug?getCompatibilityPublicGuide(slug):undefined;
 const id=getConversionResumeProduct(returnTo)??getPublicConversionResumeProduct(returnTo)??guide?.product.id;if(!id)return null;
 const product=resolveLaunchPurchasableProduct(id);const detail=getPremiumProduct(id)??guide?.product;if(!product.ok||product.productId!==id||!detail)return null;
 return <section data-conversion-auth-context="true" className="mt-5 rounded-2xl border border-[#e5dcef] bg-[#f0e5fc] p-4 text-[#382052]">
 <p className="text-xs font-bold text-[#7951ab]">구매 진행 중</p><div className="mt-2 flex items-center justify-between gap-3"><h2 className="font-black">{id==="wealth"?"나의 재물운":id==="money-shared-finance"?"함께 쓰는 돈":detail.title}</h2><p className="shrink-0 font-black"><ProductPrice price={product}/></p></div>
 </section>;
}
