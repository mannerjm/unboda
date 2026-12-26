// Existing planner execution bridge. No new schedule, editorial generation or render.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {buildStagingHistory,inspectEditorialInventory,inspectNineRuntimeInventory,planPrivateDay,existingSlotIdentity,verifyReservedEditorial,validateReservedDayGate} from './recurring-private-plan.mjs';
import {isNineRuntimeDate} from './nine-recurring-runtime.mjs';
import {recurringWorkerRpc,recurringStoragePreflight} from './recovery-private-transfer.mjs';
const need=(ok,code)=>{if(!ok)throw Error(code)};
export function exactPlanningDate(label){
 const m=/^plan-recurring-day-(\d{4})(\d{2})(\d{2})-once$/.exec(label??'');
 need(m,'EXACT_PLANNER_LABEL');
 const date=m.slice(1).join('-');
 existingSlotIdentity(date,'00:00');
 return date;
}
export function buildFromSnapshot(date,snapshot){
 need(snapshot?.state==='PRIVATE_PLANNER_SNAPSHOT'&&snapshot.publicationAllowed===false&&snapshot.previousComplete===4&&
 /^[a-f0-9]{64}$/.test(snapshot.digest??''),'PRIVATE_PLANNER_SNAPSHOT_REQUIRED');
 validateReservedDayGate({...snapshot,state:'PRIVATE_RESERVED_DAY_READY',date},date);
 const history=buildStagingHistory(snapshot.history),nine=isNineRuntimeDate(date),inventory=nine?inspectNineRuntimeInventory({history,date}):inspectEditorialInventory({history});
 const plan=planPrivateDay({date,jobs:snapshot.jobs,history,incoming:nine?[]:inventory.incoming});
 need(plan.entries.length===4&&plan.publicationAllowed===false&&plan.dmAllowed===false&&plan.paidGenerationAllowed===false,'PRIVATE_PLANNER_OUTPUT');
 const keys=plan.entries.map(e=>verifyReservedEditorial(e).objectKey);
 return {plan,keys,inventory:inventory.categories,digest:snapshot.digest,previousReservedDate:snapshot.previousReservedDate,calendarGapDays:snapshot.calendarGapDays};
}
// Consume all history rows exactly once (keyset order) and verify the digest
// over the server's canonical JSON text. No JSON reserialization, truncation,
// fallback to v1, partial reservation, or automatic retry.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const HEX=/^[0-9a-f]{64}$/;
const sha=s=>createHash('sha256').update(s,'utf8').digest('hex');
const PAGE_SIZE=8;
const parseObject=(raw,code)=>{
 need(typeof raw==='string',code);
 let x;try{x=JSON.parse(raw)}catch{throw Error(code)}
 need(x!==null&&typeof x==='object'&&!Array.isArray(x),code);return x;
};
export async function readPagedSnapshot(call,date){
 const m=await call('plan-snapshot-manifest',null,{date});
 need(m?.state==='PRIVATE_HISTORY_MANIFEST_V2'&&m.publicationAllowed===false&&m.dmAllowed===false&&HEX.test(m.digest??''),'PRIVATE_HISTORY_MANIFEST_INVALID');
 const h=parseObject(m.headerText,'PRIVATE_HISTORY_HEADER_INVALID');
 need(h.snapshotVersion===2&&h.date===date&&h.source==='isolated-staging-review-snapshot'&&h.truncated===false&&
  h.pageSize===PAGE_SIZE&&h.previousComplete===4&&Array.isArray(h.jobs)&&h.jobs.length===4&&
  Number.isSafeInteger(h.editorial_count)&&h.editorial_count>=0&&Number.isSafeInteger(h.job_count)&&h.job_count>=0,'PRIVATE_HISTORY_HEADER_INVALID');
 validateReservedDayGate({...h,state:'PRIVATE_RESERVED_DAY_READY',publicationAllowed:false,dmAllowed:false},date);
 const digest=createHash('sha256').update(m.headerText,'utf8');
 const history={source:h.source,truncated:false,editorial_count:h.editorial_count,job_count:h.job_count,editorial_rows:[],job_rows:[]};
 for(const [section,count,rows] of [['editorial',h.editorial_count,history.editorial_rows],['jobs',h.job_count,history.job_rows]]){
  digest.update('\n');
  let after=null;
  while(rows.length<count){
   const r=await call('plan-snapshot-page',null,{date,section,after});
   need(r?.state==='PRIVATE_HISTORY_PAGE_V2'&&r.date===date&&r.section===section&&r.after===after&&
    r.publicationAllowed===false&&r.dmAllowed===false&&Array.isArray(r.rows)&&
    r.rows.length>0&&r.rows.length<=Math.min(PAGE_SIZE,count-rows.length),'PRIVATE_HISTORY_PAGE_INVALID');
   for(const raw of r.rows){
    const row=parseObject(raw,'PRIVATE_HISTORY_ROW_INVALID');
    need(UUID.test(row.row_id??'')&&(after===null||row.row_id>after),'PRIVATE_HISTORY_ROW_ORDER');
    digest.update(sha(raw),'utf8');rows.push(row);after=row.row_id;
   }
  }
 }
 need(digest.digest('hex')===m.digest,'PRIVATE_HISTORY_DIGEST_MISMATCH');
 return {...h,state:'PRIVATE_PLANNER_SNAPSHOT',publicationAllowed:false,dmAllowed:false,digest:m.digest,history};
}
async function testPagedSnapshot(base,date){
 // Mock canonical server row strings. Large enough to exceed the original
 // whole-response cap; no actual scripts, API, data writes or renders.
 const uid=i=>'00000000-0000-0000-0000-'+i.toString(16).padStart(12,'0');
 const editorial=Array.from({length:100},(_,i)=>JSON.stringify({row_id:uid(i+1),topic_key:'mock-'+i,hook:'검증 '+i,narration_draft:'이력확인'.repeat(90),source:'reference_template_only'}));
 const jobs=Array.from({length:40},(_,i)=>JSON.stringify({row_id:uid(i+1),topic_key:'job-'+i,storyboard:{topicKey:'job-'+i,hook:'확인 '+i,narrationDraft:['검증 첫 줄','검증 둘째 줄','검증 셋째 줄','검증 마지막 줄']},plan:null,has_media:false}));
 const header={snapshotVersion:2,date,source:'isolated-staging-review-snapshot',truncated:false,editorial_count:editorial.length,job_count:jobs.length,pageSize:PAGE_SIZE,jobs:base.jobs,previousComplete:4,previousReservedDate:base.previousReservedDate,calendarGapDays:base.calendarGapDays};
 const headerText=JSON.stringify(header),digest=sha(headerText+'\n'+editorial.map(sha).join('')+'\n'+jobs.map(sha).join(''));
 need(Buffer.byteLength(JSON.stringify({editorial,jobs}))>60000,'PRIVATE_HISTORY_TEST_SIZE');
 const manifest={state:'PRIVATE_HISTORY_MANIFEST_V2',headerText,digest,publicationAllowed:false,dmAllowed:false};
 function mock(mutate=r=>r){
  return async(action,d,e)=>{
   assert.equal(d,null);
   if(action==='plan-snapshot-manifest')return mutate({...manifest});
   assert.equal(action,'plan-snapshot-page');
   const all=e.section==='editorial'?editorial:jobs,first=e.after===null?0:all.findIndex(x=>JSON.parse(x).row_id===e.after)+1;
   const r={state:'PRIVATE_HISTORY_PAGE_V2',date,section:e.section,after:e.after,rows:all.slice(first,first+PAGE_SIZE),publicationAllowed:false,dmAllowed:false};
   assert.ok(Buffer.byteLength(JSON.stringify(r))<60000);
   return mutate(r);
  };
 }
 const assembled=await readPagedSnapshot(mock(),date);
 assert.equal(assembled.digest,digest);assert.equal(assembled.history.editorial_rows.length,100);assert.equal(assembled.history.job_rows.length,40);
 assert.equal(buildStagingHistory(assembled.history).items.length,140);
 const shorter=await readPagedSnapshot(mock(r=>r.state==='PRIVATE_HISTORY_PAGE_V2'?{...r,rows:r.rows.slice(0,3)}:r),date);
 assert.equal(shorter.digest,digest);assert.equal(shorter.history.editorial_rows.length,100);
 const page=r=>r.state==='PRIVATE_HISTORY_PAGE_V2';
 const bad=[
  r=>page(r)?{...r,rows:r.rows.slice(1)}:r,
  r=>page(r)?{...r,rows:[r.rows[0],r.rows[0],...r.rows.slice(2)]}:r,
  r=>page(r)?{...r,rows:r.rows.toReversed()}:r,
  r=>page(r)?{...r,after:uid(999)}:r,
  r=>page(r)?{...r,rows:r.rows.map((x,i)=>i===0?x.replace('검증','변경'):x)}:r,
  r=>page(r)?{...r,dmAllowed:true}:r,
  r=>r.state==='PRIVATE_HISTORY_MANIFEST_V2'?{...r,digest:'0'.repeat(64)}:r,
  r=>r.state==='PRIVATE_HISTORY_MANIFEST_V2'?{...r,headerText:JSON.stringify({...header,editorial_count:0})}:r,
 ];
 for(const mutate of bad)await assert.rejects(()=>readPagedSnapshot(mock(mutate),date));
 console.log(JSON.stringify({state:'PRIVATE_PAGED_HISTORY_CONTRACT_PASS',mockRows:140,historyBytes:Buffer.byteLength(JSON.stringify({editorial,jobs})),tamperCasesRejected:bad.length}));
}
async function main(){
 if(['self-test','self-test-pagination'].includes(process.argv[2])){
  const date=exactPlanningDate('plan-recurring-day-20261217-once');
  const jobs=['00:00','08:00','12:00','20:00'].map(slot=>{const i=existingSlotIdentity(date,slot);return {job_key:i.jobKey,scheduled_for:i.scheduledFor,kind:'short-video',status:'PENDING',topic_key:i.expectedTopic,origin:'isolated-staging-only',can_publish:'false',rights_verified:false,editorial_approved:false,has_media:false}});
  const s={state:'PRIVATE_PLANNER_SNAPSHOT',publicationAllowed:false,dmAllowed:false,previousComplete:4,previousReservedDate:'2026-12-16',calendarGapDays:0,digest:'a'.repeat(64),jobs,history:{source:'isolated-staging-review-snapshot',truncated:false,editorial_count:0,job_count:0,editorial_rows:[],job_rows:[]}};
  await testPagedSnapshot(s,date);
  if(process.argv[2]==='self-test-pagination')return;
  const x=buildFromSnapshot(date,s);
  assert.equal(x.plan.entries.length,4);assert.equal(new Set(x.keys).size,4);
  for(const bad of [{...s,previousComplete:3},{...s,calendarGapDays:1},{...s,dmAllowed:true},{...s,history:{...s.history,truncated:true}},{...s,jobs:jobs.slice(0,3)}])assert.throws(()=>buildFromSnapshot(date,bad));
  assert.throws(()=>exactPlanningDate('render-recurring-day-20261217-once'));
  console.log('EXISTING_PRIVATE_PLANNER_BRIDGE_CONTRACT_PASS');return;
 }
 need(process.argv[2]==='reserve-once'&&process.env.GITHUB_RUN_ATTEMPT==='1','PRIVATE_PLANNER_EXECUTION_GUARD');
 const date=exactPlanningDate(process.env.PRIVATE_PLAN_LABEL);
 const tomorrow=new Date(Date.now()+33*3600000).toISOString().slice(0,10);
 need(date===tomorrow,'PRIVATE_PLANNER_TOMORROW_ONLY');
 const key=existingSlotIdentity(date,'00:00').jobKey;
 const call=(action,digest,evidence)=>recurringWorkerRpc({p_action:action,p_job_key:key,p_reservation_digest:digest,p_run_id:null,p_evidence:evidence});
 const x=buildFromSnapshot(date,await readPagedSnapshot(call,date));
 for(const k of x.keys)await recurringStoragePreflight(k);
 const r=await call('reserve-day',x.digest,{date,plan:x.plan,snapshotVersion:2});
 need(r?.state==='PRIVATE_DAY_RESERVED'&&r.written===4&&r.publicationAllowed===false&&r.renderStarted===false,'PRIVATE_PLANNER_RESERVE_UNCERTAIN_NO_RETRY');
 console.log(JSON.stringify({state:r.state,date,written:r.written,inventoryBefore:x.inventory,previousReservedDate:x.previousReservedDate,calendarGapDays:x.calendarGapDays,entries:x.plan.entries.map(e=>({slot:e.slotKst,candidateId:e.candidateId,category:e.category,productId:e.productId})),renderStarted:false,publicationAllowed:false,dmAllowed:false}));
}
main().catch(e=>{console.error('PRIVATE_PLANNER_STOPPED:',/^[A-Z0-9_:-]+$/.test(e.message)?e.message:'PRIVATE_PLANNER_REQUEST_OR_FILE_FAILED_NO_RETRY');process.exitCode=1});
