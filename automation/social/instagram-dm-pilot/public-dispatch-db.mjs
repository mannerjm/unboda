// Trusted server-side RPC adapter for the existing public dispatcher contract.
// No defaults, no browser client, no credential acquisition. The staging
// function has no API grants, and will therefore fail closed until reviewed.
// Supply an authenticated server-only RPC client bound to social_automation.
export function makePublicDispatchDb(rpc){
 if(typeof rpc!=="function")throw Error("PUBLIC_DB_RPC_REQUIRED");
 async function rpcResult(name,args){
  const r=await rpc(name,args);
  if(!r||r.error||r.data===undefined)throw Error("PUBLIC_DB_UNVERIFIED");
  return r.data;
 }
 const call=(op,data)=>rpcResult("ig_dm_live_op",{p_op:op,p_data:data});
 return Object.freeze({
  async context(event){const r=await call("context",{event});return r&&typeof r==="object"&&!Array.isArray(r)?r:null},
  async claim({stage,plan,event,codeSha256}){const r=await call("claim",{stage,plan,event,codeSha256:codeSha256??null});return r?.reserved===true?r:null},
  async begin({claimId,stage,accountId,personId,mediaId,commentId}){return await rpcResult("ig_dm_live_begin_send",{p_claim:claimId,p_stage:stage,p_account:accountId,p_person:personId,p_media:mediaId,p_comment:commentId})===true},
  async finish({claimId,stage,confirmed,providerMessageId}){return await call("finish",{claimId,stage,confirmed,providerMessageId:providerMessageId??null})===true},
  async suppress({accountId,personId,eventId}){return await call("suppress",{accountId,personId,eventId})===true}
 });
}
