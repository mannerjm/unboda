import type {ProfileInput} from "../profiles/types";
import {toProfileDbCalendarType} from "../profiles/types";
import {BIRTH_TIME_RANGES} from "../guestFreeAnalyses/birthTimeRanges";
import {validateConversionBirthDraft,type ConversionBirthDraft} from "./birthDraft";
import {prepareConversionBirthRecord,prepareConversionRangeBirthRecord} from "./birthProvenance";

/** Storage candidate, not an eligible calculation input. No representative
 * minute, derived chart, or generated output is persisted as a birth fact. */
type Calendar="solar"|"lunar";
type BaseProvenance={
 version:1; representation:"as-entered"|"confirmed-solar";
 originalDate:string;originalCalendar:Calendar;originalLeap:boolean;
 calculationDate:string;calculationCalendar:Calendar;calculationLeap:boolean;
};
export type ConversionProfileBirthProvenance=BaseProvenance&(
 {precision:"range";rangeId:string;startMinute:number;endMinute:number}|
 {precision:"exact"|"unknown"}
);
export type ConversionProfileStoragePlan={
 // Legacy storage projection is deliberately NOT a calculation input for range.
 profileInput:ProfileInput;
 provenance:ConversionProfileBirthProvenance|null;
 requiresPrecisionAwareConsumers:boolean;
};
export function prepareConversionProfileStorage(draft:ConversionBirthDraft,productId:string,now=new Date(),confirmedSolarDate?:string):
 {valid:true;plan:ConversionProfileStoragePlan}|{valid:false;error:string}{
 const checked=validateConversionBirthDraft(draft,productId,now,confirmedSolarDate);
 if(!checked.valid)return checked;
 const base:BaseProvenance={
  version:1,representation:checked.normalizedFrom?"confirmed-solar":"as-entered",
  originalDate:draft.birthDate,originalCalendar:toProfileDbCalendarType(draft.calendarType),originalLeap:draft.isLeapMonth,
  calculationDate:checked.value.birthDate,calculationCalendar:toProfileDbCalendarType(checked.value.calendarType),calculationLeap:checked.value.isLeapMonth
 };
 if(draft.rangeOnly){
  const prepared=prepareConversionRangeBirthRecord(draft,productId,now,confirmedSolarDate);
  if(!prepared.valid)return prepared;
  const range=BIRTH_TIME_RANGES.find(r=>r.id===prepared.record.original.rangeId);
  if(!range)return {valid:false,error:"출생 시간대를 확인해 주세요."};
  return {valid:true,plan:{
   profileInput:{...checked.value,birthTime:"12:00",birthTimeKnown:false},
   provenance:{...base,precision:"range",rangeId:range.id,startMinute:range.start,endMinute:range.end},
   requiresPrecisionAwareConsumers:true
  }};
 }
 const prepared=prepareConversionBirthRecord(draft,productId,now,confirmedSolarDate);
 if(!prepared.valid)return prepared;
 const original=prepared.record.calculationInput;
 // Existing exact/unknown as-entered rows keep the existing shape entirely.
 const provenance=prepared.record.representation==="confirmed-solar"?{...base,precision:original.birthTimeKnown?"exact" as const:"unknown" as const}:null;
 return {valid:true,plan:{profileInput:original,provenance,requiresPrecisionAwareConsumers:provenance!==null}};
}
