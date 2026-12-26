// Read-only adapter for the existing staging job slots. No network, scheduling,
// rendering, database write or publishing. A fresh external editorial source
// may provide candidates later; no provider invocation or recycled template.
import fs from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {createHash} from 'node:crypto';
import {RECOVERY_LABEL,RECOVERY_DATE} from './preclaim-recovery-20261220.mjs';
import {buildBatch,buildV3LaunchDayReview,validateEditorial} from './generate.mjs';
import {isNineRuntimeDate,nineRotationSlots,nineProduct,nineProductIds,nineCategories,nineArchiveHistory,nineExpandedSources,nineProductUsage,readNineDraftBatches} from './nine-recurring-runtime.mjs';
const read=name=>JSON.parse(fs.readFileSync(new URL(name,import.meta.url),'utf8'));
const library=read('./library.json'), editorial=read('./editorial-v2.json'), catalog=read('../saleable-product-catalog.json');
const release=read('./v3-release-review.json');
const products=new Map(catalog.products.map(p=>[p.id,p]));
const slots=Object.freeze([['00:00','money'],['08:00','relationship'],['12:00','career'],['20:00','social']]);
const hash=s=>createHash('sha256').update(s).digest('hex');
const norm=s=>s.normalize('NFKC').replace(/[^가-힣a-zA-Z0-9]/g,'').toLowerCase();
const fail=reason=>{throw Error(reason)};
const fingerprint=lines=>hash(norm(lines.slice(0,3).join('')));
const shingle=s=>{const n=norm(s),a=new Set();for(let i=0;i+2<n.length;i++)a.add(n.slice(i,i+3));return a};
function similarity(a,b){const x=shingle(a),y=shingle(b);if(!x.size||!y.size)return 0;let hit=0;for(const t of x)if(y.has(t))hit++;return hit/(x.size+y.size-hit)}
function asText(row){
 if(!row||typeof row!=='object')fail('HISTORY_TEXT_INCOMPLETE');
 const l=row.narration??row.narrationDraft;
 if(row.sourceFormat==='legacy-flat'){
  if(l!==undefined||typeof row.legacyText!=='string'||!norm(row.legacyText)||typeof row.id!=='string'||!row.id||typeof row.hook!=='string'||!norm(row.hook))fail('HISTORY_LEGACY_TEXT_INCOMPLETE');
  return {id:row.id,hook:row.hook,sourceFormat:'legacy-flat',legacyText:row.legacyText};
 }
 if(!Array.isArray(l)||l.length!==4||l.some(x=>typeof x!=='string'||!norm(x)))fail('HISTORY_TEXT_INCOMPLETE');
 const hook=row.hook??row.cover??l[0];
 if(typeof hook!=='string'||!norm(hook))fail('HISTORY_HOOK_INCOMPLETE');
 return {id:row.id??row.topicKey??null,hook,narration:l};
}
// Preserve legacy narration verbatim; never invent sections or discard historical rows.
export function buildStagingHistory(snapshot){
 if(snapshot?.source!=='isolated-staging-review-snapshot'||snapshot.truncated!==false||
  !Array.isArray(snapshot.editorial_rows)||!Array.isArray(snapshot.job_rows)||
  !Number.isSafeInteger(snapshot.editorial_count)||!Number.isSafeInteger(snapshot.job_count)||
  snapshot.editorial_count!==snapshot.editorial_rows.length||snapshot.job_count!==snapshot.job_rows.length)fail('STAGING_HISTORY_SNAPSHOT_INCOMPLETE');
 const items=[],productUsage=Object.fromEntries(nineProductIds().map(id=>[id,0]));
 let productUsageComplete=true;
 const nonempty=x=>typeof x==='string'&&x.trim().length>0;
 for(const row of snapshot.editorial_rows){
  if(!row||!nonempty(row.topic_key)||!nonempty(row.hook)||!nonempty(row.narration_draft))fail('STAGING_EDITORIAL_ROW_INCOMPLETE');
  if(row.source==='reference_template_only'||row.source==='offline_staging_draft_not_published'){
   items.push(asText({id:row.topic_key,hook:row.hook,sourceFormat:'legacy-flat',legacyText:row.narration_draft}));
  }else if(row.source==='teacher-v3-private-plan-only'){
   if(!row.topic_key.startsWith('teacher-v3-recurring:'))fail('STAGING_RECURRING_TOPIC_MISMATCH');
   let lines;try{lines=JSON.parse(row.narration_draft)}catch{fail('STAGING_RECURRING_JSON_INVALID')}
   items.push(asText({id:row.topic_key.slice('teacher-v3-recurring:'.length),hook:row.hook,narration:lines}));
  }else fail('UNKNOWN_STAGING_EDITORIAL_SOURCE');
 }
 for(const row of snapshot.job_rows){
  if(!row||!nonempty(row.topic_key)||typeof row.has_media!=='boolean')fail('STAGING_JOB_ROW_INCOMPLETE');
  const b=row.storyboard;
  if(!b||b.topicKey!==row.topic_key)fail('STAGING_JOB_STORYBOARD_MISSING');
  const story=asText({id:row.topic_key,hook:b.hook,narration:b.narrationDraft});
  if(row.plan!==null){
   const e=row.plan;
   if(!e||!nonempty(e.candidateId)||row.topic_key!=='teacher-v3-recurring:'+e.candidateId||
    e.cover!==story.hook||JSON.stringify(e.narration)!==JSON.stringify(story.narration))fail('STAGING_JOB_PLAN_DRIFT');
   items.push(asText({id:e.candidateId,hook:e.cover,narration:e.narration}));
   if(nineProduct(e.productId))productUsage[e.productId]++;else productUsageComplete=false;
  }else items.push(story);
 }
 return {source:'isolated-staging-review-ledger',truncated:false,items,productUsage,productUsageComplete,
  sourceCounts:{editorial:snapshot.editorial_count,jobs:snapshot.job_count,legacyFlat:items.filter(x=>x.sourceFormat==='legacy-flat').length}};
}
// A past date may only be inspected for its exact existing reserved batch.
 // The staging gateway and per-job preflight must still prove a whole unclaimed day.
