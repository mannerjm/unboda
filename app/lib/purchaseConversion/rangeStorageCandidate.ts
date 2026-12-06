import {prepareRangeBirthProvenance} from "./birthProvenance";
import type {ConversionBirthDraft} from "./birthDraft";

/** Deliberately not ProfileInput or a writable repository API. This row
 * candidate mirrors the review-only SQL; existing creation/update paths
 * must not consume it until range-aware analysis and migration gates pass. */
export type RangeStorageCandidate = {
  birth_time_precision: "range";
  birth_date: string;
  calendar_type: "solar"|"lunar";
  is_leap_month: boolean;
  birth_time: "12:00";
  birth_time_known: false;
  birth_range_id: string;
  birth_range_start_minute: number;
  birth_range_end_minute: number;
  birth_range_preview_minute: number;
  birth_range_original_date: string;
  birth_range_original_calendar: "solar"|"lunar";
  birth_range_original_leap: boolean;
  birth_range_representation: "as-entered"|"confirmed-solar";
  birth_range_natal_consistency: "invariant"|"variable";
};

export function buildRangeStorageCandidate(draft:ConversionBirthDraft,productId:string,now=new Date(),confirmedSolarDate?:string):
 {valid:true;row:RangeStorageCandidate}|{valid:false;error:string}{
 // Rebuild from the submitted draft, not from browser-supplied row/record.
 const prepared=prepareRangeBirthProvenance(draft,productId,now,confirmedSolarDate);
 if(!prepared.valid)return prepared;
 const r=prepared.record;
 const [h,m]=r.previewRepresentativeMinute.split(":").map(Number);
 return {valid:true,row:{
  birth_time_precision:"range",
  birth_date:r.calculationDate.birthDate,
  calendar_type:r.calculationDate.calendarType==="양력"?"solar":"lunar",
  is_leap_month:r.calculationDate.isLeapMonth,
  // Legacy fallback only. This is NOT the representative or actual time.
  birth_time:"12:00",
  birth_time_known:false,
  birth_range_id:r.range.id,
  birth_range_start_minute:r.range.startMinute,
  birth_range_end_minute:r.range.endMinute,
  birth_range_preview_minute:h*60+m,
  birth_range_original_date:r.original.birthDate,
  birth_range_original_calendar:r.original.calendarType==="양력"?"solar":"lunar",
  birth_range_original_leap:r.original.isLeapMonth,
  birth_range_representation:r.representation,
  birth_range_natal_consistency:r.natalPillarConsistency,
 }};
}
