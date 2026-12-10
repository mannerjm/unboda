// Private editorial producer; historical v1 library remains unchanged for exact MP4 verification.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../../',import.meta.url));
const library=JSON.parse(fs.readFileSync(new URL('./library.json',import.meta.url),'utf8'));
const editorial=JSON.parse(fs.readFileSync(new URL('./editorial-v2.json',import.meta.url),'utf8'));
const catalog=JSON.parse(fs.readFileSync(new URL('../saleable-product-catalog.json',import.meta.url),'utf8'));
const products=new Map(catalog.products.map(p=>[p.id,p]));
const old=new Map(library.episodes.map(e=>[e.id,e]));
// Traditional terms are permitted when explained in context, not asserted as empirical predictions.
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
 const count=normalized(lines.join('')).length;
 if(!/[?？]$/.test(e.hook)||normalized(e.hook).length>20||!/(명리|사주|궁합)/.test(e.answer)||count<75||count>155)throw Error('EDITORIAL_CONTRACT:'+e.id+':'+count);
 if(lines.slice(0,3).some(s=>/댓글/.test(s))||e.keyword!==t.keyword||
    !e.cta.includes("댓글에 '"+t.keyword+"'을 남겨 주세요.")||
    (e.cta.match(/댓글/g)||[]).length!==1)throw Error('EXACT_COMMENT_KEYWORD_REQUIRED:'+e.id);
 if(e.category==='health'&&!/건강 진단은 아니에요|의학적 판단은 아니에요/.test(e.example))throw Error('HEALTH_NONDIAGNOSTIC_REQUIRED');
 const captionPhrases=lines.map(splitCaption);
 if(captionPhrases.some((group,i)=>group.join(' ')!==lines[i]))throw Error('CAPTION_TEXT_DRIFT');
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
  return {schemaVersion:2,id:e.id,supersedes:e.supersedes,category:e.category,teacher:t.name,portrait:t.portrait,mediaKind:'ai-talking-avatar',disclosure:'AI 생성 영상 · 전통 사주 해석',cover:e.hook,narration:lines,captionPhrases,visualBrief:{style:'editorial-not-advertisement',opening:'immediate spoken curiosity hook; no greeting, logo intro or promotion',captions:'short phrases, high contrast, audio-aligned; not approximate time splits',composition:'natural seated consultation framing where asset permits; no false claim of full-body motion',disclosurePlacement:'small readable persistent AI disclosure; brand attribution in account/profile, no spoken sales pitch',closing:'topic keyword only; no website, purchase, link or DM promise'},productId:p.id,landingPath:p.landingPath,commentKeywordFuture:t.keyword,ctaMode:'topic-comment-only',campaignStatus:'INACTIVE_NO_DM',targetSeconds:30,frame:{width:1080,height:1920},captionTiming:'ALIGN_PHRASES_TO_ACTUAL_AUDIO_REQUIRED',renderStatus:'NOT_RENDERED',rightsStatus:'UNVERIFIED',automatedPublicationAllowed:false,paidGenerationAllowed:false,dmAllowed:false};
 });
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const arg=process.argv[2];
 if(!/^--day=[0-6]$/.test(arg??''))throw Error('PASS --day=0 THROUGH --day=6 (REVIEW ONLY)');
 console.log(JSON.stringify(buildBatch(Number(arg.slice(6))),null,2));
}
