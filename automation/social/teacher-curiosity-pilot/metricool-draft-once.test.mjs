import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createOneDraft,validateDraftAuthorization} from "./metricool-draft-once.mjs";
const approval=JSON.parse(readFileSync(new URL("./v3-release-review.json",import.meta.url)));
const signed=new URL("https://xdiitqyysmhicjcytckm.supabase.co/storage/v1/object/sign/unboda-social-private-review/teacher-recovery/teacher-v3-01.mp4?token=synthetic");
const media="https://media.fixture.invalid/one.mp4";
const now=Date.parse("2026-12-11T11:45:00Z");
const fixture=(opts={})=>{
 const events=[];let body;
 const response=(value)=>({ok:true,json:async()=>value,text:async()=>typeof value==="string"?value:JSON.stringify(value)});
 const params={approval,token:"FIXTURE_ONLY_NOT_A_REAL_TOKEN_123456",now,
 claimSource:async()=>{events.push("source-claim");return {state:opts.sourceState??"FIRST_ORIGINAL_CLAIM_GRANTED"}},
 claimSlot:async()=>{events.push("slot-claim");return {state:opts.slotState??"FIRST_ATOMIC_CLAIM_GRANTED"}},
 verifySource:async()=>{events.push("verified-source");return signed},
 fetcher:async(s,o)=>{
  const u=new URL(s);
  if(u.pathname==="/api/v2/scheduler/posts"&&o.method==="GET"){events.push("list");return response(opts.posts??[])}
  if(u.pathname.includes("/normalize/")){events.push("normalize");return response(opts.normalized??media)}
  if(u.pathname==="/api/v2/scheduler/posts"&&o.method==="POST"){events.push("create");body=JSON.parse(o.body);return response({id:12345})}
  if(u.pathname==="/api/v2/scheduler/posts/12345"){events.push("readback");return response({...body,id:12345,...opts.readback})}
  throw Error("UNEXPECTED_REQUEST");
 }};
 return {events,params,body:()=>body};
};
test("exact V3 draft only, shared claims precede normalization and one POST",async()=>{
 const f=fixture();const r=await createOneDraft(f.params);
 assert.deepEqual(f.events,["list","source-claim","slot-claim","verified-source","normalize","create","readback"]);
 assert.equal(f.body().draft,true);assert.equal(f.body().autoPublish,false);assert.equal(f.body().instagramData.isAiGenerated,true);
 assert.equal(f.body().instagramData.autoPublish,false);assert.equal(f.body().media.length,1);assert.equal(r.actualInstagramPublication,false);
 assert.equal(r.state,"V3_METRICOOL_DRAFT_VERIFIED");
});
test("authorization fails before I/O for changed source or public permission",async()=>{
 for(const a of [{...approval,publicationAllowed:true},{...approval,artifact:{...approval.artifact,sha256:"a".repeat(64)}},{...approval,publicationPreparation:{...approval.publicationPreparation,mediaTransferAuthorized:false}}])assert.throws(()=>validateDraftAuthorization(a));
});
test("existing draft or source/slot claim stops all media writes",async()=>{
 for(const opts of [{posts:[{text:approval.publicationPreparation.caption}]},{sourceState:"ORIGINAL_USED_OR_CLAIM_UNCERTAIN_NO_RETRY"},{slotState:"PREVIOUS_OR_UNCERTAIN_ATOMIC_CLAIM_NO_RETRY"}]){
  const f=fixture(opts);await assert.rejects(createOneDraft(f.params));assert(!f.events.includes("normalize"));assert(!f.events.includes("create"));
 }
});
test("expired source cannot be stored as normalized media reference",async()=>{
 const f=fixture({normalized:signed.toString()});await assert.rejects(createOneDraft(f.params),/NORMALIZED_REFERENCE_NOT_DURABLE/);assert(!f.events.includes("create"));
});
test("unverified readback never causes another write",async()=>{
 for(const readback of [{draft:false},{autoPublish:true},{media:[]},{instagramData:{type:"REEL",isAiGenerated:false}},{id:54321}]){
  const f=fixture({readback});await assert.rejects(createOneDraft(f.params));assert.equal(f.events.filter(x=>x==="create").length,1);
 }
});
