import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {buildInactiveCampaign} from "./campaign-mapping.mjs";
import {reviewPublicClaim,reviewConfirmedPublicReply} from "./public-claim-review.mjs";
const accountId="17841400000000000",personId="17841400000000001",mediaId="17900000000000001",commentId="18000000000000001",now=Date.parse("2026-12-11T11:30:00Z");
const at=ms=>new Date(now-ms).toISOString();
const gates={globalEnabled:true,metaAccessVerified:true,privacyReviewed:true,ownerApproved:true,rightsApproved:true,voiceApproved:true};
const approval={state:"approved",qualityPassed:true,jobId:"fixture",artifactSha256:"a".repeat(64),productId:"money-saving-discipline",keyword:"돈",approvedAt:at(7200000)};
const receipt={state:"published",platform:"instagram",source:"verified-publisher",accountId,mediaId,jobId:approval.jobId,artifactSha256:approval.artifactSha256,productId:approval.productId,publishedAt:at(3600000)};
const campaign={...buildInactiveCampaign({approval,receipt,accountId,now}),active:true};
const event={kind:"comment",accountId,personId,mediaId,commentId,isTopLevel:true,text:"돈",signatureVerified:true,officialEventVerified:true,eventAt:at(1000)};
const base={gates,approval,receipt,campaign,accountId,event,ledger:[],historyComplete:true,recipientOptedOut:false,now};
const check=(overrides={})=>{const r=reviewPublicClaim({...base,...overrides});assert.equal(r.sendAllowed,false);return r};
const row=(i,overrides={})=>({accountId,personId:String(17841400000001000n+BigInt(i)),mediaId:String(17900000000001000n+BigInt(i)),commentId:String(18000000000001000n+BigInt(i)),stage:"first",outcome:"confirmed",claimedAt:at(10000),...overrides});
test("approved fixture is review-only and each missing release gate blocks",()=>{
 assert.equal(check().decision,"FIRST_CLAIM_REVIEW");
 for(const key of Object.keys(gates))assert.equal(check({gates:{...gates,[key]:false}}).reason,"RELEASE_GATES_UNVERIFIED");
 assert.equal(check({receipt:null}).reason,"CAMPAIGN_NOT_VERIFIED");
 assert.equal(check({campaign:{...campaign,active:false}}).reason,"CAMPAIGN_NOT_VERIFIED");
 assert.equal(check({campaign:{...campaign,productId:"other"}}).reason,"CAMPAIGN_NOT_VERIFIED");
});
test("only fresh verified top-level exact keyword on approved media is admitted for review",()=>{
 for(const e of [{...event,signatureVerified:false},{...event,officialEventVerified:false},{...event,accountId:"99999"},{...event,personId:accountId},{...event,eventAt:at(300001)},{...event,eventAt:at(-1)},{...event,isTopLevel:false},{...event,mediaId:"17999999999999999"},{...event,text:"돈 주세요"},{...event,text:"돈!"}])assert.equal(check({event:e}).decision,"BLOCKED");
 assert.equal(check({event:{...event,text:" 돈 "}}).decision,"FIRST_CLAIM_REVIEW");
});
test("opt-out has precedence even if all launch gates disabled; unknown consent fails closed",()=>{
 for(const word of ["중지","수신거부","그만","stop"])assert.equal(check({event:{...event,kind:"message",text:word},gates:{},historyComplete:false}).decision,"RECORD_OPTOUT_ONLY");
 assert.equal(check({recipientOptedOut:true}).reason,"RECIPIENT_SUPPRESSED_OR_UNKNOWN");
 assert.equal(check({recipientOptedOut:undefined}).reason,"RECIPIENT_SUPPRESSED_OR_UNKNOWN");
 assert.equal(check({historyComplete:false}).reason,"CLAIM_HISTORY_UNVERIFIED");
 assert.equal(check({ledger:[row(1),row(1)]}).reason,"CLAIM_HISTORY_UNVERIFIED");
});
test("claim budgets count uncertain or claimed requests, and repeat comments across media are blocked",()=>{
 assert.equal(check({ledger:[row(1,{personId,stage:"first",outcome:"uncertain"})]}).reason,"DUPLICATE_OR_RECIPIENT_LIMIT");
 assert.equal(check({ledger:[row(1,{commentId,outcome:"claimed"})]}).reason,"DUPLICATE_OR_RECIPIENT_LIMIT");
 assert.equal(check({ledger:Array.from({length:10},(_,i)=>row(i,{outcome:"uncertain"}))}).reason,"RATE_LIMIT");
 assert.equal(check({ledger:Array.from({length:30},(_,i)=>row(i,{claimedAt:at(7200000)}) )}).reason,"RATE_LIMIT");
 assert.equal(check({ledger:[row(1,{personId,stage:"first"}),row(2,{personId,stage:"link"})]}).reason,"RATE_LIMIT");
});
test("explicit reply code, exact recipient, pending media/artifact and expiry are required; link comes from catalog",()=>{
 const pending={state:"waiting_reply",recipientId:personId,accountId,mediaId,productId:approval.productId,artifactSha256:approval.artifactSha256,commentId,sentAt:at(60000),codeSha256:createHash("sha256").update("ABCD1234").digest("hex")};
 const message={...event,kind:"message",text:"확인 abcd1234"};
 const input={event:message,pending,ledger:[row(1,{personId,mediaId,commentId,claimedAt:at(60000)})]};
 const good=check(input);assert.equal(good.decision,"LINK_CLAIM_REVIEW");assert.equal(good.link,"https://unboda.kr/paid-analysis/money-saving-discipline?utm_source=instagram&utm_medium=dm&utm_campaign=reel_"+mediaId);
 for(const p of [{...pending,state:"first_uncertain"},{...pending,recipientId:"99999"},{...pending,mediaId:"99999"},{...pending,artifactSha256:"b".repeat(64)},{...pending,sentAt:at(8*86400000)},{...pending,sentAt:at(0)}])assert.equal(check({...input,pending:p}).reason,"CONSENT_NOT_VERIFIED");
 assert.equal(check({...input,event:{...message,text:"확인 ABCD0000"}}).reason,"CONSENT_NOT_VERIFIED");
 assert.equal(check({...input,ledger:[row(2,{commentId,stage:"link",outcome:"uncertain"})]}).reason,"LINK_ALREADY_CLAIMED");
});

