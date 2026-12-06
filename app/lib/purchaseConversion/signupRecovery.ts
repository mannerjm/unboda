import {createHmac,timingSafeEqual} from "node:crypto";
import {isConversionProductionTestEnvironment,isConversionPilotProduct} from "./memberPilot";
import {isConversionFirstProfileReady} from "./entryReadiness";
import {openGuestPreview,GUEST_PREVIEW_COOKIE_OPTIONS} from "./productionGuestContinuation";
import {isProfileId} from "../profiles/types";
import {getConversionResumeProduct} from "../customerEntry/returnTo";

export const CONVERSION_SIGNUP_BOUND_COOKIE="unboda_conversion_signup_v1";
export const CONVERSION_SIGNUP_BOUND_OPTIONS=GUEST_PREVIEW_COOKIE_OPTIONS;
type Env=Record<string,string|undefined>;
function secret(env:Env){const s=env.SUPABASE_SERVICE_ROLE_KEY;return s&&s.length>=32?s:null;}
function mac(key:string,parts:string[]){return createHmac("sha256",key).update(JSON.stringify(parts)).digest("hex");}
function same(a:string,b:string){return /^[0-9a-f]{64}$/.test(a)&&/^[0-9a-f]{64}$/.test(b)&&timingSafeEqual(Buffer.from(a,"hex"),Buffer.from(b,"hex"));}
function normalizedEmail(value:unknown){return typeof value==="string"&&value.length<=254&&/^[^\s@]+@[^\s@]+$/.test(value.trim())?value.trim().toLowerCase():null;}
/** Operator preapproval of one fresh signup, without exposing its email in a public flag. */
export function conversionSignupEmailDigest(env:Env,email:unknown):string|null{
 const key=secret(env),e=normalizedEmail(email);return key&&e?mac(key,["conversion-signup-email-v1",e]):null;
}
export function isConversionSignupRecoveryConfigured(env:Env):boolean{
 return isConversionProductionTestEnvironment(env)&&env.PURCHASE_CONVERSION_SIGNUP_RECOVERY_READY==="true"&&env.PURCHASE_CONVERSION_SIGNUP_RETENTION_READY==="true"
 &&Boolean(secret(env))&&/^[0-9a-f]{64}$/.test(env.PURCHASE_CONVERSION_SIGNUP_EMAIL_DIGEST??"");
}
export function isApprovedConversionSignupEmail(env:Env,email:unknown):boolean{
 const digest=conversionSignupEmailDigest(env,email);
 return isConversionSignupRecoveryConfigured(env)&&Boolean(digest&&same(digest,env.PURCHASE_CONVERSION_SIGNUP_EMAIL_DIGEST??""));
}
export function prepareConversionSignupRecovery(env:Env,email:unknown,returnTo:unknown,token:unknown,now=new Date()){
 const productId=getConversionResumeProduct(returnTo);
 if(!productId||!isApprovedConversionSignupEmail(env,email)||typeof token!=="string")return null;
 const intent=openGuestPreview(env.SUPABASE_SERVICE_ROLE_KEY,token,productId,now);
 if(!intent||intent.draft.relationshipType!=="self")return null;
 return {productId,token,issuedAt:intent.issuedAt,expiresAt:intent.expiresAt};
}
type Candidate=NonNullable<ReturnType<typeof prepareConversionSignupRecovery>>;
/** Called only after the existing authoritative new-signup ownership proof.
 * The bound envelope contains the existing ciphertext, not plaintext birth data.
 * The MAC prevents a different authenticated account/product from using it. */
export function bindConversionSignupRecovery(env:Env,userId:string,email:unknown,candidate:Candidate,now=new Date()){
 const key=secret(env);
 if(!key||!isProfileId(userId)||!isApprovedConversionSignupEmail(env,email)||!isConversionPilotProduct(candidate.productId))return null;
 const intent=openGuestPreview(env.SUPABASE_SERVICE_ROLE_KEY,candidate.token,candidate.productId,now);
 if(!intent||intent.draft.relationshipType!=="self"||intent.issuedAt!==candidate.issuedAt||intent.expiresAt!==candidate.expiresAt)return null;
 const signature=mac(key,["conversion-signup-account-v1",userId,candidate.productId,candidate.token]);
 return {userId,productId:candidate.productId,boundToken:candidate.token+"."+signature,issuedAt:intent.issuedAt,expiresAt:intent.expiresAt};
}
export function openConversionSignupRecovery(env:Env,userId:string,email:unknown,productId:string,bound:unknown,now=new Date()):string|null{
 const key=secret(env);
 if(!key||!isProfileId(userId)||!isApprovedConversionSignupEmail(env,email)||!isConversionFirstProfileReady(env,userId,productId)||typeof bound!=="string"||bound.length>3065)return null;
 const [token,sig,...rest]=bound.split(".");
 if(rest.length||!token||!sig||!same(sig,mac(key,["conversion-signup-account-v1",userId,productId,token])))return null;
 return openGuestPreview(env.SUPABASE_SERVICE_ROLE_KEY,token,productId,now)?token:null;
}
