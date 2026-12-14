import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {buildInactiveCampaign} from "./campaign-mapping.mjs";
import {dispatchPublicPilot,projectSignedEvents,postPublicReplyJson} from "./public-dispatch.mjs";
const accountId="17841436588126954",personId="99000000000000002",mediaId="99000000000000003",commentId="99000000000000004",now=Date.parse("2026-12-11T11:30:00Z");
const at=ms=>new Date(now-ms).toISOString();
const gates={globalEnabled:true,metaAccessVerified:true,privacyReviewed:true,ownerApproved:true,rightsApproved:true,voiceApproved:true,publicCommentReplyAccessVerified:true};
const approval={state:"approved",qualityPassed:true,jobId:"fixture",artifactSha256:"a".repeat(64),productId:"money-saving-discipline",keyword:"돈",approvedAt:at(7200000)};
const receipt={state:"published",platform:"instagram",source:"verified-publisher",accountId,mediaId,jobId:approval.jobId,artifactSha256:approval.artifactSha256,productId:approval.productId,publishedAt:at(3600000)};
const campaign={...buildInactiveCampaign({approval,receipt,accountId,now}),active:true};
const env={META_IG_DM_MODE:"receive_only",META_IG_PUBLIC_DISPATCH_MODE:"approved",META_IG_ACCOUNT_ID:accountId,META_IG_APP_SECRET:"fixture-no-real-secret",META_IG_ACCESS_TOKEN:"fixture-no-real-token"};
const comment={id:commentId,from:{id:personId},media:{id:mediaId},text:"돈"};
const payload={object:"instagram",entry:[{id:accountId,time:(now-1000)/1000,changes:[{field:"comments",value:comment}]}]};
const message=text=>({object:"instagram",entry:[{id:accountId,messaging:[{sender:{id:personId},recipient:{id:accountId},timestamp:now-1000,message:{mid:"fixture-message",text}}]}]});
const setup=(options={})=>{
 const calls=[];let hash=null,firstDelivery=null,pending=options.pending??null;const claims=new Set();
 const db={
  context:async()=>({gates:options.gates??gates,approval,receipt,campaign,historyComplete:true,recipientOptedOut:options.optedOut??false,ledger:[],pending,firstDelivery,publicReplyHistory:[],publicReplyHistoryComplete:true}),
  claim:async({stage,plan,codeSha256})=>{
   calls.push("claim:"+stage);
   if(options.denyClaim||claims.has(stage))return null;
   claims.add(stage);if(stage==="first")hash=codeSha256;
   return {reserved:true,stage,claimId:"fixture-claim-"+stage,accountId:plan.accountId,personId:plan.personId,commentId:plan.commentId,mediaId:plan.mediaId};
  },
  begin:async({stage})=>{calls.push("begin:"+stage);if(options.throwBegin===stage)throw Error("fixture denial");return options.denyBegin!==stage;},
  finish:async({stage,confirmed,providerMessageId})=>{
   calls.push("finish:"+stage+":"+confirmed);
   if(stage==="first"&&confirmed){firstDelivery={state:"confirmed",providerResponseVerified:true,accountId,personId,commentId,mediaId,artifactSha256:approval.artifactSha256,messageId:providerMessageId,confirmedAt:at(500)};}
   return options.finish!==false;
  },
  suppress:async()=>{calls.push("suppress");return options.suppress!==false;}
 };
 const posts=[];
 const deps={now,probe:async()=>{calls.push("probe");return {status:"account_verified",tokenValid:true,appMatched:true,accountMatched:true,tokenType:"SYSTEM_USER",host:"graph.facebook.com",scopeChecks:{unified:{basic:true,comments:true,messages:true}}}},read:async()=>{calls.push("read");return {...comment,timestamp:at(1000),...options.actual}},
 postMessage:async(u,t,b)=>{calls.push("message");posts.push(b);assert.equal(u.pathname,"/v27.0/"+accountId+"/messages");return options.uncertain?null:{recipient_id:personId,message_id:"fixture-confirmed"};},
 postReply:async(u,t,b)=>{calls.push("reply");assert.equal(u.pathname,"/v27.0/"+commentId+"/replies");assert.equal(b.message,"댓글 감사합니다! DM을 확인해 주세요 😊");return {id:"99000000000000005"};}};
 return {db,deps,calls,posts,getHash:()=>hash};
};
test("signed comment projection rejects foreign account, replies and duplicate deliveries",()=>{
 assert.equal(projectSignedEvents(payload,accountId,now).length,1);
 assert.equal(projectSignedEvents({...payload,entry:[payload.entry[0],payload.entry[0]]},accountId,now).length,1);
 assert.equal(projectSignedEvents(payload,"99000000000000009",now).length,0);
 assert.equal(projectSignedEvents({...payload,entry:[{...payload.entry[0],changes:[{field:"comments",value:{...comment,parent_id:"99000000000000009"}}]}]},accountId,now).length,0);
});
test("one confirmed DM precedes reserved public reply; consent hash matches transmitted code",async()=>{
 const s=setup();await dispatchPublicPilot(payload,env,s.db,s.deps);
 assert.deepEqual(s.calls,["probe","read","claim:first","begin:first","message","finish:first:true","claim:public_reply","begin:public_reply","reply","finish:public_reply:true"]);
 const code=/확인 ([A-F0-9]{8})/.exec(s.posts[0].message.text)[1];
 assert.equal(s.getHash(),createHash("sha256").update(code).digest("hex"));assert(!s.posts[0].message.text.includes("https:"));
 await dispatchPublicPilot(payload,env,s.db,s.deps);assert.equal(s.posts.length,1);
});
test("disabled public gate, changed comment or denied claim sends nothing",async()=>{
 for(const [opts,e] of [[{}, {...env,META_IG_PUBLIC_DISPATCH_MODE:"off"}],[{gates:{...gates,metaAccessVerified:false}},env],[{actual:{text:"다른 댓글"}},env],[{denyClaim:true},env],[{optedOut:true},env]]){
  const s=setup(opts);await dispatchPublicPilot(payload,e,s.db,s.deps);assert.equal(s.posts.length,0);assert(!s.calls.includes("reply"));
 }
});
test("uncertain private response or persistence failure cannot trigger public reply",async()=>{
 for(const opts of [{uncertain:true},{finish:false}]){const s=setup(opts);await dispatchPublicPilot(payload,env,s.db,s.deps);assert.equal(s.posts.length,1);assert(!s.calls.includes("reply"));}
});
test("explicit confirmation delivers only catalog link; opt-out produces no outbound message",async()=>{
 const pending={state:"waiting_reply",recipientId:personId,accountId,mediaId,productId:approval.productId,artifactSha256:approval.artifactSha256,commentId,sentAt:at(60000),codeSha256:createHash("sha256").update("ABCD1234").digest("hex")};
 const s=setup({pending});await dispatchPublicPilot(message("확인 ABCD1234"),env,s.db,s.deps);assert.equal(s.posts.length,1);assert.equal(s.posts[0].recipient.id,personId);assert(s.posts[0].message.text.endsWith("https://unboda.kr/paid-analysis/money-saving-discipline?utm_source=instagram&utm_medium=dm&utm_campaign=reel_"+mediaId));assert(!s.calls.includes("reply"));
 const bad=setup({pending});await dispatchPublicPilot(message("확인 ABCD0000"),env,bad.db,bad.deps);assert.equal(bad.posts.length,0);
 const stop=setup({gates:{}});await dispatchPublicPilot(message("수신거부"),env,stop.db,stop.deps);assert.deepEqual(stop.calls,["suppress"]);
});

