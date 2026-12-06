import React from "react";
import Image from "next/image";
import { getConversionTeacher } from "../../lib/purchaseConversion/teacherPresentation";
import type { ConversionDesignModel } from "../../lib/purchaseConversion/designModel";

/** Equal portrait frame and accessible text in the new design only.
 * Natural artwork proportions are preserved: no face crop or forced stretch.
 */
export function ConversionTeacherCard({model}:{model:ConversionDesignModel}) {
  const teacher=getConversionTeacher(model);
  if(!teacher)return null;
  return <section data-conversion-teacher={teacher.name} aria-label={teacher.label+" 담당 "+teacher.name+" AI 명리 선생님"} className="min-w-0 rounded-2xl border p-4 sm:p-5" style={{backgroundColor:teacher.pale,borderColor:teacher.border}}>
    <div className="flex min-w-0 items-start gap-3 sm:gap-5">
      <div data-conversion-portrait="contain" className="relative aspect-[1/2] w-20 shrink-0 overflow-hidden rounded-xl border bg-white/60 sm:w-28" style={{borderColor:teacher.border}}>
        <Image src={teacher.src} alt={teacher.name+" 선생님 AI 캐릭터 이미지"} fill sizes="(min-width: 640px) 112px, 80px" className="object-contain object-center"/>
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <p className="text-xs font-bold" style={{color:teacher.accent}}>운보다 · {teacher.label} 담당</p>
        <h2 className="break-keep text-xl font-black sm:text-2xl">{teacher.name} 선생님</h2>
        <p className="text-xs font-medium text-[#645677]">AI 명리 캐릭터</p>
        <p className="break-keep text-sm leading-6">{teacher.intro}</p>
        <div className="flex flex-wrap gap-1.5">{teacher.fields.map(field=><span key={field} className="rounded-full border bg-white/90 px-2 py-1 text-xs leading-5" style={{borderColor:teacher.border}}>{field}</span>)}</div>
      </div>
    </div>
    <p className="mt-4 break-keep border-t pt-3 text-sm leading-6" style={{borderColor:teacher.border}}>{teacher.approach}</p>
  </section>;
}
