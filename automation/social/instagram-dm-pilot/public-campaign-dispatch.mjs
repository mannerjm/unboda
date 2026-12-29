// Review candidate, linked only on the proposed draft branch. Do not enable until review,
// publisher receipt integration, privacy/opt-out handling, and live QA are complete.
import { createHmac, randomBytes } from "node:crypto";
import { isId, fresh } from "./core.mjs";
import { inboundMessage, messageEvents } from "./enrollment.mjs";
import { inspectToken, getGraphJson } from "./operator-token-probe.mjs";
import { postGraphJson, canonicalReplyCode } from "./enrolled-dispatch.mjs";
import { buildInactiveCampaign, inactiveCampaignLink, teacherCampaignProduct } from "./campaign-mapping.mjs";

const ACCOUNT = "17841436588126954";
const WINDOW_MS = 300000;
const MAX_EVENTS = 8;
const keyId = env => createHmac("sha256", env.META_IG_PUBLIC_DM_HASH_KEY).update("unboda-ig-public-key-v1").digest("hex");
const confirmationHash = (env, recipientHash, code) => createHmac("sha256",env.META_IG_PUBLIC_DM_HASH_KEY).update("confirm:"+ACCOUNT+":"+recipientHash+":"+code).digest("hex");
const hash = (env, id) => createHmac("sha256", env.META_IG_PUBLIC_DM_HASH_KEY).update(ACCOUNT + ":" + id).digest("hex");
const stopWord = t => typeof t === "string" && t.length <= 64 && /^(중지|그만|수신 ?거부|취소|stop|unsubscribe)$/i.test(t.normalize("NFKC").trim());
const firstText = code => "운보다입니다. 댓글 감사합니다! 영상에서 다룬 유료 분석 상품 안내를 원하시면 '확인 " + code + "'라고 답장해 주세요. 원하지 않으시면 답장하지 않으셔도 됩니다. 자동 안내를 중지하려면 '중지'라고 답장해 주세요.";
const linkText = url => "요청하신 운보다 유료 분석 상품의 상세 안내입니다. 가격과 내용을 확인하신 후 이용 여부를 선택해 주세요.\n" + url;
const eventDate = t => new Date(Number(t)<1e12?Number(t)*1000:Number(t)).toISOString();
const digestOk = v => typeof v === "string" && /^[a-f0-9]{64}$/.test(v);
const codeOk = v => typeof v === "string" && /^[A-F0-9]{8}$/.test(v);

export function publicModeConfigured(env) {
  // Never run the public and historical tester transports at the same time.
  return env.META_IG_DM_MODE === "receive_only" &&
    env.META_IG_PUBLIC_DM_MODE === "enabled" &&
    env.META_IG_ENROLLMENT_MODE !== "on" && env.META_IG_PILOT_SEND_MODE !== "on" &&
    env.META_IG_ACCOUNT_ID === ACCOUNT &&
    typeof env.META_IG_ACCESS_TOKEN === "string" && env.META_IG_ACCESS_TOKEN.length >= 20 &&
    typeof env.META_IG_APP_SECRET === "string" && env.META_IG_APP_SECRET.length >= 16 &&
    typeof env.META_IG_PUBLIC_DM_HASH_KEY === "string" && env.META_IG_PUBLIC_DM_HASH_KEY.length >= 32 &&
    env.META_IG_PUBLIC_DM_HASH_KEY !== env.META_IG_APP_SECRET && env.META_IG_PUBLIC_DM_HASH_KEY !== env.META_IG_ACCESS_TOKEN;
}
// Default is the original tester path. A malformed/contradictory explicit public
// configuration must not fall through to the existing outbound pilot.
export function selectInstagramDispatchMode(env) {
  if(env.META_IG_PUBLIC_DM_MODE==="enabled")return publicModeConfigured(env)?"public":"locked";
  return "pilot";
}
export const verifiedInstagramToken = v => v?.status === "account_verified" && v.tokenValid === true &&
  v.appMatched === true && v.accountMatched === true && v.tokenType === "SYSTEM_USER" &&
  v.host === "graph.facebook.com" && v.scopeChecks?.unified?.basic === true &&
  v.scopeChecks?.unified?.comments === true && v.scopeChecks?.unified?.messages === true;
