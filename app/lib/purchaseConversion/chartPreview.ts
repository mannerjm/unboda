import { calculateSaju, lunarToSolar, solarToLunar } from "@fullstackfamily/manseryeok";
import { calculateWeightedElements, type ElementCounts } from "../elements";
import { validateProfileInput, type ProfileInput } from "../profiles/types";
import { getAnalysisEditionPolicy } from "../analysisEditionPolicy";
import { GUEST_BIRTH_DATE_MIN, getGuestBirthDateMax } from "../guestFreeAnalyses/date";
import { isSelectableBirthDate } from "../guestFreeAnalyses/calendarPicker";

export type ConversionChart = {
  birthTimeKnown:boolean;
  pillars: {year:string;month:string;day:string;hour:string|null};
  percentages:ElementCounts;
};
/** Offline natal preview only. Same calendar and weighted element primitives
 * as getSaju, without full paid interpretation, logging, API or DB access.
 * Validated calculation input is required; this is not purchase authorization. */
export function buildConversionChart(input:ProfileInput,productId:string,now:Date=new Date()):ConversionChart|null {
  const policy=getAnalysisEditionPolicy(productId);
  const checked=validateProfileInput(input);
  if(!policy||!checked.valid||typeof checked.value.birthTimeKnown!=="boolean")return null;
  const p=checked.value;
  if(policy==="DAEUN"&&!p.birthTimeKnown)return null;
  try {
    let [y,m,d]=p.birthDate.split("-").map(Number);
    if(p.calendarType==="음력"){
      const {solar}=lunarToSolar(y,m,d,p.isLeapMonth);
      const {lunar}=solarToLunar(solar.year,solar.month,solar.day);
      if(lunar.year!==y||lunar.month!==m||lunar.day!==d||lunar.isLeapMonth!==p.isLeapMonth)return null;
      y=solar.year;m=solar.month;d=solar.day;
    }
    const solarDate=[String(y).padStart(4,"0"),String(m).padStart(2,"0"),String(d).padStart(2,"0")].join("-");
    if(!isSelectableBirthDate(solarDate,GUEST_BIRTH_DATE_MIN,getGuestBirthDateMax(now)))return null;
    const [h,min]=p.birthTime.split(":").map(Number);
    const saju=calculateSaju(y,m,d,h,min);
    const pillars={year:saju.yearPillarHanja,month:saju.monthPillarHanja,day:saju.dayPillarHanja,hour:p.birthTimeKnown?saju.hourPillarHanja??null:null};
    const values=[pillars.year,pillars.month,pillars.day,...(p.birthTimeKnown?[pillars.hour]:[])];
    if(!values.every(v=>typeof v==="string"&&/^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/u.test(v)))return null;
    const elements=calculateWeightedElements(values.map(v=>v![0]),values.map(v=>v![1]));
    if(!Number.isFinite(elements.total)||elements.total<=0||Object.values(elements.percentages).some(v=>!Number.isFinite(v)||v<0||v>100))return null;
    return {birthTimeKnown:p.birthTimeKnown===true,pillars,percentages:elements.percentages};
  }catch{return null;}
}
