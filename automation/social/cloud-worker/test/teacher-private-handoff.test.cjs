"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),{createHash}=require("node:crypto");
const {previewTeacherEverydayCaption,previewTeacherPrivateHandoff,postBody}=require("../lib/video-publisher.cjs");
const {makeSourceClaim,makeVideoClaim}=require("../lib/video-claim.cjs");
const sha=v=>createHash("sha256").update(JSON.stringify(v),"utf8").digest("hex");
const id=n=>createHash("sha256").update(String(n)).digest("hex");
const cases=[["money","돈","wealth","금운"],["relationship","연애","relationship","연화"],["career","직장","career","도현"],["social","사람","social-helper","온결"],["health","생활","health-sleep-rhythm","청온"],["growth","공부","study-focus-routine","문성"],["business","사업","business-client-relationship","태산"],["compatibility","관계","compatibility-family-other","화담"],["period","시기","monthly-current","태운"],["period","신년","new-year-fortune","태운"]];
function item([category,keyword,productId,teacher],n){
 const jobId=id("job"+n),artifactSha256=id("artifact"+n),title="생활에서 어떤 점을 확인할까?";
 const body={jobId,candidateId:"synthetic-"+n,teacher,category,productId,keyword,
 landingPath:category==="compatibility"?"/special-analysis/compatibility/guide/other-family":"/paid-analysis/"+productId,
 originalReservedFor:"2026-12-16T03:00:00.000Z",reservationDigest:id("r"+n),editorialFingerprint:id("e"+n),sourcePortraitSha256:id("p"+n),
 artifactSha256,bytes:3000000,duration:23,
 storage:{bucket:"unboda-social-private-review",objectKey:"teacher-recurring/2026-12-16/"+jobId+".mp4",objectId:"00000000-0000-4000-8000-"+String(n).padStart(12,"0")},
 reviewState:"TECHNICAL_COMPLETE_AWAITING_OWNER_AND_RIGHTS_REVIEW",ownerAudioVisualApproved:false,rightsVerified:false,publicationAuthorized:false,dmAllowed:false,futurePublicationSlot:null,
 preview:{editorialFormat:"teacher_everyday",reviewOnly:true,publicationAllowed:false,dmAllowed:false,title,narration:[title,"차근차근 살펴보면 좋아요.","먼저 기준을 하나 정해 보세요.","궁금하면 댓글에 '"+keyword+"' 남겨 주세요."],category,commentKeyword:keyword,productId}};
 return {...body,handoffFingerprint:sha(body)};
}
function manifest(items=cases.map(item)){
 return {schemaVersion:1,state:"PRIVATE_EXISTING_VIDEO_HANDOFF_REVIEW_ONLY",source:"unboda-staging-private-review-ledger",count:items.length,noRegeneration:true,publicationAllowed:false,dmAllowed:false,uploadedCount:0,items,manifestFingerprint:sha(items)};
}
function rehash(i){const {handoffFingerprint,...body}=i;return {...body,handoffFingerprint:sha(body)}}
test("existing worker previews nine teachers and period/new-year keywords without creating provider request or slot",()=>{
 const m=manifest(),p=previewTeacherPrivateHandoff(m);
 assert.equal(p.count,10);assert.equal(p.providerRequestsCreated,0);assert.equal(p.publicationAllowed,false);
 for(let i=0;i<p.count;i++){
  const v=p.previews[i],src=m.items[i];assert.equal(v.text,src.preview.narration.join("\n\n")+"\n\nAI 생성 영상");
  assert.equal(v.originalSourceClaimPath,"unboda-social/source-claims/"+src.artifactSha256+".json");
  assert.equal(v.media,null);assert.equal(v.publicationDate,null);assert.equal(v.providerRequestCreated,false);
  assert.throws(()=>postBody("instagram","fake-media",{...src.preview,slot:{slotKst:"2026-12-30T12:00:00"}}),/TEACHER_PRIVATE_SOURCE_NOT_RELEASED/);
 }
});
test("wrong exact editorial keyword or altered CTA is blocked; existing copy restrictions remain",()=>{
 for(const [c,k,p,t] of cases){const v=item([c,k,p,t],1).preview;assert.throws(()=>previewTeacherEverydayCaption({...v,commentKeyword:"다른말"}));assert.throws(()=>previewTeacherEverydayCaption({...v,narration:[...v.narration.slice(0,3),"DM으로 보내 드려요."]}));}
});
test("manifest drift, duplicate artifact, storage mismatch, approval or future slot cannot be smuggled into preview",()=>{
 const m=manifest();assert.throws(()=>previewTeacherPrivateHandoff({...m,publicationAllowed:true}));assert.throws(()=>previewTeacherPrivateHandoff({...m,manifestFingerprint:id("changed")}));assert.throws(()=>previewTeacherPrivateHandoff(manifest([m.items[0],m.items[0]])));
 for(const patch of [{publicationAuthorized:true},{ownerAudioVisualApproved:true},{rightsVerified:true},{futurePublicationSlot:"2026-12-30T03:00:00Z"},{storage:{...m.items[0].storage,objectKey:"unknown.mp4"}},{artifactSha256:"wrong"},{preview:{...m.items[0].preview,commentKeyword:"시기"}}]){
  const i=rehash({...m.items[0],...patch});assert.throws(()=>previewTeacherPrivateHandoff(manifest([i])));
 }
});
test("review-only handoff cannot reserve actual original or provider slot",async()=>{
 const v=manifest().items[0];let writes=0;const put=async()=>{writes++;throw Error("must not write")};const cfg={put,token:"SYNTHETIC_TEST_TOKEN_LONG_ENOUGH_12345"};
 const args={brandId:"7377653",network:"instagram",slotUtc:"2026-12-30T03:00:00.000Z",sourceTag:"teacher-recurring-"+v.jobId,sourceSha256:v.artifactSha256};
 assert.equal((await makeSourceClaim(cfg)(args)).state,"INVALID_DURABLE_SOURCE_CLAIM");assert.equal((await makeVideoClaim(cfg)(args)).state,"INVALID_DURABLE_CLAIM");assert.equal(writes,0);
});
