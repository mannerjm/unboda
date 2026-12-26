// One-shot recovery transport: an existing private bucket, one fixed object,
// no upsert, no public video or broad key in the CPU-model steps.
import {checkConfig} from "./archive-teacher-review.mjs";
import {readFileSync,writeFileSync,lstatSync,unlinkSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";
import {createHash} from "node:crypto";
const ORIGIN="https://xdiitqyysmhicjcytckm.supabase.co";
const ROOT=ORIGIN+"/storage/v1";
const BUCKET="unboda-social-private-review";
const VARIANT=process.env.TEACHER_REVIEW_VARIANT??"v1";
function reviewObjectKey(variant){
 const episode=({"v1":"teacher-v1-01","v2":"teacher-v2-01","v3":"teacher-v3-01","v3-02":"teacher-v3-02","v3-03":"teacher-v3-03","v3-04":"teacher-v3-04"})[variant];
 if(!Object.hasOwn({"v1":1,"v2":1,"v3":1,"v3-02":1,"v3-03":1,"v3-04":1},variant))throw Error("UNAPPROVED_REVIEW_VARIANT");
 return "teacher-recovery/"+episode+".mp4";
}
const KEY=reviewObjectKey(VARIANT);
const ADDITIONAL=["v3-02","v3-03","v3-04"].includes(VARIANT);
const EPISODE=KEY.split("/")[1].replace(/\.mp4$/,"");
const OLD="d8c3fe22fd7aad3fb42abce3e83cc7123eb7864bdae3ed2fe8c149dc91bdace7";
const MAX=45000000;
const HASH=b=>createHash("sha256").update(b).digest("hex");
const signPath="/object/upload/sign/"+BUCKET+"/"+KEY;
const tokenPath=process.env.RUNNER_TEMP+(ADDITIONAL?"/"+EPISODE+"-private-upload.url":"/teacher-private-upload.url");
function need(ok,reason){if(!ok)throw Error(reason)}
// No new storage operation is admitted until the exact source and a separately
// recorded one-render authorization are present. A storage path is not approval.
function validateAdditionalTransfer(episode,portraitSha,authorization){
 need(authorization?.episodeId===episode&&authorization.sourceSha256===portraitSha&&
   authorization.objectKey===reviewObjectKey(episode.replace("teacher-",""))&&
   authorization.privateRenderCount===1&&authorization.maxBytes===MAX&&
   authorization.privateOnly===true&&authorization.paidGenerationAllowed===false&&
   authorization.publicationAllowed===false&&authorization.dmAllowed===false&&
   typeof authorization.ownerApprovalEvidence==="string"&&authorization.ownerApprovalEvidence.trim().length>0,
   "ADDITIONAL_PRIVATE_RENDER_NOT_AUTHORIZED");
}
async function checkAdditionalTransfer({requireLocalSource=false}={}){
 if(!ADDITIONAL)return;
 const {buildAdditionalV3Review,buildV3LaunchDayReview,validateAdditionalPortrait}=await import("./generate.mjs");
 const record=JSON.parse(readFileSync(new URL("./v3-release-review.json",import.meta.url),"utf8"));
 const readiness=record.publicationPreparation?.firstDayPlan?.portraitSourceReadiness;
 const entry=buildV3LaunchDayReview().entries.find(x=>x.id===EPISODE);
 const source=validateAdditionalPortrait(entry,readiness?.approvedSources?.[EPISODE]);
 validateAdditionalTransfer(EPISODE,source.sha256,readiness?.privateRenderAuthorizations?.[EPISODE]);
 if(requireLocalSource)need(buildAdditionalV3Review(EPISODE).reviewPortrait.sha256===source.sha256,"LOCAL_PORTRAIT_MISMATCH");
 return source;
}
// Supabase bytea is returned as a hex string by PostgREST. Require the exact
// four immutable source parts, bound to the episode and original PNG digest.
function assembleStagedPortrait(rows,episode,source){
 need(Array.isArray(rows)&&rows.length===4&&source.bytes<=3000000,"STAGED_PORTRAIT_CHUNK_COUNT");
 const parts=rows.map((row,i)=>{
  need(row?.episode_id===episode&&row.source_sha256===source.sha256&&row.chunk_index===i&&
   typeof row.payload==="string"&&/^\\x[0-9a-f]+$/.test(row.payload)&&row.payload.length%2===0,"STAGED_PORTRAIT_CHUNK_INVALID");
  const bytes=Buffer.from(row.payload.slice(2),"hex");
  need(bytes.length===(i<3?786432:source.bytes-3*786432),"STAGED_PORTRAIT_CHUNK_SIZE");
  return bytes;
 });
 const b=Buffer.concat(parts);
 need(b.length===source.bytes&&HASH(b)===source.sha256&&b.subarray(0,8).toString("hex")==="89504e470d0a1a0a"&&
  b.subarray(12,16).toString()==="IHDR"&&b.readUInt32BE(16)===1024&&b.readUInt32BE(20)===1536,"STAGED_PORTRAIT_HASH_OR_FORMAT");
 return b;
}
async function readStagedPortraitBytes(source,episode){
 const {cap}=checkConfig(process.env);
 need(/^teacher-v3-0[2-9]$/.test(episode)&&cap===MAX&&source.bytes>2359296&&source.bytes<=3000000,"STAGED_PORTRAIT_CONFIGURATION");
 const url=new URL(ORIGIN+"/rest/v1/unboda_teacher_private_portrait_chunks");
 url.searchParams.set("episode_id","eq."+episode);
 url.searchParams.set("source_sha256","eq."+source.sha256);
 url.searchParams.set("select","episode_id,source_sha256,chunk_index,payload");
 url.searchParams.set("order","chunk_index.asc");url.searchParams.set("limit","5");
 const response=await fetch(url,{headers:{...authHeaders(process.env.UNBODA_STAGING_SERVICE_ROLE_KEY),"Cache-Control":"no-store"},redirect:"error",signal:AbortSignal.timeout(45000)});
 need(response.ok&&response.body,"STAGED_PORTRAIT_READ_HTTP_"+response.status);
 const limit=2*source.bytes+16384;
 const declared=Number(response.headers.get("content-length")??0);
 need(declared===0||declared<=limit,"STAGED_PORTRAIT_RESPONSE_CAP");
 const reader=response.body.getReader();let size=0;const chunks=[];
 for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit){await reader.cancel();throw Error("STAGED_PORTRAIT_RESPONSE_CAP")}chunks.push(Buffer.from(value))}
 const rows=JSON.parse(Buffer.concat(chunks).toString("utf8"));
 return assembleStagedPortrait(rows,episode,source);
}
async function fetchStagedPortrait(source,episode=EPISODE){
 // Preserve the original render allowlist. Expansion candidates are readback only.
 need(/^teacher-v3-0[234]$/.test(episode),"STAGED_PORTRAIT_RENDER_SCOPE");
 const bytes=await readStagedPortraitBytes(source,episode);
 const file=fileURLToPath(new URL("./"+source.path,import.meta.url));
 // This path is fixed by the canonical plan. Never overwrite a checkout file.
 writeFileSync(file,bytes,{mode:0o600,flag:"wx"});
 console.log(JSON.stringify({state:"STAGED_PORTRAIT_EXACT_BYTES_VERIFIED",episodeId:episode,sha256:source.sha256,bytes:bytes.length,publicationAllowed:false}));
}
function signed(value,expectedPath=signPath){
 const u=new URL(value);
 need(u.origin===ORIGIN&&u.pathname==="/storage/v1"+expectedPath&&
   !u.username&&!u.password&&!u.hash&&u.searchParams.getAll("token").length===1&&
   !!u.searchParams.get("token")&&[...u.searchParams.keys()].every(k=>k==="token"),"INVALID_SCOPED_UPLOAD_URL");
 return u;
}
function authHeaders(key){
 // New opaque Supabase secret keys belong in apikey, not Bearer.
 // Legacy service_role JWTs retain the Bearer header; reject public keys.
 if(/^sb_secret_[A-Za-z0-9_-]+$/.test(key))return {apikey:key};
 if(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key)){
  let claims;
  try{claims=JSON.parse(Buffer.from(key.split(".")[1],"base64url").toString("utf8"))}catch{throw Error("INVALID_LEGACY_KEY_FORMAT")}
  need(claims.role==="service_role"&&claims.ref==="xdiitqyysmhicjcytckm","LEGACY_KEY_ROLE_OR_PROJECT_MISMATCH");
  return {apikey:key,Authorization:"Bearer "+key};
 }
 throw Error("STAGING_SECRET_KEY_TYPE_UNSUPPORTED");
}
async function config(){
 const {cap}=checkConfig(process.env);
 need(cap===MAX,"EXACT_APPROVED_CAP_REQUIRED");
 const secret=process.env.UNBODA_STAGING_SERVICE_ROLE_KEY;
 const request=async(path,init={})=>fetch(ROOT+path,{...init,
  headers:{...authHeaders(secret),...init.headers},redirect:"error",signal:AbortSignal.timeout(45000)});
 const b=await request("/bucket/"+BUCKET);
 need(b.ok,"STAGING_BUCKET_AUTHENTICATION_HTTP_"+b.status);
 const info=await b.json();
 need(info.id===BUCKET&&info.public===false&&info.file_size_limit===MAX&&info.allowed_mime_types?.includes("video/mp4"),"PRIVATE_BUCKET_POLICY_CHANGED");
 return {request};
}
async function noObject(request,prefix,name){
 const r=await request("/object/list/"+BUCKET,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({prefix,search:name,limit:100,offset:0})});
 need(r.ok,"EXISTING_OBJECT_LOOKUP_FAILED");
 const list=await r.json();
 need(Array.isArray(list)&&list.length<100,"EXISTING_OBJECT_LOOKUP_INCOMPLETE");
 need(!list.some(x=>x.name===name),"EXISTING_REVIEW_FOUND_DO_NOT_RENDER");
}

 // Reuse the tested credential, bucket, non-overwrite and staged source helpers.