function graphURL(path, env, params={}) {
  const u = new URL("https://graph.facebook.com/v27.0/" + path);
  for (const [k,v] of Object.entries(params)) u.searchParams.set(k,v);
  u.searchParams.set("appsecret_proof", createHmac("sha256",env.META_IG_APP_SECRET).update(env.META_IG_ACCESS_TOKEN).digest("hex"));
  return u;
}

// Reuse the existing immutable mapping validator. A caller cannot supply a URL;
// a stored binding must still agree with the current saleable-product catalog.
function campaignBinding(row, now) {
  if (!row || row.active !== true || row.account_id !== ACCOUNT || !isId(row.media_id)) return null;
  if(row.campaign_kind!==undefined&&row.campaign_kind!=="legacy"&&row.campaign_kind!=="teacher")return null;
  const teacher=row.campaign_kind==="teacher"?teacherCampaignProduct(row.product_id):null;
  if(row.campaign_kind==="teacher"&&!teacher)return null;
  const context=teacher?{campaignKind:"teacher",teacher:teacher.teacher}:{};
  const binding = buildInactiveCampaign({
    accountId: ACCOUNT, now,
    approval: {state:"approved",qualityPassed:true,jobId:row.job_id,artifactSha256:row.artifact_sha256,
      productId:row.product_id,keyword:row.keyword,approvedAt:iso(row.approved_at),...context},
    receipt: {state:"published",platform:"instagram",source:"verified-publisher",accountId:ACCOUNT,
      mediaId:row.media_id,jobId:row.job_id,artifactSha256:row.artifact_sha256,productId:row.product_id,
      publishedAt:iso(row.published_at),...context}
  });
  if (!binding || binding.landingPath !== row.landing_path || !Number.isFinite(Date.parse(row.verified_at)) ||
      Date.parse(row.verified_at) < Date.parse(row.published_at) || Date.parse(row.verified_at) > now) return null;
  return {binding, link:inactiveCampaignLink(binding)};
}
function iso(v) {
  const n=Date.parse(v);
  return Number.isFinite(n)?new Date(n).toISOString():null;
}
function candidates(payload, now) {
  if (payload?.object !== "instagram" || !Array.isArray(payload.entry)) return null;
  const stops=new Set(), events=[];
  let eventOverflow=false;
  const add=e=>{if(events.length<MAX_EVENTS)events.push(e);else eventOverflow=true;};
  for (const e of payload.entry) {
    if (e?.id !== ACCOUNT) continue;
    for (const v of messageEvents(e)) {
      if (!inboundMessage(v,ACCOUNT)) continue;
      const text=v.message?.text;
      if (stopWord(text) && fresh(v.timestamp,now,Number.MAX_SAFE_INTEGER)) stops.add(v.sender.id);
      else {
        const code=canonicalReplyCode(text);
        if(code!==null && fresh(v.timestamp,now,WINDOW_MS)) add({stage:"link",person:v.sender.id,code,at:eventDate(v.timestamp)});
      }
    }
    if(Array.isArray(e.changes)) for(const ch of e.changes) {
      const v=ch?.value;
      if(ch?.field !== "comments" || v?.parent_id || !isId(v?.id) || !isId(v?.media?.id) ||
         !isId(v?.from?.id) || v.from.id===ACCOUNT || typeof v.text!=="string" || v.text.length>60 ||
         !fresh(e.time,now,WINDOW_MS)) continue;
      add({stage:"first",person:v.from.id,media:v.media.id,comment:v.id,keyword:v.text,at:eventDate(e.time)});
    }
  }
  return {stops:[...stops],events:eventOverflow?[]:events,eventOverflow};
}

