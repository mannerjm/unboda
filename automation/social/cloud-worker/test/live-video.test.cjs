"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const {nextSlotFromCron,loadReleaseVideo}=require("../lib/release-video.cjs");
const {makeVideoClaim,makeSourceClaim}=require("../lib/video-claim.cjs");
const {runVideoPublishCron:runWithClaims,enabledNetworks,postBody,channelCaption,videoTitle}=require("../lib/video-publisher.cjs");
// Most independent fixtures model a fresh source; dedicated replay tests below
// exercise the same durable source claim across invocations.
const runVideoPublishCron=options=>runWithClaims({
 reserveSource:async()=>({state:"FIRST_ORIGINAL_CLAIM_GRANTED"}),...options});
const now=Date.parse("2026-10-28T23:45:00+09:00");
const slot=nextSlotFromCron(now);
const goodMp4=Buffer.alloc(1800);goodMp4.write("ftyp",4);
const sha=createHash("sha256").update(goodMp4).digest("hex");
const tag="unboda-saju-shorts-20261029",base="https://github.com/mannerjm/unboda/releases/download/"+tag+"/";
const hours=[["00","midnight"],["08","commute"],["12","friendship"],["20","afterwork"]];
const manifest={schemaVersion:1,targetDateKst:"20261029",
 generatedBy:"github-actions-four-qa-verified",publishAutomatically:false,
 sourceCommit:"a".repeat(40),brandSajuVerified:true,
 fourDistinctVisualStylesVerified:true,videos:hours.map(([hourKst,name])=>({
  hourKst,name,mp4:hourKst+"-"+name+".mp4",jpg:hourKst+"-"+name+".jpg",
  sha256:hourKst==="00"?sha:createHash("sha256").update(hourKst).digest("hex"),bytes:goodMp4.length,topicKey:"unique-topic-20261029",
  title:"하루 고민을 사주로 살펴봐요",caption:"현실 속 고민을 사주와 궁합·재물운의 관점에서 돌아보며 운보다 무료 사주 조회로 내 성향도 천천히 살펴보세요.",
  visualStyle:({midnight:"midnight-indigo",commute:"commute-sunrise",friendship:"relationship-coral",afterwork:"finance-emerald"})[name],
  sajuCategory:({midnight:"self-understanding",commute:"career",friendship:"compatibility",afterwork:"money"})[name],
  destination:"https://unboda.kr",socialPublishingApproved:true,
  licenseReviewed:true,voiceHumanReviewed:true}))};
const metadata={draft:false,prerelease:true,tag_name:tag,
 assets:[
  {name:"manifest.json",size:JSON.stringify(manifest).length,state:"uploaded",
   browser_download_url:base+"manifest.json"},
  ...hours.map(([hourKst,name])=>({
   name:hourKst+"-"+name+".mp4",size:goodMp4.length,state:"uploaded",
   browser_download_url:base+hourKst+"-"+name+".mp4"
  }))
 ]};
function reply(body,ok=true){return {ok,status:ok?200:404,json:async()=>body,
 text:async()=>typeof body==="string"?body:JSON.stringify(body),
 arrayBuffer:async()=>body};}
const env={SOCIAL_PUBLISH_ENABLED:"true",SOCIAL_PAID_GENERATION_ENABLED:"false",
 METRICOOL_USER_ID:"5729495",METRICOOL_BLOG_ID:"7377653",
 METRICOOL_API_TOKEN:"SIMULATED_ADVANCED_METRICOOL_TOKEN_SAFE_123456789"};