test("real Graph reply adapter rejects every unapproved destination or body before networking",async()=>{
 const u=new URL("https://graph.facebook.com/v27.0/"+commentId+"/replies?appsecret_proof="+"a".repeat(64));
 const body={message:"댓글 감사합니다! DM을 확인해 주세요 😊"},token="fixture-only-not-a-real-token";
 for(const x of [new URL(u.href.replace("graph.facebook.com","example.invalid")),new URL(u.href.replace("/replies","/messages")),new URL(u.href+"&extra=1"),new URL(u.href.replace("a".repeat(64),"invalid"))])assert.equal(await postPublicReplyJson(x,token,body),null);
 assert.equal(await postPublicReplyJson(u,token,{message:"https://example.invalid"}),null);
 assert.equal(await postPublicReplyJson(u,token,{...body,recipient:personId}),null);
});

test("server RPC adapter forwards only the established operations and final send admission and fails closed on denied access",async()=>{
 const {makePublicDispatchDb}=await import("./public-dispatch-db.mjs");
 const calls=[];
 const db=makePublicDispatchDb(async(name,args)=>{
  if(name==="ig_dm_live_begin_send"){calls.push({p_op:"begin",p_data:args});return {data:true,error:null};}
  assert.equal(name,"ig_dm_live_op");calls.push(args);
  if(args.p_op==="context")return {data:{gates:{globalEnabled:false}},error:null};
  if(args.p_op==="claim")return {data:null,error:null};
  return {data:true,error:null};
 });
 const e={accountId,personId,mediaId,commentId};
 assert.equal((await db.context(e)).gates.globalEnabled,false);
 assert.equal(await db.claim({stage:"first",plan:e,event:e,codeSha256:"a".repeat(64)}),null);
 assert.equal(await db.begin({claimId:"fixture",stage:"first",...e}),true);
 assert.equal(await db.finish({claimId:"fixture",stage:"first",confirmed:false}),true);
 assert.equal(await db.suppress({accountId,personId,eventId:"fixture"}),true);
 assert.deepEqual(calls.map(x=>x.p_op),["context","claim","begin","finish","suppress"]);
 assert.equal(calls[1].p_data.codeSha256,"a".repeat(64));
 assert.deepEqual(calls[2].p_data,{p_claim:"fixture",p_stage:"first",p_account:accountId,p_person:personId,p_media:mediaId,p_comment:commentId});
 const denied=makePublicDispatchDb(async()=>({data:null,error:{message:"permission denied"}}));
 await assert.rejects(denied.context(e),/PUBLIC_DB_UNVERIFIED/);
 await assert.rejects(denied.claim({stage:"first",plan:e,event:e}),/PUBLIC_DB_UNVERIFIED/);
});

