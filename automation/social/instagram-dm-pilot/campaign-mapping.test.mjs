import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildInactiveCampaign,inactiveCampaignLink,normalizeCampaignKeyword} from "./campaign-mapping.mjs";
const accountId="17841400000000000",now=Date.parse("2026-12-04T12:00:00Z");
const approval={state:"approved",qualityPassed:true,jobId:"fixture-job",artifactSha256:"a".repeat(64),productId:"money-saving-discipline",keyword:"재물운",approvedAt:"2026-12-04T10:00:00Z"};
const receipt={state:"published",platform:"instagram",source:"verified-publisher",accountId,mediaId:"17900000000000001",jobId:approval.jobId,artifactSha256:approval.artifactSha256,productId:approval.productId,publishedAt:"2026-12-04T11:00:00Z"};
const input={accountId,now,approval,receipt};
test("all social catalog entries produce correct inactive mappings and canonical URLs",()=>{
 const catalog=JSON.parse(readFileSync(new URL("../saleable-product-catalog.json",import.meta.url),"utf8"));
 assert.equal(catalog.products.length,19);
 for(const p of catalog.products){
  const c=buildInactiveCampaign({...input,approval:{...approval,productId:p.id},receipt:{...receipt,productId:p.id}});
  assert(c);assert.equal(c.active,false);assert(Object.isFrozen(c));
  assert.equal(inactiveCampaignLink(c),"https://unboda.kr"+p.landingPath+"?utm_source=instagram&utm_medium=dm&utm_campaign=reel_"+receipt.mediaId);
 }
});
test("approval and actual publisher evidence must agree; missing, scheduled or unrelated receipt is blocked",()=>{
 for(const r of [null,{...receipt,state:"scheduled"},{...receipt,source:"manual"},{...receipt,platform:"facebook"},{...receipt,accountId:"999999"},{...receipt,mediaId:"not-id"},{...receipt,jobId:"different"},{...receipt,artifactSha256:"b".repeat(64)},{...receipt,productId:"money-leak-risk"},{...receipt,publishedAt:"2026-12-04T12:01:00Z"},{...receipt,publishedAt:"2026-12-04T09:00:00Z"}])assert.equal(buildInactiveCampaign({...input,receipt:r}),null);
 for(const a of [null,{...approval,state:"draft"},{...approval,qualityPassed:false},{...approval,productId:"unknown"},{...approval,keyword:""},{...approval,keyword:"재물운 부탁"},{...approval,artifactSha256:"invalid"}])assert.equal(buildInactiveCampaign({...input,approval:a}),null);
});
test("duplicate same mapping is idempotent, changed or active mapping is rejected",()=>{
 const c=buildInactiveCampaign(input);assert.deepEqual(buildInactiveCampaign({...input,existing:c}),c);
 for(const existing of [{...c,productId:"money-leak-risk"},{...c,keyword:"다른운"},{...c,jobId:"changed"},{...c,active:true}])assert.equal(buildInactiveCampaign({...input,existing}),null);
 assert.equal(inactiveCampaignLink({...c,landingPath:"//evil.test"}),null);
 assert.equal(inactiveCampaignLink({...c,active:true}),null);
 assert.equal(normalizeCampaignKeyword("재물운\n다른글"),null);
});

test("V3 everyday one-character keyword is exact and money-scoped; no invented approval or receipt",()=>{
 const draft=JSON.parse(readFileSync(new URL("../teacher-curiosity-pilot/v3-release-review.json",import.meta.url),"utf8"));
 assert.equal(draft.active,false);assert.equal(draft.dmAllowed,false);assert.equal(draft.publicationAllowed,false);
 assert.equal(draft.gates.ownerAudioVisualApproval,"approved_by_owner");assert.equal(draft.artifact.ownerAudiovisualReview.approved,true);assert.equal(draft.rights.portrait.ownerAttestation.commercialUsePermitted,true);assert.equal(draft.gates.commercialRights,"evidence_verified_for_declared_components");assert.equal(draft.rights.motionWeights.officialVerification.revision,draft.rights.motionWeights.revision);assert.equal(draft.rights.motionWeights.officialVerification.license,"Apache-2.0");assert.equal(draft.gates.verifiedPublishedInstagramMedia,"missing");
 assert.equal(normalizeCampaignKeyword("돈"),"돈");assert.equal(normalizeCampaignKeyword(" 돈 "),"돈");assert.equal(normalizeCampaignKeyword("금"),null);assert.equal(normalizeCampaignKeyword("돈!"),null);assert.equal(normalizeCampaignKeyword("돈 부탁"),null);
 const a={...approval,keyword:"돈",productId:draft.productId,artifactSha256:draft.artifact.sha256};
 const r={...receipt,artifactSha256:a.artifactSha256};
 assert.equal(buildInactiveCampaign({...input,approval:a,receipt:null}),null);
 assert.equal(buildInactiveCampaign({...input,approval:{...a,state:"draft"},receipt:r}),null);
 const c=buildInactiveCampaign({...input,approval:a,receipt:r});assert(c);assert.equal(c.active,false);assert.equal(c.keyword,"돈");assert.equal(c.productId,draft.productId);
 assert.equal(buildInactiveCampaign({...input,approval:{...a,productId:"relationship-current"},receipt:{...r,productId:"relationship-current"}}),null);
});