export async function fetchRecurringPortrait(entry){
 const {verifyReservedEditorial}=await import("./recurring-private-plan.mjs");
 const p=verifyReservedEditorial(entry).entry.portrait;
 if(p.sourceEpisodeId==="teacher-v3-01")return;
 if(p.sourceStorage==="staging-private-expansion-portrait-chunks"){
  const {nineExpansionPortraitSource}=await import("./nine-recurring-runtime.mjs");
  const source=nineExpansionPortraitSource(p),file=fileURLToPath(new URL("./"+source.path,import.meta.url));
  try{nineExpansionPortraitSource(p,true);return}catch(e){if(e.code!=="ENOENT")throw e}
  const bytes=await readStagedPortraitBytes(source,p.sourceEpisodeId);
  writeFileSync(file,bytes,{mode:0o600,flag:"wx"});
  nineExpansionPortraitSource(p,true);
  console.log(JSON.stringify({state:"RECURRING_EXPANSION_EXACT_PORTRAIT_BYTES_READY",episodeId:p.sourceEpisodeId,sha256:p.sha256,bytes:bytes.length,publicationAllowed:false}));
  return;
 }
 const {buildV3LaunchDayReview,validateAdditionalPortrait}=await import("./generate.mjs");
 const record=JSON.parse(readFileSync(new URL("./v3-release-review.json",import.meta.url),"utf8"));
 const source=validateAdditionalPortrait(buildV3LaunchDayReview().entries.find(x=>x.id===p.sourceEpisodeId),
 record.publicationPreparation.firstDayPlan.portraitSourceReadiness.approvedSources[p.sourceEpisodeId]);
 need(source.sha256===p.sha256,"RECURRING_SOURCE_DRIFT");
 // Reuse an exact local source if already present. Never overwrite or re-fetch it.
 const file=fileURLToPath(new URL("./"+source.path,import.meta.url));
 try{
  const st=lstatSync(file);
  need(st.isFile()&&!st.isSymbolicLink()&&st.size===source.bytes&&HASH(readFileSync(file))===source.sha256,"EXISTING_SOURCE_DRIFT");
  return;
 }catch(e){if(e.code!=="ENOENT")throw e;}
 await fetchStagedPortrait(source,p.sourceEpisodeId);
}
export function recurringObjectPath(key){
 need(typeof key==="string"&&/^teacher-recurring\/\d{4}-\d{2}-\d{2}\/[a-f0-9]{64}\.mp4$/.test(key),"RECURRING_OBJECT_SCOPE");
 return "/object/upload/sign/"+BUCKET+"/"+key;
}
export async function recurringStoragePreflight(key){
 const path=recurringObjectPath(key),{request}=await config();
 const i=key.lastIndexOf("/");
 await noObject(request,key.slice(0,i),key.slice(i+1));
 return {path,request};
}
export async function mintRecurringUpload(key){
 const {path,request}=await recurringStoragePreflight(key);
 const r=await request(path,{method:"POST",headers:{"Content-Type":"application/json","x-upsert":"false"},body:JSON.stringify({upsert:false})});
 need(r.ok,"SCOPED_UPLOAD_AUTHORIZATION_FAILED");
 const data=await r.json();
 return signed(typeof data.url==="string"?ROOT+data.url:"",path).toString();
}
export async function uploadRecurringOnce({key,url,file,expected}){
 const path=recurringObjectPath(key),st=lstatSync(file);
 need(st.isFile()&&!st.isSymbolicLink()&&st.size>=1024&&st.size<=MAX,"INVALID_VIDEO_SIZE");
 const b=readFileSync(file);
 need(/^[a-f0-9]{64}$/.test(expected??"")&&HASH(b)===expected&&b.subarray(4,8).toString()==="ftyp","VIDEO_HASH_OR_FORMAT_MISMATCH");
 const r=await fetch(signed(url,path),{method:"PUT",headers:{"Content-Type":"video/mp4","Cache-Control":"max-age=0","x-upsert":"false"},body:b,redirect:"error",signal:AbortSignal.timeout(120000)});
 need(r.ok,"PRIVATE_UPLOAD_UNCERTAIN_NO_AUTOMATIC_RETRY");
 return {sha256:expected,bytes:b.length,objectKey:key};
}
export async function readRecurringBack(key,expected,n){
 recurringObjectPath(key);
 need(/^[a-f0-9]{64}$/.test(expected??"")&&Number.isSafeInteger(n)&&n>=1024&&n<=MAX,"EXPECTED_MEDIA_PROOF_MISSING");
 const {request}=await config();
 const r=await request("/object/authenticated/"+BUCKET+"/"+key);
 need(r.ok&&r.body,"PRIVATE_OBJECT_READBACK_FAILED");
 const declared=Number(r.headers.get("content-length")??0);
 need(declared===0||declared===n,"READBACK_LENGTH_MISMATCH");
 let size=0;const hash=createHash("sha256"),reader=r.body.getReader();
 for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>n){await reader.cancel();throw Error("READBACK_EXCEEDS_CAP")}hash.update(value)}
 const digest=hash.digest("hex");
 need(size===n&&digest===expected,"READBACK_HASH_MISMATCH");
 return {sha256:digest,bytes:size,objectKey:key};
}
export async function recurringWorkerRpc(args){
 const {cap}=checkConfig(process.env);need(cap===MAX,"EXACT_APPROVED_CAP_REQUIRED");
 const r=await fetch(ORIGIN+"/rest/v1/rpc/unboda_teacher_recurring_worker",{method:"POST",
 headers:{...authHeaders(process.env.UNBODA_STAGING_SERVICE_ROLE_KEY),"Content-Type":"application/json","Cache-Control":"no-store"},body:JSON.stringify(args),redirect:"error",signal:AbortSignal.timeout(30000)});
 need(r.ok&&r.body,"PRIVATE_WORKER_RPC_HTTP_"+r.status);
 const bytes=await r.text();need(bytes.length<=65536,"PRIVATE_WORKER_RPC_CAP");
 return JSON.parse(bytes);
}

