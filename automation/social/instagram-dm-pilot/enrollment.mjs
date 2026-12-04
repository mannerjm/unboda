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
export async function captureEnrollment(payload,env,rpc,audit=()=>{}){
 if(env.META_IG_DM_MODE!=="receive_only"||env.META_IG_ENROLLMENT_MODE!=="on")return;
 const candidates=enrollmentCandidates(payload,{accountId:env.META_IG_ACCOUNT_ID,username:env.META_IG_ENROLLMENT_TEST_USERNAME});
 for(const candidate of candidates){
   try{const {data,error}=await rpc("ig_dm_enrollment_capture",candidate);audit({kind:candidate.p_kind,accepted:!error&&data===true,error:!!error});}catch{audit({kind:candidate.p_kind,accepted:false,error:true});}
 }
}
