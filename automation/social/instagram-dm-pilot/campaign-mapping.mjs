// Review-only contract. No network, database, Webhook or send integration.
// Inputs must come from a trusted internal approval and verified publishing adapter.
// A status string alone is NOT proof of publication; never accept browser/webhook input here.
import { readFileSync } from "node:fs";
const catalog=JSON.parse(readFileSync(new URL("../saleable-product-catalog.json",import.meta.url),"utf8"));
const products=new Map(catalog.products.map(p=>[p.id,Object.freeze({...p})]));
const teacherCatalog=JSON.parse(readFileSync(new URL("./teacher-campaign-catalog.json",import.meta.url),"utf8"));
const teacherProducts=new Map(teacherCatalog.products.map(p=>[p.id,Object.freeze({...p})]));
if(teacherCatalog.state!=="NINE_TEACHER_CAMPAIGN_REVIEW_ONLY"||teacherCatalog.publicationAllowed!==false||teacherProducts.size!==65||teacherProducts.size!==teacherCatalog.products.length)throw Error("TEACHER_CAMPAIGN_CATALOG_INVALID");
export function teacherCampaignProduct(productId){return teacherProducts.get(productId)??null;}
const origin="https://unboda.kr";
const id=v=>typeof v==="string"&&/^[0-9]{5,30}$/.test(v);
const job=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
const digest=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const time=v=>typeof v==="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(v)?Date.parse(v):NaN;
export function normalizeCampaignKeyword(v){
 if(typeof v!=="string"||v.length>60)return null;
 const k=v.normalize("NFKC").trim();
 return /^[가-힣A-Za-z0-9]{2,20}$/.test(k)?k:null;
}
export function buildInactiveCampaign({approval,receipt,accountId,now,existing=null}={}){
 if(!id(accountId)||!Number.isFinite(now)||approval?.state!=="approved"||approval.qualityPassed!==true||!job(approval.jobId)||!digest(approval.artifactSha256))return null;
 const teacherMode=approval.campaignKind==="teacher";
 if(approval.campaignKind!==undefined&&!teacherMode&&approval.campaignKind!=="legacy")return null;
 const product=teacherMode?teacherCampaignProduct(approval.productId):products.get(approval.productId);
 const keyword=teacherMode?product?.keyword:normalizeCampaignKeyword(approval.keyword);
 if(!product||!keyword||approval.keyword!==keyword)return null;
 if(teacherMode&&(approval.teacher!==product.teacher||receipt?.campaignKind!=="teacher"||receipt.teacher!==product.teacher))return null;
 if(!teacherMode&&receipt?.campaignKind!==undefined&&receipt.campaignKind!=="legacy")return null;
 const path=teacherMode?product.landingPath:product.productType==="premium"?"/paid-analysis/"+product.id:product.productType==="compatibility"?"/special-analysis/compatibility/"+product.id.replace(/^compatibility-/,""):null;
 if(path===null||product.landingPath!==path||!/^\/(?:paid-analysis\/[a-z0-9-]+|special-analysis\/compatibility\/(?:guide\/)?[a-z0-9-]+)$/.test(path))return null;
 if(receipt?.state!=="published"||receipt.platform!=="instagram"||receipt.source!=="verified-publisher"||receipt.accountId!==accountId||!id(receipt.mediaId)||receipt.jobId!==approval.jobId||receipt.artifactSha256!==approval.artifactSha256||receipt.productId!==product.id)return null;
 const approvedAt=time(approval.approvedAt),publishedAt=time(receipt.publishedAt);
 if(!Number.isFinite(approvedAt)||!Number.isFinite(publishedAt)||publishedAt<approvedAt||publishedAt>now)return null;
 const campaign=Object.freeze({accountId,mediaId:receipt.mediaId,jobId:approval.jobId,artifactSha256:approval.artifactSha256,productId:product.id,keyword,landingPath:path,publishedAt:receipt.publishedAt,active:false,...(teacherMode?{campaignKind:"teacher",teacher:product.teacher}:{})});
 // Caller must enforce durable UNIQUE(account, media) and job association in a future migration.
 // Never overwrite existing associations or re-enable an inactive campaign automatically.
 if(existing!==null){
  if(typeof existing!=="object"||existing.active!==false||Object.keys(campaign).some(k=>existing[k]!==campaign[k]))return null;
 }
 return campaign;
}
export function inactiveCampaignLink(campaign){
 // Derive URL only from canonical catalog + actual media ID; no supplied URL.
 if(!campaign||campaign.active!==false||!id(campaign.mediaId))return null;
 if(campaign.campaignKind!==undefined&&campaign.campaignKind!=="legacy"&&campaign.campaignKind!=="teacher")return null;
 const p=campaign.campaignKind==="teacher"?teacherCampaignProduct(campaign.productId):products.get(campaign.productId);
 if(!p||p.landingPath!==campaign.landingPath||(campaign.campaignKind==="teacher"&&(p.teacher!==campaign.teacher||p.keyword!==campaign.keyword)))return null;
 return origin+p.landingPath+"?utm_source=instagram&utm_medium=dm&utm_campaign=reel_"+campaign.mediaId;
}
