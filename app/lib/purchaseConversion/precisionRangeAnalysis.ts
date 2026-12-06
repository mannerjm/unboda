import {getBirthTimeOptions} from "../guestFreeAnalyses/birthTimeRanges";
import {getSaju} from "../manse";
import {buildFreeAnalysis} from "../buildFreeAnalysis";
import {buildSajuResponse} from "../buildSajuResponse";
import {buildPaidAnalysisInputFromProfile} from "../paidAnalysisProfileInput";
import {buildProfileCompatibilitySnapshot} from "../compatibilityCustomerInput";
import {parseAnchorDate} from "../analysisReferencePeriod";
import type {ProfileDto} from "../profiles/types";
import {parseConversionPrecisionSnapshot} from "./precisionSnapshot";
import type {PaidAnalysisEvidenceFacts} from "../paidAnalysisEvidenceFacts";
import {collectRangeReportEvidence,prepareRangeReportPrompt} from "./precisionReportPreparation";

/** Range facts, never a legacy calculation input. Only whole, identical
 * sections are emitted; never combine parts of incompatible charts.
 * No DB, model, payment, or eligibility calls. Pilot product scope only.
 * This offline contract still needs a precision-aware report/prompt consumer
 * and a bounded server execution strategy before customer activation. */
type Section={status:"common";value:unknown}|{status:"varies"}|{status:"unavailable"};
type Consensus=Record<string,Section>;
function common(samples:readonly Record<string,unknown>[]):Consensus{
 const keys=Object.keys(samples[0]??{});
 return Object.fromEntries(keys.map(key=>{
  const values=samples.map(sample=>sample[key]);
  if(values.some(v=>v===undefined||v===null))return [key,{status:"unavailable"}];
  const first=JSON.stringify(values[0]);
  return [key,values.every(v=>JSON.stringify(v)===first)?{status:"common",value:JSON.parse(first)}:{status:"varies"}];
 }));
}
export function preparePrecisionRangeAnalysis(raw:unknown,productId:string,anchorDate:string,now=new Date()){
 if(productId!=="wealth"&&productId!=="money-shared-finance")return null;
 try{
  parseAnchorDate(anchorDate);
  const snapshot=parseConversionPrecisionSnapshot(raw,now);
  if(!snapshot||snapshot.provenance.precision!=="range")return null;
  const times=getBirthTimeOptions(snapshot.provenance.rangeId);
  if(!times.length||times.length>120)return null;
  const free:Record<string,unknown>[]=[],paid:Record<string,unknown>[]=[],consulting:Record<string,unknown>[]=[],compatibility:Record<string,unknown>[]=[];
  const evidenceSamples:(PaidAnalysisEvidenceFacts|undefined)[]=[];
  for(const birthTime of times){
   // Each minute is a hypothetical calculation, never a verified profile.
   const p:ProfileDto={...snapshot.birthData,birthTime,birthTimeKnown:true,label:"range-calculation",relationshipType:"self",id:"",createdAt:"",updatedAt:""};
   const saju=getSaju(p.birthDate,p.birthTime,p.calendarType,p.isLeapMonth?"윤달":"평달",p.gender,anchorDate,true);
   const f=buildFreeAnalysis(saju),c=buildSajuResponse(saju),b=buildPaidAnalysisInputFromProfile(p,productId,anchorDate),k=buildProfileCompatibilitySnapshot(p,anchorDate);
   evidenceSamples.push(b.evidenceFacts);
   const pillars={year:f.yearPillarHanja,month:f.monthPillarHanja,day:f.dayPillarHanja,hour:f.hourPillarHanja};
   free.push({pillars,elementAnalysis:f.elementAnalysis,strengthAnalysis:f.strengthAnalysis,yongshinAnalysis:f.yongshinAnalysis,gyeokgukAnalysis:f.gyeokgukAnalysis,fortuneFlowAnalysis:f.fortuneFlowAnalysis,currentDaeun:f.currentDaeun,currentSeun:f.currentSeun});
   // Explicit allowlist: never expose birthData or full hypothetical profiles,
   // nor claim a common section is sufficient to run the existing prompt.
   paid.push({originalChart:JSON.parse(b.originalChart),coreInterpretation:JSON.parse(b.coreInterpretation),fortuneTiming:JSON.parse(b.fortuneTiming),evidenceFacts:b.evidenceFacts,currentTiming:b.v4Context?JSON.parse(b.v4Context.currentTiming):undefined,referencePeriod:b.referencePeriod});
   consulting.push({pillars,elementAnalysis:c.elementAnalysis,strengthAnalysis:c.strengthAnalysis,yongshinAnalysis:c.yongshinAnalysis,gyeokgukAnalysis:c.gyeokgukAnalysis,fortuneFlowAnalysis:c.fortuneFlowAnalysis,currentDaeun:c.currentDaeun,currentSeun:c.currentSeun,relationStars:c.relationStars});
   compatibility.push({person:k.person,timing:k.timing});
  }
  const freeConsensus=common(free),paidConsensus=common(paid);
  const reportEvidence=collectRangeReportEvidence(evidenceSamples);
  return {version:1 as const,precision:"range" as const,rangeId:snapshot.provenance.rangeId,minuteCount:times.length,productId,anchorDate,
   free:freeConsensus,paid:paidConsensus,consulting:common(consulting),compatibility:common(compatibility),
   reportEvidence,reportDraft:prepareRangeReportPrompt(productId,reportEvidence,paidConsensus,freeConsensus),
   // No existing report/consulting/compatibility schema consumes this yet.
   legacyGenerationAllowed:false as const};
 }catch{return null;}
}