test("final send admission denied or unavailable blocks outbound; no finish without begin",async()=>{
 for(const opts of [{denyBegin:"first"},{throwBegin:"first"}]){const s=setup(opts);await dispatchPublicPilot(payload,env,s.db,s.deps);assert.equal(s.posts.length,0);assert(!s.calls.some(x=>x.startsWith("finish:")));assert(!s.calls.includes("reply"));}
 const s=setup({denyBegin:"public_reply"});await dispatchPublicPilot(payload,env,s.db,s.deps);assert.equal(s.posts.length,1);assert(!s.calls.includes("reply"));assert(!s.calls.includes("finish:public_reply:true"));
 const missing=setup();delete missing.db.begin;await dispatchPublicPilot(payload,env,missing.db,missing.deps);assert.equal(missing.calls.length,0);
});
test("opt-out precedes comment sends even when comments are first in signed payload",async()=>{
 const combined={object:"instagram",entry:[payload.entry[0],message("STOP").entry[0]]};
 for(const options of [{},{suppress:false}]){const s=setup(options);await dispatchPublicPilot(combined,env,s.db,s.deps);assert.deepEqual(s.calls,["suppress"]);assert.equal(s.posts.length,0);}
 const many={object:"instagram",entry:[{...payload.entry[0],changes:Array.from({length:8},(_,i)=>({field:"comments",value:{...comment,id:"990000000000000"+(20+i)}}))},message("STOP").entry[0]]};
 assert.equal(projectSignedEvents(many,accountId,now)[0].text,"STOP");assert.equal(projectSignedEvents(many,accountId,now).length,8);
});
