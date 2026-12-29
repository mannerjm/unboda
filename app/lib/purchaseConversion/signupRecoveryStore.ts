import "server-only";
import {cookies} from "next/headers";
import {createAdminClient} from "../supabase/admin";
import {requireVerifiedEmailAccount} from "../accounts/server";
import {getCurrentUser,type AuthenticatedUser} from "../supabase/auth";
import {isSignupPolicyComplete} from "../signupPolicy/server";
import {isConversionNewTestAccount} from "../toss/config";
import {GUEST_PREVIEW_COOKIE,openGuestPreview} from "./productionGuestContinuation";
import {CONVERSION_SIGNUP_BOUND_COOKIE,isConversionSignupRecoveryConfigured,openConversionSignupRecovery,bindConversionSignupRecovery} from "./signupRecovery";

const TABLE="conversion_signup_recoveries";
type Bound=NonNullable<ReturnType<typeof bindConversionSignupRecovery>>;
/** Only after authoritative new signup proof and separate optional retention consent. No overwrite, no plaintext or email. */
export async function saveConversionSignupRecovery(bound:Bound):Promise<boolean>{
 try{
  const {error}=await createAdminClient().from(TABLE).insert({user_id:bound.userId,product_id:bound.productId,bound_token:bound.boundToken,issued_at:new Date(bound.issuedAt).toISOString(),expires_at:new Date(bound.expiresAt).toISOString()});
  return !error;
 }catch{return false;}
}
/** Both the resume page and its registration action use the same resolver.
 * In the recovery pilot a designated new account cannot use an unbound
 * browser cookie. The existing owner and other legacy journeys are unchanged. */
export async function resolveConversionSignupPreview(user:AuthenticatedUser|null,productId:string):Promise<string|undefined>{
 const jar=await cookies();
 const bound=jar.get(CONVERSION_SIGNUP_BOUND_COOKIE)?.value;
 const legacy=jar.get(GUEST_PREVIEW_COOKIE)?.value;
 if(!user)return legacy;
 const env=process.env;
 const isolated=isConversionSignupRecoveryConfigured(env)&&isConversionNewTestAccount(env,user.id);
 if(!bound&&!isolated)return legacy;
 try{
  if(!isolated)return undefined;
  const verified=await requireVerifiedEmailAccount();
  if(verified.id!==user.id||!(await isSignupPolicyComplete(user.id)))return undefined;
  const now=new Date();
  const local=openConversionSignupRecovery(env,verified.id,verified.email,productId,bound,now);
  if(local)return local;
  const {data,error}=await createAdminClient().from(TABLE).select("bound_token,expires_at").eq("user_id",verified.id).eq("product_id",productId).gt("expires_at",now.toISOString()).maybeSingle<{bound_token:string;expires_at:string}>();
  if(error||!data)return undefined;
  const restored=openConversionSignupRecovery(env,verified.id,verified.email,productId,data.bound_token,now);
  const intent=restored?openGuestPreview(env.SUPABASE_SERVICE_ROLE_KEY,restored,productId,now):null;
  const current=await getCurrentUser();
  return restored&&intent&&current?.id===verified.id&&Date.parse(data.expires_at)===intent.expiresAt?restored:undefined;
 }catch{return undefined;}
}
/** Best-effort minimization after successful profile registration; expiry job is the backstop. */
export async function clearConversionSignupRecovery(userId:string,productId:string):Promise<void>{
 if(!isConversionSignupRecoveryConfigured(process.env)||!isConversionNewTestAccount(process.env,userId))return;
 try{await createAdminClient().from(TABLE).delete().eq("user_id",userId).eq("product_id",productId);}catch{/* bounded retention backstop */}
}
