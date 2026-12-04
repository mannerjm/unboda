// Private real-footage intake. No download, paid API, database, publishing or DM.
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
const exec=promisify(execFile);
const hash=async file=>{const h=createHash("sha256");for await(const chunk of createReadStream(file))h.update(chunk);return h.digest("hex")};
const validHash=s=>typeof s==="string"&&/^[a-f0-9]{64}$/.test(s);
export function assessIntake({manifest,assets,priorSourceIds=[]}={}){
 const problems=[];
 if(manifest?.automatedPublicationAllowed!==false||manifest?.paidGenerationAllowed!==false)problems.push("PRIVATE_ZERO_PAID_ONLY");
 if(manifest?.productId!=="money-saving-discipline"||manifest?.landingPath!=="/paid-analysis/money-saving-discipline")problems.push("PILOT_PRODUCT_MISMATCH");
 if(!Array.isArray(manifest?.scenes)||manifest.scenes.length!==4||!Array.isArray(assets)||assets.length!==4||!Array.isArray(priorSourceIds))return {ok:false,problems:[...problems,"FOUR_VERIFIED_REAL_CLIPS_REQUIRED"],publicationAllowed:false};
 const ids=new Set(),hashes=new Set();
 for(let i=0;i<4;i++){
  const s=manifest.scenes[i],a=assets[i];
  if(!s||s.start!==i*7.5||s.end!==(i+1)*7.5||!Array.isArray(s.caption)||s.caption.length!==2||s.caption.some(x=>typeof x!=="string"||x.length>18))problems.push("SCENE_LAYOUT_"+i);
  if(!s||!a||typeof s.sourceId!=="string"||!/^\d{5,12}$/.test(s.sourceId)||a.sourceId!==s.sourceId||ids.has(s.sourceId)||priorSourceIds.includes(s.sourceId))problems.push("SOURCE_REUSE_OR_MISMATCH_"+i);
  ids.add(s?.sourceId);
  if(!s?.sourceUrl?.startsWith("https://www.pexels.com/video/")||!s.sourceUrl.endsWith("-"+s.sourceId+"/")||a?.sourceUrl!==s.sourceUrl||!a?.creator||a.creator!==s.creator||a.licenseUrl!=="https://www.pexels.com/license/")problems.push("PROVENANCE_"+i);
  if(!validHash(a?.sha256)||hashes.has(a.sha256))problems.push("FILE_HASH_MISSING_OR_REUSED_"+i);
  hashes.add(a?.sha256);
  if(a?.kind!=="recorded-live-action"||a?.rightsReviewed!==true||a?.motionHumanReviewed!==true||a?.neutralContextReviewed!==true||a?.noIdentifiablePersonOrBrand!==true||a?.noImpliedEndorsement!==true)problems.push("RIGHTS_OR_REAL_MOTION_REVIEW_REQUIRED_"+i);
  if(a?.probeVerified!==true||!Number.isFinite(a?.duration)||a.duration<7.5||!Number.isFinite(a?.width)||!Number.isFinite(a?.height)||a.width<720||a.height<1280||a.width/a.height>0.72)problems.push("VERTICAL_MEDIA_PROBE_"+i);
 }
 return {ok:problems.length===0,problems,publicationAllowed:false};
}
export async function inspectLocalClip(file,expectedSha256){
 if(typeof file!=="string"||!file.endsWith(".mp4")||!validHash(expectedSha256))throw Error("LOCAL_MP4_AND_PINNED_HASH_REQUIRED");
 const info=await stat(file);
 if(!info.isFile()||info.size<1024||info.size>100*1024*1024)throw Error("SOURCE_SIZE_INVALID");
 if(await hash(file)!==expectedSha256)throw Error("SOURCE_HASH_MISMATCH");
 const raw=await exec("ffprobe",["-v","error","-show_entries","format=duration:stream=codec_type,width,height","-of","json",file],{timeout:20000,maxBuffer:1024*1024});
 const data=JSON.parse(raw.stdout),v=data.streams?.find(x=>x.codec_type==="video");
 const duration=Number(data.format?.duration);
 if(!v||!Number.isFinite(duration)||duration<7.5||!Number.isFinite(v.width)||!Number.isFinite(v.height)||v.width<720||v.height<1280||v.width/v.height>0.72)throw Error("SOURCE_VIDEO_CONTRACT_FAILED");
 const result=await exec("ffmpeg",["-hide_banner","-nostdin","-i",file,"-t","7.5","-vf","scale=180:320,freezedetect=n=-50dB:d=2","-an","-f","null","-"],{timeout:30000,maxBuffer:1024*1024});
 if(/freeze_start/.test(result.stderr))throw Error("FROZEN_SOURCE_SEGMENT");
 return {sha256:expectedSha256,probeVerified:true,width:v.width,height:v.height,duration,needsIndependentHumanReview:true,publicationAllowed:false};
}
