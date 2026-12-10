// One-shot recovery transport: an existing private bucket, one fixed object,
// no upsert, no public video or broad key in the CPU-model steps.
import {checkConfig} from "./archive-teacher-review.mjs";
import {readFileSync,writeFileSync,lstatSync,unlinkSync} from "node:fs";
import {createHash} from "node:crypto";
const ORIGIN="https://xdiitqyysmhicjcytckm.supabase.co";
const ROOT=ORIGIN+"/storage/v1";
const BUCKET="unboda-social-private-review";
const KEY="teacher-recovery/teacher-v1-01.mp4";
const OLD="d8c3fe22fd7aad3fb42abce3e83cc7123eb7864bdae3ed2fe8c149dc91bdace7";
const MAX=45000000;
const HASH=b=>createHash("sha256").update(b).digest("hex");
const signPath="/object/upload/sign/"+BUCKET+"/"+KEY;
const tokenPath=process.env.RUNNER_TEMP+"/teacher-private-upload.url";
function need(ok,reason){if(!ok)throw Error(reason)}
function signed(value){
 const u=new URL(value);
 need(u.origin===ORIGIN&&u.pathname==="/storage/v1"+signPath&&
   !u.username&&!u.password&&!u.hash&&u.searchParams.getAll("token").length===1&&
   !!u.searchParams.get("token")&&[...u.searchParams.keys()].every(k=>k==="token"),"INVALID_SCOPED_UPLOAD_URL");
 return u;
}
async function config(){
 const {cap}=checkConfig(process.env);
 need(cap===MAX,"EXACT_APPROVED_CAP_REQUIRED");
 const secret=process.env.UNBODA_STAGING_SERVICE_ROLE_KEY;
 const request=async(path,init={})=>fetch(ROOT+path,{...init,
  headers:{apikey:secret,Authorization:"Bearer "+secret,...init.headers},redirect:"error",signal:AbortSignal.timeout(45000)});
 const b=await request("/bucket/"+BUCKET);
 need(b.ok,"STAGING_BUCKET_AUTHENTICATION_FAILED");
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
async function main(){
 const mode=process.argv[2];
 if(mode==="prepare"){
  const {request}=await config();
  await noObject(request,"teacher-recovery","teacher-v1-01.mp4");
  await noObject(request,"qa",OLD+".mp4");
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
 }else if(mode==="readback"){
  const expected=process.env.EXPECTED_VIDEO_SHA,n=Number(process.env.EXPECTED_VIDEO_BYTES);
  need(/^[a-f0-9]{64}$/.test(expected??"")&&Number.isSafeInteger(n)&&n>=1024&&n<=MAX,"EXPECTED_MEDIA_PROOF_MISSING");
  const {request}=await config();
  const r=await request("/object/authenticated/"+BUCKET+"/"+KEY);
  need(r.ok,"PRIVATE_OBJECT_READBACK_FAILED");
  const declared=Number(r.headers.get("content-length")??0);
  need(declared===0||declared===n,"READBACK_LENGTH_MISMATCH");
  let size=0;const hash=createHash("sha256");
  const reader=r.body.getReader();
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;need(size<=n,"READBACK_EXCEEDS_CAP");hash.update(value)}
  need(size===n&&hash.digest("hex")===expected,"READBACK_HASH_MISMATCH");
  console.log(JSON.stringify({state:"PRIVATE_RECOVERY_MP4_READBACK_VERIFIED",objectKey:KEY,sha256:expected,bytes:size,publicationAllowed:false,commercialApproval:false,humanReviewRequired:true,dbReceiptRecorded:false}));
 }else if(mode==="self-test"){
  const assert=(await import("node:assert/strict")).default;
  const good=ROOT+signPath+"?token=mock";
  assert.equal(signed(good).pathname,"/storage/v1"+signPath);
  for(const bad of [good.replace(ORIGIN,"https://other.example"),good.replace(KEY,"qa/another.mp4"),good+"&upsert=true",good+"&token=second",good.replace("?token=mock",""),good+"#fragment"])assert.throws(()=>signed(bad));
  console.log("SCOPED_UPLOAD_URL_CONTRACT_PASS");
 }else throw Error("INVALID_MODE");
}
main().catch(e=>{console.error("PRIVATE_RECOVERY_STOPPED:",/^[A-Z0-9_]+$/.test(e.message)?e.message:"REQUEST_OR_FILE_FAILED_NO_RETRY");process.exitCode=1});
