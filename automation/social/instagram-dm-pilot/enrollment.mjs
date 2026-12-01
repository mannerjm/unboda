import {createHash} from "node:crypto";
import {isId,fresh} from "./core.mjs";
// Both Meta messaging envelopes, after signed entry/account validation.
export function messageEvents(entry){
 const events=Array.isArray(entry?.messaging)?[...entry.messaging]:[];
 if(Array.isArray(entry?.changes))for(const change of entry.changes){
  if(change?.field==="messages"&&change.value&&typeof change.value==="object"&&!Array.isArray(change.value))events.push(change.value);
 }
 return events;
}
export function inboundMessage(event,accountId){
 return event?.recipient?.id===accountId&&isId(event?.sender?.id)&&event.sender.id!==accountId&&
 !event.is_self&&!event.is_echo&&!event.message?.is_self&&!event.message?.is_self_reply&&!event.message?.is_echo&&!event.message?.is_deleted&&
 typeof event.message?.mid==="string"&&event.message.mid.length>0;
}
// New pilot codes are 128-bit ASCII hex, without any prefix. Only outer whitespace and case are canonicalized.
export function canonicalChallenge(text){
 if(typeof text!=="string"||text.length>128)return null;
 if(/^운보다 등록 [a-f0-9]{32}$/.test(text))return text;
 const t=text.trim();
 return /^[a-fA-F0-9]{32}$/.test(t)?t.toLowerCase():null;
}
// Called ONLY after signature, body and account validation by the receive-only handler.
export function enrollmentCandidates(payload,{accountId,username,now=Date.now()}){
 if(payload?.object!=="instagram"||!isId(accountId)||typeof username!=="string"||!/^[a-z0-9._]{1,30}$/.test(username))return [];
 const out=[];
 const add=(kind,person,time,extra)=>{if(out.length>=8||!isId(person)||person===accountId||!fresh(time,now,300000))return;
   const n=Number(time);out.push({p_kind:kind,p_person:person,p_digest:null,p_username:null,p_comment:null,p_media:null,p_event_at:new Date(n<1e12?n*1000:n).toISOString(),...extra});};
 for(const entry of payload.entry??[]){
   if(entry?.id!==accountId)continue;
   for(const event of messageEvents(entry)){
     if(!inboundMessage(event,accountId))continue;
     const text=event?.message?.text;
     const challenge=canonicalChallenge(text);
     if(challenge!==null)add("dm",event.sender?.id,event.timestamp,{p_digest:createHash("sha256").update(challenge).digest("hex")});
   }
   if(Array.isArray(entry.changes))for(const change of entry.changes){
     const v=change?.value;
     if(change?.field!=="comments"||v?.parent_id||v?.text!=="재물운"||typeof v?.from?.username!=="string"||v.from.username.toLowerCase()!==username||!isId(v?.id)||!isId(v?.media?.id))continue;
     add("comment",v.from.id,entry.time,{p_username:username,p_comment:v.id,p_media:v.media.id});
   }
 }
 return out;
}
// Pilot diagnostic only: counts and booleans, no message text, hash, ID, timestamp or name.
export function enrollmentDiagnostics(payload,{accountId,username,enabled,now=Date.now()}){
 const counts={direct:0,wrapped:0,unrecognized:0,recipientPresent:0,recipientMatches:0,senderValid:0,senderDifferent:0,selfOrEcho:0,deleted:0,midPresent:0,textPresent:0,exactFormat:0,trimmedFormat:0,timestampPresent:0,timestampFresh:0,inbound:0};
 let seen=0;
 for(const e of Array.isArray(payload?.entry)?payload.entry:[]){
  if(e?.id!==accountId)continue;
  const direct=Array.isArray(e.messaging)?e.messaging:[];
  const wrapped=Array.isArray(e.changes)?e.changes.filter(c=>c?.field==="messages"):[];
  counts.direct+=Math.min(direct.length,8);
  counts.wrapped+=Math.min(wrapped.length,8);
  counts.unrecognized+=Math.min(wrapped.filter(c=>!c.value||typeof c.value!=="object"||Array.isArray(c.value)).length,8);
  for(const v of messageEvents(e)){
   if(seen++>=8)break;
   const m=v?.message,t=m?.text;
   counts.recipientPresent+=Number(v?.recipient?.id!=null);
   counts.recipientMatches+=Number(v?.recipient?.id===accountId);
   counts.senderValid+=Number(isId(v?.sender?.id));
   counts.senderDifferent+=Number(isId(v?.sender?.id)&&v.sender.id!==accountId);
   counts.selfOrEcho+=Number(!!(v?.is_self||v?.is_echo||m?.is_self||m?.is_self_reply||m?.is_echo));
   counts.deleted+=Number(!!m?.is_deleted);
   counts.midPresent+=Number(typeof m?.mid==="string"&&m.mid.length>0);
   counts.textPresent+=Number(typeof t==="string");
   counts.exactFormat+=Number(typeof t==="string"&&(/^운보다 등록 [a-f0-9]{32}$/.test(t)||/^[a-fA-F0-9]{32}$/.test(t)));
   counts.trimmedFormat+=Number(typeof t==="string"&&(/^운보다 등록 [a-f0-9]{32}$/.test(t.trim())||/^[a-fA-F0-9]{32}$/.test(t.trim())));
   counts.timestampPresent+=Number(v?.timestamp!=null);
   counts.timestampFresh+=Number(fresh(v?.timestamp,now,300000));
   counts.inbound+=Number(inboundMessage(v,accountId));
  }
  if(seen>=8)break;
 }
 if(!counts.direct&&!counts.wrapped)return null;
 return {kind:"dm_diagnostic",enabled:!!enabled,usernameConfigured:username==="unboda_test",...counts};
}
export async function captureEnrollment(payload,env,rpc,audit=()=>{}){
 if(env.META_IG_DM_MODE!=="receive_only")return;
 const enabled=env.META_IG_ENROLLMENT_MODE==="on", options={accountId:env.META_IG_ACCOUNT_ID,username:env.META_IG_ENROLLMENT_TEST_USERNAME,enabled};
 const candidates=enabled?enrollmentCandidates(payload,options):[];
 if(!candidates.some(c=>c.p_kind==="dm")){
  const flags=enrollmentDiagnostics(payload,options);
  if(flags)audit(flags);
 }
 if(!enabled)return;
 for(const candidate of candidates){
   try{const {data,error}=await rpc("ig_dm_enrollment_capture",candidate);audit({kind:candidate.p_kind,accepted:!error&&data===true,error:!!error});}catch{audit({kind:candidate.p_kind,accepted:false,error:true});}
 }
}