// Call only from a successful HMAC-authenticated ingress callback.
// No externally provided destinations, campaign objects, URL or free-form message text.
export async function dispatchPublicCampaign(payload, env, db, {
  now=Date.now(), clock=()=>Date.now(), probe=inspectToken, read=getGraphJson, post=postGraphJson,
  makeCode=()=>randomBytes(4).toString("hex").toUpperCase(), audit=()=>{}
}={}) {
  if(!publicModeConfigured(env)) return;
  const batch=candidates(payload,now);
  if(!batch || (!batch.events.length && !batch.stops.length && !batch.eventOverflow)) return;
  try {
    // Opt-out must take precedence even if the database's send switch is off.
    if(batch.stops.length) {
      if(await db.optOut({p_account:ACCOUNT,p_recipient_hashes:batch.stops.map(s=>hash(env,s)),p_hash_key_id:keyId(env)})!==true) {
        audit({stage:"stop",result:"stop_unconfirmed"});
        return;
      }
      audit({stage:"stop",result:"suppressed"});
    }
    if(batch.eventOverflow){audit({stage:"gate",result:"batch_send_limit"});return;}
    if(!batch.events.length || await db.enabled(keyId(env))!==true) return;
    if(!verifiedInstagramToken(await probe(env))) {audit({stage:"gate",result:"permission_unverified"});return;}
    for (const c of batch.events) {
      try {
        const personHash=hash(env,c.person);
        let row, comment, media, code, message, recipient;
        if(c.stage==="first") {
          row=await db.campaign(ACCOUNT,c.media);
          const mapped=campaignBinding(row,now);
          if(!mapped || c.keyword!==mapped.binding.keyword || mapped.binding.mediaId!==c.media) continue;
          // Verify the real provider object; do not trust webhook text or author alone.
          const actual=await read(graphURL(c.comment,env,{fields:"id,from,text,timestamp,media"}),env.META_IG_ACCESS_TOKEN);
          const ts=Date.parse(actual?.timestamp);
          if(actual?.id!==c.comment || actual?.from?.id!==c.person || actual?.media?.id!==c.media ||
             actual?.text!==mapped.binding.keyword || !Number.isFinite(ts) || !fresh(ts,now,WINDOW_MS) ||
             ts<Date.parse(mapped.binding.publishedAt)) {audit({stage:c.stage,result:"comment_unverified"});continue;}
          comment=c.comment;media=c.media;code=makeCode();
          if(!codeOk(code))continue;
          recipient={comment_id:comment};message=firstText(code);
        } else {
          code=c.code;
          const pending=await db.pending(ACCOUNT,personHash,confirmationHash(env,personHash,code));
          if(!pending || pending.account_id!==ACCOUNT || pending.recipient_hash!==personHash ||
             pending.challenge_hash!==confirmationHash(env,personHash,code) || pending.state!=="waiting_reply" ||
             !isId(pending.comment_id) || !isId(pending.media_id) || !Number.isFinite(Date.parse(pending.sent_at)) ||
             Date.parse(pending.sent_at)>Date.parse(c.at) || !fresh(Date.parse(pending.sent_at),now,24*3600000)) continue;
          comment=pending.comment_id;media=pending.media_id;
          row=await db.campaign(ACCOUNT,media);
          const mapped=campaignBinding(row,now);
          if(!mapped || mapped.binding.mediaId!==media)continue;
          recipient={id:c.person};message=linkText(mapped.link);
        }
        if(!Number.isFinite(clock()) || !fresh(Date.parse(c.at),clock(),WINDOW_MS))continue;
        const args={p_stage:c.stage,p_account:ACCOUNT,p_comment:comment,p_media:media,
          p_recipient_hash:personHash,p_challenge_hash:confirmationHash(env,personHash,code),p_event_at:c.at,p_hash_key_id:keyId(env)};
        if(!digestOk(args.p_recipient_hash)||await db.claim(args)!==true) continue;
        let confirmed=false;
        try {
          // Re-check kill switch, campaign, exact claim and opt-out immediately before transport.
          // A send already in flight is not cancelable. A failed check never reopens the claim.
          if(await db.canSend(args)===true) {
            const response=await post(graphURL(ACCOUNT+"/messages",env),env.META_IG_ACCESS_TOKEN,
              {recipient,message:{text:message}});
            confirmed=response?.recipient_id===c.person && typeof response?.message_id==="string" &&
              response.message_id.length>0 && response.message_id.length<=512;
          }
        } catch {/* ambiguous outcomes are never retried */}
        try {
          const finished=await db.finish({...args,p_confirmed:confirmed});
          audit({stage:c.stage,result:finished===true?(confirmed?"confirmed":"closed_uncertain"):"finish_uncertain"});
        } catch {audit({stage:c.stage,result:"finish_uncertain"});}
      } catch {audit({stage:c.stage,result:"blocked_error"});}
    }
  } catch {audit({stage:"gate",result:"blocked_error"});}
}

