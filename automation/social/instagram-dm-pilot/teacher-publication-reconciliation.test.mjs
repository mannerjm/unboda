import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildInactiveCampaign,inactiveCampaignLink} from "./campaign-mapping.mjs";
import {digestPublisherMedia,digestPublisherCaption,reconcileTeacherPublishedCampaign} from "./teacher-publication-reconciliation.mjs";
import {registerPublishedCampaign} from "./public-campaign-dispatch.mjs";

const account="17841436588126954", jobId="1".repeat(64), mediaId="900001", now=Date.parse("2026-12-29T04:10:00Z");
const catalog=JSON.parse(readFileSync(new URL("./teacher-campaign-catalog.json",import.meta.url)));
const token={status:"account_verified",tokenValid:true,appMatched:true,accountMatched:true,tokenType:"SYSTEM_USER",host:"graph.facebook.com",scopeChecks:{unified:{basic:true,comments:true,messages:true}}};
const env={META_IG_TEACHER_RECONCILE_MODE:"review_only",META_IG_DM_MODE:"receive_only",META_IG_ACCOUNT_ID:account,METRICOOL_API_TOKEN:"synthetic-metricool-token",META_IG_ACCESS_TOKEN:"synthetic-meta-token",META_IG_APP_SECRET:"synthetic-app-secret"};
const caption="운보다 영상 안내\nAI 생성 영상";
const ref={mediaId:"fixtureMedia123"};
const media={id:mediaId,permalink:"https://www.instagram.com/reel/Proof123/",timestamp:"2026-12-29T04:01:00Z",caption,media_product_type:"REELS"};
const post={id:12345,draft:false,autoPublish:true,instagramData:{type:"REEL",isAiGenerated:true},publicationDate:{dateTime:"2026-12-29T13:00:00",timezone:"Asia/Seoul"},providers:[{network:"instagram",status:"PUBLISHED",publicUrl:media.permalink}],media:[ref],text:caption};
function fixture(product=catalog.products.find(p=>p.id==="wealth"),opts={}){
 const row={job_id:jobId,account_id:account,brand_id:"7377653",state:"VERIFIED_SCHEDULE_READBACK",artifact_sha256:"a".repeat(64),metricool_post_id:"12345",
 product_id:product.id,teacher:product.teacher,keyword:product.keyword,landing_path:product.landingPath,media_ref_sha256:digestPublisherMedia(ref),caption_sha256:digestPublisherCaption(caption),
 approved_at:"2026-12-29T02:00:00Z",scheduled_verified_at:"2026-12-29T03:00:00Z",scheduled_at:"2026-12-29T04:00:00Z",
 source_verified:true,quality_passed:true,owner_approved:true,rights_verified:true,publication_authorized:true,source_claim_confirmed:true,slot_claim_confirmed:true};
 const trace=[],saved=[];
 const db={teacherReceipt:async id=>{trace.push(["ledger",id]);return opts.row===null?null:{...row,...opts.row};},recordInactive:async r=>{trace.push(["record"]);saved.push(r);return true;}};
 const run=(overrides={})=>reconcileTeacherPublishedCampaign({jobId,env:{...env,...opts.env},db,now,
  fetcher:async(u,init)=>{trace.push(["metricool",u,init.method]);assert.equal(new URL(u).origin,"https://app.metricool.com");assert.equal(new URL(u).pathname,"/api/v2/scheduler/posts/12345");assert.equal(init.method,"GET");return {ok:true,json:async()=>({data:{...post,...opts.post}})};},
  probe:async()=>{trace.push(["probe"]);return opts.token??token;},
  read:async u=>{trace.push(["graph",String(u)]);assert.equal(u.hostname,"graph.facebook.com");return {data:opts.media===null?[]:[{...media,...opts.media}]};},...overrides});
 return {run,trace,saved,row};
}
test("all 65 exact editorial products and nine teachers map; every stored campaign inactive",async()=>{
 assert.equal(new Set(catalog.products.map(p=>p.teacher)).size,9);
 assert.equal(catalog.products.length,65);
 for(const p of catalog.products){
  const fixtureRun=fixture(p);assert.equal(await fixtureRun.run(),true,p.id);
  const r=fixtureRun.saved[0];assert.equal(r.active,false);assert.equal(r.campaign_kind,"teacher");assert.equal(r.landing_path,p.landingPath);assert.equal(r.keyword,p.keyword);
  const a={campaignKind:"teacher",teacher:p.teacher,state:"approved",qualityPassed:true,jobId,artifactSha256:r.artifact_sha256,productId:p.id,keyword:p.keyword,approvedAt:r.approved_at};
  const receipt={campaignKind:"teacher",teacher:p.teacher,state:"published",platform:"instagram",source:"verified-publisher",accountId:account,mediaId,jobId,artifactSha256:r.artifact_sha256,productId:p.id,publishedAt:r.published_at};
  const bound=buildInactiveCampaign({approval:a,receipt,accountId:account,now});
  assert.equal(inactiveCampaignLink(bound),"https://unboda.kr"+p.landingPath+"?utm_source=instagram&utm_medium=dm&utm_campaign=reel_"+mediaId);
  assert.equal(buildInactiveCampaign({approval:{...a,keyword:"불일치"},receipt,accountId:account,now}),null);
  assert.equal(buildInactiveCampaign({approval:{...a,teacher:"불일치"},receipt,accountId:account,now}),null);
 }
});
test("no ledger, disabled mode, unapproved, wrong teacher, product or claim blocks before provider read",async()=>{
 for(const opts of [{row:null},{env:{META_IG_TEACHER_RECONCILE_MODE:"off"}},{row:{rights_verified:false}},{row:{owner_approved:false}},{row:{source_verified:false}},{row:{quality_passed:false}},{row:{publication_authorized:false}},{row:{slot_claim_confirmed:false}},{row:{source_claim_confirmed:false}},{row:{teacher:"화담"}},{row:{keyword:"재물운"}},{row:{landing_path:"/paid-analysis/other"}},{row:{approved_at:"2026-12-29T05:00:00Z"}}]){
  const f=fixture(undefined,opts);assert.equal(await f.run(),false);assert(!f.trace.some(x=>x[0]==="metricool"));assert.equal(f.saved.length,0);
 }
});
test("scheduled, draft, notification-only, wrong ID, attachment, caption, slot and provider never map",async()=>{
 for(const changes of [{providers:[{network:"instagram",status:"PENDING",publicUrl:media.permalink}]},{providers:[{network:"instagram",status:"PUBLISHING",publicUrl:media.permalink}]},{providers:[{network:"instagram",status:"PUBLISHED"}]},{draft:true},{autoPublish:false},{id:12346},{media:[{mediaId:"different123"}]},{text:"other"},{publicationDate:{...post.publicationDate,dateTime:"2026-12-29T14:00:00"}},{providers:[{network:"facebook",status:"PUBLISHED",publicUrl:media.permalink}]},{providers:[{network:"instagram",status:"PUBLISHED",publicUrl:"https://evil.test/reel/Proof123/"}]}]){
  const f=fixture(undefined,{post:changes});assert.equal(await f.run(),false);assert(!f.trace.some(x=>x[0]==="graph"));assert.equal(f.saved.length,0);
 }
});
test("independent owned reel must match URL, exact caption, actual publication time and permission",async()=>{
 for(const opts of [{media:null},{media:{permalink:"https://instagram.com/reel/Different/"}},{media:{caption:"different"}},{media:{timestamp:"2026-12-29T01:00:00Z"}},{media:{timestamp:"2026-12-29T05:00:00Z"}},{media:{media_product_type:"FEED"}},{media:{id:"invalid"}},{token:{...token,accountMatched:false}}]){
  const f=fixture(undefined,opts);assert.equal(await f.run(),false);assert.equal(f.saved.length,0);
 }
});
test("exact reference digest matches normalized URL/ID shape but not arbitrary URLs or secrets",()=>{
 assert.equal(digestPublisherMedia({id:"fixtureMedia123"}),digestPublisherMedia(ref));
 assert.equal(digestPublisherMedia("https://cdn.example.com/a.mp4"),digestPublisherMedia({url:"https://cdn.example.com/a.mp4"}));
 assert.notEqual(digestPublisherMedia("https://cdn.example.com/a.mp4"),digestPublisherMedia("https://cdn.example.com/b.mp4"));
 assert.equal(digestPublisherMedia("https://cdn.example.com/a.mp4?token=secret"),null);
});
test("legacy generic registration cannot bypass stricter teacher ledger reconciliation",async()=>{
 let calls=0;
 assert.equal(await registerPublishedCampaign({approval:{campaignKind:"teacher"},env,db:{recordInactive:async()=>{calls++;return true}},resolvePublished:async()=>{calls++;return{}},probe:async()=>token}),false);
 assert.equal(calls,0);
});
test("network timeout and ledger read failure never write; no mutation to external providers",async()=>{
 const f=fixture();
 assert.equal(await f.run({fetcher:async()=>{throw Error("timeout")}}),false);
 assert.equal(await f.run({db:{teacherReceipt:async()=>{throw Error("ledger unavailable")},recordInactive:async()=>{throw Error("must not write")}}}),false);
 assert.equal(f.saved.length,0);
});
