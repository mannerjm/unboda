import {createHash,createHmac,timingSafeEqual} from "node:crypto";
import {sealGuestPreview,openGuestPreview,GUEST_PREVIEW_COOKIE_OPTIONS} from "./productionGuestContinuation";
import {isPublicConversionGuestJourneyReady,isPublicConversionMemberReady} from "./entryReadiness";
import {getCompatibilityPublicGuide} from "../compatibilityPublicGuides";
import {validateCompatibilityGuestRequest,type CompatibilityGuestRequest} from "./compatibilityGuestContract";
import {getCompatibilityGuestResumeSlug} from "../customerEntry/returnTo";

export const COMPATIBILITY_GUEST_COOKIE="unboda_compatibility_guest_v1";
export const COMPATIBILITY_GUEST_BOUND_COOKIE="unboda_compatibility_guest_bound_v1";
export const COMPATIBILITY_GUEST_COOKIE_OPTIONS=GUEST_PREVIEW_COOKIE_OPTIONS;
type Env=Record<string,string|undefined>;
function secret(env:Env){return env.PURCHASE_CONVERSION_PUBLIC_GUEST_KEY;}
/** Existing public guest security readiness only. Never authorizes a compatibility order. */
export function isCompatibilityGuestReady(env:Env){return isPublicConversionGuestJourneyReady(env,"wealth");}
function sign(env:Env,...parts:string[]){return createHmac("sha256",secret(env)!).update(JSON.stringify(["unboda:compatibility-guest:v1",...parts])).digest("hex");}
function equal(a:string,b:string){return /^[0-9a-f]{64}$/.test(a)&&/^[0-9a-f]{64}$/.test(b)&&timingSafeEqual(Buffer.from(a,"hex"),Buffer.from(b,"hex"));}
export function compatibilityGuestRevision(token:string){return createHash("sha256").update(token).digest("hex");}
export function sealCompatibilityGuest(env:Env,input:CompatibilityGuestRequest,now=new Date()){
 if(!isCompatibilityGuestReady(env))return null;
 const checked=validateCompatibilityGuestRequest(input,now);if(!checked)return null;
 // Reuse both encrypted, expiring natal intents. Authenticate the product, ordering, and role context together.
 const mine=sealGuestPreview(secret(env),"wealth",input.mine.draft,input.mine.confirmedSolarDate,now,"public");
 const partner=sealGuestPreview(secret(env),"wealth",input.partner.draft,input.partner.confirmedSolarDate,now,"public");
 if(!mine||!partner)return null;
 const encoded=Buffer.from(JSON.stringify({productId:input.productId,mine,partner,context:checked.context})).toString("base64url");
 const token=encoded+"."+sign(env,"intent",encoded);
 return token.length<=3400?token:null;
}
export function openCompatibilityGuest(env:Env,productId:string,token:unknown,now=new Date()){
 if(!isCompatibilityGuestReady(env)||typeof token!=="string"||token.length>3400)return null;
 try{
  const [encoded,sig,...rest]=token.split(".");
  if(rest.length||!encoded||!sig||!/^[A-Za-z0-9_-]+$/.test(encoded)||!equal(sig,sign(env,"intent",encoded)))return null;
  const raw=JSON.parse(Buffer.from(encoded,"base64url").toString("utf8"));
  if(raw.productId!==productId)return null;
  const mine=openGuestPreview(secret(env),raw.mine,"wealth",now,"public"),partner=openGuestPreview(secret(env),raw.partner,"wealth",now,"public");
  if(!mine||!partner||mine.issuedAt!==partner.issuedAt||mine.expiresAt!==partner.expiresAt)return null;
  const request={productId,mine:{draft:mine.draft,confirmedSolarDate:mine.confirmedSolarDate},partner:{draft:partner.draft,confirmedSolarDate:partner.confirmedSolarDate},context:raw.context};
  const checked=validateCompatibilityGuestRequest(request,now);
  return checked?{request,checked,expiresAt:mine.expiresAt}:null;
 }catch{return null;}
}
/** Only call after the existing signup service proves a newly created account. */
export function bindCompatibilityGuestSignup(env:Env,returnTo:string,token:unknown,userId:string,email:unknown,now=new Date()){
 const slug=getCompatibilityGuestResumeSlug(returnTo),guide=slug?getCompatibilityPublicGuide(slug):undefined;
 if(!guide||!isPublicConversionMemberReady(env,userId,"wealth")||typeof email!=="string"||!email.trim()||typeof token!=="string")return null;
 const intent=openCompatibilityGuest(env,guide.product.id,token,now);if(!intent)return null;
 return {token:token+"."+sign(env,"account",userId,email.trim().toLowerCase(),token),expiresAt:intent.expiresAt};
}
export function openBoundCompatibilityGuest(env:Env,productId:string,bound:unknown,userId:string,email:unknown,now=new Date()){
 if(!isCompatibilityGuestReady(env)||!isPublicConversionMemberReady(env,userId,"wealth")||typeof email!=="string"||typeof bound!=="string"||bound.length>3465)return null;
 const [encoded,sig,binding,...rest]=bound.split(".");
 if(rest.length||!encoded||!sig||!binding)return null;
 const token=encoded+"."+sig;
 if(!equal(binding,sign(env,"account",userId,email.trim().toLowerCase(),token)))return null;
 return openCompatibilityGuest(env,productId,token,now);
}
