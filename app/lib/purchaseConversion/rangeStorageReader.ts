import {buildRangeStorageCandidate,type RangeStorageCandidate} from "./rangeStorageCandidate";
import type {ConversionBirthDraft} from "./birthDraft";
import {conversionRangePreviewTime} from "./birthDraft";
import {buildRangeAnalysisEvidence} from "./rangeAnalysisEvidence";
import type {ProfileInput} from "../profiles/types";

/** Review-only adapter from stored provenance to a range-aware evidence
 * envelope. Reject malformed/partial rows and recompute derived facts.
 * Never produce a legacy ProfileInput, entitlement, or purchasable snapshot. */
export function readRangeAnalysisEvidence(raw:unknown,context:{label:string;relationshipType:ProfileInput["relationshipType"];gender:ProfileInput["gender"]},productId:string,now=new Date()){
 const fail=()=>({valid:false as const,error:"저장된 출생 시간대 정보를 확인할 수 없어요."});
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return fail();
 // PostgreSQL time is returned with seconds by PostgREST. Accept only
 // the identical zero-second placeholder, never a rounded actual time.
 const candidate=raw as Partial<Omit<RangeStorageCandidate,"birth_time">>&{birth_time?:unknown};
 const row={...candidate,birth_time:candidate.birth_time==="12:00:00"?"12:00":candidate.birth_time};
 if(row.birth_time_precision!=="range"||row.birth_time_known!==false||row.birth_time!=="12:00"||
 typeof row.birth_range_id!=="string"||typeof row.birth_range_original_date!=="string"||
 (row.birth_range_original_calendar!=="solar"&&row.birth_range_original_calendar!=="lunar")||
 typeof row.birth_range_original_leap!=="boolean"||
 (row.birth_range_representation!=="as-entered"&&row.birth_range_representation!=="confirmed-solar"))return fail();
 const draft:ConversionBirthDraft={...context,birthDate:row.birth_range_original_date,
 calendarType:row.birth_range_original_calendar==="solar"?"양력":"음력",isLeapMonth:row.birth_range_original_leap,
 birthTimeKnown:true,rangeOnly:true,range:row.birth_range_id,birthTime:conversionRangePreviewTime(row.birth_range_id)};
 const confirmed=row.birth_range_representation==="confirmed-solar"?row.birth_date:undefined;
 const rebuilt=buildRangeStorageCandidate(draft,productId,now,confirmed);
 if(!rebuilt.valid)return fail();
 // Compare every stored field, including the validated normalized date and
 // the canonical bounds. The database itself cannot validate lunar astronomy.
 for(const key of Object.keys(rebuilt.row) as (keyof RangeStorageCandidate)[]){
  if(row[key]!==rebuilt.row[key])return fail();
 }
 return buildRangeAnalysisEvidence(draft,productId,now,confirmed);
}
