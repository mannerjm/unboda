import {createCipheriv,createDecipheriv,createHash,hkdfSync,randomBytes} from "node:crypto";
import {isConversionPilotProduct,conversionPilotHref} from "./memberPilot";
import {validateConversionBirthDraft,conversionRangePreviewTime,type ConversionBirthDraft} from "./birthDraft";
import {BIRTH_TIME_RANGES} from "../guestFreeAnalyses/birthTimeRanges";
import type {ProfileDto,ProfileInput} from "../profiles/types";
import {prepareConversionBirthRecord} from "./birthProvenance";
import {planGuestProfileReview} from "./accountContinuity";
import {buildConversionChart} from "./chartPreview";

export const GUEST_PREVIEW_COOKIE="unboda_conversion_guest_v1";
const TTL=60*60*1000;
export const GUEST_PREVIEW_COOKIE_OPTIONS={httpOnly:true,secure:true,sameSite:"lax",path:"/",maxAge:TTL/1000} as const;
type Intent={version:1;productId:string;draft:ConversionBirthDraft;confirmedSolarDate?:string;issuedAt:number;expiresAt:number};
const aad=Buffer.from("unboda:conversion-guest:v1");
/** Domain-separated key. Use the existing server-only high-entropy secret, never a public key.
 * No database writes, no URL birth data. Rotation invalidates outstanding intents. */
function key(secret:string|undefined){
 if(!secret||secret.length<32)return null;
 return Buffer.from(hkdfSync("sha256",Buffer.from(secret),Buffer.from("unboda:guest-preview"),aad,32));
}
function validate(input:unknown,now:Date):Intent|null{
 if(!input||typeof input!=="object")return null;
 const i=input as Partial<Intent>;
 if(i.version!==1||!isConversionPilotProduct(i.productId)||!i.draft||typeof i.draft!=="object"||!Number.isSafeInteger(i.issuedAt)||!Number.isSafeInteger(i.expiresAt)||i.expiresAt!==i.issuedAt!+TTL||now.getTime()<i.issuedAt!||now.getTime()>=i.expiresAt!)return null;
 const d=i.draft;
 if(typeof d.label!=="string"||d.label.length>100||typeof d.birthDate!=="string"||typeof d.birthTime!=="string"||typeof d.range!=="string"||typeof d.birthTimeKnown!=="boolean"||typeof d.isLeapMonth!=="boolean")return null;
 if(d.rangeOnly!==undefined&&typeof d.rangeOnly!=="boolean")return null;
 if(d.rangeOnly&&(!d.birthTimeKnown||!conversionRangePreviewTime(d.range)||d.birthTime!==conversionRangePreviewTime(d.range)))return null;
 if(i.confirmedSolarDate!==undefined&&(typeof i.confirmedSolarDate!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(i.confirmedSolarDate)))return null;
 try{
  if(!validateConversionBirthDraft(d,i.productId,now,i.confirmedSolarDate).valid)return null;
 }catch{return null;}
 // Strip arbitrary request fields; the encrypted cookie is deliberately bounded.
 return {version:1,productId:i.productId,draft:{label:d.label,relationshipType:d.relationshipType,birthDate:d.birthDate,birthTime:d.birthTime,birthTimeKnown:d.birthTimeKnown,gender:d.gender,calendarType:d.calendarType,isLeapMonth:d.isLeapMonth,range:d.range,rangeOnly:d.rangeOnly===true},confirmedSolarDate:i.confirmedSolarDate,issuedAt:i.issuedAt!,expiresAt:i.expiresAt!};
}
export function sealGuestPreview(secret:string|undefined,productId:string,draft:ConversionBirthDraft,confirmedSolarDate?:string,now=new Date()):string|null{
 const k=key(secret),issuedAt=now.getTime();if(!k)return null;
 const intent=validate({version:1,productId,draft,confirmedSolarDate,issuedAt,expiresAt:issuedAt+TTL},now);if(!intent)return null;
 const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",k,iv);cipher.setAAD(aad);
 const encrypted=Buffer.concat([cipher.update(JSON.stringify(intent),"utf8"),cipher.final()]);
 return Buffer.concat([iv,cipher.getAuthTag(),encrypted]).toString("base64url");
}
export function openGuestPreview(secret:string|undefined,token:unknown,productId:string,now=new Date()):Intent|null{
 const k=key(secret);if(!k||typeof token!=="string"||token.length>3000||!/^[A-Za-z0-9_-]+$/.test(token)||!isConversionPilotProduct(productId))return null;
 try{
  const data=Buffer.from(token,"base64url");if(data.length<29)return null;
  const decipher=createDecipheriv("aes-256-gcm",k,data.subarray(0,12));decipher.setAAD(aad);decipher.setAuthTag(data.subarray(12,28));
  const decoded=JSON.parse(Buffer.concat([decipher.update(data.subarray(28)),decipher.final()]).toString("utf8"));
  const intent=validate(decoded,now);return intent?.productId===productId?intent:null;
 }catch{return null;}
}
/** Never choose or change a member profile. An interval can match an already stored exact time;
 * the paid report then uses the existing profile's actual stored birth data. */
