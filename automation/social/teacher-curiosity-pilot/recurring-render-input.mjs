// Offline private renderer adapter, no network, DB write, render or publish.
// Claim file must come from the trusted staging worker, not from user input.
// This shape check is NOT proof of live DB authorization.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {verifyReservedEditorial} from './recurring-private-plan.mjs';
import {nineExpansionPortraitSource} from './nine-recurring-runtime.mjs';
import {buildAdditionalV3Review} from './generate.mjs';
const need=(ok,code)=>{if(!ok)throw Error(code)};
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export function validateRecurringClaim(response){
 need(response?.state==='PRIVATE_RENDER_CLAIMED_ONCE'&&response.renderAllowed===true&&
 response.publicationAllowed===false&&response.dmAllowed===false&&response.paidGenerationAllowed===false&&response.maxBytes===45000000,'RECURRING_CLAIM_NOT_GRANTED');
 const {entry,objectKey,renderId}=verifyReservedEditorial(response.plan),m=response.claim;
 need(m?.state==='CLAIMED_NO_AUTOMATIC_RETRY'&&m.jobKey===entry.jobKey&&m.candidateId===entry.candidateId&&
 m.editorialFingerprint===entry.editorialFingerprint&&m.objectKey===objectKey&&hex(m.reservationDigest)&&
 /^[a-zA-Z0-9_-]{8,100}$/.test(m.runId??'')&&Number.isFinite(Date.parse(m.claimedAt))&&
 m.publicationAllowed===false&&m.dmAllowed===false,'RECURRING_CLAIM_IDENTITY_MISMATCH');
 return {entry,objectKey,renderId,claim:m};
}
function exactPortrait(entry){
 const p=entry.portrait;
 if(p.sourceStorage==='staging-private-expansion-portrait-chunks')return nineExpansionPortraitSource(p,true);
 if(p.sourceEpisodeId!=='teacher-v3-01'){
  const source=buildAdditionalV3Review(p.sourceEpisodeId).reviewPortrait;
  need(source.sha256===p.sha256,'RECURRING_PORTRAIT_MISMATCH');
  return source;
 }
 const path='review-assets/geumun-video-candidate.png';
 const file=fileURLToPath(new URL('./'+path,import.meta.url)),st=fs.lstatSync(file);
 need(st.isFile()&&!st.isSymbolicLink()&&st.size>20000&&st.size<=15000000,'RECURRING_PORTRAIT_FILE');
 const b=fs.readFileSync(file);
 need(b.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&b.subarray(12,16).toString()==='IHDR'&&
 b.readUInt32BE(16)===1024&&b.readUInt32BE(20)===1536&&createHash('sha256').update(b).digest('hex')===p.sha256,'RECURRING_PORTRAIT_BYTES_MISMATCH');
 return {path,sha256:p.sha256,bytes:b.length,dimensions:[1024,1536],sourceKind:'generated-resemblance-candidate'};
}
export function verifyRecurringPortrait(entry){
 return exactPortrait(verifyReservedEditorial(entry).entry);
}
export function buildRecurringReviewPlan(response){
 const {entry:e,objectKey,renderId,claim}=validateRecurringClaim(response);
 const reviewPortrait=exactPortrait(e);
 return {schemaVersion:3,kind:'RECURRING_PRIVATE_V3',id:renderId,candidateId:e.candidateId,jobKey:e.jobKey,
  reservationDigest:claim.reservationDigest,runId:claim.runId,objectKey,category:e.category,teacher:e.teacher,
  cover:e.cover,narration:e.narration,captionPhrases:e.captionPhrases,emphasis:["'"+e.commentKeyword+"'"],
  commentKeywordFuture:e.commentKeyword,productId:e.productId,landingPath:e.landingPath,
  reviewPortrait,disclosure:'AI 생성 영상',targetSeconds:23,renderStatus:'NOT_RENDERED',rightsStatus:'UNVERIFIED',
  automatedPublicationAllowed:false,paidGenerationAllowed:false,dmAllowed:false};
}
export function readRecurringClaim(path){
 need(typeof path==='string'&&path.length>0,'RECURRING_CLAIM_FILE_REQUIRED');
 const st=fs.lstatSync(path);
 need(st.isFile()&&!st.isSymbolicLink()&&st.size>0&&st.size<=65536,'RECURRING_CLAIM_FILE_INVALID');
 return JSON.parse(fs.readFileSync(path,'utf8'));
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv.length!==3)throw Error('PASS TRUSTED_CLAIM_FILE');
 console.log(JSON.stringify(buildRecurringReviewPlan(readRecurringClaim(process.argv[2]))));
}
