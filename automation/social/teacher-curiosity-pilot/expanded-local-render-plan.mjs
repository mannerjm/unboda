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
// Exact one-shot continuation of the prior private full-length pilot. No new scripts.
export const REMAINING_LABEL='review-expansion-full-remaining-20261226-once';
export const RECOVERY_LABEL='recover-expansion-full-remaining-20261226-once';
const REMAINING=Object.freeze({
 'teacher-v3-06':{category:'compatibility',teacher:'화담',id:'teacher-v2-06',source:'editorial-v2.json',productId:'compatibility-romantic',path:'/special-analysis/compatibility/guide/romantic',keyword:'관계',hook:'설레는데 만나면 자꾸 싸운다면?',sha:'fc62d76aadae4764e61dcedbe7993f54e8b7b4e11661de9e4ce22ac9f1e10fd8',phrases:10},
 'teacher-v3-07':{category:'health',teacher:'청온',id:'teacher-future-20261218-health-afternoon-pause',source:'expanded-editorial-batches/2026-12-18.json',productId:'health-energy-recovery',path:'/paid-analysis/health-energy-recovery',keyword:'생활',hook:'오후만 되면 여유가 사라질까?',sha:'87b08881d8faaa40f780870d41dd6888c749114ba50398be5c80e68ae327e51d',phrases:9},
 'teacher-v3-08':{category:'business',teacher:'태산',id:'teacher-future-20261216-business-client-scope',source:'expanded-editorial-batches/2026-12-16.json',productId:'business-client-relationship',path:'/paid-analysis/business-client-relationship',keyword:'사업',hook:'작은 수정이 왜 큰일이 될까?',sha:'d21acfce38e6b8ef60135102c800014bf61ebd81f554fa32d8cbf066b48e0cf3',phrases:10},
 'teacher-v3-09':{category:'growth',teacher:'문성',id:'teacher-future-20261216-growth-restart-cue',source:'expanded-editorial-batches/2026-12-16.json',productId:'study-focus-routine',path:'/paid-analysis/study-focus-routine',keyword:'공부',hook:'공부를 다시 시작하기 어렵다면?',sha:'1d9a251d74645d36014cc78d3514c2c98d1f50e04280839929dbd6564fa53279',phrases:11},
});
const FIRST={category:'period',teacher:'태운',id:CANDIDATE,source:'expanded-editorial-batches/2026-12-16.json',productId:'new-year-fortune',path:'/paid-analysis/new-year-fortune',keyword:'신년',hook:'새해 계획이 벌써 부담스러울까?',sha:'b14440d07aa2d8024122d0edc671f8d6391a6a699f97a45eff495b1f406a9ceb',phrases:10};
function scope(){
 const label=process.env.PRIVATE_TRIGGER_LABEL, id=process.env.EXPANSION_FULL_EPISODE;
 if([REMAINING_LABEL,RECOVERY_LABEL].includes(label)){
  need(Object.hasOwn(REMAINING,id),'EXPANSION_REMAINING_EXACT_EPISODE_REQUIRED');
  return {...REMAINING[id],episodeId:id,objectKey:'teacher-expansion-full/2026-12-26/'+id+'.mp4',remaining:true};
 }
 need(!id&&(!label||label===LABEL),'EXPANSION_FULL_SCOPE');
 return {...FIRST,episodeId:'teacher-v3-05',objectKey:OBJECT_KEY,remaining:false};
}
export function expansionFullRoot(){
 const s=scope();
 need(process.env.PRIVATE_BATCH==='expansion-full'&&[LABEL,REMAINING_LABEL,RECOVERY_LABEL].includes(process.env.PRIVATE_TRIGGER_LABEL)&&
   process.env.GITHUB_RUN_ATTEMPT==='1'&&process.env.RUNNER_TEMP,'EXPANSION_FULL_NOT_AUTHORIZED');
 const root=resolve(process.env.RUNNER_TEMP,'recurring-private','expansion-full');
 return s.remaining?resolve(root,s.episodeId):root;
}
export function expansionFullMetadata(){
 const s=scope(),record=read('./portrait-candidate-receipt.json'),voices=read('./expanded-voice-review.json'),batch=read('./'+s.source);
 const row=record.candidates.find(x=>x.category===s.category),voice=voices.candidates.find(x=>x.category===s.category),raw=(batch.candidates??batch.episodes).find(x=>x.id===s.id);
 need(record.reviewOnly===true&&record.remoteBytesVerified===true&&record.renderAllowed===false&&
   record.publicationAllowed===false&&record.dmAllowed===false&&record.candidates.length===5&&
   row?.storageEpisodeId===s.episodeId&&row.teacher===s.teacher&&row.remoteBytesVerified===true&&
   row.format==='PNG'&&row.dimensions.join(',')==='1024,1536'&&row.bytes>2359296&&row.bytes<=3000000&&
   row.sha256===s.sha,'EXPANSION_FULL_PORTRAIT_RECEIPT');
 need(voices.reviewOnly===true&&voices.voiceIdentityVerified===false&&voice?.episodeId===row.storageEpisodeId&&
   voice.teacher===row.teacher&&voice.portraitSha256===row.sha256&&voice.privateBytesVerified===true&&
   voice.voiceModelSha256===MODEL_SHA&&voice.sourceSpeaker==='KR','EXPANSION_FULL_VOICE_RECEIPT');
 const privateBatch=batch.reviewOnly===true&&batch.paidGenerationAllowed===false&&
  (s.source==='editorial-v2.json'?batch.automatedPublicationAllowed===false:
   batch.renderAllowed===false&&batch.publicationAllowed===false&&batch.dmAllowed===false&&
   batch.batchDateKst===s.source.split('/').at(-1).slice(0,10));
 need(privateBatch&&raw?.category===s.category&&raw.productId===s.productId&&raw.keyword===s.keyword&&raw.hook===s.hook,'EXPANSION_FULL_EDITORIAL_SCOPE');
 const {lines,captionPhrases}=validateEditorial(raw,{name:row.teacher,keyword:s.keyword});
 need(lines.length===4&&captionPhrases.flat().length===s.phrases,'EXPANSION_FULL_CAPTION_COUNT_DRIFT');
 return {row,raw,lines,captionPhrases,voiceModelSha256:MODEL_SHA,scope:s};
}
export function buildExpansionFullPlan(){
 const {row,raw,lines,captionPhrases,voiceModelSha256,scope:s}=expansionFullMetadata();
 const path=resolve(expansionFullRoot(),row.storageEpisodeId+'.png');
 const st=fs.lstatSync(path),b=fs.readFileSync(path);
 need(st.isFile()&&!st.isSymbolicLink()&&st.size===row.bytes&&hash(b)===row.sha256&&
   b.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&b.subarray(12,16).toString()==='IHDR'&&
   b.readUInt32BE(16)===1024&&b.readUInt32BE(20)===1536,'EXPANSION_FULL_PORTRAIT_BYTES');
 return {kind:'EXPANSION_PRIVATE_V3',id:s.id,category:row.category,teacher:row.teacher,
   productId:raw.productId,landingPath:s.path,cover:raw.hook,
   narration:lines,captionPhrases,commentKeywordFuture:raw.keyword,emphasis:["'"+s.keyword+"'"],
   reviewPortrait:{path,sha256:row.sha256,bytes:row.bytes,dimensions:row.dimensions,sourceKind:'generated-resemblance-candidate'},
   voice:{provider:'MeloTTS-local-cpu',speaker:'KR',modelSha256:voiceModelSha256,speed:1.05,independentSpeaker:false},
   objectKey:s.objectKey,disclosure:'AI 생성 영상',targetSeconds:23,renderStatus:'NOT_RENDERED',rightsStatus:'UNVERIFIED',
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
  process.env.PRIVATE_TRIGGER_LABEL=REMAINING_LABEL;
  const ids=new Set([CANDIDATE]),hooks=new Set([FIRST.hook]),keys=new Set([OBJECT_KEY]);
  for(const eid of Object.keys(REMAINING)){
   process.env.EXPANSION_FULL_EPISODE=eid;
   const {row:r,raw:e,scope:s,captionPhrases:p}=expansionFullMetadata();
   need(r.storageEpisodeId===eid&&!ids.has(e.id)&&!hooks.has(e.hook)&&!keys.has(s.objectKey)&&p.flat().length===s.phrases,'EXPANSION_REMAINING_DUPLICATE');
   ids.add(e.id);hooks.add(e.hook);keys.add(s.objectKey);
   let denied=false;try{buildExpansionFullPlan()}catch{denied=true}
   need(denied,'EXPANSION_REMAINING_UNAUTHORIZED_PLAN_NOT_BLOCKED');
  }
  for(const invalid of ['teacher-v3-05','teacher-v3-10','../teacher-v3-06','']){
   process.env.EXPANSION_FULL_EPISODE=invalid;
   let denied=false;try{expansionFullMetadata()}catch{denied=true}
   need(denied,'EXPANSION_REMAINING_BAD_EPISODE_ACCEPTED');
  }
  process.env.PRIVATE_TRIGGER_LABEL=RECOVERY_LABEL;
  for(const eid of Object.keys(REMAINING)){
   process.env.EXPANSION_FULL_EPISODE=eid;
   const {scope:recovered}=expansionFullMetadata();
   process.env.PRIVATE_TRIGGER_LABEL=REMAINING_LABEL;
   const {scope:original}=expansionFullMetadata();
   need(JSON.stringify(recovered)===JSON.stringify(original),'EXPANSION_RECOVERY_SCOPE_DRIFT');
   process.env.PRIVATE_TRIGGER_LABEL=RECOVERY_LABEL;
  }
  for(const invalid of ['teacher-v3-05','teacher-v3-10','../teacher-v3-06','']){
   process.env.EXPANSION_FULL_EPISODE=invalid;
   let denied=false;try{expansionFullMetadata()}catch{denied=true}
   need(denied,'EXPANSION_RECOVERY_BAD_EPISODE_ACCEPTED');
  }
  console.log('EXACT_FOUR_REMAINING_DISTINCT_METADATA_PASS_NO_RENDER');
  console.log('EXACT_RECOVERY_SAME_TARGETS_NO_TAEUN_NO_RENDER');
 }else throw Error('EXPANSION_FULL_PLAN_COMMAND');
}
