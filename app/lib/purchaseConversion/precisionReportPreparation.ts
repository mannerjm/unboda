import type {PaidAnalysisEvidenceFacts} from "../paidAnalysisEvidenceFacts";
import type {PaidAnalysisEvidenceKey,PaidAnalysisEvidenceItemV4} from "../paidAnalysisDetailOutput";
import {MIN_RESOLVED_EVIDENCE_COUNT,resolvePaidAnalysisEvidence} from "../paidAnalysisEvidenceResolver";
import {getPaidAnalysisTopicConfig} from "../paidAnalysisTopicConfig";
import {getProductPricing} from "../productPricing";
import {getPremiumProduct} from "../premiumProductRegistry";
import {buildPaidAnalysisDetailPromptV4} from "../paidAnalysisDetailPrompt";

const evidenceFields={
 strength:"strength",yongshin:"yongshin",gyeokguk:"gyeokguk",element_balance:"elementBalance",fortune_flow:"fortuneFlow",
 daeun:"daeun",seun:"seun",element_relations:"elementRelations",fortune_brain:"fortuneBrain",monthly_cycle:"monthlyCycle"
} as const satisfies Record<PaidAnalysisEvidenceKey,keyof PaidAnalysisEvidenceFacts>;
const keys=Object.keys(evidenceFields) as PaidAnalysisEvidenceKey[];
type Section={status:"common";value:unknown}|{status:"varies"}|{status:"unavailable"};
type Consensus=Record<string,Section>;
export type RangeReportEvidence={facts:PaidAnalysisEvidenceFacts;available:PaidAnalysisEvidenceKey[];withheld:PaidAnalysisEvidenceKey[]};
function probe(key:PaidAnalysisEvidenceKey):PaidAnalysisEvidenceItemV4{return {evidenceKey:key,meaning:"",linkage:""};}

/** Whole evidence item agreement over ALL candidate minutes, not intersection
 * of nested fields or a representative chart. Reuse the real V4 resolver to
 * exclude a common but unusable item. No additional calculation loop. */
export function collectRangeReportEvidence(samples:readonly (PaidAnalysisEvidenceFacts|undefined)[]):RangeReportEvidence{
 const facts:PaidAnalysisEvidenceFacts={},available:PaidAnalysisEvidenceKey[]=[],withheld:PaidAnalysisEvidenceKey[]=[];
 for(const key of keys){
  const field=evidenceFields[key],first=samples[0]?.[field];
  if(first===undefined||first===null||!samples.every(s=>JSON.stringify(s?.[field])===JSON.stringify(first))){
   withheld.push(key);continue;
  }
  const candidate={[field]:first} as PaidAnalysisEvidenceFacts;
  if(resolvePaidAnalysisEvidence([probe(key)],candidate).resolved.length!==1){withheld.push(key);continue;}
  Object.assign(facts,JSON.parse(JSON.stringify(candidate)));available.push(key);
 }
 return {facts,available,withheld};
}
export function assessRangeReportEvidence(productId:string,range:RangeReportEvidence){
 if(productId!=="wealth"&&productId!=="money-shared-finance")return null;
 const topic=getPaidAnalysisTopicConfig(productId);
 if(!topic)return null;
 const family=getProductPricing(productId).family;
 const requiredCount=family==="CORE"?MIN_RESOLVED_EVIDENCE_COUNT:4;
 // Conservative pilot gate: preserve all topic-focused evidence inputs and
 // the existing yearly edition's mandatory seun. Never lower paid quality.
 const required=Array.from(new Set<PaidAnalysisEvidenceKey>([...topic.evidenceFocus,"seun"]));
 const missing=required.filter(key=>!range.available.includes(key));
 return {family,requiredCount,missing,ready:range.available.length>=requiredCount&&missing.length===0};
}

/** Narrow output evidence gate; existing schema, self-review, safety, quality
 * and tier audits still must run. Unknown narrative claims are not proved by
 * key validation. Never persist a report from this candidate alone. */
export function validateRangeReportEvidenceSelection(productId:string,range:RangeReportEvidence,items:readonly PaidAnalysisEvidenceItemV4[]):boolean{
 const gate=assessRangeReportEvidence(productId,range);
 if(!gate?.ready||items.length<gate.requiredCount||items.length>4)return false;
 const selected=items.map(x=>x.evidenceKey);
 if(new Set(selected).size!==selected.length||!selected.includes("seun")||selected.some(k=>!range.available.includes(k)))return false;
 const resolved=resolvePaidAnalysisEvidence([...items],range.facts);
 return resolved.unresolvedKeys.length===0&&resolved.resolved.length===items.length;
}
function section(source:Consensus,key:string){const value=source[key];return value?.status==="common"?JSON.stringify(value.value):"시간대에 따라 달라지거나 확인되지 않아 분석 근거에서 제외함";}

/** Offline V4 prompt preview. Builds the existing product-specific prompt
 * without an invented birth instant. Not a PaidAnalysisDetailPromptInput
 * returned to callers, not a generation or purchase authorization. */
export function prepareRangeReportPrompt(productId:string,range:RangeReportEvidence,paid:Consensus,free:Consensus){
 const gate=assessRangeReportEvidence(productId,range),product=getPremiumProduct(productId);
 if(!gate||!product)return null;
 if(!gate.ready)return {status:"blocked" as const,gate};
 const prompt=buildPaidAnalysisDetailPromptV4({
  productId,analysisType:product.analysisType,birthData:"",
  originalChart:section(paid,"originalChart"),coreInterpretation:section(paid,"coreInterpretation"),
  fortuneTiming:section(paid,"fortuneTiming"),sajuSummary:"",
  currentFortuneFlow:section(free,"fortuneFlowAnalysis"),
  evidenceFacts:range.facts,v4Context:{currentTiming:section(paid,"currentTiming")}
 },{allowedEvidence:range.available});
 return {status:"prompt-ready" as const,gate,prompt,legacyGenerationAllowed:false as const};
}
