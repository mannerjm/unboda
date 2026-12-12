// Review-only claim policy. No DB/network writes; not imported by webhook.
 // Inputs are trusted internal projections, never raw browser or webhook JSON.
 // Real admission must be evaluated atomically in the same DB transaction as
 // the claim insert/CAS, account-wide counters and opt-out check.
import {normalizeCampaignKeyword,buildInactiveCampaign,inactiveCampaignLink} from "./campaign-mapping.mjs";
import {isId} from "./core.mjs";
import {createHash} from "node:crypto";
export const REVIEW_LIMITS=Object.freeze({accountPerHour:10,accountPerDay:30,recipientPerDay:2,firstPerRecipientPerDay:1,firstEventMaxAgeMs:300000,confirmationMaxAgeMs:300000,consentMaxAgeMs:7*86400000});
const hour=3600000,day=86400000;
const stopWords=new Set(["중지","수신거부","그만","STOP"]);
const text=v=>typeof v==="string"&&v.length<=80?v.normalize("NFKC").trim():null;
const stamp=v=>typeof v==="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(v)?Date.parse(v):NaN;
const recent=(at,now,max)=>Number.isFinite(at)&&at<=now&&now-at<=max;
const deny=reason=>Object.freeze({decision:"BLOCKED",reason,sendAllowed:false});
const review=(decision,fields)=>Object.freeze({decision,...fields,sendAllowed:false,requiresAtomicClaim:true});
function eligibleGates(g){
 return g?.globalEnabled===true&&g?.metaAccessVerified===true&&g?.privacyReviewed===true&&g?.ownerApproved===true&&g?.rightsApproved===true&&g?.voiceApproved===true;
}
function consentCode(v){
 const m=/^확인[ \t\u00a0\u3000]+([A-Fa-f0-9]{8})$/.exec(text(v)??"");
 return m?m[1].toUpperCase():null;
}
function validLedger(rows,accountId,now){
 if(!Array.isArray(rows)||rows.length>10000)return false;
 const keys=new Set();
 for(const r of rows){
  if(r?.accountId!==accountId||!isId(r.personId)||!isId(r.mediaId)||!isId(r.commentId)||!["first","link"].includes(r.stage)||!["claimed","confirmed","uncertain"].includes(r.outcome)||!recent(stamp(r.claimedAt),now,day))return false;
  const key=r.stage+":"+r.commentId;
  if(keys.has(key))return false;keys.add(key);
 }
 return true;
}
export function reviewPublicClaim({gates,approval,receipt,campaign,accountId,event,ledger,historyComplete,recipientOptedOut,pending,now}={}){
 if(!Number.isFinite(now)||!isId(accountId)||event?.accountId!==accountId||!isId(event.personId)||event.personId===accountId||event.signatureVerified!==true||event.officialEventVerified!==true)return deny("EVENT_UNVERIFIED");
 const eventAt=stamp(event.eventAt),body=text(event.text);
 if(!["comment","message"].includes(event.kind)||!recent(eventAt,now,REVIEW_LIMITS.firstEventMaxAgeMs)||body===null)return deny("EVENT_STALE_OR_INVALID");
 // Suppression is independent of launch permission; never send an opt-out ack.
 if(event.kind==="message"&&stopWords.has(body.toUpperCase()))return review("RECORD_OPTOUT_ONLY",{personId:event.personId});
 if(!eligibleGates(gates))return deny("RELEASE_GATES_UNVERIFIED");
 if(recipientOptedOut!==false)return deny("RECIPIENT_SUPPRESSED_OR_UNKNOWN");
 if(historyComplete!==true||!validLedger(ledger,accountId,now))return deny("CLAIM_HISTORY_UNVERIFIED");
 // Reuse the existing catalog and exact publication proof contract. Its
 // inactive status is intentional; this pure policy never activates it.
 const mapped=buildInactiveCampaign({approval,receipt,accountId,now});
 if(!mapped||!campaign||campaign.active!==true||Object.keys(mapped).some(k=>k!=="active"&&campaign[k]!==mapped[k]))return deny("CAMPAIGN_NOT_VERIFIED");
 const link=inactiveCampaignLink(mapped);
 if(!link)return deny("CATALOG_LINK_INVALID");
 const own=ledger.filter(r=>r.personId===event.personId);
 const inHour=ledger.filter(r=>now-stamp(r.claimedAt)<hour);
 if(inHour.length>=REVIEW_LIMITS.accountPerHour||ledger.length>=REVIEW_LIMITS.accountPerDay||own.length>=REVIEW_LIMITS.recipientPerDay)return deny("RATE_LIMIT");
 if(event.kind==="comment"){
  if(!isId(event.commentId)||event.mediaId!==mapped.mediaId||event.isTopLevel!==true||normalizeCampaignKeyword(body)!==mapped.keyword)return deny("COMMENT_NOT_EXACT_CAMPAIGN");
  if(own.some(r=>r.stage==="first")||ledger.some(r=>r.commentId===event.commentId)||own.some(r=>r.mediaId===event.mediaId))return deny("DUPLICATE_OR_RECIPIENT_LIMIT");
  return review("FIRST_CLAIM_REVIEW",{accountId,personId:event.personId,commentId:event.commentId,mediaId:mapped.mediaId,productId:mapped.productId});
 }
 const code=consentCode(body);
 if(!code||!pending||pending.state!=="waiting_reply"||pending.recipientId!==event.personId||pending.accountId!==accountId||pending.mediaId!==mapped.mediaId||pending.productId!==mapped.productId||pending.artifactSha256!==mapped.artifactSha256||!isId(pending.commentId)||!recent(stamp(pending.sentAt),now,REVIEW_LIMITS.consentMaxAgeMs)||eventAt<stamp(pending.sentAt)||!/^([a-f0-9]{64})$/.test(pending.codeSha256??"")||createHash("sha256").update(code).digest("hex")!==pending.codeSha256)return deny("CONSENT_NOT_VERIFIED");
 if(ledger.some(r=>r.commentId===pending.commentId&&r.stage==="link"))return deny("LINK_ALREADY_CLAIMED");
 return review("LINK_CLAIM_REVIEW",{accountId,personId:event.personId,commentId:pending.commentId,mediaId:mapped.mediaId,productId:mapped.productId,link});
}

