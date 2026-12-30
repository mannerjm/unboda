import test from "node:test";
import assert from "node:assert/strict";
import {createPublicCampaignDb} from "./public-campaign-db.mjs";

const key="e".repeat(64);
const row={account_id:"17841436588126954",media_id:"900001",job_id:"job1",artifact_sha256:"a".repeat(64),
 product_id:"test-product",keyword:"운세",landing_path:"/paid-analysis/test-product",
 approved_at:"2026-12-29T00:00:00Z",published_at:"2026-12-29T00:01:00Z",verified_at:"2026-12-29T00:02:00Z"};
function fixture({control=null,campaign=null,pending=null,insertResult="ok",rpcResult={data:true,error:null}}={}) {
 const calls=[];
 let stored=campaign;
 const client={
  from(table) {
   const chain={
    select(fields){calls.push(["select",table,fields]);return chain;},
    eq(field,value){calls.push(["eq",field,value]);return chain;},
    async maybeSingle(){return {data:table==="ig_dm_public_control"?control:table==="ig_dm_public_campaign"?stored:pending,error:null};},
    async insert(values){calls.push(["insert",table,values]);if(insertResult==="ok"||insertResult==="ambiguous")stored={...values,active:false};
      if(insertResult==="ambiguous")throw Error("response lost");
      return insertResult==="ok"?{error:null}:{error:{message:"insert denied"}};
    }
   };return chain;
  },
  async rpc(name,args){calls.push(["rpc",name,args]);return rpcResult;}
 };
 return {db:createPublicCampaignDb(client),calls};
}
test("DB switch requires all three verified values",async()=>{
 for(const control of [null,{enabled:true,review_approved:false,hash_key_id:key},{enabled:false,review_approved:true,hash_key_id:key},{enabled:true,review_approved:true,hash_key_id:"f".repeat(64)}]) {
  assert.equal(await fixture({control}).db.enabled(key),false);
 }
 assert.equal(await fixture({control:{enabled:true,review_approved:true,hash_key_id:key}}).db.enabled(key),true);
});
test("pending lookup uses only keyed recipient and challenge hashes in the expected state",async()=>{
 const pending={state:"waiting_reply"};
 const {db,calls}=fixture({pending});
 assert.equal(await db.pending(row.account_id,"1".repeat(64),"2".repeat(64)),pending);
 assert.deepEqual(calls.filter(c=>c[0]==="eq"),[["eq","account_id",row.account_id],["eq","recipient_hash","1".repeat(64)],["eq","challenge_hash","2".repeat(64)],["eq","state","waiting_reply"]]);
});
test("inactive receipt: whitelisted insert strips active and extra fields",async()=>{
 const {db,calls}=fixture();
 assert.equal(await db.recordInactive({...row,active:true,raw_token:"never stored"}),true);
 const inserts=calls.filter(c=>c[0]==="insert");
 assert.equal(inserts.length,1);assert.deepEqual(inserts[0][2],row);
});
test("existing receipt remains immutable; no blind insert or overwrite",async()=>{
 const existing={...row,verified_at:"2026-12-29T00:03:00Z",active:false};
 const {db,calls}=fixture({campaign:existing});
 assert.equal(await db.recordInactive(row),true);
 assert.equal(await db.recordInactive({...row,product_id:"another-product"}),false);
 assert.equal(calls.some(c=>c[0]==="insert"),false);
 assert.equal(await fixture({campaign:{...existing,active:true}}).db.recordInactive(row),false);
});
test("ambiguous response reads back exactly once; absent receipt remains denied",async()=>{
 for(const [insertResult,expected] of [["ambiguous",true],["denied",false]]) {
  const {db,calls}=fixture({insertResult});
  assert.equal(await db.recordInactive(row),expected);
  assert.equal(calls.filter(c=>c[0]==="insert").length,1);
  assert.equal(calls.filter(c=>c[0]==="select").length,2);
 }
});
test("service RPCs require exact boolean success and never invent a successful result",async()=>{
 const args={p_account:row.account_id};
 const {db,calls}=fixture();
 for(const name of ["optOut","claim","canSend","finish"]) assert.equal(await db[name](args),true);
 assert.deepEqual(calls.map(c=>c[1]),["ig_dm_public_opt_out_record","ig_dm_public_claim","ig_dm_public_can_send","ig_dm_public_finish"]);
 assert.equal(await fixture({rpcResult:{data:"true",error:null}}).db.claim(args),false);
 assert.equal(await fixture({rpcResult:{data:true,error:{message:"denied"}}}).db.claim(args),false);
});
test("teacher campaign kind is persisted and cannot be reinterpreted as legacy",async()=>{
 const {db,calls}=fixture();
 assert.equal(await db.recordInactive({...row,campaign_kind:"teacher",active:true}),true);
 const i=calls.find(c=>c[0]==="insert");assert.equal(i[2].campaign_kind,"teacher");assert.equal("active" in i[2],false);
 assert.equal(await db.recordInactive(row),false);
});
