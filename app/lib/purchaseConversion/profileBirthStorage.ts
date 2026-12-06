import type {ProfileInput} from "../profiles/types";
import {toProfileDbCalendarType,validateProfileInput} from "../profiles/types";
import {BIRTH_TIME_RANGES} from "../guestFreeAnalyses/birthTimeRanges";
import {validateConversionBirthDraft,conversionRangePreviewTime,type ConversionBirthDraft} from "./birthDraft";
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

/** Read contract for stored provenance. Rebuild from the original civil input,
 * not from a presumed exact time. No writes or analysis authorization. */
export function readConversionProfileBirthProvenance(profile:ProfileInput,raw:unknown,now=new Date()):ConversionProfileBirthProvenance|null{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const v=raw as Record<string,unknown>;
 if(v.version!==1||(v.precision!=="range"&&v.precision!=="exact"&&v.precision!=="unknown")||
    (v.representation!=="as-entered"&&v.representation!=="confirmed-solar")||
    typeof v.originalDate!=="string"||(v.originalCalendar!=="solar"&&v.originalCalendar!=="lunar")||typeof v.originalLeap!=="boolean")return null;
 const checked=validateProfileInput(profile);
 if(!checked.valid)return null;
 const range=v.precision==="range"?BIRTH_TIME_RANGES.find(x=>x.id===v.rangeId):undefined;
 if(v.precision==="range"&&(!range||profile.birthTimeKnown!==false||profile.birthTime!=="12:00"))return null;
 if((v.precision==="exact"&&profile.birthTimeKnown!==true)||(v.precision==="unknown"&&profile.birthTimeKnown!==false))return null;
 const [h,m]=profile.birthTime.split(":").map(Number);
 const exactRange=BIRTH_TIME_RANGES.find(x=>h*60+m>=x.start&&h*60+m<=x.end);
 const draft:ConversionBirthDraft={...checked.value,birthDate:v.originalDate,calendarType:v.originalCalendar==="lunar"?"음력":"양력",isLeapMonth:v.originalLeap,
  birthTimeKnown:v.precision!=="unknown",
  birthTime:range?conversionRangePreviewTime(range.id):v.precision==="exact"?profile.birthTime:"",
  range:range?.id??(v.precision==="exact"?exactRange?.id??"":""),
  rangeOnly:v.precision==="range"};
 const normalized=validateConversionBirthDraft(draft,"wealth",now,v.representation==="confirmed-solar"?profile.birthDate:undefined);
 if(!normalized.valid)return null;
 const p=normalized.value;
 if(p.birthDate!==profile.birthDate||p.calendarType!==profile.calendarType||p.isLeapMonth!==profile.isLeapMonth)return null;
 const common={
  version:1 as const,representation:normalized.normalizedFrom?"confirmed-solar" as const:"as-entered" as const,
  originalDate:draft.birthDate,originalCalendar:toProfileDbCalendarType(draft.calendarType),originalLeap:draft.isLeapMonth,
  calculationDate:p.birthDate,calculationCalendar:toProfileDbCalendarType(p.calendarType),calculationLeap:p.isLeapMonth};
 const expected:ConversionProfileBirthProvenance=range?{...common,precision:"range",rangeId:range.id,startMinute:range.start,endMinute:range.end}:{...common,precision:v.precision==="exact"?"exact":"unknown"};
 if(!range&&!normalized.normalizedFrom)return null;
 const entries=Object.entries(expected);
 if(Object.keys(v).length!==entries.length||entries.some(([k,val])=>!Object.prototype.hasOwnProperty.call(v,k)||v[k]!==val))return null;
 return expected;
}

/** Presentation only. Original lunar date and a civil range stay distinct
 * from the calculation projection and an unknown birth time. */
export function describeConversionProfileBirth(profile:ProfileInput,raw:unknown,now=new Date()){
 const original=readConversionProfileBirthProvenance(profile,raw,now);
 if(!original)return null;
 const range=original.precision==="range"?BIRTH_TIME_RANGES.find(x=>x.id===original.rangeId):undefined;
 return {birthDate:original.originalDate,calendarType:original.originalCalendar==="lunar"?"음력":"양력",isLeapMonth:original.originalLeap,
  precision:original.precision,timeLabel:range?.label??(original.precision==="exact"?profile.birthTime:"태어난 시간 모름"),
  calculationDate:original.calculationDate,calculationCalendar:original.calculationCalendar};
}
