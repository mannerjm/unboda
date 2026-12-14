// Owner-controlled, staging-only single-video handoff. No generation, public URL,
// publishing, or automatic retries. Reuse the existing reviewed archive adapters.
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {readFileSync,lstatSync,mkdtempSync,writeFileSync,rmSync} from "node:fs";
import {join,resolve,dirname} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {tmpdir} from "node:os";
import assert from "node:assert/strict";
const HERE=dirname(fileURLToPath(import.meta.url));
const BUCKET="unboda-social-private-review", ORIGIN="https://xdiitqyysmhicjcytckm.supabase.co";
const PIN="275e4dcf72a45d48130f960ce81f8a3db42cb43d";
const FILES={"private-review-storage.mjs":"bac4d1f579324ab2fcca6f7dc804ef3b3518147f","supabase-private-adapter.mjs":"bb2d2ca64cdaea752495cecc4093d623b866ccae"};
const APPROVAL="PRIVATE_STAGING_TEACHER_REVIEW_ONE_MP4_ONLY";
const sha=b=>createHash("sha256").update(b).digest("hex");
const blocked=reason=>({state:"BLOCKED",reason,publicationAllowed:false});
export function checkConfig(env){
 const cap=Number(env.UNBODA_PRIVATE_MAX_BYTES);
 if(env.UNBODA_PRIVATE_STAGING_APPROVAL!==APPROVAL||!Number.isSafeInteger(cap)||cap<1024||cap>45000000)
  throw Error("EXPLICIT_OWNER_ONE_FILE_STORAGE_CAP_REQUIRED");
 if(![ORIGIN,ORIGIN+"/"].includes(env.UNBODA_STAGING_SUPABASE_URL)||!/^\S{20,}$/.test(env.UNBODA_STAGING_SERVICE_ROLE_KEY??""))
  throw Error("STAGING_PROJECT_PIN_OR_SECRET_MISSING");
 return {cap,origin:ORIGIN};
}
export async function handoff({bytes,proof,storage,inspectExisting,store,cap}){
 if(!Number.isSafeInteger(cap)||cap<1024||cap>45000000||!(bytes instanceof Uint8Array)||bytes.length<1024||bytes.length>cap||
  bytes.length>45000000||proof?.technicalReview!=="passed"||proof?.artifactSha256!==sha(bytes)||
  proof?.humanReviewRequired!==true||proof?.commercialApproval!==false||proof?.publishAllowed!==false)
  return blocked("INDEPENDENT_REVIEW_AND_BYTES_REQUIRED");
 const digest=sha(bytes),key="qa/"+digest+".mp4";
 let existing;
 try{existing=await inspectExisting(key)}catch{return blocked("EXISTING_OBJECT_STATE_UNKNOWN_NO_WRITE")}
 if(existing?.state==="FOUND"){
  if(!(existing.bytes instanceof Uint8Array)||existing.bytes.length!==bytes.length||sha(existing.bytes)!==digest)
   return blocked("EXISTING_OBJECT_HASH_MISMATCH_NO_WRITE");
  return {state:"EXISTING_PRIVATE_MP4_VERIFIED_NO_UPLOAD",objectKey:key,sha256:digest,bytes:bytes.length,publicationAllowed:false,dbReceiptRecorded:false};
 }
 if(existing?.state!=="ABSENT")return blocked("EXISTING_OBJECT_STATE_UNKNOWN_NO_WRITE");
 const result=await store({bytes,storage,qa:{state:"PASS_TECHNICAL_ONLY",technicalChecksPassed:true,publicationAllowed:false,reasons:[],video:{sha256:digest,bytes:bytes.length}},ownerApprovedPrivateStorage:true,authorizedMonthlyStorageBytes:cap});
 if(result?.state!=="PRIVATE_ARCHIVE_HASH_VERIFIED"||result.objectKey!==key||result.sha256!==digest||
  result.bytes!==bytes.length||result.publicationAllowed!==false||result.publicUrl!==null)return {...blocked("STORAGE_RECONCILIATION_REQUIRED"),objectKey:key,doNotBlindlyRetry:true};
 return {state:"PRIVATE_MP4_READBACK_VERIFIED",objectKey:key,sha256:digest,bytes:bytes.length,publicationAllowed:false,dbReceiptRecorded:false};
}
async function loadExistingAdapters(){
 const dir=mkdtempSync(join(tmpdir(),"unboda-existing-archive-"));
 try{
  for(const [name,expected] of Object.entries(FILES)){
   const b=execFileSync("git",["show",PIN+":automation/social/"+name],{cwd:HERE,timeout:15000,maxBuffer:1000000});
   const actual=createHash("sha1").update(Buffer.from("blob "+b.length+"\0")).update(b).digest("hex");
   if(actual!==expected)throw Error("EXISTING_ARCHIVE_MODULE_HASH_MISMATCH");
   writeFileSync(join(dir,name),b,{mode:0o600});
  }
  return {store:(await import(pathToFileURL(join(dir,"private-review-storage.mjs")))).storeVideoAsPrivateReview,makeAdapter:(await import(pathToFileURL(join(dir,"supabase-private-adapter.mjs")))).createSupabasePrivateReviewAdapter};
 }finally{rmSync(dir,{recursive:true,force:true})}
}
async function main(){
 const arg=process.argv[2];
 if(arg==="--self-test"){
  const env={UNBODA_PRIVATE_STAGING_APPROVAL:APPROVAL,UNBODA_PRIVATE_MAX_BYTES:"6000000",UNBODA_STAGING_SUPABASE_URL:ORIGIN,UNBODA_STAGING_SERVICE_ROLE_KEY:"synthetic-not-a-real-secret"};
  assert.throws(()=>checkConfig({...env,UNBODA_PRIVATE_STAGING_APPROVAL:""}),/OWNER/);
  assert.throws(()=>checkConfig({...env,UNBODA_STAGING_SUPABASE_URL:"https://production.example.com"}),/PROJECT_PIN/);
  assert.equal(checkConfig(env).cap,6000000);
  const bytes=Buffer.alloc(2000);bytes.write("ftyp",4);
  const proof={technicalReview:"passed",artifactSha256:sha(bytes),humanReviewRequired:true,commercialApproval:false,publishAllowed:false};
  let writes=0;const store=async()=>{writes++;return {state:"PRIVATE_ARCHIVE_HASH_VERIFIED",objectKey:"qa/"+sha(bytes)+".mp4",sha256:sha(bytes),bytes:bytes.length,publicationAllowed:false,publicUrl:null}};
  const args={bytes,proof,store,cap:6000000,storage:{}};
  assert.equal((await handoff({...args,inspectExisting:async()=>({state:"FOUND",bytes})})).state,"EXISTING_PRIVATE_MP4_VERIFIED_NO_UPLOAD");
  assert.equal((await handoff({...args,inspectExisting:async()=>({state:"FOUND",bytes:Buffer.alloc(2000)})})).state,"BLOCKED");
  assert.equal((await handoff({...args,inspectExisting:async()=>({state:"UNKNOWN"})})).state,"BLOCKED");
  assert.equal((await handoff({...args,proof:{...proof,artifactSha256:"bad"},inspectExisting:async()=>({state:"ABSENT"})})).state,"BLOCKED");
  assert.equal(writes,0);
  assert.equal((await handoff({...args,inspectExisting:async()=>({state:"ABSENT"})})).state,"PRIVATE_MP4_READBACK_VERIFIED");
  assert.equal(writes,1);
  const uncertain=await handoff({...args,store:async()=>({state:"STORAGE_RECONCILIATION_REQUIRED"}),inspectExisting:async()=>({state:"ABSENT"})});
  assert.equal(uncertain.doNotBlindlyRetry,true);
  // Exercise the exact shared modules, not a second implementation.
  const shared=await loadExistingAdapters();
  let remote=null,remoteWrites=0;
  const mockClient={storage:{getBucket:async()=>({data:{id:BUCKET,public:false,file_size_limit:45000000,allowed_mime_types:["video/mp4"]}}),from:()=>({
   upload:async(key,body,options)=>{assert.equal(options.upsert,false);remoteWrites++;remote=Buffer.from(body);return {data:{path:key,fullPath:BUCKET+"/"+key}}},
   download:async()=>({data:{arrayBuffer:async()=>remote.buffer.slice(remote.byteOffset,remote.byteOffset+remote.byteLength)}})
  })}};
  const adapter=await shared.makeAdapter({client:mockClient,serviceRoleEnvVerified:true});
  assert.ok(adapter);
  const real={...args,storage:adapter,store:shared.store,inspectExisting:async()=>remote?{state:"FOUND",bytes:remote}:{state:"ABSENT"}};
  assert.equal((await handoff(real)).state,"PRIVATE_MP4_READBACK_VERIFIED");
  assert.equal((await handoff(real)).state,"EXISTING_PRIVATE_MP4_VERIFIED_NO_UPLOAD");
  assert.equal(remoteWrites,1);
  console.log("PRIVATE_HANDOFF_SELF_TEST_PASS — existing pinned modules, one mock upload, replay no upload, no external storage or render");return;
 }
 if(!arg)throw Error("USE_PREFLIGHT_OR_PRIVATE_REVIEW_DIRECTORY");
 const {cap,origin}=checkConfig(process.env);
 const {store,makeAdapter}=await loadExistingAdapters();
 // Use the repository's already installed, lockfile-resolved SDK, never fetch a
 // new dependency in the handoff. Run only in an owner-controlled environment.
 const {createClient}=await import("@supabase/supabase-js");
 const client=createClient(origin,process.env.UNBODA_STAGING_SERVICE_ROLE_KEY,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false}});
 const storage=await makeAdapter({client,serviceRoleEnvVerified:true});
 if(!storage)throw Error("EXISTING_PRIVATE_BUCKET_PREFLIGHT_FAILED");
 if(arg==="--preflight"){console.log(JSON.stringify({state:"PRIVATE_STORAGE_PREFLIGHT_OK",cap,publicationAllowed:false}));return}
 const dir=resolve(arg),file=join(dir,"geumun-full-review.mp4");
 if(!lstatSync(file).isFile()||lstatSync(file).isSymbolicLink()||lstatSync(file).size>cap)throw Error("INVALID_PRIVATE_VIDEO");
 const proof=JSON.parse(execFileSync(process.execPath,[join(HERE,"verify-full-review.mjs"),dir],{encoding:"utf8",timeout:360000,maxBuffer:1000000}));
 const bytes=readFileSync(file);
 const inspectExisting=async key=>{
  const r=await client.storage.from(BUCKET).download(key);
  if(!r.error&&r.data)return {state:"FOUND",bytes:new Uint8Array(await r.data.arrayBuffer())};
  // Only a verified not-found response permits a new write. Never treat
  // authentication, timeout or ambiguous provider response as absence.
  const status=String(r.error?.statusCode??r.error?.status??"");
  return {state:status==="404"?"ABSENT":"UNKNOWN"};
 };
 const result=await handoff({bytes,proof,storage,inspectExisting,store,cap});
 console.log(JSON.stringify(result));if(result.state==="BLOCKED")process.exitCode=1;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 main().catch(()=>{console.error("PRIVATE_TEACHER_HANDOFF_STOPPED_CHECK_APPROVAL_CREDENTIALS_AND_LOCAL_REVIEW");process.exitCode=1});
}