// Expansion candidate readback reuses the existing immutable PNG chunk transport.
 // It does not create files, modify storage, authorize rendering or publish.
const EXPANSION_EPISODES=Object.freeze({"period":"teacher-v3-05","compatibility":"teacher-v3-06","health":"teacher-v3-07","business":"teacher-v3-08","growth":"teacher-v3-09"});
export function validateExpansionReceipt(record){
 need(record?.reviewOnly===true&&record.remoteBytesVerified===true&&
  record.renderAllowed===false&&record.publicationAllowed===false&&record.dmAllowed===false&&
  record.identityVerified===false&&record.rightsVerified===false&&record.motionVerified===false&&
  record.remoteReadback?.storage==="staging-private-portrait-chunks"&&
  record.remoteReadback?.chunksPerPortrait===4&&record.remoteReadback?.verifiedCount===5&&
  record.remoteReadback?.rlsEnabled===true&&record.remoteReadback?.anonymousReadAllowed===false&&
  record.remoteReadback?.authenticatedReadAllowed===false&&record.remoteReadback?.productionDBChanged===false&&
  record.candidates?.length===5&&new Set(record.candidates.map(x=>x.category)).size===5&&
  new Set(record.candidates.map(x=>x.sha256)).size===5&&new Set(record.candidates.map(x=>x.filename)).size===5&&
  record.candidates.every(x=>Object.hasOwn(EXPANSION_EPISODES,x.category)&&x.storageEpisodeId===EXPANSION_EPISODES[x.category]&&
  x.remoteBytesVerified===true&&typeof x.sha256==="string"&&/^[a-f0-9]{64}$/.test(x.sha256)&&
  Number.isSafeInteger(x.bytes)&&x.bytes>2359296&&x.bytes<=3000000&&x.format==="PNG"&&
  Array.isArray(x.dimensions)&&x.dimensions.join(",")==="1024,1536"),"EXPANSION_RECEIPT_CONTRACT");
 return record.candidates;
}
export async function readExpansionPortraits(){
 const record=JSON.parse(readFileSync(new URL("./portrait-candidate-receipt.json",import.meta.url),"utf8"));
 const proof=[];
 for(const row of validateExpansionReceipt(record)){
  const b=await readStagedPortraitBytes(row,row.storageEpisodeId);
  proof.push({category:row.category,teacher:row.teacher,episodeId:row.storageEpisodeId,sha256:HASH(b),bytes:b.length,
   sourceStorage:"staging-private-portrait-chunks",renderAllowed:false,publicationAllowed:false,dmAllowed:false});
 }
 return {state:"EXPANSION_FIVE_PRIVATE_BYTES_VERIFIED_ONLY",proof,identityVerified:false,rightsVerified:false,
  motionVerified:false,renderAllowed:false,publicationAllowed:false,dmAllowed:false,dbReceiptRecorded:false};
}