export function resolveReservedRenderDate(label,now=Date.now()){
 const exactLabel=label===RECOVERY_LABEL?`render-recurring-day-${RECOVERY_DATE.replaceAll('-','')}-once`:label;
 const m=/^render-recurring-day-(\d{4})(\d{2})(\d{2})-once$/.exec(exactLabel??'');
 if(!m||!Number.isFinite(now))fail('EXACT_DAILY_LABEL_REQUIRED');
 const date=m.slice(1).join('-'),tomorrow=new Date(now+33*3600000).toISOString().slice(0,10);
 if(date<'2026-12-17'||date>tomorrow)fail('DAILY_DATE_OUTSIDE_WINDOW');
 existingSlotIdentity(date,'00:00');
 return date;
}
export function validateReservedDayGate(response,date){
 if(response?.state!=='PRIVATE_RESERVED_DAY_READY'||response.date!==date||response.previousComplete!==4||
  response.publicationAllowed!==false||response.dmAllowed!==false||
  typeof response.previousReservedDate!=='string'||response.previousReservedDate<'2026-12-16'||response.previousReservedDate>=date||
  !Number.isSafeInteger(response.calendarGapDays)||response.calendarGapDays<0)fail('PRIVATE_RESERVED_DAY_GATE_INVALID');
 existingSlotIdentity(response.previousReservedDate,'00:00');
 const gap=(Date.parse(date+'T00:00:00Z')-Date.parse(response.previousReservedDate+'T00:00:00Z'))/86400000-1;
 if(response.calendarGapDays!==gap)fail('PRIVATE_RESERVED_DAY_GATE_GAP_DRIFT');
 return response;
}
export function existingSlotIdentity(date,slot){
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!slots.some(([s])=>s===slot))fail('INVALID_KST_DATE_OR_SLOT');
 const d=new Date(date+'T'+slot+':00+09:00');
 const local=new Date(d.getTime()+9*3600000);
 if(!Number.isFinite(d.getTime())||local.toISOString().slice(0,10)!==date)fail('INVALID_KST_DATE_OR_SLOT');
 const iso=d.toISOString();
 return {slotKst:slot,scheduledFor:iso,jobKey:hash('7377653|short-video|'+iso),expectedTopic:'staging-unassigned:short-video:'+iso.slice(0,19).replace(/\D/g,'')};
}
function matchSlot(date,slot,jobs){
 const identity=existingSlotIdentity(date,slot);
 const matching=jobs.filter(j=>Date.parse(j.scheduled_for)===Date.parse(identity.scheduledFor));
 if(matching.length!==1)fail('EXISTING_SLOT_MISSING_OR_DUPLICATE:'+slot);
 const j=matching[0];
 if(j.job_key!==identity.jobKey||j.kind!=='short-video'||j.status!=='PENDING'||j.topic_key!==identity.expectedTopic||j.origin!=='isolated-staging-only'||j.can_publish!=='false'||j.rights_verified!==false||j.editorial_approved!==false||j.has_media!==false)fail('SLOT_NOT_UNASSIGNED_PRIVATE:'+slot);
 return identity;
}
function makeRegistry(){
 const a=release.rights.portrait;
 const r=release.publicationPreparation.firstDayPlan.portraitSourceReadiness;
 if(r.stagedSourceHandoff?.sha256VerifiedCount!==3||r.stagedSourceHandoff?.productionDBChanged!==false)fail('STAGING_SOURCE_PROOF_MISSING');
 const items=buildV3LaunchDayReview().entries.map((p,i)=>{
  const x=i===0?{sha256:a.sha256,sourceStorage:'existing-geumun-review-asset'}:r.approvedSources[p.id];
  if(!x||!/^[a-f0-9]{64}$/.test(x.sha256)||i>0&&(x.sourceStorage!=='staging-private-portrait-chunks'||x.privateMotionReviewAuthorized!==true))fail('EXACT_PORTRAIT_SOURCE_UNAVAILABLE');
  return [p.category,{teacher:p.teacher,sha256:x.sha256,sourceStorage:x.sourceStorage,sourceEpisodeId:p.id}];
 });
 return new Map(items);
}
function freshCandidate(e){
 const t=library.teachers[e.category],p=products.get(e.productId);
 if(!t||!p||p.category!==e.category||!p.landingPath.startsWith('/')||p.landingPath.startsWith('//'))fail('INVALID_TEACHER_OR_PRODUCT');
 const {lines,captionPhrases}=validateEditorial(e,t);
 // A deterministic emphasis only on the exact keyword; future V3 editorial
 // emphasis and actual motion/voice QA are still required before render.
 return {id:e.id,category:e.category,teacher:t.name,productId:p.id,landingPath:p.landingPath,cover:e.hook,narration:lines,captionPhrases,commentKeywordFuture:e.keyword,emphasis:["'"+e.keyword+"'"]};
}
function repeated(p,history){
 const hook=norm(p.cover),body=p.narration.slice(1,3).join(' '),full=p.narration.join(' ');
 return history.some(h=>{
  if(h.id===p.id||h.id===p.supersedes||norm(h.hook)===hook||similarity(h.hook,p.cover)>=0.82)return true;
  if(h.sourceFormat==='legacy-flat'){
   const legacy=h.legacyText.replace(/\\r\\n|\\n/g,'\n'),n=norm(legacy);
   return n.includes(norm(body))||n.includes(norm(p.narration.slice(0,3).join(' ')))||
    similarity(legacy,full)>=0.82||similarity(legacy,body)>=0.82||similarity(h.hook+' '+legacy,full)>=0.82;
  }
  return fingerprint(h.narration)===fingerprint(p.narration)||similarity(h.narration.slice(1,3).join(' '),body)>=0.82;
 });
}
// Reuse the exact recurring duplicate gate for read-only expansion inventory.
export function editorialMatchesHistory(p,history){
 if(!Array.isArray(history))fail('EXPANSION_HISTORY_REQUIRED');
 return repeated(p,history.map(asText));
}
// Validate the independent new-script supply against ALL historical editorial
// entries, not just the four consumed first-day scripts. No provider API call.
export function validateFreshEditorialPool(raw,history=[]){
 if(raw?.schemaVersion!==1||raw.source!=='chatgpt-editorial-draft'||raw.reviewOnly!==true||
  raw.publicationAllowed!==false||raw.dmAllowed!==false||raw.paidGenerationAllowed!==false||
  !Array.isArray(raw.candidates)||raw.candidates.length<1||raw.candidates.length>100||
  !Array.isArray(history))fail('FRESH_EDITORIAL_POOL_CONTRACT');
 const registry=makeRegistry();
 const used=[...history.map(asText),...buildV3LaunchDayReview().entries.map(asText),
  ...library.episodes.map(e=>asText({id:e.id,narration:[e.hook,e.answer,e.example,e.cta]}))];
 for(let day=0;day<7;day++)used.push(...buildBatch(day).map(asText));
 const ids=new Set(),result=[];
 for(const e of raw.candidates){
  if(!e||typeof e.id!=='string'||!/^teacher-future-[a-z0-9-]{8,64}$/.test(e.id)||!registry.has(e.category)||ids.has(e.id))fail('FRESH_EDITORIAL_ID_OR_CATEGORY');
  const p=freshCandidate(e);
  if(repeated(p,used))fail('FRESH_EDITORIAL_REPEATS_HISTORY:'+e.id);
  ids.add(e.id);used.push(asText(p));result.push(e);
 }
 return result;
}
export function readFreshEditorialPool(){return validateFreshEditorialPool(read('./recurring-fresh-candidates.json'))}
// Immutable dated replenishment files. The initial four candidates remain in
// their original file. No lifetime 100-entry limit: 100 bounds each planner
// input, not the historical supply. Missing/invalid history fails closed.
const entryText=e=>asText({id:e.id,hook:e.hook,narration:[e.hook,e.answer,e.example,e.cta]});
export function validateEditorialBatches(seed,batches){
 if(!Array.isArray(batches))fail('DATED_EDITORIAL_BATCH_LIST_REQUIRED');
 const all=validateFreshEditorialPool(seed), dates=new Set();
 for(const raw of batches){
  const date=raw?.batchDateKst;
  if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||dates.has(date))fail('DATED_EDITORIAL_BATCH_DATE');
  existingSlotIdentity(date,'00:00');
  if(!Array.isArray(raw.candidates)||raw.candidates.length<1||raw.candidates.length>4||
    new Set(raw.candidates.map(e=>e.category)).size!==raw.candidates.length||
    raw.candidates.some(e=>!e.id?.startsWith('teacher-future-'+date.replaceAll('-','')+'-')))fail('DATED_EDITORIAL_BATCH_SCOPE');
  const accepted=validateFreshEditorialPool(raw,all.map(entryText));
  dates.add(date);all.push(...accepted);
 }
 return all;
}
export function readEditorialBatches(){
 const folder=new URL('./recurring-editorial-batches/',import.meta.url);
 const names=fs.readdirSync(folder).filter(n=>n!=='README.md').sort();
 return names.map(name=>{
  if(!/^\d{4}-\d{2}-\d{2}\.json$/.test(name))fail('UNEXPECTED_EDITORIAL_BATCH_FILE');
  const url=new URL(name,folder),stat=fs.lstatSync(url);
  if(!stat.isFile()||stat.isSymbolicLink()||stat.size>65536)fail('UNSAFE_EDITORIAL_BATCH_FILE');
  const raw=JSON.parse(fs.readFileSync(url,'utf8'));
  if(raw.batchDateKst!==name.slice(0,-5))fail('EDITORIAL_BATCH_FILENAME_MISMATCH');
  return raw;
 });
}
export function inspectEditorialInventory({history,seed=read('./recurring-fresh-candidates.json'),batches=readEditorialBatches()}={}){
 if(history?.source!=='isolated-staging-review-ledger'||history.truncated!==false||!Array.isArray(history.items))fail('INVENTORY_HISTORY_INCOMPLETE');
 const registry=makeRegistry();
 const fresh=validateEditorialBatches(seed,batches);
 const used=[...history.items.map(asText),...buildV3LaunchDayReview().entries.map(asText),...buildBatch(0).map(asText),
  ...library.episodes.slice(0,4).map(e=>asText({id:e.id,narration:[e.hook,e.answer,e.example,e.cta]}))];
 const existing=[];
 for(let day=1;day<7;day++)for(const p of buildBatch(day))if(registry.has(p.category)&&!repeated(p,used))existing.push(p);
 const available=fresh.filter(e=>!repeated(freshCandidate(e),used));
 const categories=slots.map(([,category])=>{
  const oldCount=existing.filter(x=>x.category===category).length;
  const freshCount=available.filter(x=>x.category===category).length;
  return {category,oldCount,freshCount,available:oldCount+freshCount,replenish:oldCount+freshCount<3};
 });
 // Fair bounded selection for the existing planner; archive remains intact.
 const incoming=slots.flatMap(([,category])=>available.filter(x=>x.category===category).slice(0,25));
 return {state:'PRIVATE_EDITORIAL_INVENTORY_ONLY',categories,incoming,allFreshCount:fresh.length,publicationAllowed:false,dmAllowed:false,paidGenerationAllowed:false};
}
// New-date runtime reuses all existing unused scripts, exact previously verified
// portrait sources, commercial catalog routes and the existing similarity gate.
function nineRegistry(){return new Map([...makeRegistry(),...nineExpandedSources()]);}
function canonicalNine(p){
 const product=nineProduct(p.productId);
 if(!product||product.category!==p.category||product.teacher!==p.teacher||product.keyword!==p.commentKeywordFuture)fail('NINE_CANDIDATE_PRODUCT_DRIFT:'+p.id);
 return {...p,landingPath:product.landingPath};
}
function nineFresh(e){
 const product=nineProduct(e.productId),teacher=library.teachers[e.category]??(e.category==='period'?{name:'태운',keyword:'시기운'}:null);
 if(!teacher||!product||product.category!==e.category||product.teacher!==teacher.name||product.keyword!==e.keyword||
    !/^teacher-future-[a-z0-9-]{8,64}$/.test(e.id??''))fail('NINE_FRESH_PRODUCT_OR_KEYWORD');
 const {lines,captionPhrases}=validateEditorial(e,teacher);
 return {id:e.id,category:e.category,teacher:teacher.name,productId:product.id,landingPath:product.landingPath,cover:e.hook,narration:lines,captionPhrases,commentKeywordFuture:e.keyword,emphasis:["'"+e.keyword+"'"]};
}
function nineCandidatePool(){
 const original=validateEditorialBatches(read('./recurring-fresh-candidates.json'),readEditorialBatches());
 const existing=Array.from({length:7},(_,i)=>buildBatch(i)).flat();
 const pool=[...Array.from({length:6},(_,i)=>buildBatch(i+1)).flat().map(canonicalNine),...original.map(nineFresh)];
 // Reject new scripts that duplicate any existing (including first-day or
 // historical v1) script, not merely those that have already been rendered.
 const archived=[...library.episodes.map(entryText),...existing.map(asText),...buildV3LaunchDayReview().entries.map(asText),...original.map(entryText)];
 const drafts=[...readNineDraftBatches('./expanded-editorial-batches/','expansion'),...readNineDraftBatches('./nine-recurring-editorial-batches/','nine')];
 for(const batch of drafts)for(const raw of batch.candidates){
  const p=nineFresh(raw);
  if(repeated(p,archived))fail('NINE_FRESH_DUPLICATES_ARCHIVE:'+p.id);
  pool.push(p);archived.push(asText(p));
 }
 if(new Set(pool.map(p=>p.id)).size!==pool.length)fail('NINE_DUPLICATE_CANDIDATE_ID');
 return pool;
}
function prepareNineRuntime(history){
 if(history?.source!=='isolated-staging-review-ledger'||history.truncated!==false||!Array.isArray(history.items))fail('NINE_HISTORY_INCOMPLETE');
 const counts=nineProductUsage(history),registry=nineRegistry(),used=[...history.items.map(asText),...nineArchiveHistory().map(asText),
  ...buildV3LaunchDayReview().entries.map(asText),...buildBatch(0).map(asText),...library.episodes.slice(0,4).map(entryText)];
 const pool=nineCandidatePool().filter(p=>!repeated(p,used));
 return {counts,registry,used,pool};
}
export function inspectNineRuntimeInventory({history,date}={}){
 if(!isNineRuntimeDate(date))fail('NINE_DATE_REQUIRED');
 const {counts,pool}=prepareNineRuntime(history);
 const categories=nineCategories().map(category=>{
  const ids=nineProductIds(category),minimum=Math.min(...ids.map(id=>counts.get(id)));
  const due=ids.filter(id=>counts.get(id)===minimum),available=pool.filter(p=>p.category===category),eligible=available.filter(p=>due.includes(p.productId));
  return {category,available:available.length,eligible:eligible.length,dueProducts:due,missingDueProducts:due.filter(id=>!eligible.some(p=>p.productId===id)),availableCandidates:available.map(p=>({id:p.id,productId:p.productId})),replenish:eligible.length<3};
 });
 return {state:'NINE_PRIVATE_EDITORIAL_INVENTORY_ONLY',date,rotation:nineRotationSlots(date),categories,usageByProduct:Object.fromEntries(counts),publicationAllowed:false,dmAllowed:false,paidGenerationAllowed:false};
}
function planNinePrivateDay(date,jobs,history,incoming){
 if(incoming.length!==0)fail('NINE_CANONICAL_ARCHIVE_ONLY');
 const {counts,registry,used,pool}=prepareNineRuntime(history),entries=[];
 for(const [slot,category] of nineRotationSlots(date)){
  const identity=matchSlot(date,slot,jobs),source=registry.get(category),ids=nineProductIds(category),minimum=Math.min(...ids.map(id=>counts.get(id)));
  // Never over-serve a product while the lowest-coverage product cohort has
  // no fresh script. Replenish the exact missing SKUs instead of recycling.
  const p=pool.find(x=>x.category===category&&counts.get(x.productId)===minimum&&!repeated(x,used));
  if(!source||!p)fail('NINE_FRESH_LOWEST_COVERAGE_SCRIPT_REQUIRED:'+category);
  used.push(asText(p));counts.set(p.productId,counts.get(p.productId)+1);entries.push(makePlanEntry(identity,p,source));
 }
 // Schema 2 cannot be written accidentally by the currently installed
 // four-category reservation function; the reviewed SQL migration is required.
 return {schemaVersion:2,date,timezone:'Asia/Seoul',state:'PRIVATE_DRY_RUN_ONLY',entries,existingJobsOnly:true,
  claimsWritten:0,renderStarted:false,publicHistoryVerified:false,publicationAllowed:false,dmAllowed:false,paidGenerationAllowed:false};
}
// Shared canonical entry, not a second planning or reservation pass.
function makePlanEntry(identity,p,source){
 const category=p.category;
 return {...identity,candidateId:p.id,category,teacher:p.teacher,productId:p.productId,
   landingPath:p.landingPath,cover:p.cover,narration:p.narration,captionPhrases:p.captionPhrases,
   commentKeyword:p.commentKeywordFuture,editorialFingerprint:fingerprint(p.narration),portrait:source,
   sourceKind:p.id.startsWith('teacher-v2-')?'existing-unused-editorial':'incoming-unverified-editorial',
   reviewState:'PRIVATE_PLAN_ONLY',requiresActualRenderQA:true,publicationAllowed:false,dmAllowed:false,paidGenerationAllowed:false};
}
export function verifyReservedEditorial(entry){
 if(!entry||typeof entry.scheduledFor!=='string')fail('RECURRING_ENTRY_REQUIRED');
 const date=new Date(Date.parse(entry.scheduledFor)+9*3600000).toISOString().slice(0,10);
 const nine=isNineRuntimeDate(date),identity=existingSlotIdentity(date,entry.slotKst),category=(nine?nineRotationSlots(date):slots).find(([s])=>s===entry.slotKst)?.[1];
 const source=(nine?nineRegistry():makeRegistry()).get(category);
 if(nine){
  const found=nineCandidatePool().filter(e=>e.id===entry.candidateId&&e.category===category);
  if(found.length!==1||!source||repeated(found[0],nineArchiveHistory().map(asText))||!isDeepStrictEqual(entry,makePlanEntry(identity,found[0],source)))fail('NINE_RECURRING_CANONICAL_ENTRY_MISMATCH');
  return {entry,objectKey:'teacher-recurring/'+date+'/'+entry.jobKey+'.mp4',renderId:'teacher-recurring-'+entry.jobKey};
 }
 const pool=Array.from({length:6},(_,i)=>buildBatch(i+1)).flat();
 if(entry.candidateId?.startsWith('teacher-future-')){
   const fresh=validateEditorialBatches(read('./recurring-fresh-candidates.json'),readEditorialBatches());
   const match=fresh.find(e=>e.id===entry.candidateId);
   if(match)pool.push(freshCandidate(match));
 }
 const found=pool.filter(e=>e.id===entry.candidateId&&e.category===category);
 if(found.length!==1||!source||!isDeepStrictEqual(entry,makePlanEntry(identity,found[0],source)))fail('RECURRING_CANONICAL_ENTRY_MISMATCH');
 return {entry,objectKey:'teacher-recurring/'+date+'/'+entry.jobKey+'.mp4',renderId:'teacher-recurring-'+entry.jobKey};
}
export function planPrivateDay({date,jobs,history,incoming=[]}={}){
 if(!Array.isArray(jobs)||jobs.length!==4||history?.source!=='isolated-staging-review-ledger'||history.truncated!==false||!Array.isArray(history.items)||!Array.isArray(incoming)||incoming.length>100)fail('PRIVATE_PLANNING_INPUT_INCOMPLETE');
 if(isNineRuntimeDate(date))return planNinePrivateDay(date,jobs,history,incoming);
 const registry=makeRegistry();
 const previous=buildV3LaunchDayReview().entries;
 const used=[...history.items.map(asText),...previous.map(asText),...buildBatch(0).map(asText),
  ...library.episodes.slice(0,4).map(e=>asText({id:e.id,narration:[e.hook,e.answer,e.example,e.cta]}))];
 const pool=[];
 // Do not regenerate the existing 28 scripts. Reuse only untouched entries,
 // while preserving the historical v1/v2/v3 identities.
 for(let day=1;day<7;day++)for(const p of buildBatch(day))if(registry.has(p.category))pool.push(p);
 for(const e of incoming){
  if(!e||typeof e.id!=='string'||!/^teacher-future-[a-z0-9-]{8,64}$/.test(e.id)||!registry.has(e.category))fail('UNSUPPORTED_FRESH_CANDIDATE');
  pool.push(freshCandidate(e));
 }
 if(new Set(pool.map(x=>x.id)).size!==pool.length)fail('DUPLICATE_CANDIDATE_ID');
 const entries=[];
 for(const [slot,category] of slots){
  const identity=matchSlot(date,slot,jobs),source=registry.get(category);
  const p=pool.find(x=>x.category===category&&!repeated(x,used));
  if(!p)fail('FRESH_FOUR_TOPIC_BATCH_UNAVAILABLE:'+category);
  used.push(asText(p));
  entries.push(makePlanEntry(identity,p,source));
 }
 return {schemaVersion:1,date,timezone:'Asia/Seoul',state:'PRIVATE_DRY_RUN_ONLY',entries,existingJobsOnly:true,
  claimsWritten:0,renderStarted:false,publicHistoryVerified:false,publicationAllowed:false,dmAllowed:false,paidGenerationAllowed:false};
}

