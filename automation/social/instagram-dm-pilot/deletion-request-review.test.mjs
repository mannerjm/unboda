import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {makeDeletionReviewHandler,deletionProofCandidates,captureDeletionProofs} from './deletion-request-review.mjs';
const origin='https://unboda.kr',accountId='17841436588126954',person='99000000000000002';
const ticketId='00000000-0000-4000-8000-000000000001',operatorId='00000000-0000-4000-8000-000000000002',authUserId='00000000-0000-4000-8000-000000000003';
const code='a'.repeat(32),challenge='운보다 삭제 '+code;
const actor={operatorId,authUserId,role:'CS_OPERATOR',mfa:true};
const ticket={id:ticketId,category:'PRIVACY_ACCOUNT',status:'IN_REVIEW',order_id:null};
const request=(body,site=origin)=>new Request(origin+'/review',{method:'POST',headers:{origin:site},body:JSON.stringify(body)});
function setup(overrides={}){
 const calls=[];
 const repository={issue:async v=>{calls.push(v);return {state:'WAITING_FOR_SIGNED_DM',challenge,expiresAt:'2026-12-12T03:00:00Z',personId:person}},status:async v=>{calls.push(v);return {state:'verified',personId:person}},execute:async v=>{calls.push(v);return {state:'PENDING_INFLIGHT_RECONCILIATION',personId:person}}};
 return {calls,handle:makeDeletionReviewHandler({authorize:async()=>actor,readTicket:async()=>ticket,repository,origin,enabled:true,approvers:[authUserId],...overrides})};
}
const execute={action:'execute',ticketId,confirmed:true};
test('disabled, cross-origin, unapproved and MFA failures never call repository',async()=>{
 for(const overrides of [{enabled:false},{approvers:[]},{authorize:async()=>({...actor,mfa:false})},{authorize:async()=>({...actor,authUserId:ticketId})},{authorize:async()=>{throw Error('denied')}}]){const s=setup(overrides);assert.ok([403,503].includes((await s.handle(request(execute))).status));assert.equal(s.calls.length,0)}
 const s=setup();assert.equal((await s.handle(request(execute,'https://example.invalid'))).status,403);assert.equal(s.calls.length,0);
});
test('browser cannot supply target identity or bypass confirmation',async()=>{
 const s=setup();for(const body of [{...execute,personId:person},{...execute,confirmed:false},{...execute,ticketId:'invalid'},{...execute,operatorId},{...execute,challenge}])assert.equal((await s.handle(request(body))).status,400);assert.equal(s.calls.length,0);
});
test('reject unrelated, resolved and order-linked cases',async()=>{
 for(const t of [{...ticket,category:'OTHER'},{...ticket,status:'RESOLVED'},{...ticket,order_id:ticketId},null]){const s=setup({readTicket:async()=>t});assert.equal((await s.handle(request(execute))).status,409);assert.equal(s.calls.length,0)}
});
test('only verified server identity and case reference reach repository; responses are minimized',async()=>{
 const s=setup();assert.deepEqual(await s.handle(request({action:'issue',ticketId,confirmed:true})),{status:200,body:{state:'WAITING_FOR_SIGNED_DM',challenge,expiresAt:'2026-12-12T03:00:00Z'}});
 assert.deepEqual(await s.handle(request({action:'status',ticketId})),{status:200,body:{state:'verified'}});
 assert.deepEqual(await s.handle(request(execute)),{status:200,body:{state:'PENDING_INFLIGHT_RECONCILIATION'}});
 assert.deepEqual(s.calls,Array(3).fill({ticketId,operatorId,authUserId}));
});
test('unknown repository state and errors fail closed; oversized body denied',async()=>{
 const a=setup({repository:{execute:async()=>({state:'ok'})}});assert.equal((await a.handle(request(execute))).status,409);
 const b=setup({repository:{execute:async()=>{throw Error('private')}}});assert.deepEqual(await b.handle(request(execute)),{status:503,body:{state:'unverified_no_retry'}});
 const c=setup();assert.equal((await c.handle(request({...execute,extra:'x'.repeat(1100)}))).status,413);assert.equal(c.calls.length,0);
});
const now=Date.now();const event={sender:{id:person},recipient:{id:accountId},timestamp:now,message:{mid:'synthetic-proof',text:challenge}};
const payload=events=>({object:'instagram',entry:[{id:accountId,messaging:events}]});
test('proof projection accepts exact inbound DM, hashes code, removes raw text and deduplicates',()=>{
 assert.deepEqual(deletionProofCandidates(payload([event,event]),{accountId,now}),[{p_account:accountId,p_person:person,p_digest:createHash('sha256').update(code).digest('hex'),p_event_at:new Date(now).toISOString()}]);
});
test('reject unrelated, stale, future, echo, malformed and wrong-account events',()=>{
 const events=[{...event,timestamp:now-301000},{...event,timestamp:now+1000},{...event,is_echo:true},{...event,recipient:{id:person}},{...event,sender:{id:accountId}},{...event,message:{...event.message,text:'확인 '+code}},{...event,message:{...event.message,text:challenge+' '}}];
 assert.deepEqual(deletionProofCandidates(payload(events),{accountId,now}),[]);assert.deepEqual(deletionProofCandidates(payload([event]),{accountId:person,now}),[]);
});
test('capture disabled by default, enabled callback only receives projected fields',async()=>{
 const calls=[],audit=[];const repo={capture:async p=>{calls.push(p);return true}};const env={META_IG_DM_MODE:'receive_only',META_IG_ACCOUNT_ID:accountId};
 await captureDeletionProofs(payload([event]),env,repo,a=>audit.push(a));assert.equal(calls.length,0);
 await captureDeletionProofs(payload([event]),{...env,META_IG_DELETION_REVIEW_MODE:'on'},repo,a=>audit.push(a));assert.equal(calls.length,1);assert.deepEqual(audit,[{accepted:true}]);assert.ok(!JSON.stringify(calls).includes(challenge));
});
