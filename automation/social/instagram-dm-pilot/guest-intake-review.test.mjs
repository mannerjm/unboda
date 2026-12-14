import test from "node:test";
import assert from "node:assert/strict";
import {makeGuestIntakeReview} from "./guest-intake-review.mjs";
const id="00000000-0000-4000-8000-000000000001",op="00000000-0000-4000-8000-000000000002",ticket="00000000-0000-4000-8000-000000000003",now=Date.parse("2026-12-13T00:00:00Z");
const actor={role:"CS_OPERATOR",mfa:true,authUserId:id,operatorId:op};
const mail={mailbox:"support@unboda.kr",direction:"inbound",privacyDeletionRequestReviewed:true,canonicalReference:"synthetic-message",contactEmail:"guest@example.invalid",receivedAt:new Date(now-1000).toISOString()};
const input={requestOrigin:"https://unboda.kr",mailReference:"synthetic",confirmed:true};
const setup=(overrides={})=>{const calls=[];return {calls,run:makeGuestIntakeReview({enabled:true,approvers:[id],clock:()=>now,authorize:async()=>actor,lookup:async()=>mail,repository:async args=>{calls.push(args);return {state:"REGISTERED",ticketId:ticket}},...overrides})}};
test("locked, wrong origin, unapproved actor, no MFA and unconfirmed requests do not write",async()=>{
 for(const [overrides,args] of [[{enabled:false},input],[{}, {...input,requestOrigin:"https://example.invalid"}],[{approvers:[]},input],[{authorize:async()=>({...actor,mfa:false})},input],[{}, {...input,confirmed:false}]]){const s=setup(overrides);await s.run(args);assert.equal(s.calls.length,0)}
});
test("only verified official inbox metadata is used; browser extra fields ignored",async()=>{
 const s=setup();assert.deepEqual(await s.run({...input,email:"forged@example.invalid",sourceDigest:"forged"}),{state:"REGISTERED",ticketId:ticket});assert.equal(s.calls.length,1);assert.equal(s.calls[0].p_contact_email,mail.contactEmail);assert.match(s.calls[0].p_source_digest,/^[a-f0-9]{64}$/);assert.equal(s.calls[0].p_operator,op);
 await s.run(input);assert.equal(s.calls[0].p_source_digest,s.calls[1].p_source_digest);
});
test("reject wrong mailbox, outbound, unreviewed, stale, future and malformed mail",async()=>{
 for(const m of [{...mail,mailbox:"wrong@example.invalid"},{...mail,direction:"outbound"},{...mail,privacyDeletionRequestReviewed:false},{...mail,receivedAt:new Date(now-8*86400000).toISOString()},{...mail,receivedAt:new Date(now+1000).toISOString()},{...mail,contactEmail:"invalid"}]){const s=setup({lookup:async()=>m});assert.equal((await s.run(input)).state,"mail_unverified");assert.equal(s.calls.length,0)}
});
test("duplicate receipt returns existing ticket and ambiguous results fail closed",async()=>{
 const s=setup({repository:async()=>({state:"ALREADY_REGISTERED",ticketId:ticket})});assert.deepEqual(await s.run(input),{state:"ALREADY_REGISTERED",ticketId:ticket});
 assert.equal((await setup({repository:async()=>({state:"unknown"})}).run(input)).state,"not_confirmed");
 assert.equal((await setup({repository:async()=>{throw Error("private")}}).run(input)).state,"unverified_no_retry");
});
