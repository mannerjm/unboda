import { lunarToSolar, solarToLunar } from "@fullstackfamily/manseryeok";
import { validateProfileInput, type ProfileInput } from "../profiles/types";
import { GUEST_BIRTH_DATE_MIN, getGuestBirthDateMax } from "../guestFreeAnalyses/date";
import { isSelectableBirthDate } from "../guestFreeAnalyses/calendarPicker";
import { getBirthTimeOptions } from "../guestFreeAnalyses/birthTimeRanges";
import { getAnalysisEditionPolicy } from "../analysisEditionPolicy";
export type ConversionBirthDraft=Omit<ProfileInput,"gender"|"birthTimeKnown">&{gender:ProfileInput["gender"]|"";birthTimeKnown:boolean;range:string};
export const emptyConversionBirthDraft=():ConversionBirthDraft=>({label:"",relationshipType:"self",birthDate:"",birthTime:"",birthTimeKnown:true,gender:"",calendarType:"양력",isLeapMonth:false,range:""});
/** Local validation only: not ownership, eligibility or purchase authorization. */
export function validateConversionBirthDraft(draft:ConversionBirthDraft,productId:string,now:Date=new Date(),confirmedSolarDate?:string):
 {valid:true;value:ProfileInput;normalizedFrom?:{birthDate:string;isLeapMonth:boolean}} | {valid:false;error:string;solarConfirmation?:{originalBirthDate:string;isLeapMonth:boolean;solarDate:string}}{
 const fail=(error:string)=>({valid:false as const,error});
 if(!getAnalysisEditionPolicy(productId))return fail("지원하지 않는 분석 상품입니다.");
 if(typeof draft.birthTimeKnown!=="boolean")return fail("출생 시간 확인 여부를 선택해 주세요.");
 const max=getGuestBirthDateMax(now);
 let normalizedSolarDate:string|undefined;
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
     if(!isSelectableBirthDate(draft.birthDate,GUEST_BIRTH_DATE_MIN,"9999-12-31"))normalizedSolarDate=converted;
   }catch{return fail("존재하지 않거나 지원하지 않는 음력 날짜입니다.");}
   // A valid lunar day that cannot fit SQL date requires explicit solar-save confirmation.
 }else if(draft.calendarType!=="양력"||!isSelectableBirthDate(draft.birthDate,GUEST_BIRTH_DATE_MIN,max))return fail("생년월일을 확인해 주세요.");
 if(!draft.birthTimeKnown&&getAnalysisEditionPolicy(productId)==="DAEUN")return fail("대운 분석은 정확한 출생 시간이 필요합니다.");
 if(draft.birthTimeKnown&&!getBirthTimeOptions(draft.range).includes(draft.birthTime))return fail("정확한 출생 시각을 선택하거나 시간 모름을 선택해 주세요.");
 const checked=validateProfileInput({...draft,birthTime:draft.birthTimeKnown?draft.birthTime:"12:00",...(normalizedSolarDate?{birthDate:normalizedSolarDate,calendarType:"양력",isLeapMonth:false}:{})});
 if(!checked.valid)return checked;
 if(normalizedSolarDate){
   if(confirmedSolarDate!==normalizedSolarDate)return {valid:false,error:"입력하신 음력 날짜는 실제로 존재하지만 기존 날짜 저장 형식에는 맞지 않습니다. 같은 날인 양력 날짜로 신규 프로필을 준비할지 확인해 주세요.",solarConfirmation:{originalBirthDate:draft.birthDate,isLeapMonth:draft.isLeapMonth,solarDate:normalizedSolarDate}};
   return {valid:true,value:checked.value,normalizedFrom:{birthDate:draft.birthDate,isLeapMonth:draft.isLeapMonth}};
 }
 return checked;
}
