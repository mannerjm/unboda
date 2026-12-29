import "server-only";
import {cookies} from "next/headers";
import {createAdminClient} from "../supabase/admin";
import {requireVerifiedEmailAccount,getAccountLifecycle} from "../accounts/server";
import {getCurrentUser} from "../supabase/auth";
import {isSignupPolicyComplete} from "../signupPolicy/server";
import {isPublicConversionGuestRecoveryReady,isPublicConversionMemberReady} from "./entryReadiness";
import {PUBLIC_CONVERSION_BOUND_COOKIE,openPublicSignupRecovery,openPublicGuestPreview,bindPublicSignupRecovery} from "./publicGuestRecovery";

const TABLE="conversion_signup_recoveries";
type Bound=NonNullable<ReturnType<typeof bindPublicSignupRecovery>>;
/** Only after authoritative new signup and separate optional retention consent.
 * No overwrite; never store email or plaintext birth data. */
export async function savePublicSignupRecovery(bound:Bound):Promise<boolean>{
 if(!isPublicConversionGuestRecoveryReady(process.env,bound.productId)||!isPublicConversionMemberReady(process.env,bound.userId,bound.productId)||bound.expiresAt<=Date.now())return false;
 try{
  const {error}=await createAdminClient().from(TABLE).insert({user_id:bound.userId,product_id:bound.productId,recovery_scope:"public",bound_token:bound.boundToken,issued_at:new Date(bound.issuedAt).toISOString(),expires_at:new Date(bound.expiresAt).toISOString()});
  return !error;
 }catch{return false;}
}
/** Always derive the account from the authenticated server session. Never use
 * a pre-signup unbound cookie for first-profile creation after authentication. */
export async function resolvePublicSignupPreview(productId:string):Promise<string|undefined>{
 const env=process.env;
 if(!isPublicConversionGuestRecoveryReady(env,productId))return undefined;
 try{
  const current=await getCurrentUser();
  if(!current||!isPublicConversionMemberReady(env,current.id,productId))return undefined;
  const user=await requireVerifiedEmailAccount();
  if(user.id!==current.id||!(await isSignupPolicyComplete(user.id))||(await getAccountLifecycle(user.id))?.status!=="ACTIVE")return undefined;
  const now=new Date(),jar=await cookies();
  const local=openPublicSignupRecovery(env,user.id,user.email,productId,jar.get(PUBLIC_CONVERSION_BOUND_COOKIE)?.value,now);
  if(local)return (await getCurrentUser())?.id===user.id?local:undefined;
  const {data,error}=await createAdminClient().from(TABLE).select("bound_token,expires_at").eq("user_id",user.id).eq("product_id",productId).eq("recovery_scope","public").gt("expires_at",now.toISOString()).maybeSingle<{bound_token:string;expires_at:string}>();
  if(error||!data)return undefined;
  const restored=openPublicSignupRecovery(env,user.id,user.email,productId,data.bound_token,now);
  const intent=restored?openPublicGuestPreview(env,productId,restored,now):null;
  return restored&&intent&&Date.parse(data.expires_at)===intent.expiresAt&&(await getCurrentUser())?.id===user.id?restored:undefined;
 }catch{return undefined;}
}
/** Call after successful first-profile transaction. Existing expiry job is the backstop. */
export async function clearPublicSignupRecovery(userId:string,productId:string):Promise<void>{
 if(!isPublicConversionGuestRecoveryReady(process.env,productId)||!isPublicConversionMemberReady(process.env,userId,productId)||(await getCurrentUser())?.id!==userId)return;
 try{await createAdminClient().from(TABLE).delete().eq("user_id",userId).eq("product_id",productId).eq("recovery_scope","public");}catch{/* bounded retention backstop */}
}
