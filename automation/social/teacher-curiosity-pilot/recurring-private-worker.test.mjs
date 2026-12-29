import test from 'node:test';
import assert from 'node:assert/strict';
import {existingSlotIdentity,planPrivateDay} from './recurring-private-plan.mjs';
import {validateReadback,makeCompletionEvidence,validateCompletedPredecessor} from './recurring-private-worker.mjs';
import {recurringObjectPath} from './recovery-private-transfer.mjs';
const date='2026-12-16', jobs=['00:00','08:00','12:00','20:00'].map(slot=>{const e=existingSlotIdentity(date,slot);return {job_key:e.jobKey,scheduled_for:e.scheduledFor,kind:'short-video',topic_key:e.expectedTopic,status:'PENDING',origin:'isolated-staging-only',can_publish:'false',rights_verified:false,editorial_approved:false,has_media:false}});
const entry=planPrivateDay({date,jobs,history:{source:'isolated-staging-review-ledger',truncated:false,items:[]}}).entries[0];
test('only a canonical private reservation and unique recurring storage scope is accepted',()=>{
 const row={state:'PRIVATE_RESERVATION_READ',plan:entry,reservationDigest:'a'.repeat(64),claim:null,publicationAllowed:false};
 const v=validateReadback(row,entry.jobKey);
 assert.ok(recurringObjectPath(v.objectKey).endsWith(v.objectKey));
 for(const k of ['teacher-recovery/teacher-v3-01.mp4','teacher-recurring/../'+entry.jobKey+'.mp4',v.objectKey+'?x=1'])assert.throws(()=>recurringObjectPath(k));
 assert.throws(()=>validateReadback({...row,publicationAllowed:true},entry.jobKey));
 assert.throws(()=>validateReadback(row,'b'.repeat(64)));
});
test('completion requires independent identical download proof and private decoded QA',()=>{
 const plan={id:'teacher-recurring-'+entry.jobKey,candidateId:entry.candidateId,objectKey:'teacher-recurring/'+date+'/'+entry.jobKey+'.mp4',reviewPortrait:{sha256:entry.portrait.sha256}};
 const media={objectKey:plan.objectKey,sha256:'b'.repeat(64),bytes:3000000}, proof={technicalReview:'passed',episodeId:plan.id,artifactSha256:media.sha256,duration:23,humanReviewRequired:true,commercialApproval:false,publishAllowed:false};
 assert.equal(makeCompletionEvidence(plan,proof,media,media).downloadSha256,media.sha256);
 assert.throws(()=>makeCompletionEvidence(plan,proof,media,{...media,sha256:'c'.repeat(64)}));
 assert.throws(()=>makeCompletionEvidence(plan,{...proof,publishAllowed:true},media,media));
 assert.throws(()=>makeCompletionEvidence(plan,{...proof,duration:31},media,media));
});

test('remaining batch cannot begin before the existing predecessor is verified private complete',()=>{
 const row={state:'PRIVATE_RESERVATION_READ',plan:entry,reservationDigest:'a'.repeat(64),claim:null,publicationAllowed:false};
 const v=validateReadback(row,entry.jobKey);
 assert.throws(()=>validateCompletedPredecessor(v),/PREDECESSOR_NOT_VERIFIED/);
 const evidence={objectKey:v.objectKey,candidateId:entry.candidateId,sourceSha256:entry.portrait.sha256,technicalReview:'passed',artifactSha256:'b'.repeat(64),downloadSha256:'b'.repeat(64),bytes:3000000,publishAllowed:false,commercialApproval:false,humanReviewRequired:true};
 const claim={state:'VERIFIED_PRIVATE_COMPLETE',jobKey:entry.jobKey,candidateId:entry.candidateId,objectKey:v.objectKey,reservationDigest:v.digest,publicationAllowed:false,dmAllowed:false,evidence};
 assert.deepEqual(validateCompletedPredecessor({...v,claim}),{objectKey:v.objectKey,sha256:evidence.artifactSha256,bytes:evidence.bytes});
 assert.throws(()=>validateCompletedPredecessor({...v,claim:{...claim,state:'CLAIMED_NO_AUTOMATIC_RETRY'}}));
 assert.throws(()=>validateCompletedPredecessor({...v,claim:{...claim,evidence:{...evidence,downloadSha256:'c'.repeat(64)}}}));
});
