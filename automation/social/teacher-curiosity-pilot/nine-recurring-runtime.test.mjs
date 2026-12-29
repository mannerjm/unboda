import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {planPrivateDay,verifyReservedEditorial,inspectNineRuntimeInventory,existingSlotIdentity,readEditorialBatches} from './recurring-private-plan.mjs';
import {NINE_CONTRACT,nineRotationSlots,nineProductIds,nineProduct,nineArchiveHistory,nineExpandedSources,nineExpansionPortraitSource} from './nine-recurring-runtime.mjs';
import {buildNineReservationSql} from './build-nine-reservation-sql.mjs';
const read=n=>JSON.parse(fs.readFileSync(new URL(n,import.meta.url),'utf8'));
const start='2026-12-27',slots=['00:00','08:00','12:00','20:00'];
const date=i=>new Date(Date.parse(start+'T00:00:00Z')+86400000*i).toISOString().slice(0,10);
const jobs=d=>slots.map(slot=>{const e=existingSlotIdentity(d,slot);return {job_key:e.jobKey,scheduled_for:e.scheduledFor,kind:'short-video',status:'PENDING',topic_key:e.expectedTopic,origin:'isolated-staging-only',can_publish:'false',rights_verified:false,editorial_approved:false,has_media:false}});
// Stable fixture uses references to the already consumed canonical scripts,
// never client data, private job identifiers, media, or DB writes.
const consumed=['teacher-future-20261215-career-meeting-thoughts','teacher-future-20261215-relationship-date-planning','teacher-future-20261215-social-decline-request','teacher-future-20261218-career-task-priority','teacher-future-20261218-relationship-date-budget','teacher-future-20261218-social-follow-up','teacher-future-20261219-career-feedback-clarify','teacher-future-20261219-relationship-praise-reception','teacher-future-20261219-social-family-time-boundary','teacher-future-20261220-career-handover-checkpoint','teacher-future-20261220-relationship-disagreement-pause','teacher-v2-05','teacher-v2-09','teacher-v2-10','teacher-v2-12','teacher-v2-13','teacher-v2-15','teacher-v2-16','teacher-v2-17','teacher-v2-21','teacher-v2-22','teacher-v2-24','teacher-v2-25','teacher-v2-27'];
function fixture(){
 const raw=[...read('./editorial-v2.json').episodes,...read('./recurring-fresh-candidates.json').candidates,...readEditorialBatches().flatMap(b=>b.candidates)];
 const productUsage=Object.fromEntries(nineProductIds().map(id=>[id,0]));
 const items=consumed.map(id=>{const e=raw.find(x=>x.id===id);assert.ok(e,id);productUsage[e.productId]++;return {id:e.id,hook:e.hook,narration:[e.hook,e.answer,e.example,e.cta]};});
 return {source:'isolated-staging-review-ledger',truncated:false,items,productUsageComplete:true,productUsage};
}
test('exact nine teachers and 65 product routes, no QA candidate can reenter a new slot',()=>{
 assert.equal(nineProductIds().length,65);assert.equal(nineArchiveHistory().length,5);
 assert.equal(nineProduct('compatibility-romantic').landingPath,'/special-analysis/compatibility/guide/romantic');
 assert.equal(nineProduct('health-energy-recovery').keyword,'생활');
 assert.equal(nineProduct('new-year-fortune').keyword,'신년');
 const p=planPrivateDay({date:start,jobs:jobs(start),history:fixture()});
 assert.equal(p.schemaVersion,2);assert.equal(p.claimsWritten,0);assert.equal(p.renderStarted,false);assert.equal(p.publicationAllowed,false);
 assert.deepEqual(p.entries.map(e=>e.category),['health','growth','business','compatibility']);
 for(const e of p.entries){
  assert.equal(verifyReservedEditorial(e).entry.candidateId,e.candidateId);
  const t=nineExpansionPortraitSource(e.portrait);
  assert.equal(t.sha256,e.portrait.sha256);
  assert.ok(t.path.startsWith('review-assets/recurring-teacher-v3-'));
  for(const change of [{...e,publicationAllowed:true},{...e,landingPath:'/paid-analysis/invalid'},{...e,commentKeyword:'불일치'},{...e,portrait:{...e.portrait,sha256:'0'.repeat(64)}},{...e,candidateId:nineArchiveHistory()[0].id}])assert.throws(()=>verifyReservedEditorial(change));
 }
 assert.equal(nineExpandedSources().length,5);
 assert.throws(()=>planPrivateDay({date:start,jobs:jobs(start),history:{...fixture(),productUsageComplete:false}}),/DURABLE_PRODUCT_USAGE_REQUIRED/);
});
test('seven-day plan consumes 28 unique scripts, nine teachers, lowest product coverage without making a reservation',()=>{
 const h=fixture(),selected=[],used=new Set([...h.items.map(x=>x.id),...nineArchiveHistory().map(x=>x.id)]),products=new Set(),categories=new Set();
 for(let day=0;day<7;day++){
  const d=date(day),p=planPrivateDay({date:d,jobs:jobs(d),history:h});
  assert.equal(p.entries.length,4);assert.deepEqual(p.entries.map(e=>e.category),nineRotationSlots(d).map(x=>x[1]));
  for(const e of p.entries){
   assert.ok(!used.has(e.candidateId),e.candidateId);used.add(e.candidateId);
   assert.equal(verifyReservedEditorial(e).entry.candidateId,e.candidateId);
   assert.equal(e.landingPath,nineProduct(e.productId).landingPath);
   assert.equal(h.productUsage[e.productId]+NINE_CONTRACT.archive.filter(a=>a.productId===e.productId).length,Math.min(...nineProductIds(e.category).map(id=>h.productUsage[id]+NINE_CONTRACT.archive.filter(a=>a.productId===id).length)));
   assert.equal(e.publicationAllowed,false);assert.equal(e.dmAllowed,false);assert.equal(e.paidGenerationAllowed,false);
   products.add(e.productId);categories.add(e.category);selected.push(e);h.productUsage[e.productId]++;h.items.push({id:e.candidateId,hook:e.cover,narration:e.narration});
  }
 }
 assert.equal(selected.length,28);assert.equal(new Set(selected.map(e=>e.candidateId)).size,28);assert.equal(categories.size,9);
 assert.equal(selected.filter(e=>/^teacher-future-2026122[789]-/.test(e.candidateId)).length,16);
 assert.equal(products.size,27);
 assert.equal(inspectNineRuntimeInventory({history:h,date:date(7)}).state,'NINE_PRIVATE_EDITORIAL_INVENTORY_ONLY');
});
test('SQL draft regenerated exactly from canonical contract and preserves service-only private guards',()=>{
 const sql=buildNineReservationSql();
 assert.equal(sql,fs.readFileSync(new URL('./recurring-private-nine-reservation.sql',import.meta.url),'utf8'));
 for(const guard of ['NINE_SCHEMA_DATE_BOUNDARY','NINE_PRODUCT_COVERAGE_DRIFT','NINE_SOURCE_OR_ROUTE_DRIFT','NINE_QA_ALREADY_RENDERED','EXISTING_SLOT_NOT_VACANT','DUPLICATE_OR_OCCUPIED_EDITORIAL','pg_advisory_xact_lock','SECURITY INVOKER','FROM PUBLIC,anon,authenticated','TO service_role'])assert.ok(sql.includes(guard),guard);
 assert.ok(sql.includes("'publicationAllowed',false"));
});
