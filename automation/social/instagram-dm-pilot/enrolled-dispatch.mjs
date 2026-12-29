import {createHmac} from "node:crypto";
import {request as httpsRequest} from "node:https";
import {isId,fresh} from "./core.mjs";
import {enrollmentCandidates,messageEvents,inboundMessage} from "./enrollment.mjs";
import {inspectToken,getGraphJson} from "./operator-token-probe.mjs";
const ACCOUNT="17841436588126954";
const USERNAME="unboda_test";
const PRODUCT="https://unboda.kr/paid-analysis/money-saving-discipline";
const firstText=code=>"운보다 자동 안내 테스트입니다. 댓글 감사합니다! 유료 분석 상품 안내를 확인하시려면 '확인 "+code+"'라고 답장해 주세요. 원하지 않으시면 답장하지 않으셔도 됩니다.";
const linkText=media=>"요청하신 운보다 유료 분석 상품의 상세 안내입니다. 가격과 내용을 확인하신 후 이용 여부를 선택해 주세요.\n"+PRODUCT+"?utm_source=instagram&utm_medium=dm&utm_campaign=reel_"+media;
// Explicit consent only. Allow ordinary spacing and hex letter case; never infer intent from arbitrary text.
export function canonicalReplyCode(text){
 if(typeof text!=="string"||text.length>64)return null;
 const match=/^확인[ \t\u00a0\u3000]+([a-fA-F0-9]{8})$/.exec(text.trim());
 return match?match[1].toUpperCase():null;
}
const eventDate=t=>new Date(Number(t)<1e12?Number(t)*1000:Number(t)).toISOString();
function eventCandidates(payload,env,now){
 const out=enrollmentCandidates(payload,{accountId:ACCOUNT,username:USERNAME,now}).filter(x=>x.p_kind==="comment").map(x=>({stage:"first",person:x.p_person,comment:x.p_comment,media:x.p_media,eventAt:x.p_event_at}));
 if(payload?.object!=="instagram"||!Array.isArray(payload.entry))return [];
 for(const e of payload.entry){
  if(e?.id!==ACCOUNT)continue;
  for(const v of messageEvents(e)){
   const code=canonicalReplyCode(v?.message?.text);
   if(!inboundMessage(v,ACCOUNT)||!fresh(v.timestamp,now,300000)||code===null)continue;
   out.push({stage:"link",person:v.sender.id,code,eventAt:eventDate(v.timestamp)});
   if(out.length>=8)return out.slice(0,8);
  }
 }
 return out.slice(0,8);
}
function eligible(row,c,now){
 if(!row||row.expected_username!==USERNAME||!isId(row.tester_id)||!isId(row.comment_id)||!isId(row.media_id)||row.tester_id!==c.person||typeof row.challenge_sha256!=="string"||!/^[a-f0-9]{64}$/.test(row.challenge_sha256)||!(Date.parse(row.expires_at)>now+15000))return false;
 const code=row.challenge_sha256.slice(0,8).toUpperCase();
 return c.stage==="first"?(c.comment===row.comment_id&&c.media===row.media_id&&Date.parse(c.eventAt)===Date.parse(row.comment_at)):c.stage==="link"&&c.code===code;
}
function graphURL(id,env,path=""){
 const url=new URL("https://graph.facebook.com/v27.0/"+id+path);
 url.searchParams.set("appsecret_proof",createHmac("sha256",env.META_IG_APP_SECRET).update(env.META_IG_ACCESS_TOKEN).digest("hex"));
 return url;
}
export function postGraphJson(url,bearer,body){
 if(url.protocol!=="https:"||url.hostname!=="graph.facebook.com"||url.port||url.username||url.password||url.pathname!=="/v27.0/"+ACCOUNT+"/messages")return Promise.resolve(null);
 return new Promise(resolve=>{
  const data=JSON.stringify(body);const req=httpsRequest(url,{method:"POST",headers:{Authorization:"Bearer "+bearer,"Content-Type":"application/json","Content-Length":Buffer.byteLength(data),Accept:"application/json"}},res=>{
   if(res.statusCode<200||res.statusCode>=300){res.resume();resolve(null);return;}
   let n=0;const chunks=[];res.on("data",chunk=>{n+=chunk.length;if(n>65536){res.destroy();resolve(null);}else chunks.push(chunk);});res.on("error",()=>resolve(null));res.on("end",()=>{try{resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));}catch{resolve(null);}});
  });const deadline=setTimeout(()=>{req.destroy();resolve(null)},7000);req.on("close",()=>clearTimeout(deadline));req.on("error",()=>resolve(null));req.end(data);
 });
}
// Only invoke after HMAC verification and enrollment capture. No caller-supplied destinations or text.
// One attempt per durable claim. Failed/uncertain result never retried.
export async function dispatchEnrolledPilot(payload,env,db,{now=Date.now(),probe=inspectToken,read=getGraphJson,post=postGraphJson,audit=()=>{}}={}){
 if(env.META_IG_DM_MODE!=="receive_only"||env.META_IG_ENROLLMENT_MODE!=="on"||env.META_IG_PILOT_SEND_MODE!=="on"||env.META_IG_ACCOUNT_ID!==ACCOUNT||env.META_IG_ENROLLMENT_TEST_USERNAME!==USERNAME)return;
 const candidates=eventCandidates(payload,env,now);
 if(!candidates.length)return;
 for(const c of candidates){
  try{
   const row=await db.enrollment();
   if(!eligible(row,c,now))continue;
   const stage=c.stage,code=row.challenge_sha256.slice(0,8).toUpperCase();
   // Scope verification is not a successful send. Never claim otherwise.
   const v=await probe(env);
   if(v.status!=="account_verified"||v.tokenValid!==true||v.appMatched!==true||v.accountMatched!==true||v.tokenType!=="SYSTEM_USER"||v.host!=="graph.facebook.com"||v.scopeChecks?.unified?.messages!==true||v.scopeChecks?.unified?.comments!==true||v.scopeChecks?.unified?.basic!==true){audit({stage,result:"permission_unverified"});continue;}
   if(stage==="first"){
    const url=graphURL(row.comment_id,env);
    url.searchParams.set("fields","id,from,text,timestamp,media");
    const actual=await read(url,env.META_IG_ACCESS_TOKEN);
    if(actual?.id!==row.comment_id||actual?.from?.id!==row.tester_id||actual?.from?.username?.toLowerCase()!==USERNAME||actual?.media?.id!==row.media_id||actual?.text!=="재물운"||!Number.isFinite(Date.parse(actual.timestamp))||Date.parse(actual.timestamp)<Date.parse(row.dm_at)-1000||Date.parse(actual.timestamp)>now+60000||now-Date.parse(actual.timestamp)>300000){audit({stage,result:"comment_unverified"});continue;}
   }
   const args={p_stage:stage,p_tester:row.tester_id,p_comment:row.comment_id,p_media:row.media_id,p_digest:row.challenge_sha256,p_code:code,p_event_at:c.eventAt};
   if(await db.claim(args)!==true){audit({stage,result:"claim_denied"});continue;}
   let confirmed=false;
   try{
    const body={recipient:stage==="first"?{comment_id:row.comment_id}:{id:row.tester_id},message:{text:stage==="first"?firstText(code):linkText(row.media_id)}};
    const response=await post(graphURL(ACCOUNT,env,"/messages"),env.META_IG_ACCESS_TOKEN,body);
    confirmed=response?.recipient_id===row.tester_id&&typeof response?.message_id==="string"&&response.message_id.length>0&&response.message_id.length<=512;
   }catch{/* Uncertain send: never retry. */}
   try{
    const finished=await db.finish({p_stage:stage,p_comment:row.comment_id,p_tester:row.tester_id,p_confirmed:confirmed});
    audit({stage,result:finished===true?(confirmed?"confirmed":"send_uncertain"):"finish_uncertain"});
   }catch{audit({stage,result:"finish_uncertain"});}
  }catch{audit({stage:c.stage,result:"blocked_error"});}
 }
}
