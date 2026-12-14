import test from 'node:test';
import assert from 'node:assert/strict';
import {planPrivateDay,existingSlotIdentity} from './recurring-private-plan.mjs';
const date='2026-12-15',slots=['00:00','08:00','12:00','20:00'];
const jobs=slots.map(slot=>{const k=existingSlotIdentity(date,slot);return {job_key:k.jobKey,scheduled_for:k.scheduledFor,kind:'short-video',topic_key:k.expectedTopic,status:'PENDING',origin:'isolated-staging-only',can_publish:'false',rights_verified:false,editorial_approved:false,has_media:false}});
const history={source:'isolated-staging-review-ledger',truncated:false,items:[]};
test('matches existing KST slot job keys and reuses only four unused supported scripts',()=>{
 const p=planPrivateDay({date,jobs,history});
 assert.equal(p.entries.length,4);assert.equal(p.entries[0].jobKey,'4ec85bcea7847306479f2093a36366443b5eb85938af5cf4ee5665a888b97aff');
 assert.deepEqual(p.entries.map(x=>x.candidateId),['teacher-v2-05','teacher-v2-10','teacher-v2-15','teacher-v2-12']);
 assert.deepEqual(p.entries.map(x=>x.commentKeyword),['돈','연애','직장','사람']);
 assert.equal(new Set(p.entries.map(x=>x.portrait.sha256)).size,4);
 assert.equal(p.publicHistoryVerified,false);assert.equal(p.claimsWritten,0);assert.equal(p.publicationAllowed,false);
 for(const x of p.entries)assert.equal(x.publicationAllowed||x.dmAllowed||x.paidGenerationAllowed,false);
});
test('fails closed for missing or occupied slots, invalid dates and truncated history',()=>{
 for(const bad of [jobs.slice(1),[...jobs,jobs[0]],jobs.map((j,i)=>i?j:{...j,status:'REVIEW'}),jobs.map((j,i)=>i?j:{...j,job_key:'x'}),jobs.map((j,i)=>i?j:{...j,can_publish:'true'})])assert.throws(()=>planPrivateDay({date,jobs:bad,history}));
 assert.throws(()=>planPrivateDay({date,jobs,history:{...history,truncated:true}}));
 assert.throws(()=>existingSlotIdentity('2026-02-30','00:00'));
});
test('used hooks, changed IDs and script body repeats are excluded, no rollover',()=>{
 const first=planPrivateDay({date,jobs,history});
 const h={...history,items:first.entries.map(x=>({id:'different-id',hook:x.cover,narration:x.narration}))};
 const second=planPrivateDay({date,jobs,history:h});
 assert.equal(first.entries.some(x=>second.entries.some(y=>y.candidateId===x.candidateId)),false);
 assert.throws(()=>planPrivateDay({date,jobs,history:{...h,items:[...h.items,...second.entries.map(x=>({id:x.candidateId,hook:x.cover,narration:x.narration}))]}}),/FRESH_FOUR_TOPIC_BATCH_UNAVAILABLE/);
});
test('does not accept unsupported teachers or unvalidated fresh scripts',()=>{
 assert.throws(()=>planPrivateDay({date,jobs,history,incoming:[{id:'teacher-future-example01',category:'business'}]}),/UNSUPPORTED_FRESH_CANDIDATE/);
 assert.throws(()=>planPrivateDay({date,jobs,history,incoming:[{id:'teacher-future-example02',category:'money',productId:'not-saleable'}]}),/INVALID_TEACHER_OR_PRODUCT/);
});
