// Existing planner execution bridge. No new schedule, editorial generation or render.
import assert from 'node:assert/strict';
import {buildStagingHistory,inspectEditorialInventory,planPrivateDay,existingSlotIdentity,verifyReservedEditorial,validateReservedDayGate} from './recurring-private-plan.mjs';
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
 const history=buildStagingHistory(snapshot.history),inventory=inspectEditorialInventory({history});
 const plan=planPrivateDay({date,jobs:snapshot.jobs,history,incoming:inventory.incoming});
 need(plan.entries.length===4&&plan.publicationAllowed===false&&plan.dmAllowed===false&&plan.paidGenerationAllowed===false,'PRIVATE_PLANNER_OUTPUT');
 const keys=plan.entries.map(e=>verifyReservedEditorial(e).objectKey);
 return {plan,keys,inventory:inventory.categories,digest:snapshot.digest,previousReservedDate:snapshot.previousReservedDate,calendarGapDays:snapshot.calendarGapDays};
}
async function main(){
 if(process.argv[2]==='self-test'){
  const date=exactPlanningDate('plan-recurring-day-20261217-once');
  const jobs=['00:00','08:00','12:00','20:00'].map(slot=>{const i=existingSlotIdentity(date,slot);return {job_key:i.jobKey,scheduled_for:i.scheduledFor,kind:'short-video',status:'PENDING',topic_key:i.expectedTopic,origin:'isolated-staging-only',can_publish:'false',rights_verified:false,editorial_approved:false,has_media:false}});
  const s={state:'PRIVATE_PLANNER_SNAPSHOT',publicationAllowed:false,dmAllowed:false,previousComplete:4,previousReservedDate:'2026-12-16',calendarGapDays:0,digest:'a'.repeat(64),jobs,history:{source:'isolated-staging-review-snapshot',truncated:false,editorial_count:0,job_count:0,editorial_rows:[],job_rows:[]}};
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
 const x=buildFromSnapshot(date,await call('plan-snapshot',null,{date}));
 for(const k of x.keys)await recurringStoragePreflight(k);
 const r=await call('reserve-day',x.digest,{date,plan:x.plan});
 need(r?.state==='PRIVATE_DAY_RESERVED'&&r.written===4&&r.publicationAllowed===false&&r.renderStarted===false,'PRIVATE_PLANNER_RESERVE_UNCERTAIN_NO_RETRY');
 console.log(JSON.stringify({state:r.state,date,written:r.written,inventoryBefore:x.inventory,previousReservedDate:x.previousReservedDate,calendarGapDays:x.calendarGapDays,entries:x.plan.entries.map(e=>({slot:e.slotKst,candidateId:e.candidateId,category:e.category,productId:e.productId})),renderStarted:false,publicationAllowed:false,dmAllowed:false}));
}
main().catch(e=>{console.error('PRIVATE_PLANNER_STOPPED:',/^[A-Z0-9_:-]+$/.test(e.message)?e.message:'PRIVATE_PLANNER_REQUEST_OR_FILE_FAILED_NO_RETRY');process.exitCode=1});