const seen={calls:[],posts:0};
function fetcherFactory({badSha=false,preExisting=false,noMediaId=false,badPost=false,normalizedUrl=false,wrongMedia=false,wrongPostId=false,unexpectedStatus=false}={}){
 const calls=[];
 const fetcher=async(url,opts)=>{
  const u=new URL(url);calls.push({url,method:opts.method});
  if(u.hostname==="api.github.com"){
   if(u.pathname.includes("/releases/tags/"))return reply(metadata);
  }
  if(u.hostname==="github.com"&&u.pathname.endsWith("/manifest.json"))return reply(manifest);
  if(u.hostname==="github.com"&&u.pathname.endsWith(".mp4")){
   const bytes=Buffer.from(goodMp4);if(badSha)bytes[25]=4;
   return reply(bytes);
  }
  if(u.pathname==="/api/v2/scheduler/posts"&&opts.method==="GET")
   return reply({data:preExisting?[{publicationDate:{dateTime:slot.slotKst},
     providers:[{network:"instagram"}]}]:[]});
  if(u.pathname==="/api/actions/normalize/image/url"&&opts.method==="GET"){
   assert.equal(u.searchParams.get("userId"),"5729495");
   assert.equal(u.searchParams.get("blogId"),"7377653");
   assert.equal(u.searchParams.get("folder"),"PLANNER");
   assert.equal(opts.headers.Accept,"*/*");
   return reply(noMediaId?{}:normalizedUrl?
    "https://static.metricool.com/planner/normalized-video.mp4":
    {mediaId:"metricool-ready-video-123"});
  }
  if(u.pathname==="/api/v2/scheduler/posts"&&opts.method==="POST"){
   const body=JSON.parse(opts.body);
   assert.equal(body.providers[0].network,"instagram");
   assert.equal(body.instagramData.type,"REEL");
   assert.equal(body.autoPublish,true);
   assert.deepEqual(body.media,normalizedUrl?["https://static.metricool.com/planner/normalized-video.mp4"]:[{mediaId:"metricool-ready-video-123"}]);
   return reply({id:234567});
  }
  if(u.pathname==="/api/v2/scheduler/posts/234567"&&opts.method==="GET")
   return reply({id:wrongPostId?234568:234567,media:badPost?[]:wrongMedia?["https://static.metricool.com/planner/unrelated.mp4"]:normalizedUrl?["https://static.metricool.com/planner/normalized-video.mp4"]:[{mediaId:"metricool-ready-video-123"}],
    providers:[{network:"instagram",status:unexpectedStatus?"PUBLISHED":"PENDING"}],
    publicationDate:{dateTime:slot.slotKst}});
  if(u.pathname==="/api/v2/scheduler/posts/234567"&&opts.method==="DELETE")return reply({});
  throw Error("Unexpected simulated fetch "+u.href);
 };
 return {fetcher,calls};
}
test("15-minute-ahead KST cron resolves exact future social slots and rejects late runs",()=>{
 assert.equal(slot.slotKst,"2026-10-29T00:00:00");
 assert.equal(slot.targetDateKst,"20261029");
 assert.equal(nextSlotFromCron(Date.parse("2026-10-29T07:45:00+09:00")).slotKst,"2026-10-29T08:00:00");
 assert.equal(nextSlotFromCron(Date.parse("2026-10-29T11:45:00+09:00")).slotKst,"2026-10-29T12:00:00");
 assert.equal(nextSlotFromCron(Date.parse("2026-10-29T19:45:00+09:00")).slotKst,"2026-10-29T20:00:00");
 assert.equal(nextSlotFromCron(Date.parse("2026-10-28T19:30:00+09:00")),null);
 assert.equal(nextSlotFromCron(Date.parse("2026-10-28T19:56:00+09:00")),null);
 assert.equal(nextSlotFromCron(Date.parse("2026-10-28T19:45:00+09:00")).slotKst,"2026-10-28T20:00:00");
});
test("GitHub release public MP4 is checked byte-for-byte before use",async()=>{
 const x=fetcherFactory();const r=await loadReleaseVideo({now,fetcher:x.fetcher});
 assert.equal(r.state,"ONE_KST_VIDEO_PUBLIC_MEDIA_VERIFIED");assert.equal(r.sha256,sha);
 const bad=fetcherFactory({badSha:true});
 assert.equal((await loadReleaseVideo({now,fetcher:bad.fetcher})).reason,
  "PUBLIC_MP4_SHA256_READBACK_MISMATCH");
});
test("old generic lifestyle releases never pass the saju video brand gate",async()=>{
 let calls=0;
 const broken=JSON.parse(JSON.stringify(manifest));
 delete broken.brandSajuVerified;
 const source=async(url)=>{
  calls++;
  if(url.includes("/releases/tags/"))return reply(metadata);
  if(url.endsWith("/manifest.json"))return reply(broken);
  throw Error("SHOULD_NOT_READ_OLD_MP4");
 };
 const r=await loadReleaseVideo({now,fetcher:source});
 assert.equal(r.state,"BLOCKED");
 assert.equal(r.reason,"FOUR_RELEASE_QA_PROVENANCE_INVALID");
 assert.equal(calls,2);
});
test("four saju videos sharing one palette are rejected before MP4 bytes transfer",async()=>{
 let calls=0;
 const broken=JSON.parse(JSON.stringify(manifest));
 broken.videos[1].visualStyle="midnight-indigo";
 const source=async(url)=>{
  calls++;
  if(url.includes("/releases/tags/"))return reply(metadata);
  if(url.endsWith("/manifest.json"))return reply(broken);
  throw Error("SHOULD_NOT_READ_DUPLICATED_PALETTE_MP4");
 };
 const r=await loadReleaseVideo({now,fetcher:source});
 assert.equal(r.reason,"FOUR_SAJU_STYLES_AND_CATEGORIES_NOT_UNIQUE");
 assert.equal(calls,2);
});
test("disabled by default: no live post, no fetch",async()=>{
 const m=fetcherFactory();
 const r=await runVideoPublishCron({now,fetcher:m.fetcher,env:{
  ...env,SOCIAL_PUBLISH_ENABLED:"false"},reserveSlot:()=>{throw Error("not called")}});
 assert.equal(r.http,503);assert.equal(m.calls.length,0);
});
test("verified original MP4 -> Metricool mediaId -> POST once -> GET confirms attached",async()=>{
 const m=fetcherFactory();let claims=0;
 const r=await runVideoPublishCron({now,fetcher:m.fetcher,env,
  reserveSlot:async()=>{claims++;return {state:"FIRST_ATOMIC_CLAIM_GRANTED"}}});
 assert.equal(r.http,200);assert.equal(r.body.scheduledCount,1);
 assert.equal(claims,1);
 assert.deepEqual(m.calls.filter(x=>x.method==="POST").map(x=>new URL(x.url).pathname),
  ["/api/v2/scheduler/posts"]);
});
test("Metricool normalize plain-text video URL is accepted without bypassing MP4 readback QA",async()=>{
 const m=fetcherFactory({normalizedUrl:true});let claims=0;
 const result=await runVideoPublishCron({now,fetcher:m.fetcher,env,
  reserveSlot:async()=>{claims++;return {state:"FIRST_ATOMIC_CLAIM_GRANTED"}}});
 assert.equal(result.http,200);
 assert.equal(result.body.scheduledCount,1);
 assert.equal(claims,1);
 assert.equal(m.calls.filter(x=>x.method==="POST").length,1);
});
test("non-Metricool plain response without media reference must never POST",async()=>{
 const m=fetcherFactory({noMediaId:true});let claims=0;
 const result=await runVideoPublishCron({now,fetcher:m.fetcher,env,
  reserveSlot:async()=>{claims++;return {state:"FIRST_ATOMIC_CLAIM_GRANTED"}}});
 assert.equal(result.http,207);
 assert.equal(claims,1);
 assert.equal(m.calls.filter(x=>x.method==="POST").length,0);
});
test("existing video time never POSTS or claims again",async()=>{
 const m=fetcherFactory({preExisting:true});let claims=0;
 const r=await runVideoPublishCron({now,fetcher:m.fetcher,env,
  reserveSlot:async()=>{claims++;return {state:"FIRST_ATOMIC_CLAIM_GRANTED"}}});
 assert.equal(r.http,200);assert.equal(claims,0);
 assert.equal(m.calls.filter(x=>x.method==="POST").length,0);
});
test("normalized mediaId missing cannot create text-only post",async()=>{
 const m=fetcherFactory({noMediaId:true});let claims=0;
 const r=await runVideoPublishCron({now,fetcher:m.fetcher,env,
  reserveSlot:async()=>{claims++;return {state:"FIRST_ATOMIC_CLAIM_GRANTED"}}});
 assert.equal(r.http,207);assert.equal(claims,1);
 assert.equal(m.calls.filter(x=>x.method==="POST").length,0);
});
test("bad post GET with no MP4 deletes ONLY newly created id",async()=>{
 const m=fetcherFactory({badPost:true});
 const r=await runVideoPublishCron({now,fetcher:m.fetcher,env,
  reserveSlot:async()=>({state:"FIRST_ATOMIC_CLAIM_GRANTED"})});
 assert.equal(r.http,207);
 assert.equal(m.calls.filter(x=>x.method==="DELETE").length,1);
 assert.match(m.calls.find(x=>x.method==="DELETE").url,/posts\/234567/);
});
test("owner must enable public video provider explicitly",async()=>{
 const m=fetcherFactory();
 const r=await runVideoPublishCron({now,fetcher:m.fetcher,
  env:{...env,SOCIAL_VIDEO_NETWORKS:"instagram,bad-network"},
  reserveSlot:async()=>({state:"FIRST_ATOMIC_CLAIM_GRANTED"})});
 assert.equal(r.http,503);assert.equal(m.calls.length,0);
});
test("atomic blob slot claim can only be inserted once",async()=>{
 let written=0;const claim=makeVideoClaim({token:"MY_LONG_FAKE_BLOB_TOKEN_ABC0123456789",
  put:async(path,data,options)=>{written++;
    assert.equal(options.allowOverwrite,false);
    if(written>1)throw Error("EXISTS");
    return {pathname:path,url:"https://example.public.blob.vercel-storage.com/"+path};
  }});
 const a={brandId:"7377653",network:"instagram",slotUtc:slot.slotUtc,
  sourceSha256:sha,sourceTag:tag};
 assert.equal((await claim(a)).state,"FIRST_ATOMIC_CLAIM_GRANTED");
 assert.equal((await claim(a)).state,"PREVIOUS_OR_UNCERTAIN_ATOMIC_CLAIM_NO_RETRY");
});

