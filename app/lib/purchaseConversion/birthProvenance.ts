import { validateConversionBirthDraft, conversionRangePreviewTime, type ConversionBirthDraft } from "./birthDraft";
import { getBirthTimeOptions } from "../guestFreeAnalyses/birthTimeRanges";
import { getAnalysisEditionPolicy } from "../analysisEditionPolicy";
import { buildConversionChart, type ConversionChart } from "./chartPreview";
import type { ProfileInput } from "../profiles/types";

export type ConversionBirthRecord = {
  version: 1;
  original: { birthDate: string; calendarType: ProfileInput["calendarType"]; isLeapMonth: boolean };
  calculationInput: ProfileInput;
  representation: "as-entered" | "confirmed-solar";
};

/**
 * Offline candidate for a future durable, server-validated provenance record.
 * Never a profile ID, authorization, consent receipt, or persistence operation.
 * Rebuild from the original draft on the server after explicit confirmation;
 * never trust a client-supplied normalized date/record.
 */
export function prepareConversionBirthRecord(draft: ConversionBirthDraft, productId: string, now: Date = new Date(), confirmedSolarDate?: string):
  {valid: true; record: ConversionBirthRecord} | {valid: false; error: string} {
  if(draft.rangeOnly)return {valid:false,error:"시간대 정보의 저장 기준을 확인해 주세요."};
  const validated = validateConversionBirthDraft(draft, productId, now, confirmedSolarDate);
  if (!validated.valid) return {valid:false,error:validated.error};
  const record: ConversionBirthRecord = {
    version:1,
    original:{birthDate:draft.birthDate,calendarType:draft.calendarType,isLeapMonth:draft.isLeapMonth},
    calculationInput:{...validated.value},
    representation:validated.normalizedFrom ? "confirmed-solar" : "as-entered",
  };
  return {valid:true,record};
}

/** Candidate only, deliberately not a ProfileInput or a permission to save or
 * purchase. Original lunar text and a civil time range are distinct from the
 * preview's representative minute. A stable natal chart does not prove that
 * paid evidence, fortune-cycle start times, or consulting output are stable. */
export type ConversionRangeBirthRecord={
 version:2;
 original:ConversionBirthRecord["original"] & {timePrecision:"range";rangeId:string;startTime:string;endTime:string};
 representation:ConversionBirthRecord["representation"];
 preview:{calculationDate:string;calendarType:ProfileInput["calendarType"];isLeapMonth:boolean;representativeTime:string;chart:ConversionChart;minuteCount:number;distinctNatalCharts:number;stability:"stable"|"varies"};
};
export function prepareConversionRangeBirthRecord(draft:ConversionBirthDraft,productId:string,now=new Date(),confirmedSolarDate?:string):
 {valid:true;record:ConversionRangeBirthRecord}|{valid:false;error:string}{
 const fail=(error:string)=>({valid:false as const,error});
 const policy=getAnalysisEditionPolicy(productId);
 if(!policy||policy==="DAEUN")return fail("이 상품에는 시간대가 아닌 정확한 출생 시각이 필요해요.");
 const representativeTime=conversionRangePreviewTime(draft.range);
 if(draft.rangeOnly!==true||draft.birthTimeKnown!==true||!representativeTime||draft.birthTime!==representativeTime)return fail("입력한 출생 시간대를 다시 확인해 주세요.");
 const checked=validateConversionBirthDraft(draft,productId,now,confirmedSolarDate);
 if(!checked.valid)return checked;
 const options=getBirthTimeOptions(draft.range);
 if(!options.length)return fail("출생 시간대를 다시 선택해 주세요.");
 const charts=new Set<string>();
 let representativeChart:ConversionChart|null=null;
 for(const minute of options){
  const chart=buildConversionChart({...checked.value,birthTime:minute},productId,now);
  if(!chart)return fail("이 시간대의 사주 계산 기준을 확인하지 못했어요.");
  if(minute===representativeTime)representativeChart=chart;
  charts.add(JSON.stringify(chart));
 }
 if(!representativeChart)return fail("미리보기 계산 기준을 확인하지 못했어요.");
 return {valid:true,record:{
  version:2,
  original:{birthDate:draft.birthDate,calendarType:draft.calendarType,isLeapMonth:draft.isLeapMonth,timePrecision:"range",rangeId:draft.range,startTime:options[0],endTime:options[options.length-1]},
  representation:checked.normalizedFrom?"confirmed-solar":"as-entered",
  preview:{calculationDate:checked.value.birthDate,calendarType:checked.value.calendarType,isLeapMonth:checked.value.isLeapMonth,representativeTime,chart:representativeChart,minuteCount:options.length,distinctNatalCharts:charts.size,stability:charts.size===1?"stable":"varies"}
 }};
}
