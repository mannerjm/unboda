import "server-only";
import {cookies} from "next/headers";
import {requireVerifiedEmailAccount} from "../accounts/server";
import {getCurrentUser} from "../supabase/auth";
import {isSignupPolicyComplete} from "../signupPolicy/server";
import {getActiveProfile} from "../profiles/activeServer";
import {listUserProfiles} from "../profiles/server";
import {COMPATIBILITY_GUEST_COOKIE,COMPATIBILITY_GUEST_BOUND_COOKIE,openCompatibilityGuest,openBoundCompatibilityGuest,compatibilityGuestRevision,isCompatibilityGuestReady} from "./compatibilityGuestRecovery";
import {sameCompatibilityGuestBirth} from "./compatibilityGuestContract";

/** Bound first-profile recovery for a proved new signup. Existing sign-ins may
 * only restore an unbound draft if an already owned self profile matches it. */
export async function readCompatibilityGuestForUser(productId:string){
 if(!isCompatibilityGuestReady(process.env))return null;
 try{
  const user=await requireVerifiedEmailAccount();
  if(!await isSignupPolicyComplete(user.id))return null;
  const jar=await cookies(),bound=jar.get(COMPATIBILITY_GUEST_BOUND_COOKIE)?.value,raw=jar.get(COMPATIBILITY_GUEST_COOKIE)?.value;
  const [owned,active]=await Promise.all([listUserProfiles(user.id),getActiveProfile(user.id)]);
  const boundIntent=openBoundCompatibilityGuest(process.env,productId,bound,user.id,user.email);
  // Never fall back to an unrelated unbound draft when a bound cookie exists.
  const unboundIntent=!bound?openCompatibilityGuest(process.env,productId,raw):null;
  const intent=boundIntent??unboundIntent;
  if(!intent)return null;
  const matches=owned.filter(p=>sameCompatibilityGuestBirth(intent.checked.mine,p));
  const isBound=!!boundIntent;
  if(!isBound&&!matches.length)return null;
  if((await getCurrentUser())?.id!==user.id)return null;
  return {user,owned,active,matches,intent,isBound,revision:compatibilityGuestRevision((isBound?bound:raw)!)};
 }catch{return null;}
}

/** Restore only the anonymous, product-bound draft in the same browser. */
export async function readAnonymousCompatibilityGuest(productId:string){
 if(!isCompatibilityGuestReady(process.env))return undefined;
 try{if(await getCurrentUser())return undefined;const jar=await cookies();return openCompatibilityGuest(process.env,productId,jar.get(COMPATIBILITY_GUEST_COOKIE)?.value)?.request;}catch{return undefined;}
}
