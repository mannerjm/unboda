import {test} from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {dispatchPublicCampaign, registerPublishedCampaign, publicModeConfigured, selectInstagramDispatchMode} from "./public-campaign-dispatch.mjs";
import {makeWebhookHandlers} from "./webhook.mjs";

const A="17841436588126954", P="12345678901", Q="22345678901", M="32345678901", C="42345678901";
const now=Date.parse("2026-12-29T08:00:00Z"), iso=n=>new Date(n).toISOString();
const env={META_IG_DM_MODE:"receive_only",META_IG_PUBLIC_DM_MODE:"enabled",META_IG_ACCOUNT_ID:A,
 META_IG_APP_SECRET:"fictional_test_secret_never_production",META_IG_ACCESS_TOKEN:"fictional_test_token_never_production",
 META_IG_PUBLIC_DM_HASH_KEY:"fictional_review_only_hash_key_1234567890",META_IG_VERIFY_TOKEN:"fictional_review_verify_token_1234567"};
const valid={status:"account_verified",tokenValid:true,appMatched:true,accountMatched:true,tokenType:"SYSTEM_USER",host:"graph.facebook.com",
 scopeChecks:{unified:{basic:true,comments:true,messages:true}}};
const row={account_id:A,media_id:M,job_id:"job1",artifact_sha256:"a".repeat(64),product_id:"money-saving-discipline",keyword:"재물운",
 landing_path:"/paid-analysis/money-saving-discipline",approved_at:iso(now-600000),published_at:iso(now-500000),verified_at:iso(now-400000),active:true};