// Short, private QA only: existing source chunks, no daily job, no full render.
// The fixed one-shot label is checked in the owner-only workflow as well.
const EXPANSION_SMOKE_LABEL="review-expansion-smoke-20261216-once";
const SMOKE_PREFIX="teacher-expansion-smoke/2026-12-16";
function expansionSmokeKey(id){
 need(/^teacher-v3-0[5-9]$/.test(id),"EXPANSION_SMOKE_ID");
 return SMOKE_PREFIX+"/"+id+".mp4";
}
function expansionSmokeRoot(){
 need(process.env.PRIVATE_BATCH==="expansion"&&process.env.PRIVATE_TRIGGER_LABEL===EXPANSION_SMOKE_LABEL&&
  process.env.GITHUB_RUN_ATTEMPT==="1"&&process.env.RUNNER_TEMP,"EXPANSION_SMOKE_NOT_AUTHORIZED");
 return resolve(process.env.RUNNER_TEMP,"recurring-private","expansion");
}
function expansionRows(){
 return validateExpansionReceipt(JSON.parse(readFileSync(new URL("./portrait-candidate-receipt.json",import.meta.url),"utf8")));
}
async function prepareExpansionSmoke(){
 const root=expansionSmokeRoot(),rows=expansionRows(),{request}=await config();
 for(const row of rows)await noObject(request,SMOKE_PREFIX,row.storageEpisodeId+".mp4");
 for(const row of rows){
  const b=await readStagedPortraitBytes(row,row.storageEpisodeId);
  writeFileSync(resolve(root,row.storageEpisodeId+".png"),b,{mode:0o600,flag:"wx"});
 }
 console.log("EXPANSION_FIVE_EXACT_PRIVATE_INPUTS_READY_NO_RENDER_CLAIMS");
}
function checkExpansionSmokeProof(proof,row,b){
 need(proof?.episodeId===row.storageEpisodeId&&proof.sourceSha256===row.sha256&&
  proof.state==="SHORT_PRIVATE_TECHNICAL_SMOKE_ONLY"&&proof.landmarks===203&&
  proof.networkBackend==="onnx"&&proof.backend==="torch-cpu"&&
  proof.voiceSpeaker==="KR"&&proof.voiceProfileVerified===false&&
  /^[a-f0-9]{64}$/.test(proof.voiceSha256??"")&&
  /^[a-f0-9]{64}$/.test(proof.voiceModelSha256??"")&&
  Number.isFinite(proof.seconds)&&proof.seconds>=2&&proof.seconds<=9&&
  proof.uniqueFrames>10&&proof.humanLipSyncReview===false&&proof.renderAllowed===false&&
  proof.publicationAllowed===false&&proof.dmAllowed===false&&
  Buffer.isBuffer(b)&&b.length>=1024&&b.length<=15000000&&b.length===proof.bytes&&
  b.subarray(4,8).toString()==="ftyp"&&HASH(b)===proof.videoSha256,"EXPANSION_SMOKE_PROOF_INVALID");
}
async function storeExpansionSmokes(){
 const root=expansionSmokeRoot(),{request}=await config(),proofs=[];
 for(const row of expansionRows()){
  const id=row.storageEpisodeId, key=expansionSmokeKey(id),dir=resolve(root,id);
  let proof;
  try{proof=JSON.parse(readFileSync(resolve(dir,"proof.json"),"utf8"));}catch(e){if(e.code==="ENOENT")continue;throw e;}
  const file=resolve(dir,"hook-motion.mp4"),st=lstatSync(file);
  need(st.isFile()&&!st.isSymbolicLink()&&st.size>=1024&&st.size<=15000000,"EXPANSION_SMOKE_FILE");
  const b=readFileSync(file);checkExpansionSmokeProof(proof,row,b);
  await noObject(request,SMOKE_PREFIX,id+".mp4");
  const path="/object/upload/sign/"+BUCKET+"/"+key;
  const sig=await request(path,{method:"POST",headers:{"Content-Type":"application/json","x-upsert":"false"},body:JSON.stringify({upsert:false})});
  need(sig.ok,"EXPANSION_SMOKE_SIGN_FAILED");
  const data=await sig.json();
  const url=signed(typeof data.url==="string"?ROOT+data.url:"",path);
  const upload=await fetch(url,{method:"PUT",headers:{"Content-Type":"video/mp4","Cache-Control":"max-age=0","x-upsert":"false"},body:b,redirect:"error",signal:AbortSignal.timeout(120000)});
  need(upload.ok,"EXPANSION_SMOKE_UPLOAD_UNCERTAIN_NO_RETRY");
  const got=await request("/object/authenticated/"+BUCKET+"/"+key);
  need(got.ok&&got.body,"EXPANSION_SMOKE_READBACK_FAILED");
  const declared=Number(got.headers.get("content-length")??0);
  need(declared===0||declared===b.length,"EXPANSION_SMOKE_READBACK_SIZE");
  const reader=got.body.getReader(),h=createHash("sha256");let n=0;
  for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>b.length){await reader.cancel();throw Error("EXPANSION_SMOKE_READBACK_CAP")}h.update(value)}
  need(n===b.length&&h.digest("hex")===proof.videoSha256,"EXPANSION_SMOKE_READBACK_HASH");
  const result={...proof,objectKey:key,privateBytesVerified:true,publicationAllowed:false,dmAllowed:false};
  proofs.push(result);console.log(JSON.stringify(result));
 }
 need(proofs.length===5,"EXPANSION_SMOKE_INCOMPLETE_NO_RETRY");
 console.log("EXPANSION_FIVE_SHORT_SMOKES_STORED_PRIVATE_ONLY");
}

