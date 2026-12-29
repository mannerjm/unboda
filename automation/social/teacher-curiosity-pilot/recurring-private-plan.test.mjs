import fs from 'node:fs';
import {buildBatch} from './generate.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {planPrivateDay,existingSlotIdentity,validateFreshEditorialPool,readFreshEditorialPool,validateEditorialBatches,readEditorialBatches,inspectEditorialInventory,preparePrivateRenderManifest,buildStagingHistory} from './recurring-private-plan.mjs';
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

test('dated inventory preserves seed and selects only unused candidates with bounded planner input',()=>{
 const batch={...freshRaw,batchDateKst:'2026-12-16',candidates:[{id:'teacher-future-20261216-money-small-purchases',category:'money',productId:'money-spending-decision',keyword:'돈',hook:'무료 배송 때문에 더 사게 될까?',answer:'배송비를 아끼려다 필요하지 않은 물건까지 장바구니에 넣을 때가 있어요.',example:'배송비 삼천 원을 아끼려고 만 원짜리 물건을 더 담았다면 전체로는 돈을 더 쓴 셈이죠. 필요한 물건만 골라 보세요.',cta:"내가 소비할 때 무엇을 중요하게 생각하는지 궁금하면, 댓글에 '돈' 남겨 주세요."}]};
 const all=validateEditorialBatches(freshRaw,[batch]);
 assert.equal(all.length,5);assert.deepEqual(all.slice(0,4),freshRaw.candidates);
 const e=freshRaw.candidates[0];
 const h={...history,items:[{id:e.id,hook:e.hook,narration:[e.hook,e.answer,e.example,e.cta]}]};
 const inventory=inspectEditorialInventory({history:h,batches:[batch]});
 assert.equal(inventory.allFreshCount,5);
 assert.equal(inventory.incoming.some(x=>x.id===e.id),false);
 assert.ok(inventory.incoming.some(x=>x.id===batch.candidates[0].id));
 assert.equal(inventory.publicationAllowed,false);
 assert.throws(()=>validateEditorialBatches(freshRaw,[batch,batch]),/DATED_EDITORIAL_BATCH_DATE/);
 const copy={...batch,candidates:[{...e,id:'teacher-future-20261216-money-copy'}]};
 assert.throws(()=>validateEditorialBatches(freshRaw,[copy]),/FRESH_EDITORIAL_REPEATS_HISTORY/);
 assert.throws(()=>inspectEditorialInventory({history:{...history,truncated:true},batches:[]}),/INVENTORY_HISTORY_INCOMPLETE/);
 assert.equal(validateEditorialBatches(freshRaw,readEditorialBatches()).length>=4,true);
});

test('render handoff binds reserved day to unique private object keys without starting a render',()=>{
 const planningInput={date,jobs,history};
 const p=planPrivateDay(planningInput);
 const reservedJobs=p.entries.map(e=>({job_key:e.jobKey,kind:'short-video',status:'REVIEW',scheduled_for:e.scheduledFor,
  topic_key:'teacher-v3-recurring:'+e.candidateId,rights_verified:false,editorial_approved:false,media_hash:null,
  content:{origin:'isolated-staging-only',canPublish:false,realMediaReady:false,userApprovalGranted:false,
   teacherV3PlanDigest:'a'.repeat(64),teacherV3Plan:structuredClone(e)}}));
 const renderHistory={source:'isolated-staging-render-ledger',truncated:false,items:[]};
 const storageHistory={source:'unboda-social-private-review',truncated:false,keys:['teacher-recovery/teacher-v3-01.mp4']};
 const input={planningInput,reservedJobs,renderHistory,storageHistory};
 const manifest=preparePrivateRenderManifest(input);
 assert.equal(manifest.entries.length,4);
 assert.equal(new Set(manifest.entries.map(e=>e.objectKey)).size,4);
 assert.deepEqual(preparePrivateRenderManifest(input),manifest);
 assert.ok(manifest.entries.every(e=>e.objectKey==='teacher-recurring/'+date+'/'+e.jobKey+'.mp4'&&e.requiresAtomicClaim&&!e.renderAllowed&&!e.automatedPublicationAllowed&&!e.dmAllowed));
 assert.equal(manifest.renderStarted,false);
 assert.throws(()=>preparePrivateRenderManifest({...input,reservedJobs:reservedJobs.slice(1)}),/SNAPSHOT_INCOMPLETE/);
 assert.throws(()=>preparePrivateRenderManifest({...input,renderHistory:{...renderHistory,truncated:true}}),/SNAPSHOT_INCOMPLETE/);
 const bad=structuredClone(reservedJobs);bad[0].content.teacherV3Plan.narration[1]+=' changed';
 assert.throws(()=>preparePrivateRenderManifest({...input,reservedJobs:bad}),/RESERVATION_DRIFT/);
 const split=structuredClone(reservedJobs);split[0].content.teacherV3PlanDigest='b'.repeat(64);
 assert.throws(()=>preparePrivateRenderManifest({...input,reservedJobs:split}),/DIGEST_MISSING_OR_SPLIT/);
 assert.throws(()=>preparePrivateRenderManifest({...input,storageHistory:{...storageHistory,keys:[manifest.entries[0].objectKey]}}),/RECONCILIATION_REQUIRED/);
 const e=manifest.entries[0];
 assert.throws(()=>preparePrivateRenderManifest({...input,renderHistory:{...renderHistory,items:[{jobKey:'other',candidateId:e.candidateId,editorialFingerprint:e.editorialFingerprint,objectKey:'other'}]}}),/RECONCILIATION_REQUIRED/);
});

