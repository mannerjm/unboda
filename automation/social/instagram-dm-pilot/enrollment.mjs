import {createHash} from "node:crypto";
import {isId,fresh} from "./core.mjs";
// Called ONLY after signature, body and account validation by the receive-only handler.
export function enrollmentCandidates(payload,{accountId,username,now=Date.now()}){
 if(payload?.object!=="instagram"||!isId(accountId)||typeof username!=="string"||!/^[a-z0-9._]{1,30}$/.test(username))return [];
 const out=[];
 const add=(kind,person,time,extra)=>{if(out.length>=8||!isId(person)||person===accountId||!fresh(time,now,300000))return;
   const n=Number(time);out.push({p_kind:kind,p_person:person,p_digest:null,p_username:null,p_comment:null,p_media:null,p_event_at:new Date(n<1e12?n*1000:n).toISOString(),...extra});};
 for(const entry of payload.entry??[]){
   if(entry?.id!==accountId)continue;
   if(Array.isArray(entry.messaging))for(const event of entry.messaging){
     if(event?.recipient?.id!==accountId||event?.message?.is_echo||event?.message?.is_deleted||!event?.message?.mid)continue;
     const text=event?.message?.text;
     if(typeof text==="string"&&/^운보다 등록 [a-f0-9]{32}$/.test(text))add("dm",event.sender?.id,event.timestamp,{p_digest:createHash("sha256").update(text).digest("hex")});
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