// New full-length QA only. Historical short smoke objects are never touched.
async function prepareExpansionFull(){
 const {expansionFullRoot,expansionFullMetadata}=await import("./expanded-local-render-plan.mjs");
 const root=expansionFullRoot(),{row,scope}=expansionFullMetadata(),{request}=await config(),OBJECT_KEY=scope.objectKey;
 const i=OBJECT_KEY.lastIndexOf("/");
 await noObject(request,OBJECT_KEY.slice(0,i),OBJECT_KEY.slice(i+1));
 const bytes=await readStagedPortraitBytes(row,row.storageEpisodeId);
 writeFileSync(resolve(root,row.storageEpisodeId+".png"),bytes,{mode:0o600,flag:"wx"});
 console.log("EXPANSION_FULL_EXACT_INPUT_READY:"+row.storageEpisodeId);
}
async function storeExpansionFull(){
 const {expansionFullRoot,buildExpansionFullPlan}=await import("./expanded-local-render-plan.mjs");
 const root=expansionFullRoot(),plan=buildExpansionFullPlan(),OBJECT_KEY=plan.objectKey;
 const proof=JSON.parse(readFileSync(resolve(root,"technical-proof.json"),"utf8"));
 const file=resolve(root,"verified","geumun-full-review.mp4"),st=lstatSync(file),b=readFileSync(file);
 need(st.isFile()&&!st.isSymbolicLink()&&st.size>=1024&&st.size<=MAX&&b.subarray(4,8).toString()==="ftyp"&&
  proof.episodeId===plan.id&&proof.technicalReview==="passed"&&proof.artifactSha256===HASH(b)&&
  proof.humanReviewRequired===true&&proof.commercialApproval===false&&proof.publishAllowed===false,
  "EXPANSION_FULL_TECHNICAL_PROOF_REQUIRED");
 const {request}=await config(),i=OBJECT_KEY.lastIndexOf("/");
 await noObject(request,OBJECT_KEY.slice(0,i),OBJECT_KEY.slice(i+1));
 const path="/object/upload/sign/"+BUCKET+"/"+OBJECT_KEY;
 const sig=await request(path,{method:"POST",headers:{"Content-Type":"application/json","x-upsert":"false"},body:JSON.stringify({upsert:false})});
 need(sig.ok,"EXPANSION_FULL_SCOPE_SIGN_FAILED");
 const data=await sig.json(),url=signed(typeof data.url==="string"?ROOT+data.url:"",path);
 const uploaded=await fetch(url,{method:"PUT",headers:{"Content-Type":"video/mp4","Cache-Control":"max-age=0","x-upsert":"false"},body:b,redirect:"error",signal:AbortSignal.timeout(120000)});
 need(uploaded.ok,"EXPANSION_FULL_UPLOAD_UNCERTAIN_NO_RETRY");
 const got=await request("/object/authenticated/"+BUCKET+"/"+OBJECT_KEY);
 need(got.ok&&got.body,"EXPANSION_FULL_READBACK_FAILED");
 const declared=Number(got.headers.get("content-length")??0);
 need(declared===0||declared===b.length,"EXPANSION_FULL_READBACK_LENGTH");
 const reader=got.body.getReader(),h=createHash("sha256");let size=0;
 for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>b.length){await reader.cancel();throw Error("EXPANSION_FULL_READBACK_CAP")}h.update(value)}
 const digest=h.digest("hex");
 need(size===b.length&&digest===proof.artifactSha256,"EXPANSION_FULL_READBACK_HASH");
 console.log(JSON.stringify({state:"EXPANSION_FULL_PRIVATE_MP4_VERIFIED",teacher:plan.teacher,candidateId:plan.id,category:plan.category,productId:plan.productId,landingPath:plan.landingPath,commentKeyword:plan.commentKeywordFuture,objectKey:OBJECT_KEY,sourceSha256:plan.reviewPortrait.sha256,voice:plan.voice,technicalProof:proof,bytes:size,readbackSha256:digest,humanReviewRequired:true,publicationAllowed:false,dmAllowed:false,reservationAllowed:false}));
}

