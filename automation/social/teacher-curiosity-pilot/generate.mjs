// Private editorial producer; historical v1 library remains unchanged for exact MP4 verification.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../../',import.meta.url));
const library=JSON.parse(fs.readFileSync(new URL('./library.json',import.meta.url),'utf8'));
const editorial=JSON.parse(fs.readFileSync(new URL('./editorial-v2.json',import.meta.url),'utf8'));
const catalog=JSON.parse(fs.readFileSync(new URL('../saleable-product-catalog.json',import.meta.url),'utf8'));
const products=new Map(catalog.products.map(p=>[p.id,p]));
const old=new Map(library.episodes.map(e=>[e.id,e]));
// Owner requirement: speak everyday Korean only. Topic/product metadata remains internal.
const everydayKeywords=Object.freeze({money:'돈',relationship:'연애',career:'직장',social:'사람',compatibility:'관계',business:'사업',health:'생활',growth:'공부',period:'시기'});
// Match common technical terms even when separated by spaces or punctuation.
// This list is a mechanical gate, not a substitute for human plain-language review.
const jargon=/사주|명리|운세|팔자|궁합|재물운|연애운|직업운|대인관계운|사업운|건강운|학업운|재다신약|신강|신약|재성|재살|관성|식상|십성|십신|편재|정재|편관|정관|편인|정인|비견|겁재|비겁|상관격|식신|일간|일지|일주|월간|월지|월주|연간|연지|연주|년주|시주|시지|천간|지장간|지지합|오행|대운|세운|월운|용신|희신|기신|격국|합충|형충파해|원진|도화살|역마살|화개살|백호살|귀인|신살|공망|천을귀인|삼재|육친|십이운성|12운성/;
const forbidden=/운보다|무료\s*사주|홈페이지|사이트|링크|프로필|구매|결제|할인|가입|이벤트|DM|디엠|보내\s*드|알려\s*드|무조건|반드시|100%|돈벼락|떼돈|부자가 된다|돈이 끊기지|망한다|이혼한다|치료된다|생년월일|태어난\s*시간|전화번호/i;
const normalized=s=>s.normalize('NFKC').replace(/[^가-힣a-zA-Z0-9]/g,'');
export function splitCaption(line){
 // Preserve exact wording; split at word boundaries into short display groups.
 const phrases=[];let current='';
 for(const word of line.trim().split(/\s+/)){
  if(word.length>18)throw Error('CAPTION_WORD_TOO_LONG');
  const candidate=current?current+' '+word:word;
  if(candidate.length>18){phrases.push(current);current=word}else current=candidate;
 }
 if(current)phrases.push(current);
 return phrases;
}
export function validateEditorial(e,t){
 const lines=[e.hook,e.answer,e.example,e.cta];
 if(lines.some(s=>typeof s!=='string'||forbidden.test(s)))throw Error('AD_OR_UNSUPPORTED_PROMISE:'+e.id);
 if(lines.some(s=>jargon.test(normalized(s))))throw Error('EVERYDAY_KOREAN_REQUIRED:'+e.id);
 const count=normalized(lines.join('')).length;
 if(!/[?？]$/.test(e.hook)||normalized(e.hook).length>20||count<75||count>155)throw Error('EDITORIAL_CONTRACT:'+e.id+':'+count);
 const expectedKeyword=e.category==='period'&&e.productId==='new-year-fortune'?'신년':everydayKeywords[e.category];
 if(!t||!expectedKeyword||lines.slice(0,3).some(s=>/댓글/.test(s))||e.keyword!==expectedKeyword||
    !e.cta.endsWith("댓글에 '"+e.keyword+"' 남겨 주세요.")||
    (e.cta.match(/댓글/g)||[]).length!==1)throw Error('EXACT_COMMENT_KEYWORD_REQUIRED:'+e.id);
 if(e.category==='health'&&/질병|진단|치료|완치|질환|우울증|불면증|의학|약물/.test(normalized(lines.join(' '))))throw Error('HEALTH_LIFESTYLE_ONLY');
 const captionPhrases=e.captionPhrases??lines.map(splitCaption);
 if(!Array.isArray(captionPhrases)||captionPhrases.length!==4||captionPhrases.some((group,i)=>!Array.isArray(group)||!group.length||group.some(s=>typeof s!=='string'||!s.trim()||s!==s.trim()||s.length>18)||group.join(' ')!==lines[i]))throw Error('CAPTION_TEXT_DRIFT');
 return {lines,captionPhrases};
}
export function buildBatch(day,{usedIds=[],usedHooks=[]}={}){
 if(!Number.isInteger(day)||day<0||day>=7)throw Error('REVIEW_LIBRARY_EXHAUSTED_NO_REPEAT');
 if(!Array.isArray(usedIds)||!Array.isArray(usedHooks))throw Error('INVALID_REVIEW_HISTORY');
 if([library,editorial].some(x=>x.reviewOnly!==true||x.automatedPublicationAllowed!==false||x.paidGenerationAllowed!==false))throw Error('PRIVATE_ONLY');
 const batch=editorial.episodes.slice(day*4,day*4+4);
 if(batch.length!==4||new Set(batch.map(e=>e.category)).size!==4)throw Error('FOUR_DISTINCT_CATEGORIES_REQUIRED');
 const seenIds=new Set(usedIds),seenHooks=new Set(usedHooks.map(normalized));
 return batch.map(e=>{
  const t=library.teachers[e.category],p=products.get(e.productId),previous=old.get(e.supersedes);
  if(!previous||previous.category!==e.category||previous.productId!==e.productId||!t||!p||p.category!==e.category||!p.landingPath.startsWith('/')||p.landingPath.startsWith('//')||!fs.existsSync(path.join(root,t.portrait)))throw Error('INVALID_TEACHER_OR_PRODUCT:'+e.id);
  const {lines,captionPhrases}=validateEditorial(e,t);
  const key=normalized(e.hook);if(seenIds.has(e.id)||seenIds.has(e.supersedes)||seenHooks.has(key)||seenHooks.has(normalized(previous.hook)))throw Error('REPEAT_REJECTED:'+e.id);
  seenIds.add(e.id);seenHooks.add(key);
  return {schemaVersion:2,id:e.id,supersedes:e.supersedes,category:e.category,teacher:t.name,portrait:t.portrait,mediaKind:'ai-talking-avatar',disclosure:'AI 생성 영상',cover:e.hook,narration:lines,captionPhrases,visualBrief:{style:'everyday-story-not-advertisement',opening:'immediate concrete everyday situation; no fortune-telling jargon, greeting, logo intro or promotion',captions:'short phrases, high contrast, audio-aligned; not approximate time splits',composition:'natural seated consultation framing where asset permits; no false claim of full-body motion',disclosurePlacement:'small readable persistent AI disclosure; brand attribution in account/profile, no spoken sales pitch',closing:'topic keyword only; no website, purchase, link or DM promise'},productId:p.id,landingPath:p.landingPath,commentKeywordFuture:e.keyword,legacyTopicKeyword:t.keyword,ctaMode:'topic-comment-only',campaignStatus:'INACTIVE_NO_DM',targetSeconds:30,frame:{width:1080,height:1920},captionTiming:'ALIGN_PHRASES_TO_ACTUAL_AUDIO_REQUIRED',renderStatus:'NOT_RENDERED',rightsStatus:'UNVERIFIED',automatedPublicationAllowed:false,paidGenerationAllowed:false,dmAllowed:false};
 });
}
// Exactly one private V3 comparison pilot; do not mutate the historical V2 library.
export function buildV3Review({usedIds=[],usedHooks=[]}={}){
 const source=JSON.parse(fs.readFileSync(new URL('./editorial-v3.json',import.meta.url),'utf8'));
 const prev=buildBatch(0)[0],e=source.episodes[0];
 if(source.episodes.length!==1||source.reviewOnly!==true||source.automatedPublicationAllowed!==false||source.paidGenerationAllowed!==false||e.id!=='teacher-v3-01'||e.supersedes!==prev.id||e.category!==prev.category||e.productId!==prev.productId)throw Error('V3_SCOPE');
 if(usedIds.includes(e.id)||usedHooks.map(normalized).includes(normalized(e.hook)))throw Error('V3_REPEAT_REJECTED');
 const {lines,captionPhrases}=validateEditorial(e,library.teachers[e.category]);
 if(!Array.isArray(e.emphasis)||!e.emphasis.length||e.emphasis.some(s=>typeof s!=='string'||!s.length||!lines.join(' ').includes(s)||jargon.test(normalized(s))||forbidden.test(s)))throw Error('V3_EMPHASIS');
 return {...prev,schemaVersion:3,id:e.id,supersedes:e.supersedes,cover:e.hook,narration:lines,captionPhrases,emphasis:e.emphasis,targetSeconds:23,visualBrief:{...prev.visualBrief,style:'everyday-comparison-not-advertisement',opening:'large immediate hook; yellow emphasis on selected exact words',captions:'large white and selective yellow outlined text, short exact measured phrases',composition:'subtle crop changes between comparison beats; never fabricate body movement'}};
}

