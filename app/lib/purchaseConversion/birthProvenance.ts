import { validateConversionBirthDraft, type ConversionBirthDraft } from "./birthDraft";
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