test("MP4 technical PASS does not authorize unreviewed commercial release",async()=>{
 const unreviewed=JSON.parse(JSON.stringify(manifest));
 unreviewed.videos[0].socialPublishingApproved=false;
 let reads=0;
 const fetcher=async url=>{
  reads++;
  if(url.includes("/releases/tags/"))return reply(metadata);
  if(url.endsWith("/manifest.json"))return reply(unreviewed);
  throw Error("UNAPPROVED_VIDEO_MUST_NEVER_BE_DOWNLOADED");
 };
 const r=await loadReleaseVideo({now,fetcher});
 assert.equal(r.state,"BLOCKED");
 assert.equal(r.reason,"COMMERCIAL_VIDEO_RIGHTS_AND_VOICE_REVIEW_NOT_APPROVED");
 assert.equal(reads,2);
});

test("independently transcribed Korean voice may replace human review without claiming a human",async()=>{
 const automated=JSON.parse(JSON.stringify(manifest));
 automated.videos[0].voiceHumanReviewed=false;
 automated.videos[0].voiceAutomatedQaApproved=true;
 automated.videos[0].voiceAsrSimilarity=.86;
 const fetcher=async(url)=>{
  if(url.includes("/releases/tags/"))return reply(metadata);
  if(url.endsWith("/manifest.json"))return reply(automated);
  if(url.endsWith(".mp4"))return reply(Buffer.from(goodMp4));
  throw Error("Unexpected URL");
 };
 assert.equal((await loadReleaseVideo({now,fetcher})).state,
  "ONE_KST_VIDEO_PUBLIC_MEDIA_VERIFIED");
 automated.videos[0].voiceAsrSimilarity=.63;
 assert.equal((await loadReleaseVideo({now,fetcher})).reason,
  "COMMERCIAL_VIDEO_RIGHTS_AND_VOICE_REVIEW_NOT_APPROVED");
 automated.videos[0].voiceAsrSimilarity=.81;
 assert.equal((await loadReleaseVideo({now,fetcher})).reason,
  "COMMERCIAL_VIDEO_RIGHTS_AND_VOICE_REVIEW_NOT_APPROVED");
 automated.videos[0].voiceAsrSimilarity=.95;
 automated.videos[0].voiceAutomatedQaApproved=false;
 assert.equal((await loadReleaseVideo({now,fetcher})).reason,
  "COMMERCIAL_VIDEO_RIGHTS_AND_VOICE_REVIEW_NOT_APPROVED");
});


