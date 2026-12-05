import { lunarToSolar, solarToLunar } from "@fullstackfamily/manseryeok";
import { validateProfileInput, type ProfileInput } from "../profiles/types";
import { GUEST_BIRTH_DATE_MIN, getGuestBirthDateMax } from "../guestFreeAnalyses/date";
import { isSelectableBirthDate } from "../guestFreeAnalyses/calendarPicker";
import { getBirthTimeOptions } from "../guestFreeAnalyses/birthTimeRanges";
import { getAnalysisEditionPolicy } from "../analysisEditionPolicy";
export type ConversionBirthDraft=Omit<ProfileInput,"gender"|"birthTimeKnown">&{gender:ProfileInput["gender"]|"";birthTimeKnown:boolean;range:string};
export const emptyConversionBirthDraft=():ConversionBirthDraft=>({label:"",relationshipType:"self",birthDate:"",birthTime:"",birthTimeKnown:true,gender:"",calendarType:"양력",isLeapMonth:false,range:""});
/** Local validation only: not ownership, eligibility or purchase authorization. */
export function validateConversionBirthDraft(draft:ConversionBirthDraft,productId:string,now:Date=new Date()){
 const fail=(error:string)=>({valid:false as const,error});
 if(!getAnalysisEditionPolicy(productId))return fail("지원하지 않는 분석 상품입니다.");
 if(typeof draft.birthTimeKnown!=="boolean")return fail("출생 시간 확인 여부를 선택해 주세요.");
 const max=getGuestBirthDateMax(now);
 if(draft.calendarType==="음력"){
   if(!/^\d{4}-\d{2}-\d{2}$/.test(draft.birthDate))return fail("음력 생년월일을 선택해 주세요.");
   const [y,m,d]=draft.birthDate.split("-").map(Number);
   if(y<1900||y>Number(max.slice(0,4))||m<1||m>12||d<1||d>30||typeof draft.isLeapMonth!=="boolean")return fail("음력 생년월일을 확인해 주세요.");
   try{
     const {solar}=lunarToSolar(y,m,d,draft.isLeapMonth);
     const {lunar}=solarToLunar(solar.year,solar.month,solar.day);
     if(lunar.year!==y||lunar.month!==m||lunar.day!==d||lunar.isLeapMonth!==draft.isLeapMonth)return fail("존재하지 않는 음력 날짜 또는 윤달입니다.");
     const converted=[String(solar.year).padStart(4,"0"),String(solar.month).padStart(2,"0"),String(solar.day).padStart(2,"0")].join("-");
     if(!isSelectableBirthDate(converted,GUEST_BIRTH_DATE_MIN,max))return fail("출생 날짜가 지원 범위를 벗어났습니다.");
   }catch{return fail("존재하지 않거나 지원하지 않는 음력 날짜입니다.");}
   // Existing ProfileInput validator/storage contract still assumes Gregorian
   // dates. Never silently normalize or substitute a valid lunar date.
   if(!isSelectableBirthDate(draft.birthDate,GUEST_BIRTH_DATE_MIN,"9999-12-31"))return fail("이 음력 날짜는 현재 프로필 저장 형식과 호환되지 않습니다. 날짜를 바꾸지 말고 이용을 중단해 주세요.");
 }else if(draft.calendarType!=="양력"||!isSelectableBirthDate(draft.birthDate,GUEST_BIRTH_DATE_MIN,max))return fail("생년월일을 확인해 주세요.");
 if(!draft.birthTimeKnown&&getAnalysisEditionPolicy(productId)==="DAEUN")return fail("대운 분석은 정확한 출생 시간이 필요합니다.");
 if(draft.birthTimeKnown&&!getBirthTimeOptions(draft.range).includes(draft.birthTime))return fail("정확한 출생 시각을 선택하거나 시간 모름을 선택해 주세요.");
 return validateProfileInput({...draft,birthTime:draft.birthTimeKnown?draft.birthTime:"12:00"});
}
