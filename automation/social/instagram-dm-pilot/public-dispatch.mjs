// Unwired public dispatcher. No production import or default DB/transport.
// Only call from the HMAC-verified webhook, with trusted internal repository,
// permissions evidence and atomic claim/begin/finish adapter. Never from raw input.
import {randomBytes,createHash,createHmac} from "node:crypto";
import {request as httpsRequest} from "node:https";
import {isId} from "./core.mjs";
import {messageEvents,inboundMessage} from "./enrollment.mjs";
import {normalizeCampaignKeyword} from "./campaign-mapping.mjs";
import {reviewPublicClaim,reviewConfirmedPublicReply} from "./public-claim-review.mjs";
import {inspectToken,getGraphJson} from "./operator-token-probe.mjs";
import {postGraphJson} from "./enrolled-dispatch.mjs";
const ACCOUNT="17841436588126954";
const sha=v=>createHash("sha256").update(v).digest("hex");
const timestamp=v=>{const n=Number(v);const ms=n<1e12?n*1000:n;return Number.isFinite(ms)&&ms>0&&ms<=8640000000000000?new Date(ms).toISOString():null};
const bounded=v=>typeof v==="string"&&v.length>0&&v.length<=80;
const stop=new Set(["중지","수신거부","그만","STOP"]);
const graph=(id,env,suffix="")=>{const u=new URL("https://graph.facebook.com/v27.0/"+id+suffix);u.searchParams.set("appsecret_proof",createHmac("sha256",env.META_IG_APP_SECRET).update(env.META_IG_ACCESS_TOKEN).digest("hex"));return u;};
export function projectSignedEvents(payload,accountId,now){
 if(payload?.object!=="instagram"||!Array.isArray(payload.entry)||!isId(accountId)||!Number.isFinite(now))return [];
 const out=[],stops=[],seen=new Set();
 const add=(key,e)=>{const t=Date.parse(e.eventAt);const target=e.kind==="message"&&stop.has(e.text.toUpperCase())?stops:out;if(target.length<8&&!seen.has(key)&&Number.isFinite(t)&&t<=now&&now-t<=300000){seen.add(key);target.push(e);}};
 for(const entry of payload.entry){
  if(entry?.id!==accountId)continue;
  for(const change of Array.isArray(entry.changes)?entry.changes:[]){
   const v=change?.value;
   if(change?.field!=="comments"||!isId(v?.id)||!isId(v?.from?.id)||v.from.id===accountId||!isId(v?.media?.id)||v.parent_id||!normalizeCampaignKeyword(v.text))continue;
   add("comment:"+v.id,{kind:"comment",accountId,personId:v.from.id,mediaId:v.media.id,commentId:v.id,text:v.text,eventAt:timestamp(entry.time),isTopLevel:true,signatureVerified:true,officialEventVerified:false});
  }
  for(const v of messageEvents(entry)){
   if(!inboundMessage(v,accountId)||!bounded(v.message.text)||v.message.mid.length>512)continue;
   const t=v.message.text.normalize("NFKC").trim();
   if(!stop.has(t.toUpperCase())&&!/^확인[ \t\u00a0\u3000]+[a-fA-F0-9]{8}$/.test(t))continue;
   add("message:"+v.message.mid,{kind:"message",accountId,personId:v.sender.id,messageId:v.message.mid,text:t,eventAt:timestamp(v.timestamp),signatureVerified:true,officialEventVerified:true});
  }
 }
 return [...stops,...out].slice(0,8);
}
const claimMatches=(r,plan,stage)=>r?.reserved===true&&r.stage===stage&&typeof r.claimId==="string"&&/^[A-Za-z0-9_-]{8,120}$/.test(r.claimId)&&r.accountId===plan.accountId&&r.personId===plan.personId&&r.commentId===plan.commentId&&r.mediaId===plan.mediaId;
const confirmedMessage=(r,person)=>r?.recipient_id===person&&typeof r.message_id==="string"&&r.message_id.length>0&&r.message_id.length<=512;
// Actual Graph adapter, not called by any deployed webhook. Restricts the
// route and text to the one acknowledgment; no automatic retry.
export function postPublicReplyJson(url,bearer,body){
 if(!(url instanceof URL)||url.origin!=="https://graph.facebook.com"||url.username||url.password||url.hash||!/^\/v27\.0\/[0-9]{5,30}\/replies$/.test(url.pathname)||url.searchParams.getAll("appsecret_proof").length!==1||!/^[a-f0-9]{64}$/.test(url.searchParams.get("appsecret_proof")??"")||[...url.searchParams.keys()].some(k=>k!=="appsecret_proof")||typeof bearer!=="string"||bearer.length<20||body?.message!=="댓글 감사합니다! DM을 확인해 주세요 😊"||Object.keys(body).length!==1)return Promise.resolve(null);
 return new Promise(resolve=>{
  const bytes=JSON.stringify(body);
  const req=httpsRequest(url,{method:"POST",headers:{Authorization:"Bearer "+bearer,"Content-Type":"application/json","Content-Length":Buffer.byteLength(bytes),Accept:"application/json"}},res=>{
   if(res.statusCode<200||res.statusCode>=300){res.resume();resolve(null);return;}
   let n=0;const chunks=[];res.on("data",chunk=>{n+=chunk.length;if(n>65536){res.destroy();resolve(null)}else chunks.push(chunk)});res.on("error",()=>resolve(null));res.on("end",()=>{try{resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")))}catch{resolve(null)}});
  });const deadline=setTimeout(()=>{req.destroy();resolve(null)},7000);req.on("close",()=>clearTimeout(deadline));req.on("error",()=>resolve(null));req.end(bytes);
 });
}
export async function dispatchPublicPilot(payload,env,db,{now,clock=()=>Date.now(),probe=inspectToken,read=getGraphJson,postMessage=postGraphJson,postReply=postPublicReplyJson,audit=()=>{}}={}){
 const eventClock=now===undefined?clock:()=>now;
 now=eventClock();
 // No current webhook imports this module. Actual DB must implement the entire
 // atomic contract, including fresh approval checks, suppression and counters.
 if(env?.META_IG_DM_MODE!=="receive_only"||env.META_IG_PUBLIC_DISPATCH_MODE!=="approved"||env.META_IG_ACCOUNT_ID!==ACCOUNT||typeof env.META_IG_APP_SECRET!=="string"||typeof env.META_IG_ACCESS_TOKEN!=="string"||!["context","claim","begin","finish","suppress"].every(k=>typeof db?.[k]==="function"))return;
 const events=projectSignedEvents(payload,ACCOUNT,now);
 // Process stop requests before any outbound operation in this signed batch.
 const stopped=new Set();
 for(const e of events){
  if(e.kind!=="message"||!stop.has(e.text.toUpperCase()))continue;
  stopped.add(e.personId);
  try{if(await db.suppress({accountId:ACCOUNT,personId:e.personId,eventId:e.messageId})!==true){audit({result:"suppression_unverified_batch_blocked"});return;}audit({result:"suppression_recorded_or_existing"});}catch{audit({result:"suppression_unverified_batch_blocked"});return;}
 }
 for(const e of events){
  if(stopped.has(e.personId))continue;
  try{
   // context is fetched from trusted storage, not webhook content.
   let ctx=await db.context(e);
   if(!ctx||ctx.gates?.globalEnabled!==true||ctx.gates?.metaAccessVerified!==true||ctx.gates?.privacyReviewed!==true||ctx.gates?.ownerApproved!==true||ctx.gates?.rightsApproved!==true||ctx.gates?.voiceApproved!==true){audit({result:"release_gates_unverified"});continue;}
   const v=await probe(env);
   if(v?.status!=="account_verified"||v.tokenValid!==true||v.appMatched!==true||v.accountMatched!==true||v.tokenType!=="SYSTEM_USER"||v.host!=="graph.facebook.com"||!["basic","comments","messages"].every(k=>v.scopeChecks?.unified?.[k]===true)){audit({result:"token_unverified"});continue;}
   if(e.kind==="comment"){
    const u=graph(e.commentId,env);u.searchParams.set("fields","id,from,text,timestamp,media,parent_id");
    const actual=await read(u,env.META_IG_ACCESS_TOKEN);
    const t=Date.parse(actual?.timestamp);
    if(actual?.id!==e.commentId||actual?.from?.id!==e.personId||actual?.media?.id!==e.mediaId||actual.parent_id||normalizeCampaignKeyword(actual.text)!==normalizeCampaignKeyword(e.text)||!Number.isFinite(t)||t>now||now-t>300000){audit({result:"comment_unverified"});continue;}
    e.officialEventVerified=true;
   }
   const plan=reviewPublicClaim({...ctx,accountId:ACCOUNT,event:e,now:eventClock()});
   const stage=plan.decision==="FIRST_CLAIM_REVIEW"?"first":plan.decision==="LINK_CLAIM_REVIEW"?"link":null;
   if(!stage)continue;
   // Consent code generated once and hash durably persisted by the atomic claim.
   // Claim implementation must verify matching context + pending code in SQL.
   const code=stage==="first"?randomBytes(4).toString("hex").toUpperCase():null;
   const claim=await db.claim({stage,plan,event:e,codeSha256:code?sha(code):null});
   if(!claimMatches(claim,plan,stage)){audit({stage,result:"claim_denied"});continue;}
   const body={recipient:stage==="first"?{comment_id:plan.commentId}:{id:plan.personId},message:{text:stage==="first"?"댓글 감사합니다! 관련 유료 분석 상품 안내를 원하시면 '확인 "+code+"'라고 답장해 주세요. 원하지 않으시면 답장하지 않으셔도 됩니다.":"요청하신 상품의 상세 안내입니다. 가격과 내용을 확인하신 후 이용 여부를 선택해 주세요.\n"+plan.link}};
   if(await db.begin(claim)!==true){audit({stage,result:"send_admission_denied"});continue;}
   let response=null;try{response=await postMessage(graph(ACCOUNT,env,"/messages"),env.META_IG_ACCESS_TOKEN,body)}catch{}
   const success=confirmedMessage(response,plan.personId);
   const finish=await db.finish({claimId:claim.claimId,stage,confirmed:success,providerMessageId:success?response.message_id:null});
   audit({stage,result:finish===true?(success?"confirmed":"uncertain_no_retry"):"finish_unverified_no_retry"});
   if(stage!=="first"||!success||finish!==true||typeof postReply!=="function")continue;
   // Re-read current persisted confirmation and suppression before public reply.
   ctx=await db.context(e);
   const reply=reviewConfirmedPublicReply({...ctx,accountId:ACCOUNT,event:e,now:eventClock()});
   if(reply.decision!=="PUBLIC_REPLY_CLAIM_REVIEW")continue;
   const reserved=await db.claim({stage:"public_reply",plan:reply,event:e});
   if(!claimMatches(reserved,reply,"public_reply"))continue;
   if(await db.begin(reserved)!==true){audit({stage:"public_reply",result:"send_admission_denied"});continue;}
   let result=null;try{result=await postReply(graph(reply.commentId,env,"/replies"),env.META_IG_ACCESS_TOKEN,{message:reply.text})}catch{}
   const ok=isId(result?.id);
   const done=await db.finish({claimId:reserved.claimId,stage:"public_reply",confirmed:ok,providerMessageId:ok?result.id:null});
   audit({stage:"public_reply",result:done===true?(ok?"confirmed":"uncertain_no_retry"):"finish_unverified_no_retry"});
  }catch{audit({result:"blocked_or_uncertain_no_retry"});}
 }
}
