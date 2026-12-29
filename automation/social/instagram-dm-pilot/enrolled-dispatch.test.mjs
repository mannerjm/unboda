import test from "node:test";
import assert from "node:assert/strict";
import {dispatchEnrolledPilot,canonicalReplyCode} from "./enrolled-dispatch.mjs";
const now=Date.now(),account="17841436588126954",person="990001",comment="990002",media="990003",digest="abcdef12"+"a".repeat(56),username="unboda_test";
const env={META_IG_DM_MODE:"receive_only",META_IG_ENROLLMENT_MODE:"on",META_IG_PILOT_SEND_MODE:"on",META_IG_ACCOUNT_ID:account,META_IG_ENROLLMENT_TEST_USERNAME:username,META_IG_ACCESS_TOKEN:"test-token-not-real",META_IG_APP_SECRET:"test-secret-not-real"};
const row={expected_username:username,tester_id:person,comment_id:comment,media_id:media,challenge_sha256:digest,expires_at:new Date(now+600000).toISOString(),dm_at:new Date(now-60000).toISOString(),comment_at:new Date(now).toISOString()};
const payload={object:"instagram",entry:[{id:account,time:now,changes:[{field:"comments",value:{id:comment,from:{id:person,username},media:{id:media},text:"재물운"}}]}]};
const reply={object:"instagram",entry:[{id:account,messaging:[{sender:{id:person},recipient:{id:account},timestamp:now,message:{mid:"test",text:"확인 ABCDEF12"}}]}]};
const good={status:"account_verified",tokenValid:true,appMatched:true,accountMatched:true,tokenType:"SYSTEM_USER",host:"graph.facebook.com",scopeChecks:{unified:{basic:true,comments:true,messages:true}}};
const fixture=(over={})=>{const calls=[];const db={enrollment:async()=>{calls.push("enroll");return row},claim:async p=>{calls.push(["claim",p.p_stage]);return true},finish:async p=>{calls.push(["finish",p.p_confirmed]);return true},...over.db};const deps={now,probe:async()=>good,read:async()=>({id:comment,from:{id:person,username},media:{id:media},text:"재물운",timestamp:new Date(now).toISOString()}),post:async(url,token,body)=>{assert.equal(url.origin,"https://graph.facebook.com");assert.equal(url.pathname,"/v27.0/"+account+"/messages");assert.ok(!url.toString().includes(token));calls.push(["post",body]);return {recipient_id:person,message_id:"test-message"}},audit:x=>calls.push(["audit",x.result]),...over.deps};return {calls,db,deps}};
test("default off or wrong account: no DB access or network",async()=>{for(const delta of [{META_IG_PILOT_SEND_MODE:"off"},{META_IG_ENROLLMENT_MODE:"off"},{META_IG_ACCOUNT_ID:"999999"},{META_IG_ENROLLMENT_TEST_USERNAME:"other"}]){const f=fixture();await dispatchEnrolledPilot(payload,{...env,...delta},f.db,f.deps);assert.deepEqual(f.calls,[])}});
test("verified enrolled comment claims before one private reply",async()=>{const f=fixture();await dispatchEnrolledPilot(payload,env,f.db,f.deps);assert.equal(f.calls[1][0],"claim");assert.deepEqual(f.calls[2][1].recipient,{comment_id:comment});assert.match(f.calls[2][1].message.text,/확인 ABCDEF12/);assert.equal(f.calls[3][1],true)});
test("reply sends only hardcoded product link after claim",async()=>{const f=fixture();await dispatchEnrolledPilot(reply,env,f.db,f.deps);assert.deepEqual(f.calls[2][1].recipient,{id:person});assert.match(f.calls[2][1].message.text,/https:\/\/unboda\.kr\/paid-analysis\/money-saving-discipline\?utm_source=instagram&utm_medium=dm&utm_campaign=reel_990003$/)});
test("missing permission, changed comment, wrong person, duplicate claim, expired enrollment all block send",async()=>{for(const over of [{deps:{probe:async()=>({...good,tokenValid:false})}},{deps:{read:async()=>({id:comment,text:"other"})}},{db:{enrollment:async()=>({...row,tester_id:"990099"})}},{db:{claim:async()=>false}},{db:{enrollment:async()=>({...row,expires_at:new Date(now-1).toISOString()})}}]){const f=fixture(over);let sent=0;f.deps.post=async()=>{sent++;return null};await dispatchEnrolledPilot(payload,env,f.db,f.deps);assert.equal(sent,0)}});
test("wrong code and echo never send",async()=>{for(const message of [{mid:"test",text:"확인 11111111"},{mid:"test",text:"확인 ABCDEF12",is_echo:true}]){const f=fixture();const p={object:"instagram",entry:[{id:account,messaging:[{...reply.entry[0].messaging[0],message}]}]};await dispatchEnrolledPilot(p,env,f.db,f.deps);assert.ok(!f.calls.some(x=>Array.isArray(x)&&x[0]==="post"))}});
test("uncertain send marked once and not retried",async()=>{const f=fixture();let n=0;f.deps.post=async()=>{n++;throw Error("timeout")};await dispatchEnrolledPilot(payload,env,f.db,f.deps);assert.equal(n,1);assert.ok(f.calls.some(x=>Array.isArray(x)&&x[0]==="finish"&&x[1]===false))});

