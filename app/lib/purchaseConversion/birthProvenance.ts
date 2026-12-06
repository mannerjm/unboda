import { validateConversionBirthDraft, conversionRangePreviewTime, type ConversionBirthDraft } from "./birthDraft";
import { BIRTH_TIME_RANGES, getBirthTimeOptions } from "../guestFreeAnalyses/birthTimeRanges";
import { buildConversionChart } from "./chartPreview";
import { getAnalysisEditionPolicy } from "../analysisEditionPolicy";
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

/**
 * Range-only provenance is NOT a ProfileInput. In particular, it never
 * asserts that the preview representative minute is the real birth time.
 * This candidate is not yet mounted or persisted. The canonical profile,
 * calculation engine and immutable purchase snapshots still require an
 * end-to-end range-aware contract before commercial use.
 */
export type RangeBirthProvenance = {
  version: 1;
  precision: "range";
  original: { birthDate: string; calendarType: ProfileInput["calendarType"]; isLeapMonth: boolean };
  calculationDate: { birthDate: string; calendarType: ProfileInput["calendarType"]; isLeapMonth: boolean };
  representation: "as-entered" | "confirmed-solar";
  range: { id: string; startMinute: number; endMinute: number };
  previewRepresentativeMinute: string;
  natalPillarConsistency: "invariant" | "variable";
};

export function prepareRangeBirthProvenance(
  draft: ConversionBirthDraft, productId: string, now: Date = new Date(), confirmedSolarDate?: string,
): {valid: true; record: RangeBirthProvenance} | {valid: false; error: string} {
  const fail = (error: string) => ({valid:false as const,error});
  if (!draft || draft.rangeOnly !== true || draft.birthTimeKnown !== true)
    return fail("시간대만 아는 입력을 확인해 주세요.");
  const policy = getAnalysisEditionPolicy(productId);
  if (!policy || policy === "DAEUN") return fail("이 상품에는 정확한 출생 시각이 필요해요.");
  const range = BIRTH_TIME_RANGES.find(r => r.id === draft.range);
  if (!range || draft.birthTime !== conversionRangePreviewTime(range.id))
    return fail("선택한 출생 시간대를 다시 확인해 주세요.");
  const validated = validateConversionBirthDraft(draft, productId, now, confirmedSolarDate);
  if (!validated.valid) return fail(validated.error);
  // Check every allowed civil minute, not just the two endpoints: historical
  // time correction and solar-term/day/hour boundaries can change the chart.
  // This describes natal pillars only; it never establishes timing accuracy
  // for daeun, annual/monthly predictions, or paid analysis eligibility.
  let first: string | undefined;
  let variable = false;
  for (const birthTime of getBirthTimeOptions(range.id)) {
    const chart = buildConversionChart({...validated.value,birthTime,birthTimeKnown:true}, productId, now);
    if (!chart) return fail("시간대 전체의 사주 계산을 확인할 수 없어요.");
    const key = JSON.stringify(chart.pillars);
    if (first === undefined) first = key;
    else if (key !== first) variable = true;
  }
  if (first === undefined) return fail("출생 시간대를 다시 확인해 주세요.");
  const value = validated.value;
  return {valid:true,record:{
    version:1,precision:"range",
    original:{birthDate:draft.birthDate,calendarType:draft.calendarType,isLeapMonth:draft.isLeapMonth},
    calculationDate:{birthDate:value.birthDate,calendarType:value.calendarType,isLeapMonth:value.isLeapMonth},
    representation:validated.normalizedFrom?"confirmed-solar":"as-entered",
    range:{id:range.id,startMinute:range.start,endMinute:range.end},
    previewRepresentativeMinute:conversionRangePreviewTime(range.id),
    natalPillarConsistency:variable?"variable":"invariant",
  }};
}
