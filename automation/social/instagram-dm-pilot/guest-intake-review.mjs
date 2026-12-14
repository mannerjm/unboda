// Review-only guest intake. The lookup must independently read the official
// support inbox and return the canonical message identity and actual envelope.
// No caller-supplied email, digest, received time or customer ID is accepted.
import { createHash } from "node:crypto";
export function makeGuestIntakeReview({authorize,lookup,repository,enabled,approvers,origin="https://unboda.kr",clock=()=>Date.now()}) {
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
 return async function review({requestOrigin,mailReference,confirmed}) {
  if(enabled!==true||requestOrigin!==origin||confirmed!==true||!Array.isArray(approvers)||!approvers.length)return {state:"disabled_or_forbidden"};
  if(typeof mailReference!=="string"||mailReference.length<1||mailReference.length>160||!/^[a-zA-Z0-9_-]+$/.test(mailReference))return {state:"invalid_reference"};
  try{
   const actor=await authorize();
   if(!actor||actor.role!=="CS_OPERATOR"||actor.mfa!==true||!uuid.test(actor.operatorId??"")||!uuid.test(actor.authUserId??"")||!approvers.includes(actor.authUserId))return {state:"forbidden"};
   const mail=await lookup(mailReference);
   if(!mail||mail.mailbox!=="support@unboda.kr"||mail.direction!=="inbound"||mail.privacyDeletionRequestReviewed!==true||typeof mail.canonicalReference!=="string"||mail.canonicalReference.length<1||mail.canonicalReference.length>512||typeof mail.contactEmail!=="string")return {state:"mail_unverified"};
   const time=Date.parse(mail.receivedAt),now=clock(),email=mail.contactEmail.trim().toLowerCase();
   if(!Number.isFinite(time)||!Number.isFinite(now)||time>now||now-time>7*86400000||email.length>254||!/^\S+@[^\s@]+\.[a-z]{2,63}$/.test(email)||/[\r\n]/.test(email))return {state:"mail_unverified"};
   const sourceDigest=createHash("sha256").update("unboda-support-ig-email-v1\0"+mail.canonicalReference).digest("hex");
   const result=await repository({p_operator:actor.operatorId,p_auth:actor.authUserId,p_source_digest:sourceDigest,p_received_at:new Date(time).toISOString(),p_contact_email:email});
   if(!["REGISTERED","ALREADY_REGISTERED"].includes(result?.state)||!uuid.test(result.ticketId??""))return {state:"not_confirmed"};
   return {state:result.state,ticketId:result.ticketId};
  }catch{return {state:"unverified_no_retry"};}
 };
}
