// Trusted runner stages only. No automatic retries or publication.
// DB service key is needed only in preflight/claim/finish, not model steps.
import fs from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {verifyReservedEditorial,existingSlotIdentity,resolveReservedRenderDate,validateReservedDayGate} from './recurring-private-plan.mjs';
import {verifyRecurringPortrait,buildRecurringReviewPlan,readRecurringClaim,validateRecurringClaim} from './recurring-render-input.mjs';
import {fetchRecurringPortrait,recurringStoragePreflight,mintRecurringUpload,uploadRecurringOnce,readRecurringBack,recurringWorkerRpc} from './recovery-private-transfer.mjs';
import {RECOVERY_LABEL,RECOVERY_RESERVATIONS,assertRecoveryReservation} from './preclaim-recovery-20261220.mjs';
const recovery=process.env.PRIVATE_TRIGGER_LABEL===RECOVERY_LABEL;
const need=(ok,code)=>{if(!ok)throw Error(code)};
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const json=f=>{const s=fs.lstatSync(f);need(s.isFile()&&!s.isSymbolicLink()&&s.size>0&&s.size<=65536,'PRIVATE_JSON_FILE');return JSON.parse(fs.readFileSync(f,'utf8'))};
const write=(f,x)=>fs.writeFileSync(f,JSON.stringify(x),{mode:0o600,flag:'wx'});
const rpc=(action,key,digest=null,run=null,evidence=null)=>recurringWorkerRpc({p_action:action,p_job_key:key,p_reservation_digest:digest,p_run_id:run,p_evidence:evidence});
export function validateReadback(row,key){
 need(row?.state==='PRIVATE_RESERVATION_READ'&&row.publicationAllowed===false&&hex(row.reservationDigest),'PRIVATE_RESERVATION_READ_INVALID');
 const result=verifyReservedEditorial(row.plan);
 need(result.entry.jobKey===key,'PRIVATE_RESERVATION_KEY_DRIFT');
 return {...result,digest:row.reservationDigest,claim:row.claim};
}
export function makeCompletionEvidence(plan,proof,media,download){
 need(proof?.technicalReview==='passed'&&proof.episodeId===plan.id&&proof.humanReviewRequired===true&&proof.commercialApproval===false&&proof.publishAllowed===false&&
 hex(proof.artifactSha256)&&proof.artifactSha256===media.sha256&&download.sha256===media.sha256&&
 media.objectKey===plan.objectKey&&download.objectKey===plan.objectKey&&download.bytes===media.bytes&&
 Number.isSafeInteger(media.bytes)&&media.bytes>=1024&&media.bytes<=45000000&&Number.isFinite(proof.duration)&&proof.duration>=18&&proof.duration<=30,'PRIVATE_COMPLETION_PROOF_INVALID');
 return {objectKey:plan.objectKey,candidateId:plan.candidateId,sourceSha256:plan.reviewPortrait.sha256,
 artifactSha256:media.sha256,downloadSha256:download.sha256,technicalReview:proof.technicalReview,
 videoCodec:'h264',audioCodec:'aac',width:1080,height:1920,bytes:media.bytes,duration:proof.duration,
 humanReviewRequired:true,commercialApproval:false,publishAllowed:false};
}
// A completed predecessor must have a coherent private completion receipt.
export function validateCompletedPredecessor(v){
 const m=v?.claim,e=m?.evidence;
 need(m?.state==='VERIFIED_PRIVATE_COMPLETE'&&m.jobKey===v.entry.jobKey&&m.candidateId===v.entry.candidateId&&
 m.objectKey===v.objectKey&&m.reservationDigest===v.digest&&m.publicationAllowed===false&&m.dmAllowed===false&&
 e?.objectKey===v.objectKey&&e.candidateId===v.entry.candidateId&&e.sourceSha256===v.entry.portrait.sha256&&
 e.technicalReview==='passed'&&hex(e.artifactSha256)&&e.downloadSha256===e.artifactSha256&&
 Number.isSafeInteger(e.bytes)&&e.bytes>=1024&&e.bytes<=45000000&&e.publishAllowed===false&&e.commercialApproval===false&&
 e.humanReviewRequired===true,'PRIVATE_PREDECESSOR_NOT_VERIFIED');
 return {objectKey:v.objectKey,sha256:e.artifactSha256,bytes:e.bytes};
}
async function main(){
 const [mode,key,dirArg,run]=process.argv.slice(2);
 need(hex(key)&&dirArg&&/^[a-zA-Z0-9_-]{8,100}$/.test(run??''),'PRIVATE_WORKER_ARGUMENTS');
 const dir=resolve(dirArg),st=fs.lstatSync(dir);
 need(st.isDirectory()&&!st.isSymbolicLink(),'PRIVATE_WORKER_DIRECTORY');
 const reservation=join(dir,'reservation.json'),claimFile=join(dir,'claim.json'),planFile=join(dir,'plan.json'),urlFile=join(dir,'upload.url');
 if(mode==='check-day'){
  const date=resolveReservedRenderDate(process.env.PRIVATE_TRIGGER_LABEL);
  need(key===existingSlotIdentity(date,'00:00').jobKey,'PRIVATE_RENDER_DATE_KEY_DRIFT');
  const gate=validateReservedDayGate(await rpc('render-day-check',key,null,null,{date}),date);
  if(recovery){
   // Check the entire exact batch before any claim/CPU setup. Never reset a claim.
   for(const [slot,k] of RECOVERY_RESERVATIONS){
    need(k===existingSlotIdentity(date,slot).jobKey,'RECOVERY_CANONICAL_KEY_DRIFT');
    const v=assertRecoveryReservation(validateReadback(await rpc('read',k),k),k);
    await recurringStoragePreflight(v.objectKey);
   }
   console.log('RECOVERY_EXACT_FOUR_PRECLAIM_SAFE');
  }
  console.log(JSON.stringify(gate));
 }else if(mode==='assert-complete'){
  const v=validateReadback(await rpc('read',key),key),e=validateCompletedPredecessor(v);
  await readRecurringBack(e.objectKey,e.sha256,e.bytes);
  console.log('PRIVATE_PREDECESSOR_VERIFIED');
 }else if(mode==='preflight'){
  const v=validateReadback(await rpc('read',key),key);
  need(v.claim===null,'PRIOR_CLAIM_NO_AUTOMATIC_RETRY');
  if(recovery)assertRecoveryReservation(v,key);
  await fetchRecurringPortrait(v.entry);verifyRecurringPortrait(v.entry);
  await recurringStoragePreflight(v.objectKey);
  write(reservation,v);console.log('PRIVATE_WORKER_PREFLIGHT_OK');
 }else if(mode==='claim'){
  const saved=json(reservation),v=validateReadback(await rpc('read',key),key);
  need(v.claim===null&&isDeepStrictEqual(saved,v),'PRIVATE_RESERVATION_CHANGED');
  if(recovery)assertRecoveryReservation(v,key);
  verifyRecurringPortrait(v.entry);await recurringStoragePreflight(v.objectKey);
  const response=await rpc('claim',key,v.digest,run);
  const c=validateRecurringClaim(response);
  need(c.claim.runId===run&&c.claim.reservationDigest===v.digest&&isDeepStrictEqual(c.entry,v.entry),'LIVE_CLAIM_DRIFT');
  const plan=buildRecurringReviewPlan(response);
  write(claimFile,response);write(planFile,plan);
  // Scoped one-object URL, no service key in the model steps.
  fs.writeFileSync(urlFile,await mintRecurringUpload(c.objectKey),{mode:0o600,flag:'wx'});
  console.log('PRIVATE_WORKER_CLAIMED_ONCE');
 }else if(mode==='upload'){
  const c=readRecurringClaim(claimFile),plan=buildRecurringReviewPlan(c),proof=json(join(dir,'technical-proof.json'));
  need(c.claim.runId===run&&c.claim.jobKey===key&&isDeepStrictEqual(plan,json(planFile)),'PRIVATE_WORKER_CLAIM_DRIFT');
  const file=join(dir,'verified','geumun-full-review.mp4'),st=fs.lstatSync(file);
  need(st.isFile()&&!st.isSymbolicLink()&&st.size>=1024&&st.size<=45000000,'PRIVATE_VIDEO_FILE');
  const expected=createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  need(proof.technicalReview==='passed'&&proof.episodeId===plan.id&&proof.artifactSha256===expected&&proof.humanReviewRequired===true&&proof.commercialApproval===false&&proof.publishAllowed===false,'PRIVATE_TECHNICAL_PROOF_REQUIRED');
  const u=fs.readFileSync(urlFile,'utf8');fs.unlinkSync(urlFile);
  write(join(dir,'upload-receipt.json'),await uploadRecurringOnce({key:plan.objectKey,url:u,file,expected}));
  console.log('PRIVATE_UPLOAD_ACKNOWLEDGED_READBACK_REQUIRED');
 }else if(mode==='finish'){
  const plan=buildRecurringReviewPlan(readRecurringClaim(claimFile)),proof=json(join(dir,'technical-proof.json')),media=json(join(dir,'upload-receipt.json'));
  const v=validateReadback(await rpc('read',key),key);
  need(v.claim?.runId===run&&v.claim.state==='CLAIMED_NO_AUTOMATIC_RETRY'&&v.digest===plan.reservationDigest&&plan.jobKey===key&&plan.runId===run,'LIVE_COMPLETION_CLAIM_DRIFT');
  const downloaded=await readRecurringBack(plan.objectKey,media.sha256,media.bytes);
  const evidence=makeCompletionEvidence(plan,proof,media,downloaded);
  const outcome=await rpc('complete',key,plan.reservationDigest,run,evidence);
  need(outcome?.state==='VERIFIED_PRIVATE_COMPLETE'&&outcome.written===1&&outcome.publicationAllowed===false,'PRIVATE_COMPLETION_UNCERTAIN_NO_RETRY');
  console.log('VERIFIED_PRIVATE_COMPLETE');
 }else throw Error('PRIVATE_WORKER_MODE');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error('PRIVATE_WORKER_STOPPED:',/^[A-Z0-9_]+$/.test(e.message)?e.message:'PRIVATE_REQUEST_OR_FILE_FAILED_NO_RETRY');process.exitCode=1});
