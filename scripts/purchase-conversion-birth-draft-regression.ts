import assert from "node:assert/strict";
import { lunarToSolar, calculateSaju } from "@fullstackfamily/manseryeok";
import { getSaju } from "../app/lib/manse";
import { prepareConversionBirthRecord } from "../app/lib/purchaseConversion/birthProvenance";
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
     assert(!prepareConversionBirthRecord(draft,"wealth",now).valid);
     assert(!prepareConversionBirthRecord(draft,"wealth",now,"1990-01-01").valid);
     const record=prepareConversionBirthRecord(draft,"wealth",now,solarDate);
     assert(record.valid);
     assert.deepEqual(record.record.original,{birthDate,calendarType:"음력",isLeapMonth:leap});
     assert.equal(record.record.representation,"confirmed-solar");
     assert.equal(record.record.calculationInput.birthDate,solarDate);
     assert.equal(record.record.calculationInput.birthTimeKnown,birthTimeKnown);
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

import {planMemberProfileSelection,planGuestProfileReview} from "../app/lib/purchaseConversion/accountContinuity";
import type {ProfileDto} from "../app/lib/profiles/types";
const fixture = check({});
assert(fixture.valid);
const makeProfile = (n:number, patch:Partial<ProfileDto>={}):ProfileDto => ({...fixture.value,id:"123e4567-e89b-42d3-a456-"+String(n).padStart(12,"0"),createdAt:"2026-01-01",updatedAt:"2026-01-01",...patch});
const self=makeProfile(1),child=makeProfile(2,{relationshipType:"child"}),other=makeProfile(3,{relationshipType:"other"});
const owned=[self,child,other];
const select=(id:string,product="wealth")=>planMemberProfileSelection(owned,id,product);
assert.deepEqual(select(child.id),{kind:"selected",profileId:child.id});
assert.deepEqual(select(makeProfile(99).id),{kind:"blocked",reason:"PROFILE_REQUIRED"});
assert.deepEqual(select("bad"),{kind:"blocked",reason:"PROFILE_REQUIRED"});
assert.deepEqual(select(self.id,"unknown"),{kind:"blocked",reason:"PRODUCT_UNSUPPORTED"});
assert.deepEqual(planMemberProfileSelection([makeProfile(1,{birthTimeKnown:null})],self.id,"wealth"),{kind:"blocked",reason:"BIRTH_TIME_CONFIRMATION_REQUIRED"});
const noonUnknown=makeProfile(4,{birthTime:"12:00",birthTimeKnown:false});
assert.deepEqual(planMemberProfileSelection([noonUnknown],noonUnknown.id,"daeun-current"),{kind:"blocked",reason:"DAEUN_TIME_REQUIRED"});
assert.deepEqual(planGuestProfileReview(owned,{...fixture.value,label:"새 이름"},"wealth"),{kind:"choose-existing",profileIds:[self.id]});
assert.deepEqual(planGuestProfileReview(owned,{...fixture.value,relationshipType:"child"},"wealth"),{kind:"choose-existing",profileIds:[child.id]});
assert.deepEqual(planGuestProfileReview(owned,{...fixture.value,birthDate:"1990-01-02"},"wealth"),{kind:"blocked",reason:"SELF_PROFILE_CONFLICT"});
assert.deepEqual(planGuestProfileReview(owned,{...fixture.value,relationshipType:"parent"},"wealth"),{kind:"new-profile-review"});
assert.deepEqual(planGuestProfileReview([noonUnknown],{...noonUnknown,birthTimeKnown:true},"wealth"),{kind:"blocked",reason:"SELF_PROFILE_CONFLICT"});
assert.deepEqual(planGuestProfileReview(owned,fixture.value,"wealth",{birthDate:"1990-02-30",isLeapMonth:false}),{kind:"blocked",reason:"LUNAR_PROVENANCE_UNRESOLVED"});
const duplicate=makeProfile(5,{relationshipType:"child"});
assert.deepEqual(planGuestProfileReview([child,duplicate],child,"wealth"),{kind:"choose-existing",profileIds:[child.id,duplicate.id]});
assert.deepEqual(planMemberProfileSelection([self,self],self.id,"wealth"),{kind:"blocked",reason:"PROFILE_REQUIRED"});
const full=[self,...Array.from({length:9},(_,i)=>makeProfile(i+10,{relationshipType:"child"}))];
assert.deepEqual(planGuestProfileReview(full,{...fixture.value,relationshipType:"parent"},"wealth"),{kind:"blocked",reason:"PROFILE_LIMIT_REACHED"});
assert.deepEqual(planGuestProfileReview(full,fixture.value,"wealth"),{kind:"choose-existing",profileIds:[self.id]});
console.log("purchase conversion account continuity: PASS synthetic selection, foreign ID exclusion, relationship identity, explicit birth time, duplicate review, self conflict, 10-profile limit and lunar provenance gate");

const entered=prepareConversionBirthRecord(base,"wealth",now);
assert(entered.valid&&entered.record.representation==="as-entered");
assert.deepEqual(entered.record.original,{birthDate:base.birthDate,calendarType:"양력",isLeapMonth:false});
const lunarRecord=prepareConversionBirthRecord({...base,calendarType:"음력",birthDate:"2023-02-01",isLeapMonth:true},"wealth",now);
assert(lunarRecord.valid&&lunarRecord.record.representation==="as-entered");
assert.deepEqual(lunarRecord.record.original,{birthDate:"2023-02-01",calendarType:"음력",isLeapMonth:true});
assert(!prepareConversionBirthRecord({...base,calendarType:"음력",birthDate:"2024-01-01",isLeapMonth:true},"wealth",now).valid);
console.log("purchase conversion birth provenance: PASS original calendar, leap flag, explicit conversion and calculation representation; no persistence");
