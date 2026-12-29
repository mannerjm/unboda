// Shared private nine-teacher production contract. No network, reservation,
// provider, renderer, publication or DM side effects.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
const read=name=>JSON.parse(fs.readFileSync(new URL(name,import.meta.url),'utf8'));
const need=(ok,code)=>{if(!ok)throw Error(code)};
const hex=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const hash=b=>createHash('sha256').update(b).digest('hex');
export const NINE_CONTRACT=read('./nine-recurring-runtime-contract.json');
const c=NINE_CONTRACT,products=new Map(c.products.map(p=>[p.id,p]));
const order=['money','relationship','career','social','health','growth','business','compatibility','period'];
const slots=['00:00','08:00','12:00','20:00'];
const keywords={money:'돈',relationship:'연애',career:'직장',social:'사람',health:'생활',growth:'공부',business:'사업',compatibility:'관계',period:'시기'};
need(c.schemaVersion===1&&c.state==='PRIVATE_NINE_RECURRING_CONTRACT_REVIEW'&&c.privateOnly===true&&c.publicationAllowed===false&&c.dmAllowed===false&&c.paidGenerationAllowed===false&&
 c.rotationStartKst==='2026-12-27'&&c.initialOffset===4&&isDeepStrictEqual(c.order,order)&&isDeepStrictEqual(c.slots,slots)&&products.size===65&&c.products.length===65&&new Set(c.products.map(p=>p.landingPath)).size===65,'NINE_CONTRACT_SCOPE');
for(const p of c.products)need(order.includes(p.category)&&typeof p.teacher==='string'&&p.teacher&&/^[a-z0-9-]+$/.test(p.id)&&
 /^\/(paid-analysis|special-analysis\/compatibility\/guide)\/[a-z0-9-]+$/.test(p.landingPath)&&p.keyword===(p.id==='new-year-fortune'?'신년':keywords[p.category]),'NINE_PRODUCT_SCOPE');
const epoch=date=>{
 need(typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date),'NINE_ROTATION_DATE');
 const t=Date.parse(date+'T00:00:00Z');
 need(Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===date,'NINE_ROTATION_DATE');return t/86400000;
};
export const isNineRuntimeDate=date=>epoch(date)>=epoch(c.rotationStartKst);
export function nineRotationSlots(date){
 need(isNineRuntimeDate(date),'NINE_ROTATION_NOT_EFFECTIVE');
 const offset=(c.initialOffset+(epoch(date)-epoch(c.rotationStartKst))*4)%9;
 return slots.map((slot,i)=>[slot,order[(offset+i)%9]]);
}
export function nineProduct(id){return products.get(id)}
export function nineProductIds(category){return c.products.filter(x=>category===undefined||x.category===category).map(x=>x.id)}
export function nineCategories(){return [...order]}
export function readNineDraftBatches(folder,kind){
 const root=new URL(folder,import.meta.url);
 return fs.readdirSync(root).filter(n=>n!=='README.md').sort().map(name=>{
  need(/^\d{4}-\d{2}-\d{2}\.json$/.test(name),'NINE_EDITORIAL_FILENAME');
  const f=new URL(name,root),st=fs.lstatSync(f);
  need(st.isFile()&&!st.isSymbolicLink()&&st.size<=65536,'NINE_EDITORIAL_FILE');
  const b=JSON.parse(fs.readFileSync(f,'utf8'));
  const prior=kind==='expansion',allowed=prior?order.slice(4):order;
  need(b.schemaVersion===1&&b.source===(prior?'chatgpt-expansion-editorial-review':'chatgpt-nine-recurring-editorial-draft')&&b.reviewOnly===true&&b.renderAllowed===false&&b.publicationAllowed===false&&b.dmAllowed===false&&b.paidGenerationAllowed===false&&b.batchDateKst===name.slice(0,-5)&&
   (prior||isNineRuntimeDate(b.batchDateKst))&&Array.isArray(b.candidates)&&b.candidates.length>=1&&b.candidates.length<=(prior?5:9)&&new Set(b.candidates.map(e=>e.category)).size===b.candidates.length&&
   b.candidates.every(e=>allowed.includes(e.category)&&e.id?.startsWith('teacher-future-'+b.batchDateKst.replaceAll('-','')+'-')),'NINE_EDITORIAL_BATCH');
  return b;
 });
}
const rawArchive=()=>[...read('./editorial-v2.json').episodes,...readNineDraftBatches('./expanded-editorial-batches/','expansion').flatMap(b=>b.candidates)];
const receipt=read('./portrait-candidate-receipt.json'),voice=read('./expanded-voice-review.json');
need(receipt.reviewOnly===true&&receipt.remoteBytesVerified===true&&receipt.publicationAllowed===false&&receipt.dmAllowed===false&&receipt.candidates.length===5&&
 voice.reviewOnly===true&&voice.voiceIdentityVerified===false&&voice.candidates.length===5&&
 c.voice.provider==='MeloTTS-local-cpu'&&c.voice.speaker==='KR'&&c.voice.speed===1.05&&c.voice.independentSpeaker===false&&hex(c.voice.modelSha256)&&
 c.archive.length===5&&new Set(c.archive.map(x=>x.candidateId)).size===5&&new Set(c.archive.map(x=>x.sourceEpisodeId)).size===5,'NINE_ARCHIVE_SCOPE');