// Independent owned-media readback; bounded opaque cursors only, no provider URLs followed.
export async function findOwnedInstagramMedia(env,match,read=getGraphJson,fields="id,permalink,timestamp") {
  let after=null;const seen=new Set();
  for(let i=0;i<5;i++) {
    const result=await read(graphURL(ACCOUNT+"/media",env,{fields,limit:"50",...(after?{after}:{})}),env.META_IG_ACCESS_TOKEN);
    if(!Array.isArray(result?.data))return null;
    const matches=result.data.filter(match);
    if(matches.length>1)return null;
    if(matches.length===1)return matches[0];
    if(!result.paging?.next)break;
    const cursor=result.paging?.cursors?.after;
    if(typeof cursor!=="string"||!cursor||cursor.length>2048||seen.has(cursor))return null;
    seen.add(cursor);after=cursor;
  }
  return null;
}

// Stage a binding after the publisher positively verifies that the exact approved
// artifact was published (not merely scheduled). resolvePublished is an internal,
// trusted publisher readback dependency; no frontend/webhook input or default provider.
export async function registerPublishedCampaign({approval,env,db,resolvePublished,now=Date.now(),
  probe=inspectToken,read=getGraphJson}={}) {
  if(approval?.campaignKind==="teacher"||typeof resolvePublished!=="function"||env?.META_IG_DM_MODE!=="receive_only"||
    env?.META_IG_ACCOUNT_ID!==ACCOUNT||typeof db?.recordInactive!=="function")return false;
  try {
    if(!verifiedInstagramToken(await probe(env)))return false;
    const receipt=await resolvePublished(approval);
    const binding=buildInactiveCampaign({approval,receipt,accountId:ACCOUNT,now});
    if(!binding)return false;
    const owned=await findOwnedInstagramMedia(env,m=>m?.id===binding.mediaId,read);
    if(!owned||typeof owned.permalink!=="string")return false;
    const url=new URL(owned.permalink);
    const actualTime=Date.parse(owned.timestamp),expectedTime=Date.parse(binding.publishedAt);
    if(url.protocol!=="https:"||!["www.instagram.com","instagram.com"].includes(url.hostname)||
      url.port||url.username||url.password||!/^\/(?:p|reel|tv)\/[A-Za-z0-9_-]+\/?$/.test(url.pathname)||
      !Number.isFinite(actualTime)||actualTime>now||Math.abs(actualTime-expectedTime)>5*60000)return false;
    return await db.recordInactive({
      account_id:ACCOUNT,media_id:binding.mediaId,job_id:binding.jobId,artifact_sha256:binding.artifactSha256,
      product_id:binding.productId,keyword:binding.keyword,landing_path:binding.landingPath,
      approved_at:approval.approvedAt,published_at:binding.publishedAt,verified_at:new Date(now).toISOString(),active:false
    })===true;
  }catch{return false;}
}