test("3-of-4 rotation schedules exactly three distinct MP4 provider posts and one source claim",async()=>{
 const chosen=enabledNetworks({SOCIAL_VIDEO_NETWORKS:"rotation"},slot);
 assert.equal(chosen.length,3);
 const posts=new Map(),posted=[],seen=[];let claims=0,sourceClaims=0,sourceReserved=false;
 const rotatingFetch=async(url,opts)=>{
  const u=new URL(url);seen.push({path:u.pathname,method:opts?.method||"GET"});
  if(u.hostname==="api.github.com"&&u.pathname.includes("/releases/tags/"))
   return reply(metadata);
  if(u.hostname==="github.com"&&u.pathname.endsWith("/manifest.json"))
   return reply(manifest);
  if(u.hostname==="github.com"&&u.pathname.endsWith(".mp4"))
   return reply(Buffer.from(goodMp4));
  if(u.pathname==="/api/v2/scheduler/posts"&&opts.method==="GET")
   return reply({data:[]});
  if(u.pathname==="/api/actions/normalize/image/url"&&opts.method==="GET")
   return reply({mediaId:"metricool-ready-video-123"});
  if(u.pathname==="/api/v2/scheduler/posts"&&opts.method==="POST"){
   const body=JSON.parse(opts.body),network=body.providers?.[0]?.network;
   assert.equal(chosen.includes(network),true);
   assert.equal(body.media[0].mediaId,"metricool-ready-video-123");
   assert.equal(body.publicationDate.dateTime,slot.slotKst);
   const id=50000+posted.length;
   posted.push(network);posts.set(id,{id,
    media:[{mediaId:"metricool-ready-video-123"}],
    providers:[{network,status:"PENDING"}],
    publicationDate:{dateTime:slot.slotKst}});
   return reply({id});
  }
  const m=/^\/api\/v2\/scheduler\/posts\/(\d+)$/.exec(u.pathname);
  if(m&&opts.method==="GET")return reply(posts.get(Number(m[1])));
  throw Error("Unexpected simulation route: "+u.pathname+" / "+opts.method);
 };
 const env3={...env,SOCIAL_VIDEO_NETWORKS:"rotation"};
 const reserveSlot=async({network})=>{assert.equal(chosen.includes(network),true);claims++;return {state:"FIRST_ATOMIC_CLAIM_GRANTED"};};
 const reserveSource=async()=>{
  sourceClaims++;
  if(sourceReserved)return {state:"ORIGINAL_USED_OR_CLAIM_UNCERTAIN_NO_RETRY"};
  sourceReserved=true;return {state:"FIRST_ORIGINAL_CLAIM_GRANTED"};
 };
 const first=await runVideoPublishCron({now,fetcher:rotatingFetch,env:env3,reserveSlot,reserveSource});
 assert.equal(first.http,200);
 assert.equal(first.body.scheduledCount,3);
 assert.equal(first.body.blockedCount,0);
 assert.deepEqual(posted,chosen);
 assert.equal(claims,3);
 assert.equal(sourceClaims,1);
 assert.equal(first.body.providerResults.every(r=>r.state==="PROVIDER_VIDEO_ATTACHED_AND_SCHEDULED"),true);
 const replay=await runVideoPublishCron({now,fetcher:rotatingFetch,env:env3,reserveSlot,reserveSource});
 assert.equal(replay.http,503);
 assert.equal(replay.body.reason,"ORIGINAL_USED_OR_CLAIM_UNCERTAIN_NO_REPOST");
 assert.equal(posted.length,3,"a replay must not post more than three times");
 assert.equal(claims,3,"no second provider claims after global source conflict");
});