// A review-only first-day plan: reuse the exact approved V3 draft; prepare three distinct
// existing editorial scripts in the V3 style. Never schedule, render, publish or send here.
export function buildV3LaunchDayReview({usedIds=[],usedHooks=[]}={}){
 if(!Array.isArray(usedIds)||!Array.isArray(usedHooks))throw Error('INVALID_REVIEW_HISTORY');
 const record=JSON.parse(fs.readFileSync(new URL('./v3-release-review.json',import.meta.url),'utf8'));
 const approved=buildV3Review({usedIds,usedHooks}), prior=buildBatch(0);
 const a=record.artifact,d=record.publicationPreparation?.directConnectorAttempt;
 if(record.episodeId!==approved.id||record.productId!==approved.productId||record.commentKeyword!==approved.commentKeywordFuture||
    a?.sha256!=='b2c75f4c1aeae6250c3d0452705bd011d8e2191fa757761b489174566c1f0329'||
    a.technicalReview!=='passed'||a.ownerAudiovisualReview?.approved!==true||
    d?.providerUuid!=='5982762385008249915'||d.sourceSha256!==a.sha256||d.draft!==true||d.autoPublish!==false||
    d.instagramAutoPublish!==false||record.active!==false||record.publicationAllowed!==false||record.dmAllowed!==false)
   throw Error('EXACT_APPROVED_DRAFT_REQUIRED');
 const slots=['00:00','08:00','12:00','20:00'];
 const highlights=[[],['연락 한 번','기다리는','먼저 묻고',"'연애'"],['일하는 방식','허락받아야',"'직장'"],['전화할 사람','먼저 챙기는','서로 챙기는',"'사람'"]];
 const seenIds=new Set(usedIds),seenHooks=new Set(usedHooks.map(normalized));
 const entries=prior.map((p,i)=>{
   const v=i===0?approved:{...p,schemaVersion:3,id:'teacher-v3-0'+(i+1),supersedes:p.id,emphasis:highlights[i],targetSeconds:23,visualBrief:{...approved.visualBrief}};
   const key=normalized(v.cover);
   if(seenIds.has(v.id)||seenIds.has(v.supersedes)||seenIds.has(p.supersedes)||seenHooks.has(key))throw Error('V3_LAUNCH_REPEAT_REJECTED:'+v.id);
   if(v.emphasis.some(s=>!v.narration.join(' ').includes(s)))throw Error('V3_LAUNCH_EMPHASIS_DRIFT:'+v.id);
   seenIds.add(v.id);seenHooks.add(key);
   return {...v,slotKst:slots[i],launchDate:null,launchAuthorized:false,
     preparation:i===0?'REUSE_EXISTING_DRAFT':'PRIVATE_REVIEW_PLAN_ONLY',
     renderStatus:i===0?'EXISTING_APPROVED_MP4_DO_NOT_RENDER':'NOT_RENDERED',
     rightsStatus:i===0?'EXISTING_EXACT_COMPONENT_EVIDENCE':'UNVERIFIED',
     existingDraftUuid:i===0?d.providerUuid:null,
     artifactSha256:i===0?a.sha256:null,
     requiresNewPortraitAndAudiovisualReview:i!==0,
     campaignStatus:'INACTIVE_NO_DM',automatedPublicationAllowed:false,paidGenerationAllowed:false,dmAllowed:false};
 });
 if(new Set(entries.map(e=>e.category)).size!==4||new Set(entries.map(e=>e.teacher)).size!==4||
    new Set(entries.map(e=>e.productId)).size!==4||new Set(entries.map(e=>e.commentKeywordFuture)).size!==4)throw Error('V3_LAUNCH_DISTINCTNESS');
 return {schemaVersion:1,timezone:'Asia/Seoul',launchDate:null,reviewOnly:true,publicationAllowed:false,dmAllowed:false,entries};
}