test("public reply is review-only and never promises an unconfirmed DM or leaks the link",()=>{
 const firstDelivery={state:"confirmed",providerResponseVerified:true,accountId,personId,commentId,mediaId,artifactSha256:approval.artifactSha256,messageId:"fixture-confirmed-message",confirmedAt:at(500)};
 const input={...base,gates:{...gates,publicCommentReplyAccessVerified:true},firstDelivery,publicReplyHistory:[],publicReplyHistoryComplete:true};
 const good=reviewConfirmedPublicReply(input);
 assert.equal(good.decision,"PUBLIC_REPLY_CLAIM_REVIEW");assert.equal(good.sendAllowed,false);assert.equal(good.requiresAtomicClaim,true);
 assert.equal(good.text,"댓글 감사합니다! DM을 확인해 주세요 😊");assert(!good.text.includes("http"));
 for(const patch of [{firstDelivery:null},{firstDelivery:{...firstDelivery,state:"uncertain"}},{firstDelivery:{...firstDelivery,personId:"12345"}},{firstDelivery:{...firstDelivery,mediaId:"12345"}},{firstDelivery:{...firstDelivery,confirmedAt:at(2000)}},{recipientOptedOut:true},{gates},{publicReplyHistoryComplete:false},{publicReplyHistory:[{accountId,personId,commentId,outcome:"uncertain",claimedAt:at(500)}]},{event:{...event,isTopLevel:false}}]){
 const result=reviewConfirmedPublicReply({...input,...patch});assert.equal(result.decision,"BLOCKED");assert.equal(result.sendAllowed,false);
 }
});
