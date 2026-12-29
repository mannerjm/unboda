import test from 'node:test';
import assert from 'node:assert/strict';
import {planPrivateDay,existingSlotIdentity,verifyReservedEditorial} from './recurring-private-plan.mjs';
import {validateRecurringClaim} from './recurring-render-input.mjs';
const date='2026-12-16';
const jobs=['00:00','08:00','12:00','20:00'].map(slot=>{const e=existingSlotIdentity(date,slot);return {job_key:e.jobKey,scheduled_for:e.scheduledFor,kind:'short-video',topic_key:e.expectedTopic,status:'PENDING',origin:'isolated-staging-only',can_publish:'false',rights_verified:false,editorial_approved:false,has_media:false}});
const history={source:'isolated-staging-review-ledger',truncated:false,items:[]};
const plan=planPrivateDay({date,jobs,history});
function response(e){
 return {state:'PRIVATE_RENDER_CLAIMED_ONCE',renderAllowed:true,publicationAllowed:false,dmAllowed:false,paidGenerationAllowed:false,maxBytes:45000000,
 plan:structuredClone(e),claim:{state:'CLAIMED_NO_AUTOMATIC_RETRY',jobKey:e.jobKey,candidateId:e.candidateId,editorialFingerprint:e.editorialFingerprint,
 objectKey:'teacher-recurring/'+date+'/'+e.jobKey+'.mp4',reservationDigest:'a'.repeat(64),runId:'fixture-test-only',claimedAt:'2026-12-15T12:00:00Z',publicationAllowed:false,dmAllowed:false}};
}
test('four reserved candidates map to distinct canonical render identities, without rendering',()=>{
 const results=plan.entries.map(e=>validateRecurringClaim(response(e)));
 assert.equal(new Set(results.map(x=>x.renderId)).size,4);
 assert.equal(new Set(results.map(x=>x.objectKey)).size,4);
 assert.deepEqual(results.map(x=>x.entry.candidateId),['teacher-v2-05','teacher-v2-10','teacher-v2-15','teacher-v2-12']);
 for(const e of plan.entries)assert.deepEqual(verifyReservedEditorial(e).entry,e);
});
test('reject unclaimed or tampered script, portrait, object and publication flags',()=>{
 const e=plan.entries[0];
 for(const alter of [x=>x.renderAllowed=false,x=>x.plan.narration[1]+=' 변경',x=>x.plan.portrait.sha256='f'.repeat(64),
 x=>x.claim.objectKey='teacher-recovery/teacher-v3-01.mp4',x=>x.claim.publicationAllowed=true,x=>x.plan.paidGenerationAllowed=true,
 x=>x.claim.candidateId='teacher-v2-01',x=>x.claim.state='VERIFIED_PRIVATE_COMPLETE',x=>x.plan.slotKst='08:00']){
 const x=response(e);alter(x);assert.throws(()=>validateRecurringClaim(x));
 }
});
