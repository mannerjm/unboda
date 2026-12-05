import { lunarToSolar } from "@fullstackfamily/manseryeok";
import { parseAnchorDate } from "../analysisReferencePeriod";

// Editorial schedule, never a claim about popularity or purchases.
export const MONTHLY_STORE_PRODUCTS: Readonly<Record<number, readonly string[]>> = {
  1:["new-year-fortune","yearly-current","wealth","career","money-saving-discipline","business-startup-readiness"],
  2:["compatibility-romantic","relationship","study-learning-strategy","study-focus-routine","relationship-friendship","relationship-marriage"],
  3:["study-learning-strategy","career-job-fit","career-workplace-adaptation","social-network-expansion","study-focus-routine","study-exam-preparation"],
  4:["career-job-change","career","career-workplace-relationships","career-specialization","money-income-stability","social-conflict"],
  5:["compatibility-family-parent-child","compatibility-romantic","relationship-family-role","money-shared-finance","money-spending-decision","relationship-friendship"],
  6:["wealth","money-saving-discipline","money-wealth-accumulation","money-leak-risk","business-expansion-control","money-income-stability"],
  7:["yearly-current","monthly-next","business-startup-readiness","career-promotion-readiness","business-expansion-control","career"],
  8:["health-energy-recovery","relationship","health-sleep-rhythm","health-stress-regulation","compatibility-romantic","health-burnout-risk"],
  9:["compatibility-family-parent-child","wealth","relationship-family-role","career-job-fit","career-job-change","money-spending-decision"],
  10:["study-exam-preparation","study-learning-strategy","study-focus-routine","study-credential-decision","career-specialization","career-job-fit"],
  11:["study-exam-preparation","new-year-fortune","career-job-fit","study-credential-decision","money-saving-discipline","monthly-next"],
  12:["new-year-fortune","wealth","compatibility-romantic","career","money-saving-discipline","business-startup-readiness"],
};
export const STORE_EVERGREEN_IDS=["wealth","relationship","career","compatibility-romantic","yearly-current","study-learning-strategy","business-startup-readiness","health-energy-recovery"] as const;

// Dates officially announced by the Ministry of Education (calendar year of exam).
// Future unannounced years use the November preparation campaign, not an invented exam date.
const CSAT_DATES:Readonly<Record<number,string>>={2026:"2026-11-19",2027:"2027-11-18",2028:"2028-11-16"};
function dayNumber(date:string):number{
  const {year,month,day}=parseAnchorDate(date);
  return Date.UTC(year,month-1,day)/86400000;
}
function lunarHoliday(year:number,month:number,day:number):string|undefined{
  // Korean official calendar: 2027 Lunar New Year differs from Chinese calendar.
  if(year===2027)return month===1?"2027-02-07":"2027-09-15";
  try{
    const {solar}=lunarToSolar(year,month,day,false);
    return [solar.year,String(solar.month).padStart(2,"0"),String(solar.day).padStart(2,"0")].join("-");
  }catch{return undefined;}
}
function within(anchor:string,date:string|undefined,before:number,after:number):boolean{
  if(!date)return false;
  const delta=dayNumber(anchor)-dayNumber(date);
  return delta>=-before&&delta<=after;
}
export function getStoreSeason(anchor:string):{campaign:string;priority:readonly string[]}{
  const {year,month,day}=parseAnchorDate(anchor);
  const base=MONTHLY_STORE_PRODUCTS[month];
  let campaign="monthly-"+month;
  let featured:readonly string[]=[];
  if(within(anchor,lunarHoliday(year,1,1),10,3)){
    campaign="seollal";featured=["new-year-fortune","compatibility-family-parent-child","relationship-family-role","wealth"];
  }else if(within(anchor,lunarHoliday(year,8,15),10,3)){
    campaign="chuseok";featured=["compatibility-family-parent-child","relationship-family-role","compatibility-family-siblings","wealth"];
  }else if(within(anchor,CSAT_DATES[year],21,7)){
    campaign="csat";featured=["study-exam-preparation","study-focus-routine","study-learning-strategy","career-job-fit"];
  }else if((month===2&&day>=8&&day<=16)||(month===3&&day>=8&&day<=16)){
    campaign=month===2?"valentine":"white-day";featured=["compatibility-romantic","relationship","relationship-new-connection"];
  }else if((month===2&&day>=20)||(month===3&&day<=7)){
    campaign="school-start";featured=["study-learning-strategy","study-focus-routine","career-workplace-adaptation"];
  }else if(month===5&&day<=15){
    campaign="family-month";featured=["compatibility-family-parent-child","relationship-family-role","compatibility-romantic"];
  }else if((month===6&&day>=24)||(month===7&&day<=7)){
    campaign="half-year";featured=["wealth","yearly-current","monthly-next","career"];
  }else if(month===12&&day>=18&&day<=27){
    campaign="christmas";featured=["new-year-fortune","compatibility-romantic","relationship","relationship-current"];
  }
  return {campaign,priority:[...new Set([...featured,...base])]};
}

/** Exactly six eligible seasonal selections, then two distinct evergreen selections.
 * Additional known products are a deterministic fallback, never a fake ranking. */
export function selectSeasonalStoreIds(anchor:string,eligible:(id:string)=>boolean,fallback:readonly string[]):string[]{
  const selected:string[]=[];
  const append=(ids:readonly string[],target:number)=>{
    for(const id of ids){if(selected.length>=target)break;if(!selected.includes(id)&&eligible(id))selected.push(id);}
  };
  append(getStoreSeason(anchor).priority,6);
  append(fallback,6);
  append(STORE_EVERGREEN_IDS,8);
  append(fallback,8);
  return selected;
}
