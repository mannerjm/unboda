// Server-side candidate for the existing teacher publisher. READ-ONLY provider
// reconciliation; the only possible write is an inactive campaign registration.
// A missing publisher ledger row is not evidence of publication.
import {createHash} from "node:crypto";
import {teacherCampaignProduct,buildInactiveCampaign} from "./campaign-mapping.mjs";
import {findOwnedInstagramMedia,verifiedInstagramToken} from "./public-campaign-dispatch.mjs";
import {inspectToken,getGraphJson} from "./operator-token-probe.mjs";
const ACCOUNT="17841436588126954",BRAND="7377653",USER="5729495";
const hex=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const sha=v=>createHash("sha256").update(v,"utf8").digest("hex");
const pid=v=>(typeof v==="string"||typeof v==="number")&&/^[1-9][0-9]{0,14}$/.test(String(v))?String(v):null;
const time=v=>typeof v==="string"?Date.parse(v):NaN;
const iso=v=>new Date(v).toISOString();
export function digestPublisherMedia(ref) {
  try {
    const u=typeof ref==="string"?ref:ref?.url;
    if(typeof u==="string"&&u.startsWith("https://")){
      const parsed=new URL(u);
      if(parsed.username||parsed.password||parsed.hash||parsed.port||parsed.searchParams.has("token"))return null;
      return sha("url:"+u);
    }
    const id=typeof ref==="object"&&ref!==null?(ref.mediaId??ref.id):null;
    return (typeof id==="string"||typeof id==="number")&&/^[A-Za-z0-9_-]{4,180}$/.test(String(id))?sha("id:"+String(id)):null;
  }catch{return null;}
}
export const digestPublisherCaption=s=>typeof s==="string"&&s.length>0&&s.length<=10000?sha(s):null;
function permalink(v){
  if(typeof v!=="string"||v.length>400)return null;
  try {
    const u=new URL(v);
    if(u.protocol!=="https:"||!["instagram.com","www.instagram.com"].includes(u.hostname)||u.username||u.password||u.port||u.search||u.hash)return null;
    const m=u.pathname.match(/^\/(reel|p)\/([A-Za-z0-9_-]{3,100})\/?$/);
    return m?"/"+m[1]+"/"+m[2]+"/":null;
  }catch{return null;}
}
function validateLedger(row,jobId,now){
  const p=teacherCampaignProduct(row?.product_id);
  if(!p||!hex(jobId)||row.job_id!==jobId||row.account_id!==ACCOUNT||row.brand_id!==BRAND||
    row.state!=="VERIFIED_SCHEDULE_READBACK"||row.source_verified!==true||row.quality_passed!==true||
    row.owner_approved!==true||row.rights_verified!==true||row.publication_authorized!==true||
    row.source_claim_confirmed!==true||row.slot_claim_confirmed!==true||
    row.teacher!==p.teacher||row.keyword!==p.keyword||row.landing_path!==p.landingPath||
    !hex(row.artifact_sha256)||!hex(row.media_ref_sha256)||!hex(row.caption_sha256)||!pid(row.metricool_post_id))return null;
  const approved=time(row.approved_at),scheduled=time(row.scheduled_at),checked=time(row.scheduled_verified_at);
  if(![approved,scheduled,checked,now].every(Number.isFinite)||approved>checked||checked>scheduled||scheduled>now)return null;
  return {p,approved,scheduled,checked,postId:pid(row.metricool_post_id)};
}
// Reads the documented scheduler detail endpoint only. Source artifact, exact
// normalized attachment and approved caption hashes must come from the
// publisher's original durable scheduling record, never from this later GET.
async function readConfirmedPost(row,proof,token,fetcher){
  const u=new URL("https://app.metricool.com/api/v2/scheduler/posts/"+proof.postId);
  u.searchParams.set("userId",USER);u.searchParams.set("blogId",BRAND);
  const response=await fetcher(u.toString(),{method:"GET",headers:{"X-Mc-Auth":token,Accept:"application/json"},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000)});
  if(!response.ok)return null;
  const json=await response.json(),v=json?.data??json;
  const provider=v?.providers?.[0];
  const expectedKst=new Date(proof.scheduled+9*3600000).toISOString().slice(0,19);
  if(pid(v?.id)!==proof.postId||v.draft!==false||v.autoPublish!==true||
    v.instagramData?.type!=="REEL"||v.instagramData?.isAiGenerated!==true||
    v.publicationDate?.dateTime!==expectedKst||v.publicationDate?.timezone!=="Asia/Seoul"||
    !Array.isArray(v.providers)||v.providers.length!==1||provider?.network!=="instagram"||provider?.status!=="PUBLISHED"||
    !Array.isArray(v.media)||v.media.length!==1||digestPublisherMedia(v.media[0])!==row.media_ref_sha256||
    digestPublisherCaption(v.text)!==row.caption_sha256)return null;
  // Metricool may mark phone notifications as PUBLISHED, so link is mandatory.
  return permalink(provider.publicUrl);
}
export async function reconcileTeacherPublishedCampaign({jobId,env,db,now=Date.now(),fetcher=fetch,probe=inspectToken,read=getGraphJson}={}){
  if(env?.META_IG_TEACHER_RECONCILE_MODE!=="review_only"||env.META_IG_DM_MODE!=="receive_only"||env.META_IG_ACCOUNT_ID!==ACCOUNT||
    typeof env.METRICOOL_API_TOKEN!=="string"||env.METRICOOL_API_TOKEN.length<20||typeof env.META_IG_ACCESS_TOKEN!=="string"||
    typeof env.META_IG_APP_SECRET!=="string"||!hex(jobId)||typeof db?.teacherReceipt!=="function"||typeof db?.recordInactive!=="function")return false;
  try{
    // The webhook role is read-only on this ledger; only an approved publisher
    // workflow can eventually supply actual durable original schedule evidence.
    const row=await db.teacherReceipt(jobId),proof=validateLedger(row,jobId,now);
    if(!proof)return false;
    const publishedLink=await readConfirmedPost(row,proof,env.METRICOOL_API_TOKEN,fetcher);
    if(!publishedLink||!verifiedInstagramToken(await probe(env)))return false;
    const owned=await findOwnedInstagramMedia(env,m=>permalink(m?.permalink)===publishedLink,read,"id,permalink,timestamp,media_product_type,caption");
    const publishedAt=time(owned?.timestamp);
    if(!owned||owned.media_product_type!=="REELS"||digestPublisherCaption(owned.caption)!==row.caption_sha256||
      !Number.isFinite(publishedAt)||publishedAt<proof.scheduled-60000||publishedAt>proof.scheduled+60*60000||publishedAt>now)return false;
    const context={campaignKind:"teacher",teacher:proof.p.teacher};
    const approval={...context,state:"approved",qualityPassed:true,jobId,artifactSha256:row.artifact_sha256,productId:row.product_id,keyword:row.keyword,approvedAt:iso(proof.approved)};
    const receipt={...context,state:"published",platform:"instagram",source:"verified-publisher",accountId:ACCOUNT,mediaId:owned.id,
      jobId,artifactSha256:row.artifact_sha256,productId:row.product_id,publishedAt:iso(publishedAt)};
    const binding=buildInactiveCampaign({approval,receipt,accountId:ACCOUNT,now});
    if(!binding)return false;
    return await db.recordInactive({account_id:ACCOUNT,media_id:binding.mediaId,job_id:jobId,artifact_sha256:binding.artifactSha256,
      product_id:binding.productId,keyword:binding.keyword,landing_path:binding.landingPath,campaign_kind:"teacher",
      approved_at:approval.approvedAt,published_at:binding.publishedAt,verified_at:iso(now),active:false})===true;
  }catch{return false;}
}