const comment=(person=P,keyword="재물운",commentId=C)=>({object:"instagram",entry:[{id:A,time:now,changes:[{field:"comments",value:{id:commentId,from:{id:person},media:{id:M},text:keyword}}]}]});
const message=(person=P,text="확인 A1B2C3D4",at=now)=>({object:"instagram",entry:[{id:A,messaging:[{sender:{id:person},recipient:{id:A},timestamp:at,message:{mid:"fixture-mid",text}}]}]});
const actual=(person=P)=>({id:C,from:{id:person},media:{id:M},text:"재물운",timestamp:iso(now)});
function fixture(){
 const trace=[], deliveries=[], suppressed=new Set(), sent=[];
 const db={
  async enabled(){trace.push("enabled");return true;},
  async campaign(a,m){return a===A&&m===M?row:null;},
  async pending(a,h,c){return deliveries.find(d=>d.account_id===a&&d.recipient_hash===h&&d.challenge_hash===c&&d.state==="waiting_reply")??null;},
  async optOut({p_recipient_hashes}){trace.push("stop");for(const h of p_recipient_hashes)suppressed.add(h);return true;},
  async claim(p){trace.push("claim");if(suppressed.has(p.p_recipient_hash))return false;
   const found=deliveries.find(d=>d.comment_id===p.p_comment);
   if(p.p_stage==="first"){if(found||deliveries.some(d=>d.recipient_hash===p.p_recipient_hash&&d.media_id===p.p_media))return false;
    deliveries.push({account_id:p.p_account,comment_id:p.p_comment,media_id:p.p_media,recipient_hash:p.p_recipient_hash,challenge_hash:p.p_challenge_hash,state:"first_claimed"});return true;}
   if(found?.state!=="waiting_reply"||found.recipient_hash!==p.p_recipient_hash||found.challenge_hash!==p.p_challenge_hash)return false;
   found.state="link_claimed";return true;
  },
  async canSend(p){trace.push("canSend");return !suppressed.has(p.p_recipient_hash);},
  async finish(p){trace.push("finish");const d=deliveries.find(x=>x.comment_id===p.p_comment);
   d.state=p.p_stage==="first"?(p.p_confirmed?"waiting_reply":"first_uncertain"):(p.p_confirmed?"link_sent":"link_uncertain");
   if(d.state==="waiting_reply")d.sent_at=iso(now);return true;}
 };
 const opts={now,clock:()=>now,makeCode:()=>"A1B2C3D4",probe:async()=>{trace.push("probe");return valid;},
  read:async (url)=>{trace.push("read");assert.equal(url.pathname,"/v27.0/"+C);return actual();},
  post:async (url,token,body)=>{trace.push("post");assert.equal(url.hostname,"graph.facebook.com");assert.equal(url.pathname,"/v27.0/"+A+"/messages");sent.push(body);return {recipient_id:P,message_id:"fixture-message"};},
  audit:flags=>{assert.deepEqual(Object.keys(flags).sort(),["result","stage"]);}};
 return {trace,deliveries,suppressed,sent,db,opts,run:(payload,e=env,o=opts)=>dispatchPublicCampaign(payload,e,db,o)};
}
test("all required switches gate before DB or API; pilot and public mutually exclusive",async()=>{
 for(const patch of [{META_IG_PUBLIC_DM_MODE:undefined},{META_IG_PUBLIC_DM_MODE:"off"},{META_IG_ENROLLMENT_MODE:"on"},{META_IG_PILOT_SEND_MODE:"on"},{META_IG_ACCOUNT_ID:Q},{META_IG_PUBLIC_DM_HASH_KEY:"short"},{META_IG_PUBLIC_DM_HASH_KEY:env.META_IG_APP_SECRET}]){
  const f=fixture();assert.equal(publicModeConfigured({...env,...patch}),false);await f.run(comment(),{...env,...patch});assert.deepEqual(f.trace,[]);
 }
});
test("route dispatch selector preserves old pilot behavior by default and fails closed on conflicting explicit public mode",()=>{
 assert.equal(selectInstagramDispatchMode({...env,META_IG_PUBLIC_DM_MODE:undefined}),"pilot");
 assert.equal(selectInstagramDispatchMode({...env,META_IG_PUBLIC_DM_MODE:"off"}),"pilot");
 assert.equal(selectInstagramDispatchMode({...env,META_IG_ENROLLMENT_MODE:"on"}),"locked");
 assert.equal(selectInstagramDispatchMode({...env,META_IG_PILOT_SEND_MODE:"on"}),"locked");
 assert.equal(selectInstagramDispatchMode(env),"public");
});
test("DB stop and missing token scope make no outbound request",async()=>{
 const a=fixture();a.db.enabled=async()=>false;await a.run(comment());assert.equal(a.sent.length,0);
 const b=fixture();await b.run(comment(),env,{...b.opts,probe:async()=>({...valid,scopeChecks:{unified:{basic:true,comments:false,messages:true}}})});assert.equal(b.sent.length,0);
});
test("non-test recipient explicit keyword -> private reply -> exact consent -> canonical product link, no duplicates",async()=>{
 const f=fixture();await f.run(comment());assert.equal(f.sent.length,1);assert.deepEqual(f.sent[0].recipient,{comment_id:C});
 assert(!f.sent[0].message.text.includes("https://"));assert(f.sent[0].message.text.includes("중지"));
 assert(!JSON.stringify(f.deliveries).includes(P));assert(!JSON.stringify(f.deliveries).includes("A1B2C3D4"));
 assert.deepEqual(f.trace,["enabled","probe","read","claim","canSend","post","finish"]);
 await f.run(comment());assert.equal(f.sent.length,1);
 await f.run(message(Q));await f.run(message(P,"확인 FFFFFFFF"));await f.run(message(P,"좋아요"));assert.equal(f.sent.length,1);
 await f.run(message());assert.deepEqual(f.sent[1].recipient,{id:P});
 assert(f.sent[1].message.text.endsWith("https://unboda.kr/paid-analysis/money-saving-discipline?utm_source=instagram&utm_medium=dm&utm_campaign=reel_"+M));
 await f.run(message());assert.equal(f.sent.length,2);assert.equal(f.deliveries[0].state,"link_sent");
});
test("no send for inactive, missing, mismatched or invalid catalog mapping",async()=>{
 for(const v of [null,{...row,active:false},{...row,media_id:Q},{...row,landing_path:"/paid-analysis/other"},{...row,product_id:"unavailable"},{...row,verified_at:iso(now+60e3)}]){
  const f=fixture();f.db.campaign=async()=>v;await f.run(comment());assert.equal(f.sent.length,0);assert(!f.trace.includes("claim"));
 }
});
test("provider comment text, author, media and timestamp must independently match",async()=>{
 for(const patch of [{text:"unrelated"},{from:{id:Q}},{media:{id:Q}},{timestamp:iso(now-301000)},{timestamp:iso(now+61000)},{id:Q}]){
  const f=fixture();await f.run(comment(),env,{...f.opts,read:async()=>({...actual(),...patch})});assert.equal(f.sent.length,0);assert(!f.trace.includes("claim"));
 }
});
test("no arbitrary keyword, reply without a first send, stale or foreign event",async()=>{
 const f=fixture();await f.run(comment(P,"재물운 부탁"));await f.run(message());await f.run(message(P,"확인 A1B2C3D4",now-301000));
 await f.run({object:"instagram",entry:[{...comment().entry[0],id:Q}]});await f.run({object:"instagram",entry:[{...comment().entry[0],time:now-301000}]});await f.run(comment(A));assert.equal(f.sent.length,0);
});
test("stop in same batch wins and persists even if switch is off; late stop honored",async()=>{
 const f=fixture();await f.run(comment());f.db.enabled=async()=>false;
 await f.run(message(P,"수신 거부",now-86400000));assert.equal(f.suppressed.size,1);
 f.db.enabled=async()=>true;await f.run(message());assert.equal(f.sent.length,1);
 const b=fixture();await b.run({object:"instagram",entry:[...comment().entry,...message(P,"중지").entry]});assert.equal(b.sent.length,0);assert.equal(b.trace[0],"stop");
});
test("overlarge send batch does not send; same-batch stops are handled",async()=>{
 const f=fixture();const big={object:"instagram",entry:[...Array.from({length:10},()=>comment().entry[0]),...message(P,"중지").entry]};
 await f.run(big);assert.equal(f.sent.length,0);assert.equal(f.suppressed.size,1);
});
test("kill-switch or opt-out recheck after claim closes outcome without sending or retry",async()=>{
 const f=fixture();f.db.canSend=async()=>false;await f.run(comment());assert.equal(f.sent.length,0);assert.equal(f.deliveries[0].state,"first_uncertain");await f.run(comment());assert.equal(f.sent.length,0);
});
test("timeout, malformed, wrong-recipient response never retries or permits link",async()=>{
 for(const post of [async()=>{throw Error("secret");},async()=>null,async()=>({recipient_id:Q,message_id:"x"}),async()=>({recipient_id:P})]){
  const f=fixture();let n=0;await f.run(comment(),env,{...f.opts,post:async(...a)=>{n++;return post(...a);}});
  await f.run(comment(),env,{...f.opts,post:async()=>{n++;}});await f.run(message());
  assert.equal(n,1);assert.equal(f.deliveries[0].state,"first_uncertain");assert.equal(f.sent.length,0);
 }
});
test("reply more than 24h after first is blocked despite fresh incoming event",async()=>{
 const f=fixture();await f.run(comment());f.deliveries[0].sent_at=iso(now-86400001);await f.run(message());assert.equal(f.sent.length,1);
});
test("published binding: exact approved receipt plus owned media readback required; record always inactive",async()=>{
 const approval={state:"approved",qualityPassed:true,jobId:row.job_id,artifactSha256:row.artifact_sha256,productId:row.product_id,keyword:row.keyword,approvedAt:row.approved_at};
 const receipt={state:"published",platform:"instagram",source:"verified-publisher",accountId:A,mediaId:M,jobId:row.job_id,artifactSha256:row.artifact_sha256,productId:row.product_id,publishedAt:row.published_at};
 let records=[];const db={recordInactive:async r=>{records.push(r);return true}};
 const owned={id:M,permalink:"https://www.instagram.com/reel/testCode/",timestamp:row.published_at};
 const good={approval,env,db,now,probe:async()=>valid,resolvePublished:async()=>receipt,read:async()=>({data:[owned]})};
 for(const patch of [{resolvePublished:async()=>({...receipt,state:"scheduled"})},{resolvePublished:async()=>({...receipt,artifactSha256:"b".repeat(64)})},{read:async()=>({data:[{...owned,id:Q}]})},{read:async()=>({data:[{...owned,permalink:"https://example.com/reel/testCode/"}]})},{read:async()=>({data:[{...owned,timestamp:iso(now+1)}]})}]){
  assert.equal(await registerPublishedCampaign({...good,...patch}),false);
 }assert.equal(records.length,0);
 assert(await registerPublishedCampaign(good));assert.equal(records[0].active,false);assert.equal(records[0].artifact_sha256,row.artifact_sha256);
});
test("existing signed webhook only invokes candidate after authentic HMAC",async()=>{
 const f=fixture();const handlers=makeWebhookHandlers(()=>env,()=>{},p=>f.run(p));
 const body=JSON.stringify(comment());const req=sig=>new Request("https://example.invalid/webhook",{method:"POST",headers:{"x-hub-signature-256":sig},body});
 assert.equal((await handlers.POST(req("sha256="+"0".repeat(64)))).status,403);assert.equal(f.sent.length,0);
 const sig="sha256="+createHmac("sha256",env.META_IG_APP_SECRET).update(body).digest("hex");
 assert.equal((await handlers.POST(req(sig))).status,200);assert.equal(f.sent.length,1);
});
test("teacher exact one-character comment and new family guide URL use the same consent path; legacy cannot borrow new route",async()=>{
 for(const [product_id,keyword,landing_path] of [["wealth","돈","/paid-analysis/wealth"],["compatibility-family-other","관계","/special-analysis/compatibility/guide/other-family"]]){
  const f=fixture();f.db.campaign=async()=>({...row,campaign_kind:"teacher",product_id,keyword,landing_path});
  await f.run(comment(P,keyword+" 부탁"),env,{...f.opts,read:async()=>({...actual(),text:keyword})});
  assert.equal(f.sent.length,0);
  await f.run(comment(P,keyword),env,{...f.opts,read:async()=>({...actual(),text:keyword})});
  assert.equal(f.sent.length,1);await f.run(message());
  assert.equal(f.sent.length,2);
  assert(f.sent[1].message.text.endsWith("https://unboda.kr"+landing_path+"?utm_source=instagram&utm_medium=dm&utm_campaign=reel_"+M));
  const blocked=fixture();blocked.db.campaign=async()=>({...row,campaign_kind:"legacy",product_id,keyword,landing_path});
  await blocked.run(comment(P,keyword),env,{...blocked.opts,read:async()=>({...actual(),text:keyword})});
  assert.equal(blocked.sent.length,0);
 }
});
