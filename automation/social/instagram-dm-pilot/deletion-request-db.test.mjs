import test from "node:test";
import assert from "node:assert/strict";
import {makeDeletionRequestRepository} from "./deletion-request-db.mjs";
const input = {ticketId:"case", operatorId:"operator", authUserId:"actor", personId:"ignored"};
test("operator RPC passes only the trusted case and actor identifiers", async () => {
  const calls = [];
  const db = makeDeletionRequestRepository(async (name, args) => {calls.push({name,args});return {data:{state:"verified"}}});
  for (const action of ["issue","status","execute"]) {
    assert.deepEqual(await db[action](input), {state:"verified"});
    assert.deepEqual(calls.at(-1), {name:"ig_dm_live_deletion_operator",args:{p_action:action,p_ticket:"case",p_operator:"operator",p_auth:"actor"}});
  }
});
test("signed proof RPC passes only projected proof fields", async () => {
  const proof = {p_account:"account",p_person:"person",p_digest:"digest",p_event_at:"timestamp"};
  const db = makeDeletionRequestRepository(async (name,args) => {assert.equal(name,"ig_dm_live_deletion_capture");assert.deepEqual(args,proof);return {data:true}});
  assert.equal(await db.capture({...proof,text:"ignored"}),true);
});
test("deny unknown results, RPC errors and missing executor", async () => {
  assert.throws(()=>makeDeletionRequestRepository(null));
  for (const response of [null,{error:{message:"private"}},{data:undefined},{data:true}]) {
    const db = makeDeletionRequestRepository(async()=>response);
    await assert.rejects(()=>db.execute(input),/UNVERIFIED/);
  }
  const db = makeDeletionRequestRepository(async()=>({data:null}));
  assert.equal(await db.execute(input),null);
  await assert.rejects(()=>db.capture({}),/UNVERIFIED/);
});
