import "server-only";
import { createAdminClient } from "../supabase/admin";
import { purchaseContinuationLookup,proposePurchaseContinuationClaim,type PendingPurchaseContinuation } from "./purchaseContinuation";

const TABLE="purchase_preview_continuations";
type StoreRow={id:string;secret_hash:string;product_id:string;birth:PendingPurchaseContinuation["birth"];created_at:string;expires_at:string;claimed_by:string|null;revision:number;consumed_at:string|null};
const fields="id,secret_hash,product_id,birth,created_at,expires_at,claimed_by,revision,consumed_at";
function toRecord(row:StoreRow):PendingPurchaseContinuation{
 return {id:row.id,secretHash:row.secret_hash,productId:row.product_id,birth:row.birth,createdAt:Date.parse(row.created_at),expiresAt:Date.parse(row.expires_at),claimedBy:row.claimed_by,revision:row.revision,consumedAt:row.consumed_at?Date.parse(row.consumed_at):null};
}
/** Call only from an authorized staging server action. Never return records or credentials to the client. */
export async function insertGuestPilotDraft(row:PendingPurchaseContinuation):Promise<void>{
 const {error}=await createAdminClient().from(TABLE).insert({id:row.id,secret_hash:row.secretHash,product_id:row.productId,birth:row.birth,created_at:new Date(row.createdAt).toISOString(),expires_at:new Date(row.expiresAt).toISOString(),claimed_by:null,revision:0,consumed_at:null});
 if(error)throw new Error("DRAFT_STORE_UNAVAILABLE");
}
export async function claimGuestPilotDraft(credential:unknown,productId:string,userId:string,now:Date):Promise<PendingPurchaseContinuation|null>{
 const key=purchaseContinuationLookup(credential);if(!key)return null;
 const db=createAdminClient();
 const {data,error}=await db.from(TABLE).select(fields).eq("id",key.id).eq("secret_hash",key.secretHash).gt("expires_at",now.toISOString()).is("consumed_at",null).maybeSingle<StoreRow>();
 if(error||!data)return null;
 const row=toRecord(data);
 const proposed=proposePurchaseContinuationClaim(row,credential,productId,userId,now);
 if(!proposed.ok)return null;
 if(row.claimedBy===userId)return row;
 // One atomic conditional update. A second claimant cannot win, even after a concurrent SELECT.
 const {data:claimed,error:claimError}=await db.from(TABLE).update({claimed_by:userId,revision:proposed.next.revision})
   .eq("id",key.id).eq("secret_hash",key.secretHash).eq("product_id",productId).eq("revision",proposed.expectedRevision)
   .is("claimed_by",null).is("consumed_at",null).gt("expires_at",new Date().toISOString()).select(fields).maybeSingle<StoreRow>();
 return claimError||!claimed?null:toRecord(claimed);
}

/** Transactional service-only draft link. SQL draft must be deployed and verified before enabling. */
export async function linkGuestPilotProfile(credential:unknown,productId:string,userId:string,profileId:string|null):Promise<string|null>{
 const key=purchaseContinuationLookup(credential);if(!key)return null;
 const {data,error}=await createAdminClient().rpc("link_purchase_preview_draft",{p_id:key.id,p_hash:key.secretHash,p_product:productId,p_user:userId,p_profile:profileId});
 return error||typeof data!=="string"?null:data;
}

/** Recover a completed link if checkout preparation failed or the page was refreshed.
 * Only the original cookie and claimed account can see it, before expiry. */
export async function loadLinkedGuestPilotDraft(credential:unknown,productId:string,userId:string,now:Date):Promise<{row:PendingPurchaseContinuation;profileId:string}|null>{
 const key=purchaseContinuationLookup(credential);if(!key)return null;
 const {data,error}=await createAdminClient().from(TABLE).select(fields+",linked_profile_id").eq("id",key.id).eq("secret_hash",key.secretHash).eq("product_id",productId).eq("claimed_by",userId).gt("expires_at",now.toISOString()).not("consumed_at","is",null).maybeSingle<StoreRow&{linked_profile_id:string|null}>();
 if(error||!data||!data.linked_profile_id)return null;
 return {row:toRecord(data),profileId:data.linked_profile_id};
}