// Optional public acknowledgment only AFTER an independently confirmed private
// reply. Never disclose a person's product interest, code or link in public.
// This constructs a review candidate, not a transport or authorization.
// A future atomic claim must recheck suppression and reserve a unique
// (account, comment, public_reply) before Graph POST; uncertain never retries.
export function reviewConfirmedPublicReply({gates,approval,receipt,campaign,accountId,event,firstDelivery,publicReplyHistory,publicReplyHistoryComplete,recipientOptedOut,now}={}){
 if(!Number.isFinite(now)||!isId(accountId)||!eligibleGates(gates)||gates.publicCommentReplyAccessVerified!==true)return deny("PUBLIC_REPLY_GATES_UNVERIFIED");
 if(recipientOptedOut!==false)return deny("RECIPIENT_SUPPRESSED_OR_UNKNOWN");
 const mapped=buildInactiveCampaign({approval,receipt,accountId,now});
 if(!mapped||campaign?.active!==true||Object.keys(mapped).some(k=>k!=="active"&&campaign[k]!==mapped[k]))return deny("CAMPAIGN_NOT_VERIFIED");
 if(event?.kind!=="comment"||event.accountId!==accountId||!isId(event.personId)||event.personId===accountId||event.mediaId!==mapped.mediaId||!isId(event.commentId)||event.signatureVerified!==true||event.officialEventVerified!==true||event.isTopLevel!==true||normalizeCampaignKeyword(event.text)!==mapped.keyword||!recent(stamp(event.eventAt),now,REVIEW_LIMITS.firstEventMaxAgeMs))return deny("COMMENT_NOT_EXACT_CAMPAIGN");
 if(firstDelivery?.state!=="confirmed"||firstDelivery.providerResponseVerified!==true||firstDelivery.accountId!==accountId||firstDelivery.personId!==event.personId||firstDelivery.commentId!==event.commentId||firstDelivery.mediaId!==mapped.mediaId||firstDelivery.artifactSha256!==mapped.artifactSha256||typeof firstDelivery.messageId!=="string"||!firstDelivery.messageId.trim()||firstDelivery.messageId.length>512||!recent(stamp(firstDelivery.confirmedAt),now,REVIEW_LIMITS.firstEventMaxAgeMs)||stamp(firstDelivery.confirmedAt)<stamp(event.eventAt))return deny("PRIVATE_REPLY_NOT_CONFIRMED");
 if(publicReplyHistoryComplete!==true||!Array.isArray(publicReplyHistory)||publicReplyHistory.length>10000)return deny("PUBLIC_REPLY_HISTORY_UNVERIFIED");
 const seen=new Set();let h=0,d=0;
 for(const r of publicReplyHistory){
  const t=stamp(r?.claimedAt);
  if(r?.accountId!==accountId||!isId(r.commentId)||!isId(r.personId)||!["claimed","confirmed","uncertain"].includes(r.outcome)||!Number.isFinite(t)||t>now||seen.has(r.commentId))return deny("PUBLIC_REPLY_HISTORY_UNVERIFIED");
  seen.add(r.commentId);
  if(r.commentId===event.commentId)return deny("PUBLIC_REPLY_ALREADY_CLAIMED");
  if(now-t<day){d++;if(r.personId===event.personId)return deny("PUBLIC_REPLY_RECIPIENT_LIMIT");if(now-t<hour)h++;}
 }
 if(h>=REVIEW_LIMITS.accountPerHour||d>=REVIEW_LIMITS.accountPerDay)return deny("PUBLIC_REPLY_RATE_LIMIT");
 return review("PUBLIC_REPLY_CLAIM_REVIEW",{accountId,personId:event.personId,commentId:event.commentId,mediaId:mapped.mediaId,text:"댓글 감사합니다! DM을 확인해 주세요 😊"});
}
