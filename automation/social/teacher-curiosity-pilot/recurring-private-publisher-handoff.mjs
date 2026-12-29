// Read-only handoff from existing completed private render ledger.
// No re-render, storage upload, signed/public URL, provider call or permission change.
import {validateReadback,validateCompletedPredecessor} from './recurring-private-worker.mjs';
import {createHash} from 'node:crypto';
const HEX=/^[a-f0-9]{64}$/;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const BUCKET='unboda-social-private-review';
const need=(ok,code)=>{if(!ok)throw Error(code)};
const sha=s=>createHash('sha256').update(s,'utf8').digest('hex');
const reviewFlags=['visually_reviewed','korean_voice_reviewed','rights_approved','owner_approved','publish_ready'];
function verifyRow(row){
 need(row?.kind==='short-video'&&row.status==='REVIEW'&&row.origin==='isolated-staging-only'&&
  row.can_publish===false&&row.real_media_ready===false&&row.owner_approval===false&&
  row.rights_verified===false&&row.editorial_approved===false&&row.media_hash===null&&
  HEX.test(row.job_key??'')&&HEX.test(row.reservation_digest??''),'PRIVATE_PUBLISHER_JOB_NOT_REVIEW_ONLY');
 const v=validateReadback({state:'PRIVATE_RESERVATION_READ',publicationAllowed:false,plan:row.plan,reservationDigest:row.reservation_digest,claim:row.claim},row.job_key);
 const p=v.entry,c=v.claim,e=c?.evidence,s=row.storage;
 need(row.topic_key==='teacher-v3-recurring:'+p.candidateId&&Date.parse(row.scheduled_for)===Date.parse(p.scheduledFor)&&
  c?.editorialFingerprint===p.editorialFingerprint&&Number.isFinite(Date.parse(c.completedAt))&&
  Number.isFinite(Date.parse(c.claimedAt))&&Date.parse(c.completedAt)>=Date.parse(c.claimedAt),'PRIVATE_HANDOFF_IDENTITY_DRIFT');
 const a=validateCompletedPredecessor(v);
 need(e.videoCodec==='h264'&&e.audioCodec==='aac'&&e.width===1080&&e.height===1920&&
  Number.isFinite(e.duration)&&e.duration>=18&&e.duration<=30,'PRIVATE_TECHNICAL_PROOF_DRIFT');
 need(s?.bucket_id===BUCKET&&s.public===false&&s.file_size_limit===45000000&&s.mimetype==='video/mp4'&&
  s.name===a.objectKey&&s.name===c.objectKey&&UUID.test(s.id??'')&&s.id===c.storageObjectId&&
  /^\d+$/.test(String(s.size??''))&&Number(s.size)===a.bytes,'PRIVATE_STORAGE_MATCH_REQUIRED');
 need(row.editorial?.count===1&&reviewFlags.every(k=>row.editorial[k]===false),'PRIVATE_EDITORIAL_APPROVAL_STATE_CHANGED');
 // Keep exact spoken CTA/copy. Old private reservation is not a future publishing slot.
 const preview={editorialFormat:'teacher_everyday',reviewOnly:true,publicationAllowed:false,dmAllowed:false,
  title:p.cover,narration:[...p.narration],category:p.category,commentKeyword:p.commentKeyword,productId:p.productId};
 const item={jobId:p.jobKey,candidateId:p.candidateId,teacher:p.teacher,category:p.category,
  productId:p.productId,keyword:p.commentKeyword,landingPath:p.landingPath,originalReservedFor:p.scheduledFor,
  reservationDigest:v.digest,editorialFingerprint:p.editorialFingerprint,sourcePortraitSha256:e.sourceSha256,
  artifactSha256:a.sha256,bytes:a.bytes,duration:e.duration,storage:{bucket:BUCKET,objectKey:a.objectKey,objectId:s.id},
  reviewState:'TECHNICAL_COMPLETE_AWAITING_OWNER_AND_RIGHTS_REVIEW',
  ownerAudioVisualApproved:false,rightsVerified:false,publicationAuthorized:false,dmAllowed:false,
  futurePublicationSlot:null,preview};
 return Object.freeze({...item,handoffFingerprint:sha(JSON.stringify(item))});
}
// Internal full trusted snapshot only, never a browser input or paginated subset.
export function preparePrivatePublisherHandoff(snapshot){
 need(snapshot?.source==='unboda-staging-private-review-ledger'&&snapshot.truncated===false&&
  Array.isArray(snapshot.rows)&&Number.isSafeInteger(snapshot.total)&&snapshot.total===snapshot.rows.length&&
  snapshot.total>0&&snapshot.total<=400,'PRIVATE_HANDOFF_SNAPSHOT_INCOMPLETE');
 const items=snapshot.rows.map(verifyRow).sort((a,b)=>a.originalReservedFor.localeCompare(b.originalReservedFor)||a.jobId.localeCompare(b.jobId));
 for(const values of [items.map(x=>x.jobId),items.map(x=>x.candidateId),items.map(x=>x.editorialFingerprint),
  items.map(x=>x.artifactSha256),items.map(x=>x.storage.objectKey),items.map(x=>x.storage.objectId)])
  need(new Set(values).size===items.length,'PRIVATE_HANDOFF_DUPLICATE_SOURCE');
 return Object.freeze({schemaVersion:1,state:'PRIVATE_EXISTING_VIDEO_HANDOFF_REVIEW_ONLY',source:snapshot.source,
  count:items.length,noRegeneration:true,publicationAllowed:false,dmAllowed:false,uploadedCount:0,
  items:Object.freeze(items),manifestFingerprint:sha(JSON.stringify(items))});
}
