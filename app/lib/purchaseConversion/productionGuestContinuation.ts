import {createCipheriv,createDecipheriv,createHash,hkdfSync,randomBytes} from "node:crypto";
import {isConversionPilotProduct,conversionPilotHref} from "./memberPilot";
import {isSupportedDirectProduct} from "../customerEntry/productPreparation";
import {validateConversionBirthDraft,type ConversionBirthDraft} from "./birthDraft";
import type {ProfileDto,ProfileInput} from "../profiles/types";
import {prepareConversionBirthRecord} from "./birthProvenance";
import {planGuestProfileReview} from "./accountContinuity";
import {buildConversionChart} from "./chartPreview";

export const GUEST_PREVIEW_COOKIE="unboda_conversion_guest_v1";
const TTL=60*60*1000;
export const GUEST_PREVIEW_COOKIE_OPTIONS={httpOnly:true,secure:true,sameSite:"lax",path:"/",maxAge:TTL/1000} as const;
type Intent={version:1;productId:string;draft:ConversionBirthDraft;confirmedSolarDate?:string;issuedAt:number;expiresAt:number};
type GuestPreviewScope="pilot"|"public";
function aad(scope:GuestPreviewScope){return Buffer.from(scope==="pilot"?"unboda:conversion-guest:v1":"unboda:conversion-guest:public:v1");}
function allowed(scope:GuestPreviewScope,productId:unknown):productId is string{return scope==="pilot"?isConversionPilotProduct(productId):typeof productId==="string"&&isSupportedDirectProduct(productId);}
/** Domain-separated key. Use the existing server-only high-entropy secret, never a public key.
 * No database writes, no URL birth data. Rotation invalidates outstanding intents. */
function key(secret:string|undefined,scope:GuestPreviewScope){
 if(!secret||secret.length<32)return null;
 return Buffer.from(hkdfSync("sha256",Buffer.from(secret),Buffer.from("unboda:guest-preview"),aad(scope),32));
}
function validate(input:unknown,now:Date,scope:GuestPreviewScope):Intent|null{
 if(!input||typeof input!=="object")return null;
 const i=input as Partial<Intent>;
 if(i.version!==1||!allowed(scope,i.productId)||!i.draft||typeof i.draft!=="object"||!Number.isSafeInteger(i.issuedAt)||!Number.isSafeInteger(i.expiresAt)||i.expiresAt!==i.issuedAt!+TTL||now.getTime()<i.issuedAt!||now.getTime()>=i.expiresAt!)return null;
 const d=i.draft;
 if(scope==="public"&&d.relationshipType!=="self")return null;
 if(typeof d.label!=="string"||d.label.length>100||typeof d.birthDate!=="string"||typeof d.birthTime!=="string"||typeof d.range!=="string"||typeof d.birthTimeKnown!=="boolean"||typeof d.isLeapMonth!=="boolean")return null;
 if(d.rangeOnly!==undefined&&typeof d.rangeOnly!=="boolean")return null;
 if(d.rangeOnly===true)return null;
 if(i.confirmedSolarDate!==undefined&&(typeof i.confirmedSolarDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(i.confirmedSolarDate)))return null;
 try{
  if(!validateConversionBirthDraft(d,i.productId,now,i.confirmedSolarDate).valid)return null;
 }catch{return null;}
 // Strip arbitrary request fields; the encrypted cookie is deliberately bounded.
 return {version:1,productId:i.productId,draft:{label:d.label,relationshipType:d.relationshipType,birthDate:d.birthDate,birthTime:d.birthTime,birthTimeKnown:d.birthTimeKnown,gender:d.gender,calendarType:d.calendarType,isLeapMonth:d.isLeapMonth,range:d.range,rangeOnly:false},confirmedSolarDate:i.confirmedSolarDate,issuedAt:i.issuedAt!,expiresAt:i.expiresAt!};
}
export function sealGuestPreview(secret:string|undefined,productId:string,draft:ConversionBirthDraft,confirmedSolarDate?:string,now=new Date(),scope:GuestPreviewScope="pilot"):string|null{
 const k=key(secret,scope),issuedAt=now.getTime();if(!k)return null;
 const intent=validate({version:1,productId,draft,confirmedSolarDate,issuedAt,expiresAt:issuedAt+TTL},now,scope);if(!intent)return null;
 const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",k,iv);cipher.setAAD(aad(scope));
 const encrypted=Buffer.concat([cipher.update(JSON.stringify(intent),"utf8"),cipher.final()]);
 return Buffer.concat([iv,cipher.getAuthTag(),encrypted]).toString("base64url");
}
export function openGuestPreview(secret:string|undefined,token:unknown,productId:string,now=new Date(),scope:GuestPreviewScope="pilot"):Intent|null{
 const k=key(secret,scope);if(!k||typeof token!=="string"||token.length>3000||!/^[A-Za-z0-9_-]+$/.test(token)||!allowed(scope,productId))return null;
 try{
  const data=Buffer.from(token,"base64url");if(data.length<29)return null;
  const decipher=createDecipheriv("aes-256-gcm",k,data.subarray(0,12));decipher.setAAD(aad(scope));decipher.setAuthTag(data.subarray(12,28));
  const decoded=JSON.parse(Buffer.concat([decipher.update(data.subarray(28)),decipher.final()]).toString("utf8"));
  const intent=validate(decoded,now,scope);return intent?.productId===productId?intent:null;
 }catch{return null;}
}
/** Exact stored birth data must match; never change an existing profile. */
export function matchesActiveGuestBirth(intent:Intent,profile:ProfileDto|null,now=new Date()):boolean{
 if(!profile)return false;
 const result=validateConversionBirthDraft(intent.draft,intent.productId,now,intent.confirmedSolarDate);
 if(!result.valid||result.normalizedFrom)return false;
 const b=result.value;
 if(profile.birthDate!==b.birthDate||profile.gender!==b.gender||profile.calendarType!==b.calendarType||profile.isLeapMonth!==b.isLeapMonth||profile.relationshipType!==b.relationshipType||profile.birthTimeKnown!==b.birthTimeKnown)return false;
 if(!b.birthTimeKnown)return true;
 return profile.birthTime===b.birthTime;
}
export function guestPreviewResumeHref(product:unknown):string|null{return conversionPilotHref(product,"resume");}

/** Opaque revision of the sealed preview, not the cookie credential or birth data. */
export function guestPreviewRevision(token:string):string{
 return createHash("sha256").update(token).digest("hex");
}

/** Preserve the original input without a second time selection. */
export function planProductionFirstProfile(intent:Intent,owned:readonly ProfileDto[],active:ProfileDto|null,consent:unknown,exactTime:unknown,now=new Date(),scope:GuestPreviewScope="pilot"):{ok:true;input:ProfileInput}|{ok:false}{
 const blocked={ok:false} as const;
 if(consent!==true||owned.length!==0||active!==null||intent.draft.relationshipType!=="self"||!validate(intent,now,scope))return blocked;
 if(exactTime!==undefined&&exactTime!=="")return blocked;
 const draft=intent.draft;
 const prepared=prepareConversionBirthRecord(draft,intent.productId,now,intent.confirmedSolarDate);
 if(!prepared.valid||prepared.record.representation!=="as-entered")return blocked;
 const input=prepared.record.calculationInput;
 if(planGuestProfileReview(owned,input,intent.productId).kind!=="new-profile-review"||!buildConversionChart(input,intent.productId,now))return blocked;
 return {ok:true,input};
}
