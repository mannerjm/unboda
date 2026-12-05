import { validateProfileInput, type ProfileInput } from "../profiles/types";
import { GUEST_BIRTH_DATE_MIN, getGuestBirthDateMax } from "../guestFreeAnalyses/date";
import { isSelectableBirthDate } from "../guestFreeAnalyses/calendarPicker";
import { getBirthTimeOptions } from "../guestFreeAnalyses/birthTimeRanges";
import { getAnalysisEditionPolicy } from "../analysisEditionPolicy";
export type ConversionBirthDraft=Omit<ProfileInput,"gender"|"birthTimeKnown">&{gender:ProfileInput["gender"]|"";birthTimeKnown:boolean;range:string};
export const emptyConversionBirthDraft=():ConversionBirthDraft=>({label:"",relationshipType:"self",birthDate:"",birthTime:"",birthTimeKnown:true,gender:"",calendarType:"양력",isLeapMonth:false,range:""});
/** Format validation only: not profile ownership, lunar conversion, eligibility or purchase authorization. */
export function validateConversionBirthDraft(draft:ConversionBirthDraft,productId:string,now:Date=new Date()){
 const fail=(error:string)=>({valid:false as const,error});
 if(!isSelectableBirthDate(draft.birthDate,GUEST_BIRTH_DATE_MIN,getGuestBirthDateMax(now)))return fail("생년월일을 확인해 주세요.");
 if(!draft.birthTimeKnown&&getAnalysisEditionPolicy(productId)==="DAEUN")return fail("대운 분석은 정확한 출생 시간이 필요합니다.");
 if(draft.birthTimeKnown&&!getBirthTimeOptions(draft.range).includes(draft.birthTime))return fail("정확한 출생 시각을 선택하거나 시간 모름을 선택해 주세요.");
 return validateProfileInput({...draft,birthTime:draft.birthTimeKnown?draft.birthTime:"12:00"});
}
