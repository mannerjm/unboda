import {test} from "node:test";
import assert from "node:assert/strict";
import {dispatchClaimed} from "./transport-review.mjs";
const accountId="12345678",testerId="23456789",recipientId="34567890";
const first={commentId:"45678901",mediaId:"56789012",commenterId:testerId,productId:"money-saving-discipline",replyCode:"TEST01",firstText:"운보다입니다. 댓글 감사합니다! 영상에서 다룬 유료 분석 상품 안내를 원하시면 '확인 TEST01'라고 답장해 주세요. 원하지 않으시면 답장하지 않으셔도 됩니다."};
const link={commentId:first.commentId,recipientId,text:"요청하신 운보다 유료 분석 상품의 상세 안내입니다. 가격과 내용을 확인하신 후 이용 여부를 선택해 주세요.\nhttps://unboda.kr/paid-analysis/money-saving-discipline?utm_source=instagram&utm_medium=dm&utm_campaign=reel_56789012"};
const base={mode:"pilot",token:"synthetic_test_token_not_real",accountId,testerId,recipientId,verified:{accountMatched:true,sendPermissionVerified:true,accountId,host:"graph.facebook.com",version:"v27.0"},stage:"first",plan:first,claim:async()=>true,finish:async()=>true};
test("locked modes, unverified permissions, mismatched tester and arbitrary link cannot claim or send",async()=>{
 for(const patch of [{mode:"receive_only"},{verified:{...base.verified,sendPermissionVerified:false}},{verified:{...base.verified,accountId:"99999999"}},{plan:{...first,commenterId:"99999999"}},{stage:"link",plan:{...link,text:link.text.replace("unboda.kr","evil.example")}}]){
   let calls=0;const out=await dispatchClaimed({...base,...patch,claim:async()=>{calls++;return true},request:async()=>{calls++;}});assert.equal(out.ok,false);assert.equal(calls,0);
 }
});
test("first uses comment ID; link uses confirmed recipient; claim occurs before request",async()=>{
 for(const [stage,plan,expected] of [["first",first,{comment_id:first.commentId}],["link",link,{id:recipientId}]]){
   let order=[];const result=await dispatchClaimed({...base,stage,plan,claim:async()=>{order.push("claim");return true},request:async(url,opts)=>{order.push("send");assert.equal(url.href,"https://graph.facebook.com/v27.0/"+accountId+"/messages");assert.equal(opts.method,"POST");assert.equal(opts.redirect,"error");assert.deepEqual(JSON.parse(opts.body).recipient,expected);assert.equal(url.search,"");return Response.json({recipient_id:recipientId,message_id:"fake-mid"})},finish:async x=>{order.push("finish");assert.equal(x.confirmed,true);return true}});assert.deepEqual(order,["claim","send","finish"]);assert.equal(result.ok,true);
 }
});
test("duplicate or claim error makes zero external requests",async()=>{
 for(const claim of [async()=>false,async()=>{throw Error("db failed")}]){let calls=0;assert.equal((await dispatchClaimed({...base,claim,request:async()=>{calls++}})).ok,false);assert.equal(calls,0);}
});
test("timeout, rejection, invalid response and wrong recipient each finalize uncertain once; no retry or error body leak",async()=>{
 for(const reply of [()=>{throw Error(base.token)},()=>Response.json({error:{message:base.token}},{status:403}),()=>Response.json({recipient_id:"99999999",message_id:"fake-mid"}),()=>Response.json({recipient_id:recipientId})]){
   let calls=0,finishes=0;const result=await dispatchClaimed({...base,request:async()=>{calls++;return reply()},finish:async x=>{finishes++;assert.equal(x.confirmed,false);return true}});assert.deepEqual(result,{ok:false,reason:"send_uncertain"});assert.equal(calls,1);assert.equal(finishes,1);
 }
});
test("failed finish never retries a confirmed send",async()=>{let calls=0;const r=await dispatchClaimed({...base,request:async()=>{calls++;return Response.json({recipient_id:recipientId,message_id:"fake-mid"})},finish:async()=>false});assert.deepEqual(r,{ok:false,reason:"finish_uncertain"});assert.equal(calls,1);});