export function matchesActiveGuestBirth(intent:Intent,profile:ProfileDto|null,now=new Date()):boolean{
 if(!profile)return false;
 const result=validateConversionBirthDraft(intent.draft,intent.productId,now,intent.confirmedSolarDate);
 if(!result.valid||result.normalizedFrom)return false;
 const b=result.value;
 if(profile.birthDate!==b.birthDate||profile.gender!==b.gender||profile.calendarType!==b.calendarType||profile.isLeapMonth!==b.isLeapMonth||profile.relationshipType!==b.relationshipType||profile.birthTimeKnown!==b.birthTimeKnown)return false;
 if(!b.birthTimeKnown)return true;
 if(!intent.draft.rangeOnly)return profile.birthTime===b.birthTime;
 const range=BIRTH_TIME_RANGES.find(r=>r.id===intent.draft.range);const [h,m]=profile.birthTime.split(":").map(Number);
 return Boolean(range&&/^([01]\d|2[0-3]):[0-5]\d$/.test(profile.birthTime)&&h*60+m>=range.start&&h*60+m<=range.end);
}
export function guestPreviewResumeHref(product:unknown):string|null{return conversionPilotHref(product,"resume");}

/** Opaque revision of the sealed preview, not the cookie credential or birth data. */
export function guestPreviewRevision(token:string):string{
 return createHash("sha256").update(token).digest("hex");
}

/** No writes: first self profile only. Range-only and exceptional lunar inputs
 * are not silently converted to exact-time or solar profile records. If the
 * customer actually knows the exact time, require an explicit selection and
 * recompute the member preview before purchase. */
export function planProductionFirstProfile(intent:Intent,owned:readonly ProfileDto[],active:ProfileDto|null,consent:unknown,exactTime:unknown,now=new Date()):{ok:true;input:ProfileInput}|{ok:false}{
 const blocked={ok:false} as const;
 if(consent!==true||owned.length!==0||active!==null||intent.draft.relationshipType!=="self"||!validate(intent,now))return blocked;
 const draft={...intent.draft};
 if(draft.rangeOnly){
  if(typeof exactTime!=="string"||!/^([01]\d|2[0-3]):[0-5]\d$/.test(exactTime))return blocked;
  draft.birthTime=exactTime;
  draft.rangeOnly=false;
 }else if(exactTime!==undefined&&exactTime!=="")return blocked;
 const prepared=prepareConversionBirthRecord(draft,intent.productId,now,intent.confirmedSolarDate);
 if(!prepared.valid||prepared.record.representation!=="as-entered")return blocked;
 const input=prepared.record.calculationInput;
 if(planGuestProfileReview(owned,input,intent.productId).kind!=="new-profile-review"||!buildConversionChart(input,intent.productId,now))return blocked;
 return {ok:true,input};
}
