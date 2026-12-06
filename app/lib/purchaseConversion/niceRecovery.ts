import {createHmac,timingSafeEqual} from "node:crypto";
import {getConversionNiceContinuation,buildCustomerAccountHref} from "../customerEntry/returnTo";
import {getDirectConfirmationSecret} from "../customerEntry/directOrderContract";
import {isConversionProductionDirectHandoffReady} from "./entryReadiness";

export const CONVERSION_NICE_COOKIE="unboda_conversion_nice_v1";
export const CONVERSION_NICE_COOKIE_OPTIONS={httpOnly:true,secure:true,sameSite:"lax",path:"/api/identity/nice",maxAge:900} as const;
const TTL=15*60*1000;
type Status="success"|"underage"|"error"|"cancelled";
function sign(secret:string,payload:string,stateHash:string,userId:string){
 return createHmac("sha256",secret).update(JSON.stringify(["conversion-nice-recovery-v1",stateHash,userId,payload])).digest("hex");
}
function validContext(stateHash:string,userId:string){return /^[0-9a-f]{64}$/.test(stateHash)&&/^[0-9a-f-]{36}$/i.test(userId);}

/** Navigation-only cookie, signed to the authenticated account and provider
 * state. Never a NICE credential or paid eligibility proof. No birth data. */
export function issueConversionNiceRecovery(env:Record<string,string|undefined>,userId:string,stateHash:string,destination:unknown,providerExpiry:number,now=Date.now()):string|null{
 const target=getConversionNiceContinuation(destination),secret=getDirectConfirmationSecret(env);
 if(!target||!secret||!validContext(stateHash,userId)||!isConversionProductionDirectHandoffReady(env,userId,target.productId)||!Number.isSafeInteger(now)||!Number.isFinite(providerExpiry)||providerExpiry<=now)return null;
 const expires=Math.min(providerExpiry,now+TTL);
 const payload=Buffer.from(JSON.stringify({path:target.path,expires}),"utf8").toString("base64url");
 return payload+"."+sign(secret,payload,stateHash,userId);
}
export function recoverConversionNicePath(env:Record<string,string|undefined>,userId:string,stateHash:string,token:unknown,now=Date.now()):string|null{
 const secret=getDirectConfirmationSecret(env);
 if(!secret||!validContext(stateHash,userId)||!Number.isSafeInteger(now)||typeof token!=="string"||token.length>768||!/^[A-Za-z0-9_-]+\.[0-9a-f]{64}$/.test(token))return null;
 try{
  const [payload,sig]=token.split(".");
  if(!timingSafeEqual(Buffer.from(sig,"hex"),Buffer.from(sign(secret,payload,stateHash,userId),"hex")))return null;
  const decoded=JSON.parse(Buffer.from(payload,"base64url").toString("utf8"));
  const target=getConversionNiceContinuation(decoded.path);
  if(!target||!Number.isSafeInteger(decoded.expires)||decoded.expires<=now||decoded.expires>now+TTL||!isConversionProductionDirectHandoffReady(env,userId,target.productId))return null;
  return target.path;
 }catch{return null;}
}
/** Preserve ordinary account fallback exactly; the existing account page
 * validates the optional service link and reloads real server eligibility. */
export function conversionNiceAccountFallback(status:Status,destination:unknown):string{
 const target=getConversionNiceContinuation(destination);
 return target?buildCustomerAccountHref(target.path)+"&nice="+status:"/account?nice="+status;
}
