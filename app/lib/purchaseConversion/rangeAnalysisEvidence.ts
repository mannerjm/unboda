import {buildConversionChart,type ConversionChart} from "./chartPreview";
import {prepareRangeBirthProvenance,type RangeBirthProvenance} from "./birthProvenance";
import {validateConversionBirthDraft,type ConversionBirthDraft} from "./birthDraft";
import {getBirthTimeOptions} from "../guestFreeAnalyses/birthTimeRanges";

/** A versioned evidence contract, not a legacy exact-time chart or a paid
 * report snapshot. Only facts common to EVERY candidate minute are certain
 * within the existing calendar model. No representative chart escapes here. */
export type RangeAnalysisEvidence = {
 version:1;
 precision:"range";
 provenance:RangeBirthProvenance;
 minuteCount:number;
 commonPillars:Record<keyof ConversionChart["pillars"],string|null>;
 possiblePillars:Record<keyof ConversionChart["pillars"],string[]>;
 commonElementPercentages:ConversionChart["percentages"]|null;
 timing:{daeun:"unavailable";exactBirthTime:"unavailable"};
 commercialReady:false;
};

export function buildRangeAnalysisEvidence(draft:ConversionBirthDraft,productId:string,now=new Date(),confirmedSolarDate?:string):
 {valid:true;evidence:RangeAnalysisEvidence}|{valid:false;error:string}{
 const prepared=prepareRangeBirthProvenance(draft,productId,now,confirmedSolarDate);
 if(!prepared.valid)return prepared;
 const checked=validateConversionBirthDraft(draft,productId,now,confirmedSolarDate);
 if(!checked.valid)return {valid:false,error:checked.error};
 const keys=["year","month","day","hour"] as const;
 const possibilities={year:new Set<string>(),month:new Set<string>(),day:new Set<string>(),hour:new Set<string>()};
 const minutes=getBirthTimeOptions(prepared.record.range.id);
 let firstElements:ConversionChart["percentages"]|null=null;
 let sameElements=true;
 for(const birthTime of minutes){
  const chart=buildConversionChart({...checked.value,birthTime,birthTimeKnown:true},productId,now);
  if(!chart)return {valid:false,error:"시간대 전체의 사주 계산을 확인할 수 없어요."};
  for(const key of keys){
   const pillar=chart.pillars[key];
   if(!pillar)return {valid:false,error:"시간대 전체의 사주 원국을 확인할 수 없어요."};
   possibilities[key].add(pillar);
  }
  if(!firstElements)firstElements=chart.percentages;
  else if(JSON.stringify(firstElements)!==JSON.stringify(chart.percentages))sameElements=false;
 }
 if(!minutes.length)return {valid:false,error:"출생 시간대를 다시 확인해 주세요."};
 const possiblePillars={year:[...possibilities.year].sort(),month:[...possibilities.month].sort(),day:[...possibilities.day].sort(),hour:[...possibilities.hour].sort()};
 const common=(key:typeof keys[number])=>possiblePillars[key].length===1?possiblePillars[key][0]:null;
 return {valid:true,evidence:{
  version:1,precision:"range",provenance:prepared.record,minuteCount:minutes.length,
  commonPillars:{year:common("year"),month:common("month"),day:common("day"),hour:common("hour")},
  possiblePillars,commonElementPercentages:sameElements?firstElements:null,
  timing:{daeun:"unavailable",exactBirthTime:"unavailable"},commercialReady:false
 }};
}
