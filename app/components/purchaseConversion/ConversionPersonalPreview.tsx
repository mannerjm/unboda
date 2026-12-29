import React from "react";
import type {ConversionChart} from "../../lib/purchaseConversion/chartPreview";
import {buildPersonalPreview,type PersonalPreview} from "../../lib/purchaseConversion/personalPreview";
export function ConversionPersonalPreview({productId,chart,label,seasonalYear}:{productId:string;chart:ConversionChart;label:string;seasonalYear?:number}){
 const reading=buildPersonalPreview(productId,chart,seasonalYear);
 return reading?<ConversionPersonalPreviewCard reading={reading} heading={label+"님의 사주 · "+reading.topic}/>:null;
}
export function ConversionPersonalPreviewCard({reading,heading}:{reading:PersonalPreview;heading:string}){
 return <section data-conversion-personal-fact="true" className="mt-3 space-y-3 rounded-xl border border-[#e5dcef] bg-[#f8f1ff] p-4 text-sm leading-6">
  <p className="text-sm font-bold text-[#7951ab] sm:text-xs">내 사주 풀이 미리보기</p>
  <h3 className="break-keep text-base font-black">{heading}</h3>
  <p data-conversion-preview-fact="true">{reading.fact}</p>
  <p data-conversion-preview-reading="true">{reading.interpretation}</p>
  <p className="border-t border-[#e5dcef] pt-3 font-bold text-[#7040ac]">{reading.question}</p>
 </section>;
}