test('trusted snapshot retains flat legacy text exactly and accounts for both ledger sources',()=>{
 const old=planPrivateDay({date,jobs,history}).entries[0];
 const flat=old.narration.slice(1,3).join('\\n')+' 다른 마무리입니다.';
 const snapshot={source:'isolated-staging-review-snapshot',truncated:false,editorial_count:1,job_count:1,
 editorial_rows:[{topic_key:'legacy-id',hook:'다른 제목입니다?',narration_draft:flat,source:'reference_template_only'}],
 job_rows:[{topic_key:'older-job',has_media:false,plan:null,storyboard:{topicKey:'older-job',hook:'저녁에 걷는 이유?',narrationDraft:['저녁에 걷는 이유?','산책은 좋아요.','오늘 걸었어요.','내일도 걸어요.']}}]};
 const h=buildStagingHistory(snapshot);
 assert.deepEqual(h.sourceCounts,{editorial:1,jobs:1,legacyFlat:1});
 assert.equal(h.items[0].legacyText,flat);assert.equal(h.items[0].narration,undefined);assert.equal(h.items[1].id,'older-job');
 assert.ok(!planPrivateDay({date,jobs,history:h}).entries.some(x=>x.candidateId===old.candidateId));
 assert.throws(()=>buildStagingHistory({...snapshot,editorial_count:2}),/SNAPSHOT_INCOMPLETE/);
 assert.throws(()=>buildStagingHistory({...snapshot,truncated:true}),/SNAPSHOT_INCOMPLETE/);
 assert.throws(()=>buildStagingHistory({...snapshot,editorial_rows:[{...snapshot.editorial_rows[0],source:'unknown'}]}),/UNKNOWN_STAGING_EDITORIAL_SOURCE/);
 assert.throws(()=>buildStagingHistory({...snapshot,job_rows:[{...snapshot.job_rows[0],storyboard:null}]}),/STORYBOARD_MISSING/);
});
test('structured recurring history preserves candidate identity and rejects mismatched copies',()=>{
 const e=planPrivateDay({date,jobs,history}).entries[0],topic='teacher-v3-recurring:'+e.candidateId;
 const snapshot={source:'isolated-staging-review-snapshot',truncated:false,editorial_count:1,job_count:1,
 editorial_rows:[{topic_key:topic,hook:e.cover,narration_draft:JSON.stringify(e.narration),source:'teacher-v3-private-plan-only'}],
 job_rows:[{topic_key:topic,has_media:false,plan:e,storyboard:{topicKey:topic,hook:e.cover,narrationDraft:e.narration}}]};
 const h=buildStagingHistory(snapshot);assert.equal(h.items.length,2);assert.ok(h.items.every(x=>x.id===e.candidateId));
 assert.ok(!planPrivateDay({date,jobs,history:h}).entries.some(x=>x.candidateId===e.candidateId));
 const bad=structuredClone(snapshot);bad.job_rows[0].storyboard.narrationDraft=['다른 제목?','다른 내용','다른 예시','다른 끝'];
 assert.throws(()=>buildStagingHistory(bad),/PLAN_DRIFT/);
});