test("five SNS captions are distinct, safe and accurate to each destination",()=>{
 const video={...manifest.videos[0],slot};
 const networks=["instagram","facebook","threads","tiktok","youtube"];
 const copies=networks.map(network=>channelCaption(network,video));
 assert.equal(new Set(copies).size,5,"do not reuse generic copy across networks");
 for(const [index,network] of networks.entries()){
  const text=copies[index];
  assert.match(text,/운보다/);
  assert.match(text,/무료 사주/);
  assert.doesNotMatch(text,/#생활꿀팁/);
  assert.match(text,/#자기이해/);
  const body=postBody(network,"verified-mp4-media-123",video);
  assert.equal(body.text,text);
  assert.equal(body.providers[0].network,network);
  assert.equal(body.autoPublish,true);
  assert.equal(body.draft,false);
 }
 for(const network of ["facebook","threads"]){
  const text=channelCaption(network,video);
  assert.match(text,new RegExp("https://unboda\\.kr/guest-saju\\?utm_source="+network));
  assert.match(text,/utm_medium=social/);
  assert.match(text,/utm_campaign=saju_video_self_understanding/);
 }
 for(const network of ["instagram","tiktok","youtube"]){
  const text=channelCaption(network,video);
  assert.match(text,/프로필/);
  assert.doesNotMatch(text,/https:\/\//,"nonclickable shortform captions must not promise a direct URL");
 }
 assert.match(videoTitle("youtube",video),/#Shorts/);
 assert.equal(postBody("youtube","verified-mp4",video).youtubeData.title,videoTitle("youtube",video));
 assert.equal(postBody("tiktok","verified-mp4",video).tiktokData.privacyOption,"PUBLIC_TO_EVERYONE");
 assert.equal([...(channelCaption("threads",video))].length<=450,true);
});

test("channel copy distinguishes four original saju story families",()=>{
 const original=manifest.videos.map(video=>channelCaption("instagram",{...video,slot}));
 assert.equal(new Set(original).size,4);
 for(const [index,tag] of ["#자기이해","#직장운","#궁합","#재물운"].entries())
  assert(original[index].includes(tag));
});

test("bad topic and oversized Threads captions fail closed before media normalization",async()=>{
 const video={...manifest.videos[0],slot};
 assert.throws(()=>channelCaption("instagram",{...video,sajuCategory:"fake"}),/UNVERIFIED_NETWORK/);
 assert.throws(()=>channelCaption("threads",{...video,caption:"사주 ".repeat(250)}),/NETWORK_CAPTION_NOT_WITHIN_SAFE_LIMIT/);
 let calls=0;
 const blocked=await runVideoPublishCron({
  now,env:{...env,SOCIAL_VIDEO_NETWORKS:"instagram"},
  fetcher:async(url)=>{
   calls++;
   if(url.includes("/releases/tags/"))return reply(metadata);
   if(url.endsWith("/manifest.json")){
    const bad=JSON.parse(JSON.stringify(manifest));
    bad.videos[0].caption="사주 ".repeat(350)+" 운보다 무료 사주 조회";
    return reply(bad);
   }
   if(url.endsWith(".mp4"))return reply(Buffer.from(goodMp4));
   throw Error("Unapproved network post must never be written");
  },
  reserveSlot:async()=>({state:"FIRST_ATOMIC_CLAIM_GRANTED"})
 });
 assert.notEqual(blocked.http,200);
});

test("four content formats use distinct direct-link campaign IDs for Facebook and Threads",()=>{
 const video={...manifest.videos[0],slot};
 for(const network of ["facebook","threads"]){
  const campaigns=new Set();
  for(const editorialFormat of ["curiosity","empathy","service_demo","difference"]){
   const copy=channelCaption(network,{...video,editorialFormat});
   assert(copy.includes("https://unboda.kr/guest-saju?utm_source="+network));
   assert(copy.includes("utm_campaign=saju_video_self_understanding_"+editorialFormat));
   campaigns.add(copy.split("utm_campaign=")[1].split(/\s/)[0]);
  }
  assert.equal(campaigns.size,4);
  assert(channelCaption(network,video).includes("saju_video_self_understanding_legacy_lifestyle"));
 }
 assert.throws(()=>channelCaption("facebook",{...video,editorialFormat:"unsafe format"}),/UNREVIEWED_SOCIAL_CONTENT_FORMAT/);
});

test("concurrent same-slot requests normalize and POST at most once",async()=>{
 const m=fetcherFactory();let claimed=false;
 const reserveSlot=async()=>{if(claimed)return {state:"PREVIOUS_OR_UNCERTAIN_ATOMIC_CLAIM_NO_RETRY"};claimed=true;return {state:"FIRST_ATOMIC_CLAIM_GRANTED"}};
 const results=await Promise.all([1,2].map(()=>runVideoPublishCron({now,fetcher:m.fetcher,env,reserveSlot})));
 assert.equal(results.filter(r=>r.body.scheduledCount===1).length,1);
 assert.equal(m.calls.filter(x=>new URL(x.url).pathname==="/api/actions/normalize/image/url").length,1);
 assert.equal(m.calls.filter(x=>x.method==="POST").length,1);
});
test("an uncertain normalization cannot be retried automatically",async()=>{
 const m=fetcherFactory({noMediaId:true});let claimed=false;
 const reserveSlot=async()=>{if(claimed)return {state:"PREVIOUS_OR_UNCERTAIN_ATOMIC_CLAIM_NO_RETRY"};claimed=true;return {state:"FIRST_ATOMIC_CLAIM_GRANTED"}};
 const first=await runVideoPublishCron({now,fetcher:m.fetcher,env,reserveSlot});
 const again=await runVideoPublishCron({now,fetcher:m.fetcher,env,reserveSlot});
 assert.equal(first.http,207);assert.equal(again.http,207);
 assert.equal(first.body.providerResults[0].doNotBlindlyRetry,true);
 assert.equal(m.calls.filter(x=>new URL(x.url).pathname==="/api/actions/normalize/image/url").length,1);
 assert.equal(m.calls.filter(x=>x.method==="POST").length,0);
});
test("a different MP4 is not success even with a pending post",async()=>{
 const m=fetcherFactory({wrongMedia:true,normalizedUrl:true});
 const r=await runVideoPublishCron({now,fetcher:m.fetcher,env,reserveSlot:async()=>({state:"FIRST_ATOMIC_CLAIM_GRANTED"})});
 assert.equal(r.http,207);assert.equal(r.body.scheduledCount,0);
 assert.equal(m.calls.filter(x=>x.method==="DELETE").length,1);
});
test("wrong post identity or unknown provider state must never delete",async()=>{
 for(const flags of [{wrongPostId:true},{unexpectedStatus:true}]){
  const m=fetcherFactory(flags);
  const r=await runVideoPublishCron({now,fetcher:m.fetcher,env,reserveSlot:async()=>({state:"FIRST_ATOMIC_CLAIM_GRANTED"})});
  assert.equal(r.http,207);assert.equal(r.body.scheduledCount,0);
  assert.equal(m.calls.filter(x=>x.method==="DELETE").length,0);
 }
});

test("fixed Instagram refuses to run without a durable original claim",async()=>{
 const m=fetcherFactory();
 const r=await runWithClaims({now,fetcher:m.fetcher,env,reserveSlot:async()=>({state:"FIRST_ATOMIC_CLAIM_GRANTED"})});
 assert.equal(r.http,503);assert.equal(r.body.reason,"VIDEO_ORIGINAL_AND_SLOT_CLAIMS_NOT_CONNECTED");
 assert.equal(m.calls.length,0);
});
test("fixed Instagram cannot use an original already reserved for another slot",async()=>{
 const m=fetcherFactory();let sourceClaims=0,slotClaims=0;
 const reserveSource=async args=>{
  assert.equal(args.sourceSha256,sha);sourceClaims++;
  return {state:"ORIGINAL_USED_OR_CLAIM_UNCERTAIN_NO_RETRY"};
 };
 const r=await runWithClaims({now,fetcher:m.fetcher,env,reserveSource,reserveSlot:async()=>{slotClaims++;return {state:"FIRST_ATOMIC_CLAIM_GRANTED"}}});
 assert.equal(r.http,503);assert.equal(r.body.reason,"ORIGINAL_USED_OR_CLAIM_UNCERTAIN_NO_REPOST");
 assert.equal(sourceClaims,1);assert.equal(slotClaims,0);
 assert.equal(m.calls.filter(x=>new URL(x.url).pathname==="/api/actions/normalize/image/url").length,0);
 assert.equal(m.calls.filter(x=>x.method==="POST").length,0);
});


test("everyday teacher preview preserves copy, blocks ads, jargon and any live scheduling",()=>{
 const {previewTeacherEverydayCaption}=require("../lib/video-publisher.cjs");
 const v={editorialFormat:"teacher_everyday",reviewOnly:true,publicationAllowed:false,dmAllowed:false,category:"money",commentKeyword:"돈",title:"돈 잘 벌어도 왜 안 모일까?",narration:["돈 잘 벌어도 왜 안 모일까?","돈이 생기면 더 벌 기회부터 찾는 사람이 있어요.","반대로 월급날 저축부터 떼어 놓는 사람도 있죠. 쓰는 순서가 다른 거예요.","나는 어느 쪽일까요? 내 돈 관리 방식이 궁금하면 댓글에 '돈' 남겨 주세요."]};
 const p=previewTeacherEverydayCaption(v);assert.equal(p.text,v.narration.join("\n\n")+"\n\nAI 생성 영상");assert.equal(p.publicationAllowed,false);assert.equal(p.dmAllowed,false);
 for(const bad of [{...v,publicationAllowed:true},{...v,dmAllowed:true},{...v,commentKeyword:"재물운"},{...v,narration:[...v.narration.slice(0,3),"운보다 무료 사주 댓글에 '돈' 남겨 주세요."]}])assert.throws(()=>previewTeacherEverydayCaption(bad),/TEACHER_COPY_REVIEW_BLOCKED/);
 assert.throws(()=>channelCaption("instagram",v),/TEACHER_PRIVATE_SOURCE_NOT_RELEASED/);
 assert.throws(()=>postBody("instagram","fixture-media",{...v,slot}),/TEACHER_PRIVATE_SOURCE_NOT_RELEASED/);
});

test("V3 reuses global source hash claim, no duplicate across slots or legacy source tags",async()=>{
 const records=new Map();let writes=0;
 const put=async(path,body,opts)=>{assert.equal(opts.allowOverwrite,false);if(records.has(path))throw Error("exists");records.set(path,JSON.parse(body));writes++;return {pathname:path,url:"https://fixture.example/"+path}};
 const token="FIXTURE_ONLY_BLOB_TOKEN_0123456789";
 const reserveSource=makeSourceClaim({put,token}),reserveSlot=makeVideoClaim({put,token});
 const v3={brandId:"7377653",sourceTag:"teacher-v3-01",sourceSha256:"b2c75f4c1aeae6250c3d0452705bd011d8e2191fa757761b489174566c1f0329",slotUtc:"2026-12-12T03:00:00.000Z"};
 assert.equal((await reserveSource({...v3,sourceSha256:"a".repeat(64)})).state,"INVALID_DURABLE_SOURCE_CLAIM");
 assert.equal((await reserveSlot({...v3,network:"facebook"})).state,"INVALID_DURABLE_CLAIM");
 const first=await reserveSource(v3);assert.equal(first.state,"FIRST_ORIGINAL_CLAIM_GRANTED");
 assert.equal(first.pathname,"unboda-social/source-claims/"+v3.sourceSha256+".json");
 assert.equal((await reserveSource({...v3,slotUtc:"2026-12-13T03:00:00.000Z"})).state,"ORIGINAL_USED_OR_CLAIM_UNCERTAIN_NO_RETRY");
 assert.equal((await reserveSource({...v3,sourceTag:"unboda-saju-shorts-20261212"})).state,"ORIGINAL_USED_OR_CLAIM_UNCERTAIN_NO_RETRY");
 assert.equal((await reserveSlot({...v3,network:"instagram"})).state,"FIRST_ATOMIC_CLAIM_GRANTED");
 assert.equal((await reserveSlot({...v3,network:"instagram"})).state,"PREVIOUS_OR_UNCERTAIN_ATOMIC_CLAIM_NO_RETRY");
 assert.equal(writes,2);
});
