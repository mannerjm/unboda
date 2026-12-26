// Read-only inventory for the additional five categories. No jobs, uploads or provider calls.
import fs from 'node:fs';
import {buildBatch,buildV3LaunchDayReview,validateEditorial} from './generate.mjs';
import {buildStagingHistory,inspectEditorialInventory,editorialMatchesHistory,validateEditorialBatches,readEditorialBatches} from './recurring-private-plan.mjs';
const read=name=>JSON.parse(fs.readFileSync(new URL(name,import.meta.url),'utf8'));
const need=(ok,code)=>{if(!ok)throw Error(code)};
const categories=['compatibility','health','business','growth','period'];
const library=read('./library.json');
const teachers={...library.teachers,period:{name:'태운',keyword:'시기운'}};
const lines=e=>[e.hook,e.answer,e.example,e.cta];
const asHistory=p=>({id:p.id,hook:p.cover,narration:p.narration});
const rawHistory=e=>({id:e.id,hook:e.hook,narration:lines(e)});
export function readExpansionEditorialBatches(){
 const root=new URL('./expanded-editorial-batches/',import.meta.url);
 return fs.readdirSync(root).sort().map(name=>{
  need(/^\d{4}-\d{2}-\d{2}\.json$/.test(name),'EXPANSION_BATCH_NAME');
  const f=new URL(name,root),st=fs.lstatSync(f);
  need(st.isFile()&&!st.isSymbolicLink()&&st.size<=65536,'EXPANSION_BATCH_FILE');
  const batch=JSON.parse(fs.readFileSync(f,'utf8'));
  need(batch.batchDateKst===name.slice(0,-5),'EXPANSION_BATCH_DATE');
  return batch;
 });
}
/**
 * @param {{snapshot: {source:string,truncated:boolean,editorial_count:number,job_count:number,editorial_rows:unknown[],job_rows:unknown[]},products:readonly {productId:string,category:string,teacher:string,reviewLandingPath:string,commentKeyword:string}[],batches?:any[]}} options
 */
export function inspectExpandedEditorialReview({snapshot,products,batches=readExpansionEditorialBatches()}){
 need(Array.isArray(products)&&products.length===65&&new Set(products.map(p=>p.productId)).size===65,'EXACT_EXPANDED_PRODUCT_REGISTRY');
 const productMap=new Map(products.map(p=>[p.productId,p]));
 const history=buildStagingHistory(snapshot),prior=history.items;
 const legacy=inspectEditorialInventory({history});
 const existing=Array.from({length:7},(_,i)=>buildBatch(i)).flat();
 const first=buildV3LaunchDayReview().entries;
 const originalFresh=validateEditorialBatches(read('./recurring-fresh-candidates.json'),readEditorialBatches());
 const archive=[...library.episodes.map(rawHistory),...existing.map(asHistory),...first.map(asHistory),...originalFresh.map(rawHistory)];
 const allDrafts=[],ids=new Set(),dates=new Set();
 for(const b of batches){
  need(b?.schemaVersion===1&&b.source==='chatgpt-expansion-editorial-review'&&b.reviewOnly===true&&b.renderAllowed===false&&b.publicationAllowed===false&&b.dmAllowed===false&&b.paidGenerationAllowed===false&&
  /^\d{4}-\d{2}-\d{2}$/.test(b.batchDateKst??'')&&!dates.has(b.batchDateKst)&&Array.isArray(b.candidates)&&b.candidates.length>=1&&b.candidates.length<=5&&new Set(b.candidates.map(e=>e.category)).size===b.candidates.length,'EXPANSION_BATCH_CONTRACT');
  dates.add(b.batchDateKst);
  for(const e of b.candidates){
   const product=productMap.get(e.productId),teacher=teachers[e.category];
   need(categories.includes(e.category)&&teacher&&product?.category===e.category&&product.teacher===teacher.name&&
    /^teacher-future-[a-z0-9-]{8,64}$/.test(e.id??'')&&e.id.startsWith('teacher-future-'+b.batchDateKst.replaceAll('-','')+'-')&&!ids.has(e.id),'EXPANSION_CANDIDATE_MAPPING');
   const v=validateEditorial(e,teacher),p={id:e.id,category:e.category,productId:e.productId,teacher:teacher.name,cover:e.hook,narration:v.lines,captionPhrases:v.captionPhrases,commentKeywordFuture:e.keyword,reviewLandingPath:product.reviewLandingPath};
   need(!editorialMatchesHistory(p,[...archive,...allDrafts.map(asHistory)]),'EXPANSION_DRAFT_DUPLICATES_ARCHIVE');
   ids.add(e.id);allDrafts.push(p);
  }
 }
 // Exact historical CTA words are preserved. A future campaign must bind the
 // actual video keyword; catalog preview words are not authorization to rewrite.
 const additional=categories.map(category=>{
  const candidates=[...existing.filter(p=>p.category===category),...allDrafts.filter(p=>p.category===category)];
  const available=[];
  for(const p of candidates){
   const product=productMap.get(p.productId);
   need(product?.category===category&&product.teacher===p.teacher,'EXPANSION_EXISTING_PRODUCT_MAPPING');
   if(editorialMatchesHistory(p,[...prior,...first.map(asHistory),...available.map(asHistory)]))continue;
   available.push({...p,reviewLandingPath:product.reviewLandingPath,keywordMatchesPreview:p.commentKeywordFuture===product.commentKeyword,renderAllowed:false,publicationAllowed:false,dmAllowed:false});
  }
  const oldCount=available.filter(p=>p.id.startsWith('teacher-v2-')).length,newCount=available.length-oldCount;
  return {category,oldCount,newCount,available:available.length,replenish:available.length<3,eligibleForRuntime:false,candidates:available};
 });
 return {state:'NINE_CATEGORY_EDITORIAL_REVIEW_ONLY',reviewOnly:true,historyVerified:true,renderAllowed:false,reservationAllowed:false,publicationAllowed:false,dmAllowed:false,paidGenerationAllowed:false,categories:[...legacy.categories,...additional],newDraftCount:allDrafts.length};
}