test("changes.messages.value accepts exact opted-in reply through unchanged durable claim",async()=>{
 const f=fixture(),v=reply.entry[0].messaging[0];
 const p={object:"instagram",entry:[{id:account,changes:[{field:"messages",value:v}]}]};
 await dispatchEnrolledPilot(p,env,f.db,f.deps);
 assert.deepEqual(f.calls[1],["claim","link"]);
 assert.deepEqual(f.calls[2][1].recipient,{id:person});
});
test("wrapped self, deleted, wrong recipient, wrong code and unrelated events never send",async()=>{
 const v=reply.entry[0].messaging[0];
 for(const [field,value] of [["messages",{...v,message:{...v.message,is_self:true}}],["messages",{...v,message:{...v.message,is_deleted:true}}],["messages",{...v,recipient:{id:"999999"}}],["messages",{...v,message:{...v.message,text:"확인 11111111"}}],["messaging_seen",v]]){
  const f=fixture();
  await dispatchEnrolledPilot({object:"instagram",entry:[{id:account,changes:[{field,value}]}]},env,f.db,f.deps);
  // A syntactically valid but wrong code may read enrollment to compare; never claim or send.
  assert.deepEqual(f.calls,value.message?.text==="확인 11111111"?["enroll"]:[]);
 }
});


test("explicit confirmation tolerates ordinary whitespace and hex case without weakening identity or claim",async()=>{
 const v=reply.entry[0].messaging[0];
 for(const text of [" 확인 abcdef12 ","확인  ABCdef12","확인\u00a0ABCDEF12","확인\u3000ABCDEF12"]){
  const f=fixture();
  await dispatchEnrolledPilot({object:"instagram",entry:[{id:account,messaging:[{...v,message:{...v.message,text}}]}]},env,f.db,f.deps);
  assert.deepEqual(f.calls[1],["claim","link"]);
  assert.deepEqual(f.calls[2][1].recipient,{id:person});
 }
 for(const text of ["ABCDEF12","확인","확인 ABCDEF12 부탁","확인 ABCD EF12","확인\nABCDEF12","확인 11111111","확인 ABCDEF12!","확인 "+"A".repeat(65)]){
  const f=fixture();
  await dispatchEnrolledPilot({object:"instagram",entry:[{id:account,messaging:[{...v,message:{...v.message,text}}]}]},env,f.db,f.deps);
  assert.ok(!f.calls.some(x=>Array.isArray(x)&&["claim","post"].includes(x[0])));
 }
 assert.equal(canonicalReplyCode(null),null);
 const wrong=fixture();
 await dispatchEnrolledPilot({object:"instagram",entry:[{id:account,messaging:[{...v,sender:{id:"990099"},message:{...v.message,text:"확인 abcdef12"}}]}]},env,wrong.db,wrong.deps);
 assert.deepEqual(wrong.calls,["enroll"]);
 const replay=fixture({db:{claim:async()=>false}});
 await dispatchEnrolledPilot(reply,env,replay.db,replay.deps);
 assert.ok(!replay.calls.some(x=>Array.isArray(x)&&x[0]==="post"));
});
