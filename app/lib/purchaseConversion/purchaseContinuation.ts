import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { isProfileId, type ProfileDto } from "../profiles/types";
import { prepareConversionBirthRecord, type ConversionBirthRecord } from "./birthProvenance";
import type { ConversionBirthDraft } from "./birthDraft";
import { planGuestProfileReview } from "./accountContinuity";

export const PURCHASE_CONTINUATION_TTL_MS = 30 * 60 * 1000;
export const PURCHASE_CONTINUATION_COOKIE = "unboda_purchase_continuation";
export const PURCHASE_CONTINUATION_RETURN_PATH = "/auth/complete-purchase-preview";
export const PURCHASE_CONTINUATION_COOKIE_OPTIONS = {httpOnly:true,secure:true,sameSite:"lax",path:"/",maxAge:PURCHASE_CONTINUATION_TTL_MS/1000} as const;
export type PendingPurchaseContinuation = {
  id:string; secretHash:string; productId:string; birth:ConversionBirthRecord;
  createdAt:number; expiresAt:number; claimedBy:string|null; revision:number; consumedAt:number|null;
};
const hash=(s:string)=>createHash("sha256").update(s).digest("hex");
const validClock=(n:number)=>Number.isSafeInteger(n)&&n>=0&&n<=Number.MAX_SAFE_INTEGER-PURCHASE_CONTINUATION_TTL_MS;
const parseCredential=(credential:unknown)=>{
  if(typeof credential!=="string"||credential.length!==80)return null;
  const [id,secret,...rest]=credential.split(".");
  return !rest.length&&isProfileId(id)&&/^[A-Za-z0-9_-]{43}$/.test(secret)?{id,secret}:null;
};
/** Server-only lookup; the opaque cookie secret is never stored in the database. */
export function purchaseContinuationLookup(credential:unknown):{id:string;secretHash:string}|null{
 const parsed=parseCredential(credential);
 return parsed?{id:parsed.id,secretHash:hash(parsed.secret)}:null;
}
function matchesSecret(row:PendingPurchaseContinuation,credential:unknown):boolean{
  const parsed=parseCredential(credential);
  return Boolean(parsed&&parsed.id===row.id&&/^[a-f0-9]{64}$/.test(row.secretHash)&&timingSafeEqual(Buffer.from(hash(parsed.secret),"hex"),Buffer.from(row.secretHash,"hex")));
}
/**
 * SERVER-SIDE OFFLINE PROTOTYPE ONLY. No route imports, cookies, repository,
 * auth calls or DB writes. Do not serialize rows to clients. A future storage
 * adapter must atomically claim by id + revision + unexpired + unconsumed
 * and must atomically consume with the eventual authorized profile link.
 */
export function issuePurchaseContinuation(draft:ConversionBirthDraft,productId:string,now:Date,confirmedSolarDate?:string):
  {ok:true;row:PendingPurchaseContinuation;credential:string}|{ok:false;reason:string}{
  const time=now.getTime();
  if(!validClock(time))return {ok:false,reason:"INVALID_TIME"};
  const birth=prepareConversionBirthRecord(draft,productId,now,confirmedSolarDate);
  if(!birth.valid)return {ok:false,reason:"INVALID_DRAFT"};
  const id=randomUUID(),secret=randomBytes(32).toString("base64url");
  const row:PendingPurchaseContinuation={id,secretHash:hash(secret),productId,birth:birth.record,createdAt:time,expiresAt:time+PURCHASE_CONTINUATION_TTL_MS,claimedBy:null,revision:0,consumedAt:null};
  return {ok:true,row,credential:id+"."+secret};
}
type BlockReason="INVALID_CREDENTIAL"|"EXPIRED"|"CONSUMED"|"AUTH_REQUIRED"|"ACCOUNT_MISMATCH"|"PRODUCT_MISMATCH";
type Block={ok:false;reason:BlockReason};
function check(row:PendingPurchaseContinuation,credential:unknown,productId:string,sessionUserId:unknown,now:Date):Block|null{
  if(!matchesSecret(row,credential))return {ok:false,reason:"INVALID_CREDENTIAL"};
  if(!validClock(now.getTime())||now.getTime()<row.createdAt||now.getTime()>=row.expiresAt)return {ok:false,reason:"EXPIRED"};
  if(row.consumedAt!==null)return {ok:false,reason:"CONSUMED"};
  if(!isProfileId(sessionUserId))return {ok:false,reason:"AUTH_REQUIRED"};
  if(row.claimedBy!==null&&row.claimedBy!==sessionUserId)return {ok:false,reason:"ACCOUNT_MISMATCH"};
  if(row.productId!==productId)return {ok:false,reason:"PRODUCT_MISMATCH"};
  return null;
}
/** Call only after explicit authenticated resume; user ID is server-session derived.
 * A successful proposal is not a successful claim until CAS persistence succeeds.
 */
export function proposePurchaseContinuationClaim(row:PendingPurchaseContinuation,credential:unknown,productId:string,sessionUserId:string|null,now:Date):
  Block|{ok:true;expectedRevision:number;next:PendingPurchaseContinuation}{
  const blocked=check(row,credential,productId,sessionUserId,now);
  if(blocked)return blocked;
  return {ok:true,expectedRevision:row.revision,next:row.claimedBy===sessionUserId?{...row}:{...row,claimedBy:sessionUserId,revision:row.revision+1}};
}
/** Owned profiles must be freshly loaded by the server for the claimed user.
 * This is review only. It never creates or reuses a profile automatically.
 */
export function reviewClaimedPurchaseContinuation(row:PendingPurchaseContinuation,credential:unknown,productId:string,sessionUserId:string|null,owned:readonly ProfileDto[],now:Date){
  const blocked=check(row,credential,productId,sessionUserId,now);
  if(blocked)return blocked;
  if(row.claimedBy!==sessionUserId)return {ok:false as const,reason:"CLAIM_REQUIRED" as const};
  const normalized=row.birth.representation==="confirmed-solar"?{birthDate:row.birth.original.birthDate,isLeapMonth:row.birth.original.isLeapMonth}:undefined;
  return {ok:true as const,productId:row.productId,decision:planGuestProfileReview(owned,row.birth.calculationInput,row.productId,normalized)};
}
