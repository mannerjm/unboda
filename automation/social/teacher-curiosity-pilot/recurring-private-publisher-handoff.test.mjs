import test from 'node:test';
import assert from 'node:assert/strict';
import {existingSlotIdentity,planPrivateDay} from './recurring-private-plan.mjs';
import {preparePrivatePublisherHandoff} from './recurring-private-publisher-handoff.mjs';
const date='2026-12-16',jobs=['00:00','08:00','12:00','20:00'].map(slot=>{const e=existingSlotIdentity(date,slot);return {job_key:e.jobKey,scheduled_for:e.scheduledFor,kind:'short-video',topic_key:e.expectedTopic,status:'PENDING',origin:'isolated-staging-only',can_publish:'false',rights_verified:false,editorial_approved:false,has_media:false}});
const entries=planPrivateDay({date,jobs,history:{source:'isolated-staging-review-ledger',truncated:false,items:[]}}).entries;
const fixture=()=>({source:'unboda-staging-private-review-ledger',truncated:false,total:entries.length,rows:entries.map((plan,i)=>{
 const artifactSha256=String(i+1).repeat(64),objectKey='teacher-recurring/'+date+'/'+plan.jobKey+'.mp4',storageObjectId='00000000-0000-4000-8000-00000000000'+i,reservation_digest='a'.repeat(64);
 const evidence={objectKey,candidateId:plan.candidateId,sourceSha256:plan.portrait.sha256,technicalReview:'passed',artifactSha256,downloadSha256:artifactSha256,videoCodec:'h264',audioCodec:'aac',width:1080,height:1920,bytes:3000000,duration:23,publishAllowed:false,commercialApproval:false,humanReviewRequired:true};
 return {kind:'short-video',status:'REVIEW',origin:'isolated-staging-only',can_publish:false,real_media_ready:false,owner_approval:false,rights_verified:false,editorial_approved:false,media_hash:null,
  job_key:plan.jobKey,scheduled_for:plan.scheduledFor,topic_key:'teacher-v3-recurring:'+plan.candidateId,plan:structuredClone(plan),reservation_digest,
  claim:{state:'VERIFIED_PRIVATE_COMPLETE',jobKey:plan.jobKey,candidateId:plan.candidateId,objectKey,reservationDigest:reservation_digest,editorialFingerprint:plan.editorialFingerprint,storageObjectId,
   claimedAt:'2026-12-16T00:00:00Z',completedAt:'2026-12-16T00:01:00Z',publicationAllowed:false,dmAllowed:false,evidence},
  storage:{id:storageObjectId,name:objectKey,bucket_id:'unboda-social-private-review',size:'3000000',mimetype:'video/mp4',public:false,file_size_limit:45000000},
  editorial:{count:1,visually_reviewed:false,korean_voice_reviewed:false,rights_approved:false,owner_approved:false,publish_ready:false}};
})});
test('existing private completions become review-only handoff; original CTA and slot preserved',()=>{
 const f=fixture(),before=JSON.stringify(f),m=preparePrivatePublisherHandoff(f);
 assert.equal(m.count,4);assert.equal(m.noRegeneration,true);assert.equal(m.uploadedCount,0);assert.equal(m.publicationAllowed,false);
 assert(m.items.every(i=>i.futurePublicationSlot===null&&i.reviewState==='TECHNICAL_COMPLETE_AWAITING_OWNER_AND_RIGHTS_REVIEW'&&i.publicationAuthorized===false&&i.dmAllowed===false));
 assert.equal(JSON.stringify(f),before);assert.deepEqual(m.items[0].preview.narration,entries[0].narration);
 assert.equal(new Set(m.items.map(x=>x.artifactSha256)).size,4);
 assert.equal(preparePrivatePublisherHandoff(f).manifestFingerprint,m.manifestFingerprint);
});
test('partial or untrusted snapshot, duplicate source/candidate and noncanonical job fail closed',()=>{
 for(const change of [f=>{f.truncated=true},f=>{f.total++},f=>{f.source='other'},f=>{f.rows[1]=f.rows[0]},f=>{f.rows[0].plan.commentKeyword='다른말'},f=>{f.rows[0].topic_key='unknown'},f=>{f.rows[0].claim.editorialFingerprint='b'.repeat(64)}]){
  const f=fixture();change(f);assert.throws(()=>preparePrivatePublisherHandoff(f));
 }
});
test('storage policy, object ID/path, bytes, technical proof or review state changes are blocked',()=>{
 for(const change of [r=>{r.storage.public=true},r=>{r.storage.id='00000000-0000-4000-8000-000000000009'},r=>{r.storage.name='other.mp4'},r=>{r.storage.size='3000001'},r=>{r.claim.evidence.downloadSha256='f'.repeat(64)},r=>{r.claim.evidence.duration=31},r=>{r.editorial.count=0},r=>{r.editorial.owner_approved=true},r=>{r.rights_verified=true},r=>{r.owner_approval=true},r=>{r.can_publish=true},r=>{r.media_hash='c'.repeat(64)},r=>{r.claim.state='CLAIMED_NO_AUTOMATIC_RETRY'}]){
  const f=fixture();change(f.rows[0]);assert.throws(()=>preparePrivatePublisherHandoff(f));
 }
});
