import { lunarToSolar, solarToLunar } from "@fullstackfamily/manseryeok";
import { validateProfileInput, type ProfileInput } from "../profiles/types";
import { GUEST_BIRTH_DATE_MIN, getGuestBirthDateMax } from "../guestFreeAnalyses/date";
import { isSelectableBirthDate } from "../guestFreeAnalyses/calendarPicker";
import { BIRTH_TIME_RANGES,getBirthTimeOptions } from "../guestFreeAnalyses/birthTimeRanges";
import { getAnalysisEditionPolicy } from "../analysisEditionPolicy";
export type ConversionBirthDraft=Omit<ProfileInput,"gender"|"birthTimeKnown">&{gender:ProfileInput["gender"]|"";birthTimeKnown:boolean;range:string;rangeOnly?:boolean};
export const emptyConversionBirthDraft=():ConversionBirthDraft=>({label:"",relationshipType:"self",birthDate:"",birthTime:"",birthTimeKnown:true,gender:"",calendarType:"양력",isLeapMonth:false,range:""});
/** Local validation only: not ownership, eligibility or purchase authorization. */
export function validateConversionBirthDraft(draft:ConversionBirthDraft,productId:string,now:Date=new Date(),confirmedSolarDate?:string):
 {valid:true;value:ProfileInput;normalizedFrom?:{birthDate:string;isLeapMonth:boolean}} | {valid:false;error:string;solarConfirmation?:{originalBirthDate:string;isLeapMonth:boolean;solarDate:string}}{
 const fail=(error:string)=>({valid:false as const,error});
 if(!getAnalysisEditionPolicy(productId))return fail("지금은 이 상품을 볼 수 없어요.");
 if(draft.rangeOnly===true)return fail("정확한 시 · 분을 입력해 주세요.");
 if(typeof draft.birthTimeKnown!=="boolean")return fail("태어난 시간을 아는지 골라 주세요.");
 const max=getGuestBirthDateMax(now);
 let normalizedSolarDate:string|undefined;
 if(draft.calendarType==="음력"){
   if(!/^\d{4}-\d{2}-\d{2}$/.test(draft.birthDate))return fail("음력 생년월일을 선택해 주세요.");
   const [y,m,d]=draft.birthDate.split("-").map(Number);
   if(y<1900||y>Number(max.slice(0,4))||m<1||m>12||d<1||d>30||typeof draft.isLeapMonth!=="boolean")return fail("음력 생년월일을 확인해 주세요.");
   try{
     const {solar}=lunarToSolar(y,m,d,draft.isLeapMonth);
     const {lunar}=solarToLunar(solar.year,solar.month,solar.day);
     if(lunar.year!==y||lunar.month!==m||lunar.day!==d||lunar.isLeapMonth!==draft.isLeapMonth)return fail("음력 생일이나 윤달이 맞지 않아요. 다시 확인해 주세요.");
     const converted=[String(solar.year).padStart(4,"0"),String(solar.month).padStart(2,"0"),String(solar.day).padStart(2,"0")].join("-");
     if(!isSelectableBirthDate(converted,GUEST_BIRTH_DATE_MIN,max))return fail("이 생일로는 사주를 볼 수 없어요. 생일을 다시 확인해 주세요.");
     if(!isSelectableBirthDate(draft.birthDate,GUEST_BIRTH_DATE_MIN,"9999-12-31"))normalizedSolarDate=converted;
   }catch{return fail("이 음력 날짜로는 사주를 볼 수 없어요. 생일을 다시 확인해 주세요.");}
   // A valid lunar day that cannot fit SQL date requires explicit solar-save confirmation.
 }else if(draft.calendarType!=="양력"||!isSelectableBirthDate(draft.birthDate,GUEST_BIRTH_DATE_MIN,max))return fail("생년월일을 확인해 주세요.");
 if(!draft.birthTimeKnown&&getAnalysisEditionPolicy(productId)==="DAEUN")return fail("이 상품은 정확히 몇 시에 태어났는지 알아야 볼 수 있어요.");
 if(draft.birthTimeKnown&&(!/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.birthTime)||(draft.range!==""&&!getBirthTimeOptions(draft.range).includes(draft.birthTime))))return fail("태어난 시각을 시(00~23), 분(00~59)으로 정확히 입력해 주세요. 모르면 ‘태어난 시간 모름’을 골라 주세요.");
 const checked=validateProfileInput({...draft,birthTime:draft.birthTimeKnown?draft.birthTime:"12:00",...(normalizedSolarDate?{birthDate:normalizedSolarDate,calendarType:"양력",isLeapMonth:false}:{})});
 if(!checked.valid)return checked;
 if(normalizedSolarDate){
   if(confirmedSolarDate!==normalizedSolarDate)return {valid:false,error:"입력한 음력 생일은 맞아요. 저장하려면 같은 날의 양력 생일을 써야 해요. 아래 날짜를 확인해 주세요.",solarConfirmation:{originalBirthDate:draft.birthDate,isLeapMonth:draft.isLeapMonth,solarDate:normalizedSolarDate}};
   return {valid:true,value:checked.value,normalizedFrom:{birthDate:draft.birthDate,isLeapMonth:draft.isLeapMonth}};
 }
 return checked;
}

/** Representative minute for preview only, never a verified exact birth time. */
export function conversionRangePreviewTime(id:string):string{
 const range=BIRTH_TIME_RANGES.find(r=>r.id===id);
 if(!range)return "";
 const minute=Math.floor((range.start+range.end)/2);
 return String(Math.floor(minute/60)).padStart(2,"0")+":"+String(minute%60).padStart(2,"0");
}