const additionalPortraitFiles=Object.freeze({
 'teacher-v3-02':'review-assets/yeonhwa-video-candidate.png',
 'teacher-v3-03':'review-assets/dohyeon-video-candidate.png',
 'teacher-v3-04':'review-assets/ongyeol-video-candidate.png'
});
// Exact staged source bytes and standing private-test authorization unlock only private input.
// No user-supplied file paths, approval overrides, published state, or legacy portrait fallback.
export function validateAdditionalPortrait(entry,record){
 const expected=additionalPortraitFiles[entry?.id];
 if(!expected||!record||record.episodeId!==entry.id||record.teacher!==entry.teacher||
    record.path!==expected||!/^([a-f0-9]{64})$/.test(record.sha256??'')||
    record.sha256==='1b09df8e84f98e34c24f3fc41a9cec2854f21a5fa59be623a51c684bfd57a116'||
    !Number.isInteger(record.bytes)||record.bytes<20000||record.bytes>15000000||
    JSON.stringify(record.dimensions)!=='[1024,1536]'||
    !['original','owner-approved-replacement','generated-resemblance-candidate'].includes(record.sourceKind)||
    record.sourceStorage!=='staging-private-portrait-chunks'||record.privateMotionReviewAuthorized!==true||
    record.publicSourceReleaseAllowed!==false||record.commercialAnimationPermitted!==false||
    typeof record.approvalEvidence!=='string'||!record.approvalEvidence.trim())throw Error('V3_ADDITIONAL_PORTRAIT_NOT_APPROVED');
 return {path:expected,sha256:record.sha256,bytes:record.bytes,dimensions:[1024,1536],sourceKind:record.sourceKind};
}
export function buildAdditionalV3Review(id){
 if(!Object.hasOwn(additionalPortraitFiles,id))throw Error('V3_ADDITIONAL_EPISODE_ONLY');
 const entry=buildV3LaunchDayReview().entries.find(x=>x.id===id);
 const record=JSON.parse(fs.readFileSync(new URL('./v3-release-review.json',import.meta.url),'utf8'));
 const sources=record.publicationPreparation?.firstDayPlan?.portraitSourceReadiness?.approvedSources??{};
 const source=validateAdditionalPortrait(entry,sources[id]);
 if(Object.entries(sources).some(([other,r])=>other!==id&&r?.sha256===source.sha256))throw Error('V3_DUPLICATE_PORTRAIT');
 const file=fileURLToPath(new URL('./'+source.path,import.meta.url));
 const stat=fs.lstatSync(file);
 if(!stat.isFile()||stat.isSymbolicLink()||stat.size!==source.bytes)throw Error('V3_PORTRAIT_FILE_IDENTITY');
 const bytes=fs.readFileSync(file);
 if(bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||bytes.subarray(12,16).toString()!=='IHDR'||
    bytes.readUInt32BE(16)!==1024||bytes.readUInt32BE(20)!==1536||
    createHash('sha256').update(bytes).digest('hex')!==source.sha256)throw Error('V3_PORTRAIT_BYTES_MISMATCH');
 return {...entry,reviewPortrait:source,voiceReviewRequired:true,renderStatus:'NOT_RENDERED',rightsStatus:'UNVERIFIED'};
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const arg=process.argv[2];
 if(/^--review-episode=teacher-v3-0[234]$/.test(arg??'')){console.log(JSON.stringify(buildAdditionalV3Review(arg.split('=')[1]),null,2));process.exit(0)}
 if(!/^--day=[0-6]$/.test(arg??''))throw Error('PASS --day=0 THROUGH --day=6 (REVIEW ONLY)');
 console.log(JSON.stringify(buildBatch(Number(arg.slice(6))),null,2));
}
