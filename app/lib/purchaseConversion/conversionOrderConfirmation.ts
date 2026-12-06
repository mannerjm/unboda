import {createHmac} from "node:crypto";
import {issueDirectConfirmation,verifyDirectConfirmation,type DirectOrderExpectation} from "../customerEntry/directOrderContract";
import {isConversionProductionTestEnvironment,isConversionMemberPilotAccount,isConversionPilotProduct} from "./memberPilot";
import type {ProfileDto} from "../profiles/types";

type Env=Record<string,string|undefined>;
function secret(env:Env,userId:string,productId:string):string|null{
 const key=env.SUPABASE_SERVICE_ROLE_KEY;
 if(!isConversionProductionTestEnvironment(env)||!isConversionMemberPilotAccount(env,userId)||!isConversionPilotProduct(productId)||!key||key.length<32)return null;
 return createHmac("sha256",key).update("unboda:conversion-order-confirmation:v1").digest("hex");
}
function bound(expected:DirectOrderExpectation,profile:ProfileDto,active:ProfileDto|null){
 if(expected.profileId!==profile.id||active?.id!==profile.id||active.updatedAt!==profile.updatedAt||!profile.updatedAt)return null;
 return {...expected,context:{purpose:"conversion-order-v1",profileUpdatedAt:profile.updatedAt}};
}
/** Only production named TEST accounts may issue this opaque confirmation.
 * The page and API must independently verify ownership, free foundation,
 * payment eligibility and the actual sandbox rail. No birth data in token. */
export function issueConversionOrderConfirmation(env:Env,expected:DirectOrderExpectation,profile:ProfileDto,active:ProfileDto|null,now=Date.now()):string|null{
 const key=secret(env,expected.userId,expected.productId),context=bound(expected,profile,active);
 return key&&context?issueDirectConfirmation(key,context,now):null;
}
export function verifyConversionOrderConfirmation(env:Env,token:unknown,expected:DirectOrderExpectation,profile:ProfileDto,active:ProfileDto|null,now=Date.now()):boolean{
 const key=secret(env,expected.userId,expected.productId),context=bound(expected,profile,active);
 return Boolean(key&&context&&verifyDirectConfirmation(key,token,context,now));
}
