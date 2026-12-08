import {createHmac,timingSafeEqual} from "node:crypto";
import {isProfileId} from "../profiles/types";
import {getPublicConversionResumeProduct} from "../customerEntry/returnTo";
import {isPublicConversionGuestRecoveryReady,isPublicConversionMemberReady} from "./entryReadiness";
import {openGuestPreview,sealGuestPreview,GUEST_PREVIEW_COOKIE_OPTIONS} from "./productionGuestContinuation";
import type {ConversionBirthDraft} from "./birthDraft";

export const PUBLIC_CONVERSION_GUEST_COOKIE="unboda_public_conversion_guest_v1";
export const PUBLIC_CONVERSION_BOUND_COOKIE="unboda_public_conversion_bound_v1";
export const PUBLIC_CONVERSION_COOKIE_OPTIONS=GUEST_PREVIEW_COOKIE_OPTIONS;
type Env=Record<string,string|undefined>;
function key(env:Env){return env.PURCHASE_CONVERSION_PUBLIC_GUEST_KEY??"";}
function email(value:unknown){return typeof value==="string"&&value.length<=254&&/^[^\s@]+@[^\s@]+$/.test(value.trim())?value.trim().toLowerCase():null;}
function signature(env:Env,userId:string,address:string,productId:string,token:string){
 return createHmac("sha256",key(env)).update(JSON.stringify(["public-conversion-signup:v1",userId,address,productId,token])).digest("hex");
}
function same(a:string,b:string){
 return /^[0-9a-f]{64}$/.test(a)&&/^[0-9a-f]{64}$/.test(b)&&timingSafeEqual(Buffer.from(a,"hex"),Buffer.from(b,"hex"));
}
export function buildPublicGuestResumeHref(env:Env,productId:string):string|null{
 return isPublicConversionGuestRecoveryReady(env,productId)?"/paid-analysis/"+productId+"/preview/resume":null;
}
export function sealPublicGuestPreview(env:Env,productId:string,draft:ConversionBirthDraft,confirmedSolarDate?:string,now=new Date()){
 return isPublicConversionGuestRecoveryReady(env,productId)?sealGuestPreview(key(env),productId,draft,confirmedSolarDate,now,"public"):null;
}
export function openPublicGuestPreview(env:Env,productId:string,token:unknown,now=new Date()){
 return isPublicConversionGuestRecoveryReady(env,productId)?openGuestPreview(key(env),token,productId,now,"public"):null;
}
/** Candidate only, not account ownership proof. */
export function preparePublicSignupRecovery(env:Env,requestedEmail:unknown,returnTo:unknown,token:unknown,now=new Date()){
 const productId=getPublicConversionResumeProduct(returnTo),address=email(requestedEmail);
 if(!productId||!address||typeof token!=="string")return null;
 const intent=openPublicGuestPreview(env,productId,token,now);
 if(!intent)return null;
 return {productId,token,address,issuedAt:intent.issuedAt,expiresAt:intent.expiresAt};
}
type Candidate=NonNullable<ReturnType<typeof preparePublicSignupRecovery>>;
/** Caller must prove authoritative newly created identity, never use a client ID. */
export function bindPublicSignupRecovery(env:Env,userId:string,actualEmail:unknown,candidate:Candidate,now=new Date()){
 const address=email(actualEmail);
 if(!address||address!==candidate.address||!isProfileId(userId)||!isPublicConversionMemberReady(env,userId,candidate.productId))return null;
 const intent=openPublicGuestPreview(env,candidate.productId,candidate.token,now);
 if(!intent||intent.issuedAt!==candidate.issuedAt||intent.expiresAt!==candidate.expiresAt)return null;
 return {userId,productId:candidate.productId,boundToken:candidate.token+"."+signature(env,userId,address,candidate.productId,candidate.token),issuedAt:intent.issuedAt,expiresAt:intent.expiresAt};
}
/** Caller must verify email, signup policy and authenticated account. */
export function openPublicSignupRecovery(env:Env,userId:string,verifiedEmail:unknown,productId:string,bound:unknown,now=new Date()):string|null{
 const address=email(verifiedEmail);
 if(!address||!isProfileId(userId)||!isPublicConversionMemberReady(env,userId,productId)||!isPublicConversionGuestRecoveryReady(env,productId)||typeof bound!=="string"||bound.length>3065)return null;
 const [token,sig,...rest]=bound.split(".");
 if(rest.length||!token||!sig||!same(sig,signature(env,userId,address,productId,token)))return null;
 return openPublicGuestPreview(env,productId,token,now)?token:null;
}
