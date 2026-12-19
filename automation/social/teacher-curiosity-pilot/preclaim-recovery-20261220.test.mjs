import test from 'node:test';
import assert from 'node:assert/strict';
import {RECOVERY_LABEL,RECOVERY_DATE,RECOVERY_DIGEST,RECOVERY_RESERVATIONS,assertRecoveryReservation,assertRecoveryRunEvidence,assertFirstRecoveryRun} from './preclaim-recovery-20261220.mjs';
const reservation=([slot,key,candidateId])=>({entry:{jobKey:key,candidateId},digest:RECOVERY_DIGEST,claim:null,objectKey:`teacher-recurring/${RECOVERY_DATE}/${key}.mp4`});
test('exact immutable four reservations only; a claim, candidate, hash, key, date or unknown claim stops',()=>{
 assert.equal(RECOVERY_LABEL,'recover-recurring-preclaim-20261220-once');
 assert.equal(new Set(RECOVERY_RESERVATIONS.map(x=>x[1])).size,4);
 for(const row of RECOVERY_RESERVATIONS){
  const v=reservation(row), key=row[1];
  assert.equal(assertRecoveryReservation(v,key),v);
  for(const bad of [{...v,claim:{}},{...v,claim:undefined},{...v,digest:'0'.repeat(64)},{...v,objectKey:v.objectKey.replace(RECOVERY_DATE,'2026-12-21')},{...v,entry:{...v.entry,candidateId:'wrong'}},{...v,entry:{...v.entry,jobKey:'0'.repeat(64)}}])
   assert.throws(()=>assertRecoveryReservation(bad,key),/NOT_EXACT_AND_UNCLAIMED/);
  assert.throws(()=>assertRecoveryReservation(v,'0'.repeat(64)),/NOT_EXACT_AND_UNCLAIMED/);
 }
});
const step=(name,conclusion)=>({name,conclusion});
const old={jobs:[{name:'first-reserved-render',status:'completed',conclusion:'failure',steps:[step('Install pinned Apache-2.0 experimental avatar candidate','failure'),step('Install the previously used pinned CPU Korean voice stack','skipped'),...['00:00','08:00','12:00','20:00'].map(s=>step(`Render reserved ${s} KST (one claim, no automatic retry)`,'skipped'))]}]};
const installer={jobs:[{name:'verify-face-install-only',status:'completed',conclusion:'success',steps:[step('Check exact shared installer; no model weights or media','success')]},{name:'first-reserved-render',status:'completed',conclusion:'skipped'}]};
test('historical pre-claim failure is required; installation-only evidence is not rendering',()=>{
 assert.doesNotThrow(()=>assertRecoveryRunEvidence(old,installer));
 for(const index of [0,1,2,3,4,5]){
  const altered=structuredClone(old); altered.jobs[0].steps[index].conclusion='success';
  assert.throws(()=>assertRecoveryRunEvidence(altered,installer),/RUN_EVIDENCE_INVALID/);
 }
 const missing=structuredClone(old);missing.jobs[0].steps.pop();
 assert.throws(()=>assertRecoveryRunEvidence(missing,installer),/RUN_EVIDENCE_INVALID/);
 const bad=structuredClone(installer);bad.jobs[1].conclusion='success';
 assert.throws(()=>assertRecoveryRunEvidence(old,bad),/RUN_EVIDENCE_INVALID/);
});

test('relabel / restarted / missing / truncated history is never eligible',()=>{
 const r={id:123,display_title:`Recurring private render — ${RECOVERY_LABEL}`,run_attempt:1};
 const list={total_count:1,workflow_runs:[r]};
 assert.doesNotThrow(()=>assertFirstRecoveryRun(list,123));
 for(const bad of [{total_count:2,workflow_runs:[r]},{total_count:0,workflow_runs:[]},{total_count:2,workflow_runs:[r,{...r,id:124}]},{total_count:1,workflow_runs:[{...r,run_attempt:2}]}])
  assert.throws(()=>assertFirstRecoveryRun(bad,123),/RECOVERY_/);
 assert.throws(()=>assertFirstRecoveryRun(list,124),/NOT_FIRST_RUN/);
});
