// Review-only adapters. Not imported by the deployed webhook or exposed as a route.
// No actual database transport: trusted runtime/atomic repository remains a release gate.
import {createHash} from "node:crypto";
import {isId,fresh} from "./core.mjs";
import {messageEvents,inboundMessage} from "./enrollment.mjs";
export function makeDeletionReviewHandler({authorize,readTicket,repository,origin,enabled,approvers}){
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
 const out=(status,body)=>({status,body});
 return async function handle(request){
  if(enabled!==true||!Array.isArray(approvers)||!approvers.length||typeof origin!=="string")return out(503,{state:"disabled"});
  if(request.method!=="POST"||request.headers.get("origin")!==origin||request.headers.get("sec-fetch-site")==="cross-site")return out(403,{state:"forbidden"});
  let actor;
  try{actor=await authorize();}catch{return out(403,{state:"forbidden"});}
  if(!actor||actor.role!=="CS_OPERATOR"||actor.mfa!==true||!uuid.test(actor.operatorId??"")||!uuid.test(actor.authUserId??"")||!approvers.includes(actor.authUserId))return out(403,{state:"forbidden"});
  let input;
  try{
   const len=request.headers.get("content-length");
   if(len!==null&&(!/^\d+$/.test(len)||Number(len)>1024))return out(413,{state:"invalid_request"});
   if(!request.body)return out(400,{state:"invalid_request"});
   const reader=request.body.getReader();let total=0;const chunks=[];
   try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>1024){await reader.cancel();return out(413,{state:"invalid_request"});}chunks.push(value);}}finally{reader.releaseLock();}
   const bytes=new Uint8Array(total);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength;}
   input=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
  }catch{return out(400,{state:"invalid_request"});}
  if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).some(k=>!["action","ticketId","confirmed"].includes(k))||!uuid.test(input.ticketId??"")||!["issue","status","execute"].includes(input.action)||((input.action==="issue"||input.action==="execute")&&input.confirmed!==true))return out(400,{state:"invalid_request"});
  try{
   const ticket=await readTicket(input.ticketId);
   if(!ticket||ticket.id!==input.ticketId||ticket.category!=="PRIVACY_ACCOUNT"||ticket.status!=="IN_REVIEW"||ticket.order_id!==null)return out(409,{state:"ticket_not_eligible"});
   // Dedicated repository must recheck active operator, ticket, proof and atomically audit each mutation.
   // No method accepts personId, username, code or approval flags from the browser.
   const data=await repository[input.action]({ticketId:ticket.id,operatorId:actor.operatorId,authUserId:actor.authUserId});
   if(input.action==="issue"&&data?.state==="WAITING_FOR_SIGNED_DM"&&/^운보다 삭제 [a-f0-9]{32}$/.test(data.challenge??"")&&typeof data.expiresAt==="string"&&Number.isFinite(Date.parse(data.expiresAt)))return out(200,{state:data.state,challenge:data.challenge,expiresAt:data.expiresAt});
   if(input.action==="status"&&["NOT_ISSUED","waiting","verified","pending","completed","expired"].includes(data?.state))return out(200,{state:data.state});
   if(input.action==="execute"&&["DB_ERASED_WITH_SUPPRESSION_TOKEN","ALREADY_DB_ERASED","PENDING_INFLIGHT_RECONCILIATION"].includes(data?.state))return out(200,{state:data.state});
   return out(409,{state:"not_confirmed"});
  }catch{return out(503,{state:"unverified_no_retry"});}
 };
}
function projectDeletionProofs(payload,{accountId,now,messageEvents,inboundMessage,isId,fresh,digest}){
 if(accountId!=="17841436588126954"||payload?.object!=="instagram"||!Array.isArray(payload.entry)||!Number.isFinite(now))return [];
 const out=[],seen=new Set();
 for(const entry of payload.entry){
  if(entry?.id!==accountId)continue;
  for(const event of messageEvents(entry)){
   if(out.length>=8)return out;
   if(!inboundMessage(event,accountId)||!isId(event.sender?.id)||!fresh(event.timestamp,now,300000)||typeof event.message?.mid!=="string"||event.message.mid.length>512||seen.has(event.message.mid))continue;
   const text=event.message.text;
   if(typeof text!=="string"||!/^운보다 삭제 [a-f0-9]{32}$/.test(text))continue;
   const n=Number(event.timestamp),ms=n<1e12?n*1000:n;
   if(!Number.isFinite(ms)||ms<0||ms>now||now-ms>300000)continue;
   seen.add(event.message.mid);
   out.push({p_account:accountId,p_person:event.sender.id,p_digest:digest(text.slice(-32)),p_event_at:new Date(ms).toISOString()});
  }
 }
 return out;
}
// Called only inside the existing makeWebhookHandlers verified-signature callback.
export function deletionProofCandidates(payload,{accountId,now=Date.now()}){
 return projectDeletionProofs(payload,{accountId,now,messageEvents,inboundMessage,isId,fresh,digest:v=>createHash("sha256").update(v).digest("hex")});
}
export async function captureDeletionProofs(payload,env,repository,audit=()=>{}){
 if(env.META_IG_DM_MODE!=="receive_only"||env.META_IG_DELETION_REVIEW_MODE!=="on"||typeof repository?.capture!=="function")return;
 for(const proof of deletionProofCandidates(payload,{accountId:env.META_IG_ACCOUNT_ID})){
  try{const accepted=await repository.capture(proof);audit({accepted:accepted===true});}catch{audit({accepted:false});}
 }
}
