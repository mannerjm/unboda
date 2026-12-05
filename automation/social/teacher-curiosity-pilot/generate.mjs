// Separate private talking-avatar script producer. Never invokes generation or publishing APIs.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../../',import.meta.url));
const library=JSON.parse(fs.readFileSync(new URL('./library.json',import.meta.url),'utf8'));
const catalog=JSON.parse(fs.readFileSync(new URL('../saleable-product-catalog.json',import.meta.url),'utf8'));
const products=new Map(catalog.products.map(p=>[p.id,p]));
const banned=/재성|일간|비겁|식상|관성|인성|편재|정재|편관|정관|십성|용신|격국|천간|지지|신살|대운|세운|오행|무조건|반드시|100%|돈벼락|떼돈|부자가 된다|돈이 끊기지|망한다|이혼한다|치료된다|DM|디엠|댓글.*보내|지금.*구매/;
const normalized=s=>s.normalize('NFKC').replace(/[^가-힣a-zA-Z0-9]/g,'');
export function buildBatch(day,{usedIds=[],usedHooks=[]}={}){
 if(!Number.isInteger(day)||day<0||day>=7)throw Error('REVIEW_LIBRARY_EXHAUSTED_NO_REPEAT');
 if(!Array.isArray(usedIds)||!Array.isArray(usedHooks))throw Error('INVALID_REVIEW_HISTORY');
 if(library.reviewOnly!==true||library.automatedPublicationAllowed!==false||library.paidGenerationAllowed!==false)throw Error('PRIVATE_ONLY');
 const batch=library.episodes.slice(day*4,day*4+4);
 if(batch.length!==4||new Set(batch.map(e=>e.category)).size!==4)throw Error('FOUR_DISTINCT_CATEGORIES_REQUIRED');
 const seenIds=new Set(usedIds),seenHooks=new Set(usedHooks.map(normalized));
 return batch.map(e=>{
  const t=library.teachers[e.category],p=products.get(e.productId);
  if(!t||!p||p.category!==e.category||!p.landingPath.startsWith('/')||p.landingPath.startsWith('//')||!fs.existsSync(path.join(root,t.portrait)))throw Error('INVALID_TEACHER_OR_PRODUCT:'+e.id);
  const lines=[e.hook,e.answer,e.example,e.cta];
  const count=normalized(lines.join('')).length;
  if(lines.some(s=>typeof s!=='string'||banned.test(s))||!/[?？]$/.test(e.hook)||normalized(e.hook).length>30||!/사주|궁합/.test(e.answer)||!/운보다 무료 사주/.test(e.cta)||count<75||count>155)throw Error('EDITORIAL_CONTRACT:'+e.id+':'+count);
  const key=normalized(e.hook);if(seenIds.has(e.id)||seenHooks.has(key))throw Error('REPEAT_REJECTED:'+e.id);
  seenIds.add(e.id);seenHooks.add(key);
  return {schemaVersion:1,id:e.id,category:e.category,teacher:t.name,portrait:t.portrait,mediaKind:'ai-talking-avatar',disclosure:'운보다 AI 선생님 · AI 생성 영상',cover:e.hook,narration:lines,productId:p.id,landingPath:p.landingPath,commentKeywordFuture:t.keyword,ctaMode:'free-saju-only',freeSajuPath:catalog.freeSajuPath,targetSeconds:30,frame:{width:1080,height:1920},captionTiming:'ALIGN_TO_ACTUAL_AUDIO_REQUIRED',renderStatus:'NOT_RENDERED',rightsStatus:'UNVERIFIED',automatedPublicationAllowed:false,paidGenerationAllowed:false,dmAllowed:false};
 });
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const arg=process.argv[2];
 if(!/^--day=[0-6]$/.test(arg??''))throw Error('PASS --day=0 THROUGH --day=6 (REVIEW ONLY)');
 console.log(JSON.stringify(buildBatch(Number(arg.slice(6))),null,2));
}