/** Bridge the existing planner and reservation readback to a deterministic private
 * render manifest. It deliberately does not claim, render, upload or publish.
 * All snapshots must originate from the trusted staging reader; never client input.
 * The future executor must atomically claim each job and reconcile storage again.
 */
export function preparePrivateRenderManifest({planningInput,reservedJobs,renderHistory,storageHistory}={}){
 const plan=planPrivateDay(planningInput);
 if(!Array.isArray(reservedJobs)||reservedJobs.length!==4||
    renderHistory?.source!=='isolated-staging-render-ledger'||renderHistory.truncated!==false||!Array.isArray(renderHistory.items)||
    storageHistory?.source!=='unboda-social-private-review'||storageHistory.truncated!==false||!Array.isArray(storageHistory.keys))
   fail('RENDER_HANDOFF_SNAPSHOT_INCOMPLETE');
 if(renderHistory.items.some(x=>!x||typeof x.jobKey!=='string'||typeof x.candidateId!=='string'||typeof x.editorialFingerprint!=='string'||typeof x.objectKey!=='string')||
    storageHistory.keys.some(x=>typeof x!=='string'))fail('RENDER_HISTORY_MALFORMED');
 const digests=new Set(reservedJobs.map(j=>j.content?.teacherV3PlanDigest));
 if(digests.size!==1||!/^[a-f0-9]{64}$/.test([...digests][0]??''))fail('RESERVATION_DIGEST_MISSING_OR_SPLIT');
 const entries=plan.entries.map(e=>{
   const matches=reservedJobs.filter(j=>j.job_key===e.jobKey);
   if(matches.length!==1)fail('RENDER_RESERVATION_MISSING_OR_DUPLICATE');
   const j=matches[0],c=j.content;
   if(j.kind!=='short-video'||j.status!=='REVIEW'||Date.parse(j.scheduled_for)!==Date.parse(e.scheduledFor)||
      j.topic_key!=='teacher-v3-recurring:'+e.candidateId||j.rights_verified!==false||j.editorial_approved!==false||j.media_hash!==null||
      c?.origin!=='isolated-staging-only'||c.canPublish!==false||c.realMediaReady!==false||c.userApprovalGranted!==false||
      !isDeepStrictEqual(c.teacherV3Plan,e))fail('RENDER_RESERVATION_DRIFT');
   const objectKey='teacher-recurring/'+plan.date+'/'+e.jobKey+'.mp4';
   if(storageHistory.keys.includes(objectKey)||renderHistory.items.some(h=>h.jobKey===e.jobKey||h.candidateId===e.candidateId||h.editorialFingerprint===e.editorialFingerprint||h.objectKey===objectKey))
      fail('PRIOR_RENDER_OR_OBJECT_RECONCILIATION_REQUIRED');
   return {...e,objectKey,maxBytes:45000000,disclosure:'AI 생성 영상',renderId:'teacher-recurring-'+e.jobKey,
     reservationDigest:[...digests][0],renderAllowed:false,requiresAtomicClaim:true,requiresPrivateSourceVerification:true,
     automatedPublicationAllowed:false,dmAllowed:false,paidGenerationAllowed:false};
 });
 return {schemaVersion:1,date:plan.date,timezone:plan.timezone,state:'PRIVATE_RENDER_MANIFEST_ONLY',entries,
   reservationVerified:true,claimsWritten:0,renderStarted:false,publicationAllowed:false,dmAllowed:false,paidGenerationAllowed:false};
}
