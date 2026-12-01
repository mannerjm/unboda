import {test} from "node:test";import assert from "node:assert/strict";
import {enrollmentCandidates,captureEnrollment,enrollmentDiagnostics,canonicalChallenge} from "./enrollment.mjs";
const now=Date.now(),accountId="12345678",username="unboda_test",person="23456789",msg="운보다 등록 "+"a".repeat(32);
const message={sender:{id:person},recipient:{id:accountId},timestamp:now,message:{mid:"fake",text:msg}};
const comment={field:"comments",value:{id:"34567890",from:{id:person,username},media:{id:"45678901"},text:"재물운"}};
const payload=(m=[message],c=[comment],id=accountId,time=now)=>({object:"instagram",entry:[{id,time,messaging:m,changes:c}]});
test("only expected private challenge format and exact named tester comment become candidates; no raw text",()=>{const r=enrollmentCandidates(payload(),{accountId,username,now});assert.equal(r.length,2);assert.equal(r[0].p_kind,"dm");assert.match(r[0].p_digest,/^[a-f0-9]{64}$/);assert.equal(r[1].p_kind,"comment");assert.equal(r[1].p_person,person);assert.ok(!JSON.stringify(r).includes(msg));assert.ok(!JSON.stringify(r).includes("재물운"))});
test("wrong account, echo, reply, stale, wrong user or keyword ignored",()=>{const cases=[payload([],[],"99999999"),payload([{...message,message:{...message.message,is_echo:true}}],[]),payload([{...message,timestamp:now-400000}],[]),payload([],[{...comment,value:{...comment.value,parent_id:"99999999"}}]),payload([],[{...comment,value:{...comment.value,from:{id:person,username:"other"}}}]),payload([],[{...comment,value:{...comment.value,text:"재물운 부탁"}}])];for(const p of cases)assert.deepEqual(enrollmentCandidates(p,{accountId,username,now}),[])});
test("disabled enrollment does not call DB; enabled passes only minimal candidate and logs boolean flags",async()=>{let calls=0,logs=[];const env={META_IG_DM_MODE:"receive_only",META_IG_ACCOUNT_ID:accountId,META_IG_ENROLLMENT_TEST_USERNAME:username};const rpc=async(name,p)=>{calls++;assert.equal(name,"ig_dm_enrollment_capture");assert.ok(!JSON.stringify(p).includes(msg));return {data:true,error:null}};await captureEnrollment(payload(),env,rpc);assert.equal(calls,0);await captureEnrollment(payload(),{...env,META_IG_ENROLLMENT_MODE:"on"},rpc,x=>logs.push(x));assert.equal(calls,2);assert.deepEqual(logs,[{kind:"dm",accepted:true,error:false},{kind:"comment",accepted:true,error:false}])});

test("changes.messages.value envelope registers the same exact challenge; unrelated, self, missing mid and wrong recipient are ignored",()=>{
 const wrapped=v=>payload([],[{field:"messages",value:v}]);
 assert.deepEqual(enrollmentCandidates(wrapped(message),{accountId,username,now}),enrollmentCandidates(payload([message],[]),{accountId,username,now}));
 for(const v of [{...message,is_self:true},{...message,message:{...message.message,is_self:true}},{...message,message:{...message.message,is_self_reply:true}},{...message,message:{...message.message,mid:""}},{...message,recipient:{id:"99999999"}},{...message,timestamp:now-400000}])assert.deepEqual(enrollmentCandidates(wrapped(v),{accountId,username,now}),[]);
 assert.deepEqual(enrollmentCandidates(payload([],[{field:"messaging_seen",value:message}]),{accountId,username,now}),[]);
});

test("diagnostic identifies rejected inbound fields without exposing message, IDs, digest or timestamp",async()=>{
 const event={...message,recipient:{id:"99999999"},message:{...message.message,text:msg+" "}};
 const p=payload([],[{field:"messages",value:event}]);
 const f=enrollmentDiagnostics(p,{accountId,username,enabled:true,now});
 assert.equal(f.kind,"dm_diagnostic");assert.equal(f.wrapped,1);assert.equal(f.recipientMatches,0);
 assert.equal(f.textPresent,1);assert.equal(f.exactFormat,0);assert.equal(f.trimmedFormat,1);assert.equal(f.inbound,0);
 for(const value of [msg,accountId,person,"99999999","fake",String(now)])assert.ok(!JSON.stringify(f).includes(value));
 let calls=0,logs=[];
 await captureEnrollment(p,{META_IG_DM_MODE:"receive_only",META_IG_ENROLLMENT_MODE:"on",META_IG_ACCOUNT_ID:accountId,META_IG_ENROLLMENT_TEST_USERNAME:username},async()=>{calls++;return {data:true}},x=>logs.push(x));
 assert.equal(calls,0);assert.equal(logs[0].kind,"dm_diagnostic");
});

test("ASCII-only challenge canonicalizes outer space and case, not extra text or internal spaces",()=>{
 const ascii="a1b2c3d4".repeat(4);
 const p=t=>payload([{...message,message:{...message.message,text:t}}],[]);
 const options={accountId,username,now};
 const expected=enrollmentCandidates(p(ascii),options);
 assert.equal(expected.length,1);
 assert.equal(canonicalChallenge("  "+ascii.toUpperCase()+"\n"),ascii);
 assert.deepEqual(enrollmentCandidates(p("  "+ascii.toUpperCase()+"\n"),options),expected);
 assert.notEqual(expected[0].p_digest,enrollmentCandidates(p("운보다 등록 "+ascii),options)[0].p_digest);
 for(const t of [ascii+" extra","code "+ascii,ascii.slice(1),ascii+"0",ascii.slice(0,8)+" "+ascii.slice(8),"g"+ascii.slice(1)])assert.deepEqual(enrollmentCandidates(p(t),options),[]);
 assert.deepEqual(enrollmentCandidates(payload([{...message,recipient:{id:"99999999"},message:{...message.message,text:ascii}}],[]),options),[]);
});
