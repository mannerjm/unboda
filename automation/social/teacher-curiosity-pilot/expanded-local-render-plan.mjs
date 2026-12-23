// Exact new full-length private QA, no daily reservation and no new provider.
import fs from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {validateEditorial} from './generate.mjs';
const read=name=>JSON.parse(fs.readFileSync(new URL(name,import.meta.url),'utf8'));
const need=(ok,code)=>{if(!ok)throw Error(code)};
const hash=b=>createHash('sha256').update(b).digest('hex');
export const LABEL='review-expansion-full-taeun-20261223-once';
export const CANDIDATE='teacher-future-20261216-period-seasonal-priorities';
export const OBJECT_KEY='teacher-expansion-full/2026-12-23/teacher-v3-05.mp4';
const MODEL_SHA='48e3ff3fd0b5348e095f0468e60ae727507564100f58142ef3a922ead6e0a4d0';
export function expansionFullRoot(){
 need(process.env.PRIVATE_BATCH==='expansion-full'&&process.env.PRIVATE_TRIGGER_LABEL===LABEL&&
   process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.RUNNER_TEMP,'EXPANSION_FULL_NOT_AUTHORIZED');
 return resolve(process.env.RUNNER_TEMP,'recurring-private','expansion-full');
}
export function expansionFullMetadata(){
 const record=read('./portrait-candidate-receipt.json'),voices=read('./expanded-voice-review.json'),batch=read('./expanded-editorial-batches/2026-12-16.json');
 const row=record.candidates.find(x=>x.category==='period'),voice=voices.candidates.find(x=>x.category==='period'),raw=batch.candidates.find(x=>x.id===CANDIDATE);
 need(record.reviewOnly===true&&record.remoteBytesVerified===true&&record.renderAllowed===false&&
   record.publicationAllowed===false&&record.dmAllowed===false&&record.candidates.length===5&&
   row?.storageEpisodeId==='teacher-v3-05'&&row.teacher==='태운'&&row.remoteBytesVerified===true&&
   row.format==='PNG'&&row.dimensions.join(',')==='1024,1536'&&row.bytes>2359296&&row.bytes<=3000000&&
   /^[a-f0-9]{64}$/.test(row.sha256),'EXPANSION_FULL_PORTRAIT_RECEIPT');
 need(voices.reviewOnly===true&&voices.voiceIdentityVerified===false&&voice?.episodeId===row.storageEpisodeId&&
   voice.teacher===row.teacher&&voice.portraitSha256===row.sha256&&voice.privateBytesVerified===true&&
   voice.voiceModelSha256===MODEL_SHA&&voice.sourceSpeaker==='KR','EXPANSION_FULL_VOICE_RECEIPT');
 need(batch.reviewOnly===true&&batch.renderAllowed===false&&batch.publicationAllowed===false&&
   batch.dmAllowed===false&&batch.paidGenerationAllowed===false&&batch.batchDateKst==='2026-12-16'&&
   raw?.category==='period'&&raw.productId==='new-year-fortune'&&raw.keyword==='신년','EXPANSION_FULL_EDITORIAL_SCOPE');
 const {lines,captionPhrases}=validateEditorial(raw,{name:row.teacher,keyword:'시기운'});
 return {row,raw,lines,captionPhrases,voiceModelSha256:MODEL_SHA};
}
export function buildExpansionFullPlan(){
 const {row,raw,lines,captionPhrases,voiceModelSha256}=expansionFullMetadata();
 const path=resolve(expansionFullRoot(),row.storageEpisodeId+'.png');
 const st=fs.lstatSync(path),b=fs.readFileSync(path);
 need(st.isFile()&&!st.isSymbolicLink()&&st.size===row.bytes&&hash(b)===row.sha256&&
   b.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&b.subarray(12,16).toString()==='IHDR'&&
   b.readUInt32BE(16)===1024&&b.readUInt32BE(20)===1536,'EXPANSION_FULL_PORTRAIT_BYTES');
 return {kind:'EXPANSION_PRIVATE_V3',id:CANDIDATE,category:row.category,teacher:row.teacher,
   productId:raw.productId,landingPath:'/paid-analysis/new-year-fortune',cover:raw.hook,
   narration:lines,captionPhrases,commentKeywordFuture:raw.keyword,emphasis:["'신년'"],
   reviewPortrait:{path,sha256:row.sha256,bytes:row.bytes,dimensions:row.dimensions,sourceKind:'generated-resemblance-candidate'},
   voice:{provider:'MeloTTS-local-cpu',speaker:'KR',modelSha256:voiceModelSha256,speed:1.05,independentSpeaker:false},
   objectKey:OBJECT_KEY,disclosure:'AI 생성 영상',targetSeconds:23,renderStatus:'NOT_RENDERED',rightsStatus:'UNVERIFIED',
   automatedPublicationAllowed:false,publicationAllowed:false,dmAllowed:false,paidGenerationAllowed:false,
   reservationAllowed:false,reviewOnly:true};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 if(process.argv[2]==='plan')console.log(JSON.stringify(buildExpansionFullPlan()));
 else if(process.argv[2]==='self-test'){
  const {row,raw,lines,captionPhrases}=expansionFullMetadata();
  need(row.storageEpisodeId==='teacher-v3-05'&&raw.id===CANDIDATE&&lines.length===4&&captionPhrases.length===4,'EXPANSION_FULL_TEST');
  let blocked=false;try{buildExpansionFullPlan()}catch{blocked=true}
  need(blocked,'EXPANSION_FULL_UNAUTHORIZED_PLAN_NOT_BLOCKED');
  console.log('EXACT_NEW_LONGFORM_PILOT_METADATA_PASS_NO_RENDER');
 }else throw Error('EXPANSION_FULL_PLAN_COMMAND');
}