// Authenticated GET only; exact original MP4s and a 5 MB aggregate ceiling.
// A dedicated one-shot review job encrypts them before any artifact transfer.
export async function readExactExpansionOriginal(c,request){
 need(c.objectKey===expansionSmokeKey(c.episodeId)&&Number.isSafeInteger(c.bytes)&&c.bytes>=1024&&c.bytes<=1000000&&/^[a-f0-9]{64}$/.test(c.videoSha256),"EXPANSION_REVIEW_SCOPE");
 const got=await request("/object/authenticated/"+BUCKET+"/"+c.objectKey,{method:"GET",headers:{"Cache-Control":"no-store"}});
 need(got.ok&&got.body,"EXPANSION_REVIEW_READ_FAILED");
 const declared=Number(got.headers.get("content-length")??0);
 need(declared===0||declared===c.bytes,"EXPANSION_REVIEW_READ_SIZE");
 const reader=got.body.getReader(),parts=[];let n=0;
 for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>c.bytes){await reader.cancel();throw Error("EXPANSION_REVIEW_READ_CAP")}parts.push(Buffer.from(value))}
 const b=Buffer.concat(parts);
 need(b.length===c.bytes&&HASH(b)===c.videoSha256&&b.subarray(4,8).toString()==="ftyp","EXPANSION_REVIEW_HASH_OR_FORMAT");
 return b;
}
async function readExpansionOriginals(){
 const {validateManifest}=await import("./expanded-voice-review.mjs");
 const candidates=validateManifest();
 need(process.env.EXPANSION_REVIEW_APPROVAL==="EXACT_FIVE_STORED_SMOKES_ENCRYPTED_OWNER_REVIEW_ONLY"&&process.env.RUNNER_TEMP&&candidates.reduce((n,c)=>n+c.bytes,0)<5000000,"EXPANSION_REVIEW_APPROVAL");
 const root=resolve(process.env.RUNNER_TEMP,"expansion-existing-originals");
 const st=lstatSync(root);
 need(st.isDirectory()&&!st.isSymbolicLink(),"EXPANSION_REVIEW_DIRECTORY");
 const {request}=await config();
 const files=[];
 for(const c of candidates){
  const b=await readExactExpansionOriginal(c,request);
  files.push({c,b});
 }
 // Only write once all five originals independently hash-match.
 for(const {c,b} of files)writeFileSync(resolve(root,c.episodeId+".mp4"),b,{mode:0o600,flag:"wx"});
 console.log("EXACT_FIVE_ORIGINALS_VERIFIED_PRIVATE_RUNNER_ONLY");
}
async function main(){
 const mode=process.argv[2];
 if(mode==="read-expansion-originals"){await readExpansionOriginals();return;}
 if(mode==="prepare-expansion-full"){await prepareExpansionFull();return;}
 if(mode==="store-expansion-full"){await storeExpansionFull();return;}
 if(mode==="prepare-expansion-smoke"){await prepareExpansionSmoke();return;}
 if(mode==="store-expansion-smokes"){await storeExpansionSmokes();return;}
 if(mode==="verify-expansion-portraits"){console.log(JSON.stringify(await readExpansionPortraits()));return;}
 if(mode==="fetch-staged-portrait"){
  need(ADDITIONAL,"ADDITIONAL_TRANSFER_MODE_BLOCKED");
  await fetchStagedPortrait(await checkAdditionalTransfer());
  return;
 }
 if(ADDITIONAL&&mode!=="self-test"){
  need(["prepare","upload","readback","review-download"].includes(mode),"ADDITIONAL_TRANSFER_MODE_BLOCKED");
  await checkAdditionalTransfer({requireLocalSource:mode==="prepare"||mode==="upload"});
 }
 if(mode==="prepare"){
  const {request}=await config();
  await noObject(request,"teacher-recovery",KEY.split("/")[1]);
  if(VARIANT==="v1")await noObject(request,"qa",OLD+".mp4");
  const r=await request(signPath,{method:"POST",headers:{"Content-Type":"application/json","x-upsert":"false"},body:"{}"});
  need(r.ok,"SCOPED_UPLOAD_AUTHORIZATION_FAILED");
  const data=await r.json();
  const url=signed(typeof data.url==="string"?ROOT+data.url:"");
  writeFileSync(tokenPath,url.toString(),{mode:0o600,flag:"wx"});
  console.log("PRIVATE_STORAGE_PREFLIGHT_OK — single object authorization, no bytes uploaded");
 }else if(mode==="upload"){
  const file=process.argv[3],expected=process.env.EXPECTED_VIDEO_SHA;
  const st=lstatSync(file);
  need(st.isFile()&&!st.isSymbolicLink()&&st.size>=1024&&st.size<=MAX,"INVALID_VIDEO_SIZE");
  const b=readFileSync(file);
  need(/^[a-f0-9]{64}$/.test(expected??"")&&HASH(b)===expected&&b.subarray(4,8).toString()==="ftyp","VIDEO_HASH_OR_FORMAT_MISMATCH");
  const url=signed(readFileSync(tokenPath,"utf8"));
  unlinkSync(tokenPath);
  const r=await fetch(url,{method:"PUT",headers:{"Content-Type":"video/mp4","Cache-Control":"max-age=0","x-upsert":"false"},body:b,redirect:"error",signal:AbortSignal.timeout(120000)});
  need(r.ok,"PRIVATE_UPLOAD_UNCERTAIN_NO_AUTOMATIC_RETRY");
  console.log(JSON.stringify({state:"PRIVATE_UPLOAD_ACKNOWLEDGED_READBACK_REQUIRED",sha256:expected,bytes:b.length,objectKey:KEY,publishAllowed:false}));
 }else if(mode==="readback"||mode==="review-download"){
  const expected=process.env.EXPECTED_VIDEO_SHA,n=Number(process.env.EXPECTED_VIDEO_BYTES);
  need(/^[a-f0-9]{64}$/.test(expected??"")&&Number.isSafeInteger(n)&&n>=1024&&n<=MAX,"EXPECTED_MEDIA_PROOF_MISSING");
  const {request}=await config();
  const r=await request("/object/authenticated/"+BUCKET+"/"+KEY);
  need(r.ok,"PRIVATE_OBJECT_READBACK_FAILED");
  const declared=Number(r.headers.get("content-length")??0);
  need(declared===0||declared===n,"READBACK_LENGTH_MISMATCH");
  let size=0;const hash=createHash("sha256"),chunks=[];
  const reader=r.body.getReader();
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;need(size<=n,"READBACK_EXCEEDS_CAP");hash.update(value);if(mode==="review-download")chunks.push(Buffer.from(value))}
  need(size===n&&hash.digest("hex")===expected,"READBACK_HASH_MISMATCH");
  // Private runner file only, never an artifact, URL or second Storage object.
  if(mode==="review-download")writeFileSync(process.env.RUNNER_TEMP+(ADDITIONAL?"/"+EPISODE+"-stored-review.mp4":"/teacher-stored-review.mp4"),Buffer.concat(chunks),{mode:0o600,flag:"wx"});
  console.log(JSON.stringify({state:"PRIVATE_RECOVERY_MP4_READBACK_VERIFIED",objectKey:KEY,sha256:expected,bytes:size,publicationAllowed:false,commercialApproval:false,humanReviewRequired:true,dbReceiptRecorded:false}));
 }else if(mode==="handoff-preflight"||mode==="metricool-draft-once"){
  const draftMode=mode==="metricool-draft-once";
  // Verify the exact approved source through a short-lived signed GET URL.
  // No URL leaves this trusted runner; no Metricool request, file or upload.
  const a=JSON.parse(readFileSync(new URL("./v3-release-review.json",import.meta.url),"utf8"));
  const p=a.publicationPreparation,s=a.artifact;
  need(VARIANT==="v3"&&a.episodeId==="teacher-v3-01"&&
   a.gates.ownerAudioVisualApproval==="approved_by_owner"&&
   a.gates.commercialRights==="evidence_verified_for_declared_components"&&
   a.publicationAllowed===false&&a.dmAllowed===false&&
   p?.state==="READY_FOR_PRIVATE_SOURCE_HANDOFF_REVIEW"&&p.publicationAuthorized===false&&p.mediaTransferAuthorized===draftMode&&
   p.firstPilotCount===1&&p.brandId==="7377653"&&p.network==="instagram"&&p.format==="REEL"&&p.aiGenerated===true&&
   s.bucket===BUCKET&&s.objectKey===KEY&&s.sha256==="b2c75f4c1aeae6250c3d0452705bd011d8e2191fa757761b489174566c1f0329"&&s.bytes===3079571&&
   p.idempotencyKey==="instagram:"+s.sha256&&p.source?.sha256===s.sha256&&p.source?.bytes===s.bytes&&p.source?.bucket===BUCKET&&p.source?.objectKey===KEY&&p.source?.publicUrl===null,
   "HANDOFF_APPROVAL_MISMATCH");
  const verifySource=async()=>{
  const {request}=await config();
  const path="/object/sign/"+BUCKET+"/"+KEY;
  // Only a 60-second object-scoped bearer URL, never logged or persisted.
  const result=await request(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({expiresIn:60})});
  need(result.ok,"SIGNED_READ_REQUEST_FAILED");
  const data=await result.json(),raw=data.signedURL;
  need(typeof raw==="string"&&raw.startsWith(path+"?"),"SIGNED_READ_RESPONSE_INVALID");
  const u=new URL(ROOT+raw);
  need(u.origin===ORIGIN&&u.pathname==="/storage/v1"+path&&!u.username&&!u.password&&!u.hash&&u.searchParams.getAll("token").length===1&&!!u.searchParams.get("token")&&[...u.searchParams.keys()].every(k=>k==="token"),"SIGNED_READ_SCOPE_INVALID");
  const r=await fetch(u,{method:"GET",headers:{"Cache-Control":"no-store"},redirect:"error",signal:AbortSignal.timeout(20000)});
  need(r.ok&&r.body&&r.headers.get("content-type")?.split(";")[0]==="video/mp4","SIGNED_READ_NOT_MP4");
  const declared=Number(r.headers.get("content-length")??0);
  need(declared===0||declared===s.bytes,"SIGNED_READ_LENGTH_MISMATCH");
  let n=0;const h=createHash("sha256"),reader=r.body.getReader();
  for(;;){const {done,value}=await reader.read();if(done)break;n+=value.length;if(n>s.bytes){await reader.cancel();throw Error("SIGNED_READ_CAP_EXCEEDED")}h.update(value)}
  need(n===s.bytes&&h.digest("hex")===s.sha256,"SIGNED_READ_HASH_MISMATCH");
  return u;
  };
  if(!draftMode){
    await verifySource();
    console.log(JSON.stringify({state:"V3_SCOPED_SIGNED_SOURCE_VERIFIED",sha256:s.sha256,bytes:s.bytes,expiresInSeconds:60,metricoolRequests:0,uploads:0,publicationAllowed:false,dmAllowed:false}));
  }else{
    // Existing provider credential and existing worker's exact store ONLY.
    // No production deployment or secret export.
    const token=process.env.METRICOOL_API_TOKEN,blob=process.env.BLOB_READ_WRITE_TOKEN;
    need(typeof token==="string"&&token.length>20,"METRICOOL_RUNNER_TOKEN_MISSING");
    need(typeof blob==="string"&&/^vercel_blob_rw_sZIpaZHuVwOcsb69_[A-Za-z0-9_-]+$/.test(blob),"EXISTING_WORKER_BLOB_TOKEN_MISSING_OR_WRONG_STORE");
    const {createRequire}=await import("node:module");
    const dir=process.env.RUNNER_TEMP+"/v3-existing-worker-claims";
    const req=createRequire(dir+"/video-claim.cjs");
    const {put}=req("@vercel/blob");
    const {makeSourceClaim,makeVideoClaim}=req("./video-claim.cjs");
    const {createOneDraft}=await import("./metricool-draft-once.mjs");
    const receipt=await createOneDraft({approval:a,token,claimSource:makeSourceClaim({put,token:blob}),claimSlot:makeVideoClaim({put,token:blob}),verifySource,audit:x=>console.log(JSON.stringify(x))});
    console.log(JSON.stringify(receipt));
  }
 }else if(mode==="self-test"){
  const assert=(await import("node:assert/strict")).default;
  const sampleLegacy="e30."+Buffer.from(JSON.stringify({role:"service_role",ref:"xdiitqyysmhicjcytckm"})).toString("base64url")+".mock";
  assert.deepEqual(authHeaders("sb_secret_mock"),{apikey:"sb_secret_mock"});
  assert.equal(authHeaders(sampleLegacy).Authorization,"Bearer "+sampleLegacy);
  assert.throws(()=>authHeaders("sb_publishable_mock"));
  assert.throws(()=>authHeaders("e30."+Buffer.from(JSON.stringify({role:"service_role",ref:"wrong"})).toString("base64url")+".mock"));
  const good=ROOT+signPath+"?token=mock";
  assert.equal(signed(good).pathname,"/storage/v1"+signPath);
  for(const bad of [good.replace(ORIGIN,"https://other.example"),good.replace(KEY,"qa/another.mp4"),good+"&upsert=true",good+"&token=second",good.replace("?token=mock",""),good+"#fragment"])assert.throws(()=>signed(bad));
  const variants=["v1","v2","v3","v3-02","v3-03","v3-04"];
  assert.equal(new Set(variants.map(reviewObjectKey)).size,6);
  assert.equal(reviewObjectKey("v3"),"teacher-recovery/teacher-v3-01.mp4");
  for(const v of ["v3-02","v3-03","v3-04"])assert.equal(reviewObjectKey(v),"teacher-recovery/teacher-"+v+".mp4");
  for(const v of ["v3-01","../v3","v3-05","constructor","__proto__"])assert.throws(()=>reviewObjectKey(v));
  const authorization={episodeId:"teacher-v3-02",sourceSha256:"a".repeat(64),objectKey:"teacher-recovery/teacher-v3-02.mp4",privateRenderCount:1,maxBytes:MAX,privateOnly:true,paidGenerationAllowed:false,publicationAllowed:false,dmAllowed:false,ownerApprovalEvidence:"synthetic fixture"};
  assert.doesNotThrow(()=>validateAdditionalTransfer(authorization.episodeId,authorization.sourceSha256,authorization));
  for(const bad of [null,{...authorization,episodeId:"teacher-v3-03"},{...authorization,sourceSha256:"b".repeat(64)},{...authorization,objectKey:reviewObjectKey("v3")},{...authorization,privateRenderCount:2},{...authorization,privateOnly:false},{...authorization,publicationAllowed:true},{...authorization,dmAllowed:true},{...authorization,paidGenerationAllowed:true},{...authorization,ownerApprovalEvidence:""}])assert.throws(()=>validateAdditionalTransfer(authorization.episodeId,authorization.sourceSha256,bad));
  // Synthetic fixture: transport identity only, never an actual generated portrait.
  const fake=Buffer.alloc(3*786432+32,0);
  Buffer.from("89504e470d0a1a0a0000000d49484452","hex").copy(fake);
  fake.writeUInt32BE(1024,16);fake.writeUInt32BE(1536,20);
  const source={bytes:fake.length,sha256:HASH(fake)};
  const rows=Array.from({length:4},(_,i)=>({episode_id:authorization.episodeId,source_sha256:source.sha256,chunk_index:i,payload:"\\x"+fake.subarray(i*786432,Math.min((i+1)*786432,fake.length)).toString("hex")}));
  assert.ok(assembleStagedPortrait(rows,authorization.episodeId,source).equals(fake));
  for(const bad of [rows.slice(0,3),[rows[1],rows[0],rows[2],rows[3]],rows.map((r,i)=>i? r:{...r,episode_id:"teacher-v3-03"}),rows.map((r,i)=>i? r:{...r,payload:r.payload.slice(0,-2)}),rows.map((r,i)=>i? r:{...r,payload:r.payload.slice(0,-2)+"01"})])assert.throws(()=>assembleStagedPortrait(bad,authorization.episodeId,source));
  // Test the additional receipt and original assembly without making network requests.
  const receipt=JSON.parse(readFileSync(new URL("./portrait-candidate-receipt.json",import.meta.url),"utf8"));
  assert.equal(validateExpansionReceipt(receipt).length,5);
  for(const bad of [{...receipt,renderAllowed:true},{...receipt,remoteBytesVerified:false},
   {...receipt,candidates:receipt.candidates.map((x,i)=>i?x:{...x,storageEpisodeId:"teacher-v3-02"})},
   {...receipt,candidates:receipt.candidates.slice(0,4)}])assert.throws(()=>validateExpansionReceipt(bad));
  assert.equal(expansionSmokeKey("teacher-v3-05"),"teacher-expansion-smoke/2026-12-16/teacher-v3-05.mp4");
  for(const bad of ["teacher-v3-01","../teacher-v3-05","teacher-v3-10"])assert.throws(()=>expansionSmokeKey(bad));
  assert.throws(()=>checkExpansionSmokeProof({},receipt.candidates[0],Buffer.alloc(1024)));
  console.log("EXPANSION_PRIVATE_PORTRAIT_RECEIPT_CONTRACT_PASS");
  console.log("STAGED_PORTRAIT_ASSEMBLY_CONTRACT_PASS");
  console.log("DISTINCT_V3_PRIVATE_TRANSFER_CONTRACT_PASS");
  console.log("SCOPED_UPLOAD_URL_CONTRACT_PASS");
 }else throw Error("INVALID_MODE");
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error("PRIVATE_RECOVERY_STOPPED:",/^[A-Z0-9_]+$/.test(e.message)?e.message:"REQUEST_OR_FILE_FAILED_NO_RETRY");process.exitCode=1});
