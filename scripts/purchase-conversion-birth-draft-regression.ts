import assert from "node:assert/strict";
import { lunarToSolar, calculateSaju } from "@fullstackfamily/manseryeok";
import { getSaju } from "../app/lib/manse";
import { emptyConversionBirthDraft,validateConversionBirthDraft } from "../app/lib/purchaseConversion/birthDraft";
import { BIRTH_TIME_RANGES,getBirthTimeOptions } from "../app/lib/guestFreeAnalyses/birthTimeRanges";
const now=new Date("2026-12-05T12:00:00Z");
const base={...emptyConversionBirthDraft(),label:"테스트",gender:"남성" as const,birthDate:"1990-01-01",range:"early-zi",birthTime:"00:00"};
const check=(patch:Partial<typeof base>)=>validateConversionBirthDraft({...base,...patch},"wealth",now);
assert(check({}).valid);
for(const birthDate of ["","1899-12-31","2026-12-06","2023-02-29","1990-13-01"])assert(!check({birthDate}).valid,birthDate);
assert(check({birthDate:"2000-02-29"}).valid);
assert(!check({label:" "}).valid);assert(!check({birthTime:"01:31"}).valid);assert(!check({birthTime:""}).valid);assert(!check({isLeapMonth:true}).valid);
const unknown=check({birthTimeKnown:false,birthTime:"",range:""});assert(unknown.valid&&unknown.value.birthTime==="12:00"&&unknown.value.birthTimeKnown===false);
for(const group of BIRTH_TIME_RANGES)for(const birthTime of getBirthTimeOptions(group.id))assert(check({range:group.id,birthTime}).valid,birthTime);
assert(check({calendarType:"음력",birthDate:"2024-01-01"}).valid);
assert(check({calendarType:"음력",birthDate:"2023-02-01",isLeapMonth:true}).valid);
assert(!check({calendarType:"음력",birthDate:"2024-01-01",isLeapMonth:true}).valid);
assert(!check({calendarType:"음력",birthDate:"2024-01-31"}).valid);
assert(!check({calendarType:"음력",birthDate:"2026-12-05"}).valid);
assert(!validateConversionBirthDraft({...base,birthTimeKnown:false,birthTime:"",range:""},"daeun-current",now).valid);
assert(!validateConversionBirthDraft(base,"unknown",now).valid);
console.log("purchase conversion birth draft: PASS 1440 civil minutes, solar bounds, lunar round-trip, leap month, unknown-time and DAEUN gate");

let convertedCases=0;
for(let year=1990;year<=2025;year++){
 for(const leap of [false,true]){
  for(const day of [29,30]){
   const birthDate=year+"-02-"+day;
   const raw={...base,calendarType:"음력" as const,birthDate,isLeapMonth:leap};
   const pending=validateConversionBirthDraft(raw,"wealth",now);
   if(pending.valid||!pending.solarConfirmation)continue;
   const solarDate=pending.solarConfirmation.solarDate;
   assert.equal(pending.solarConfirmation.originalBirthDate,birthDate);
   assert(!validateConversionBirthDraft(raw,"wealth",now,"1990-01-01").valid);
   for(const [birthTime,birthTimeKnown,range] of [["00:00",true,"early-zi"],["",false,""]] as const){
     const draft={...raw,birthTime,birthTimeKnown,range};
     const accepted=validateConversionBirthDraft(draft,"wealth",now,solarDate);
     assert(accepted.valid);assert.equal(accepted.value.birthDate,solarDate);
     assert.equal(accepted.value.calendarType,"양력");assert.equal(accepted.value.isLeapMonth,false);
     assert.deepEqual(accepted.normalizedFrom,{birthDate,isLeapMonth:leap});
     const clock=birthTimeKnown?birthTime:"12:00";
     const [y,m,d]=birthDate.split("-").map(Number);
     const {solar}=lunarToSolar(y,m,d,leap);
     const [hour,minute]=clock.split(":").map(Number);
     const a=calculateSaju(solar.year,solar.month,solar.day,hour,minute);
     const b=getSaju(solarDate,clock,"양력","평달","남성","2026-12-05",birthTimeKnown);
     for(const k of ["yearPillarHanja","monthPillarHanja","dayPillarHanja"] as const)assert.equal(a[k],b[k],birthDate+" "+k);
     if(birthTimeKnown)assert.equal(a.hourPillarHanja,b.hourPillarHanja,birthDate+" hourPillarHanja");
     else assert(b.hourPillarHanja===undefined||b.hourPillarHanja==="",birthDate+" unknown hour must be absent");
     if(!birthTimeKnown)assert(!b.hourPillarHanja);
     convertedCases++;
   }
  }
 }
}
assert(convertedCases>0,"must exercise real valid lunar dates that cannot fit SQL date");
console.log("purchase conversion lunar storage bridge: PASS "+convertedCases+" chart equivalence cases with explicit confirmation");
