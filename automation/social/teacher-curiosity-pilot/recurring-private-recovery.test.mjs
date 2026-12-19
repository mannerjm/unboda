import test from 'node:test';
import assert from 'node:assert/strict';
import {existingSlotIdentity,resolveReservedRenderDate,validateReservedDayGate} from './recurring-private-plan.mjs';
const now=Date.parse('2026-12-18T09:00:00+09:00');
test('existing reserved day can be checked after its KST date, without changing identity',()=>{
 assert.equal(resolveReservedRenderDate('render-recurring-day-20261217-once',now),'2026-12-17');
 assert.equal(resolveReservedRenderDate('render-recurring-day-20261219-once',now),'2026-12-19');
 for(const label of ['render-recurring-day-20261216-once','render-recurring-day-20261220-once','render-recurring-day-20261299-once','render-recurring-day-20261217-once-extra','plan-recurring-day-20261217-once']){
 assert.throws(()=>resolveReservedRenderDate(label,now));
 }
});
test('trusted gate must prove complete earlier reserved day, exact target and locked publication',()=>{
 const date='2026-12-19',gate={state:'PRIVATE_RESERVED_DAY_READY',date,previousReservedDate:'2026-12-17',previousComplete:4,calendarGapDays:1,publicationAllowed:false,dmAllowed:false};
 assert.equal(validateReservedDayGate(gate,date),gate);
 for(const patch of [{previousComplete:3},{previousReservedDate:'2026-12-19'},{publicationAllowed:true},{dmAllowed:true},{calendarGapDays:0},{date:'2026-12-18'},{state:'PRIVATE_RESERVATION_READ'}]){
 assert.throws(()=>validateReservedDayGate({...gate,...patch},date));
 }
});

import {RECOVERY_LABEL,RECOVERY_DATE,RECOVERY_RESERVATIONS} from './preclaim-recovery-20261220.mjs';
test('only the fixed recovery label resolves to the canonical original keys',()=>{
 const now=Date.parse('2026-12-19T00:40:00Z');
 assert.equal(resolveReservedRenderDate(RECOVERY_LABEL,now),RECOVERY_DATE);
 for(const [slot,key] of RECOVERY_RESERVATIONS)assert.equal(existingSlotIdentity(RECOVERY_DATE,slot).jobKey,key);
 for(const label of [RECOVERY_LABEL.replace('20261220','20261221'),RECOVERY_LABEL+'-retry'])assert.throws(()=>resolveReservedRenderDate(label,now),/EXACT_DAILY_LABEL_REQUIRED/);
});
