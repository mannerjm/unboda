import { createHmac, timingSafeEqual } from "node:crypto";

// Receive-only ingress. No outbound transport; optional signed enrollment callback.
export const MAX_BODY = 256 * 1024;
const safeEqual = (a, b) => {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const aa = Buffer.from(a), bb = Buffer.from(b);
  return aa.length === bb.length && timingSafeEqual(aa, bb);
};
export function validSignature(body, signature, secret) {
  if (typeof secret !== "string" || secret.length < 16 ||
      typeof signature !== "string" || !/^sha256=[0-9a-f]{64}$/.test(signature)) return false;
  return safeEqual(signature, "sha256=" + createHmac("sha256", secret).update(body).digest("hex"));
}
const json = (status, body) => new Response(JSON.stringify(body), {
  status, headers: {"content-type":"application/json; charset=utf-8","cache-control":"no-store"}
});
async function boundedBody(request) {
  const length = request.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length)>MAX_BODY)) return null;
  if (!request.body) return Buffer.alloc(0);
  const reader=request.body.getReader(), chunks=[];
  let count=0;
  try {
    for (;;) {
      const {done,value}=await reader.read();
      if(done)break;
      count+=value.byteLength;
      if(count>MAX_BODY){await reader.cancel();return null;}
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks,count);
  } finally { reader.releaseLock(); }
}
export function summarize(payload, accountId) {
  if (payload?.object !== "instagram" || !Array.isArray(payload.entry)) return null;
  const result={comments:0,messages:0,other:0};
  for(const entry of payload.entry){
    if(entry?.id!==accountId)continue;
    if(Array.isArray(entry.changes))for(const change of entry.changes){
      if(change?.field==="comments")result.comments++;
      else if(change?.field==="messages")result.messages++;
      else result.other++;
    }
    if(Array.isArray(entry.messaging))result.messages+=entry.messaging.length;
  }
  return result;
}
export function makeWebhookHandlers(getEnv, audit=()=>{}, enroll=async()=>{}) {
  const config=()=> {
    const e=getEnv();
    return {verify:e.META_IG_VERIFY_TOKEN,secret:e.META_IG_APP_SECRET,account:e.META_IG_ACCOUNT_ID,mode:e.META_IG_DM_MODE};
  };
  const configured=c=>c.mode==="receive_only" && typeof c.verify==="string" && c.verify.length>=24 &&
    typeof c.secret==="string"&&c.secret.length>=16&&typeof c.account==="string"&&/^\d{5,30}$/.test(c.account);
  return {
    GET(request) {
      const c=config();
      if(!configured(c))return json(503,{status:"not_configured"});
      const q=new URL(request.url).searchParams;
      const challenge=q.get("hub.challenge");
      if(q.get("hub.mode")!=="subscribe" || !safeEqual(q.get("hub.verify_token"),c.verify) ||
        typeof challenge!=="string" || !/^\d{1,128}$/.test(challenge))return json(403,{status:"forbidden"});
      return new Response(challenge,{status:200,headers:{"content-type":"text/plain; charset=utf-8","cache-control":"no-store"}});
    },
    async POST(request) {
      const c=config();
      if(!configured(c))return json(503,{status:"not_configured"});
      const signature=request.headers.get("x-hub-signature-256");
      if(!signature||!/^sha256=[0-9a-f]{64}$/.test(signature))return json(403,{status:"forbidden"});
      let raw;
      try {raw=await boundedBody(request);}catch{return json(400,{status:"invalid_body"});}
      if(raw===null)return json(413,{status:"too_large"});
      if(!validSignature(raw,signature,c.secret))return json(403,{status:"forbidden"});
      let payload;
      try {payload=JSON.parse(raw.toString("utf8"));}catch{return json(400,{status:"invalid_json"});}
      const counts=summarize(payload,c.account);
      if(counts===null)return json(400,{status:"invalid_event"});
      // Log counts only. No text, names, ids, tokens or raw request body.
      audit({event:"instagram_webhook_receive_only",...counts});
      if(counts.comments||counts.messages){try{await enroll(payload);}catch{/* Keep established receipt path; enrollment remains unconfirmed. */}}
      return json(200,{status:"received",dispatch:"disabled"});
    }
  };
}