export function nineArchiveHistory(){
 const raw=rawArchive();
 return c.archive.map(a=>{
  const row=receipt.candidates.find(x=>x.storageEpisodeId===a.sourceEpisodeId),v=voice.candidates.find(x=>x.episodeId===a.sourceEpisodeId),e=raw.find(x=>x.id===a.candidateId),p=nineProduct(a.productId);
  need(row?.category===a.category&&row.teacher===a.teacher&&row.sha256===a.sourceSha256&&row.remoteBytesVerified===true&&row.format==='PNG'&&isDeepStrictEqual(row.dimensions,[1024,1536])&&v?.portraitSha256===row.sha256&&v.privateBytesVerified===true&&v.sourceSpeaker==='KR'&&v.voiceModelSha256===c.voice.modelSha256&&
   p?.category===a.category&&p.teacher===a.teacher&&p.landingPath===a.landingPath&&p.keyword===a.keyword&&e?.category===a.category&&e.productId===a.productId&&e.keyword===a.keyword&&e.hook===a.hook&&
   /^teacher-v3-0[5-9]$/.test(a.sourceEpisodeId)&&a.objectKey==='teacher-expansion-full/'+(a.sourceEpisodeId==='teacher-v3-05'?'2026-12-23':'2026-12-26')+'/'+a.sourceEpisodeId+'.mp4'&&
   a.runId===(a.sourceEpisodeId==='teacher-v3-05'?51311650280:51897787141)&&hex(a.sha256)&&a.technicalReview==='passed'&&a.seconds>=18&&a.seconds<=30&&Number.isSafeInteger(a.bytes)&&a.bytes>=1024&&a.bytes<=45000000&&a.humanReviewRequired===true&&a.publicationAllowed===false&&a.dmAllowed===false,'NINE_VERIFIED_ARCHIVE_DRIFT');
  return {id:e.id,hook:e.hook,narration:[e.hook,e.answer,e.example,e.cta],productId:e.productId};
 });
}
export function nineExpandedSources(){
 nineArchiveHistory();
 return c.archive.map(a=>[a.category,{teacher:a.teacher,sha256:a.sourceSha256,sourceStorage:'staging-private-expansion-portrait-chunks',sourceEpisodeId:a.sourceEpisodeId}]);
}
export function nineExpansionPortraitSource(p,verifyBytes=false){
 const expected=nineExpandedSources().find(([,s])=>s.sourceEpisodeId===p?.sourceEpisodeId)?.[1];
 need(expected&&isDeepStrictEqual(expected,p),'NINE_RECURRING_PORTRAIT_SCOPE');
 const r=receipt.candidates.find(x=>x.storageEpisodeId===p.sourceEpisodeId);
 const path='review-assets/recurring-'+r.storageEpisodeId+'.png';
 need(r.bytes>2359296&&r.bytes<=3000000&&hex(r.sha256),'NINE_PORTRAIT_SOURCE');
 if(verifyBytes){
  const f=fileURLToPath(new URL('./'+path,import.meta.url)),st=fs.lstatSync(f),b=fs.readFileSync(f);
  need(st.isFile()&&!st.isSymbolicLink()&&st.size===r.bytes&&hash(b)===r.sha256&&b.subarray(0,8).toString('hex')==='89504e470d0a1a0a'&&b.subarray(12,16).toString()==='IHDR'&&b.readUInt32BE(16)===1024&&b.readUInt32BE(20)===1536,'NINE_PORTRAIT_EXACT_BYTES');
 }
 return {path,sha256:r.sha256,bytes:r.bytes,dimensions:r.dimensions,sourceKind:'generated-resemblance-candidate'};
}
export function nineProductUsage(history){
 need(history?.productUsageComplete===true&&history.productUsage&&Object.keys(history.productUsage).length===65,'NINE_DURABLE_PRODUCT_USAGE_REQUIRED');
 const counts=new Map();
 for(const id of nineProductIds()){
  const n=history.productUsage[id];need(Number.isSafeInteger(n)&&n>=0,'NINE_PRODUCT_COUNT_INVALID');counts.set(id,n);
 }
 for(const a of nineArchiveHistory())counts.set(a.productId,counts.get(a.productId)+1);
 return counts;
}
