import fs from 'node:fs';
import {buildBatch} from './generate.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {planPrivateDay,existingSlotIdentity,validateFreshEditorialPool,readFreshEditorialPool} from './recurring-private-plan.mjs';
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

const freshRaw=JSON.parse(fs.readFileSync(new URL('./recurring-fresh-candidates.json',import.meta.url),'utf8'));
test('fresh editorial supply is distinct from all historical scripts and accepts the four supported categories',()=>{
 const fresh=readFreshEditorialPool();
 assert.equal(fresh.length,4);
 assert.equal(new Set(fresh.map(e=>e.category)).size,4);
 const used=Array.from({length:7},(_,day)=>buildBatch(day)).flat().map(x=>({id:x.id,hook:x.cover,narration:x.narration}));
 const p=planPrivateDay({date,jobs,history:{...history,items:used},incoming:fresh});
 assert.deepEqual(p.entries.map(x=>x.candidateId),fresh.map(x=>x.id));
 assert.ok(p.entries.every(x=>x.sourceKind==='incoming-unverified-editorial'&&!x.publicationAllowed&&!x.dmAllowed&&!x.paidGenerationAllowed));
 assert.throws(()=>planPrivateDay({date,jobs,history:{...history,items:[...used,...p.entries.map(x=>({id:x.candidateId,hook:x.cover,narration:x.narration}))]},incoming:fresh}),/FRESH_FOUR_TOPIC_BATCH_UNAVAILABLE/);
});
test('new IDs cannot disguise used or queued script text, and unsafe source flags are rejected',()=>{
 const e=freshRaw.candidates[0],old=buildBatch(1)[0];
 const copied={...e,id:'teacher-future-changed-id-001',hook:old.cover,answer:old.narration[1],example:old.narration[2],cta:old.narration[3],productId:old.productId};
 assert.throws(()=>validateFreshEditorialPool({...freshRaw,candidates:[copied]}),/FRESH_EDITORIAL_REPEATS_HISTORY/);
 assert.throws(()=>validateFreshEditorialPool({...freshRaw,candidates:[e,{...e,id:'teacher-future-changed-id-002'}]}),/FRESH_EDITORIAL_REPEATS_HISTORY/);
 assert.throws(()=>validateFreshEditorialPool({...freshRaw,publicationAllowed:true}),/FRESH_EDITORIAL_POOL_CONTRACT/);
 assert.throws(()=>validateFreshEditorialPool(freshRaw,[{id:'other-id',hook:e.hook,narration:[e.hook,e.answer,e.example,e.cta]}]),/FRESH_EDITORIAL_REPEATS_HISTORY/);
});
