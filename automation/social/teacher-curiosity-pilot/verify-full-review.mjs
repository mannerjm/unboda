// Offline technical review only. Never decrypt, publish, or change approval flags.
import {readFileSync,lstatSync,readdirSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
const library=JSON.parse(readFileSync(new URL("./library.json",import.meta.url),"utf8"));
const episode=library.episodes.find(e=>e.id==="teacher-v1-01");
const plan=process.env.TEACHER_REVIEW_PLAN?JSON.parse(readFileSync(process.env.TEACHER_REVIEW_PLAN,"utf8")):null;
const recurringClaim=process.env.TEACHER_RECURRING_CLAIM;
const recurring=plan?.kind==="RECURRING_PRIVATE_V3";
const expansionFull=plan?.kind==="EXPANSION_PRIVATE_V3";
if(recurring){
  const {buildRecurringReviewPlan,readRecurringClaim}=await import("./recurring-render-input.mjs");
  const {isDeepStrictEqual}=await import("node:util");
  if(!recurringClaim||!isDeepStrictEqual(plan,buildRecurringReviewPlan(readRecurringClaim(recurringClaim))))throw Error("RECURRING_CANONICAL_PLAN_MISMATCH");
}else if(recurringClaim)throw Error("RECURRING_PLAN_REQUIRED");
else if(expansionFull){
  const {buildExpansionFullPlan}=await import("./expanded-local-render-plan.mjs");
  const {isDeepStrictEqual}=await import("node:util");
  if(!isDeepStrictEqual(plan,buildExpansionFullPlan()))throw Error("EXPANSION_FULL_CANONICAL_PLAN_MISMATCH");
}else if(plan){
  const {buildBatch,buildV3Review,buildAdditionalV3Review}=await import("./generate.mjs");
  const expected=plan.id==="teacher-v3-01"?buildV3Review():plan.id==="teacher-v2-01"?buildBatch(0)[0]:buildAdditionalV3Review(plan.id);
  if(JSON.stringify(plan)!==JSON.stringify(expected))throw Error("V2_EDITORIAL_PLAN_MISMATCH");
}
const v3Plan=Boolean(plan&&(recurring||expansionFull||["teacher-v3-01","teacher-v3-02","teacher-v3-03","teacher-v3-04"].includes(plan.id)));
const expectedSourceSha=plan?.reviewPortrait?.sha256??"1b09df8e84f98e34c24f3fc41a9cec2854f21a5fa59be623a51c684bfd57a116";
const expectedCaptions=plan?plan.captionPhrases.flat():["hook","answer","example","cta"].map(k=>episode[k]);
function validate(m,p,thumb,wav,hashes,cues) {
  const fail = [];
  const need = (ok,code)=>{if(!ok)fail.push(code)};
  const v=p.streams?.filter(s=>s.codec_type==="video")??[], a=p.streams?.filter(s=>s.codec_type==="audio")??[];
  const duration=Number(p.format?.duration), vd=Number(v[0]?.duration), ad=Number(a[0]?.duration);
  const close=(x,y,t)=>Number.isFinite(x)&&Number.isFinite(y)&&Math.abs(x-y)<=t;
  need(m.episodeId===(plan?.id??"teacher-v1-01")&&m.fullVideoRendered===true,"EPISODE_OR_RENDER");
  need(["humanLipSyncReview","commercialApproval","publishAllowed"].every(k=>m[k]===false),"REVIEW_FLAGS");
  need(m.sourceSha256===expectedSourceSha,"SOURCE_HASH");
  need(v.length===1&&a.length===1&&v[0]?.codec_name==="h264"&&a[0]?.codec_name==="aac","STREAMS");
  need(v[0]?.width===1080&&v[0]?.height===1920&&v[0]?.pix_fmt==="yuv420p","VIDEO_FORMAT");
  need(duration>=(v3Plan?18:20)&&duration<=(v3Plan?30:plan?35:30)&&close(duration,m.durationSeconds,.1),"DURATION");
  need(close(vd,ad,.6)&&close(duration,wav,.6),"AUDIO_VIDEO_DURATION");
  const [n,d]=String(v[0]?.avg_frame_rate??"0/1").split("/").map(Number), fps=n/d;
  need(fps>=20&&fps<=60&&close(fps,m.fps,.1),"FPS");
  need(Number.isInteger(m.frames)&&m.frames>0&&close(m.frames/fps,duration,.6)&&Number(v[0]?.nb_read_frames)===m.frames,"FRAME_COUNT");
  need(Number.isInteger(m.distinctUncaptionedFrameHashes)&&m.distinctUncaptionedFrameHashes>=150&&m.distinctUncaptionedFrameHashes<=m.frames&&m.distinctUncaptionedFrameHashes/m.frames>.3,"MOTION_MANIFEST");
  need(thumb.width===1080&&thumb.height===1920&&thumb.codec_name==="png","THUMBNAIL");
  need(Object.keys(hashes).length===4&&Object.entries(hashes).every(([k,h])=>/^[a-f0-9]{64}$/.test(h)&&m.fileSha256?.[k]===h),"FILE_HASHES");
  need(cues.length===expectedCaptions.length&&cues.every((c,i)=>Number.isFinite(c[0])&&Number.isFinite(c[1])&&c[0]>=0&&c[1]>c[0]&&c[2].trim().length>0&&(i===0||c[0]>=cues[i-1][1]))&&close(cues.at(-1)?.[1],wav,.03),"CAPTIONS");
  need(cues.length===expectedCaptions.length&&cues.every((c,i)=>c[2]===expectedCaptions[i]),"CAPTION_SCRIPT_MISMATCH");
  if(expansionFull)need(JSON.stringify(m.expansionVoiceProof?.voice)===JSON.stringify(plan.voice)&&m.expansionVoiceProof?.narrationSha256===hashes["full-narration.wav"],"EXPANSION_EXISTING_VOICE_PROOF");
  return fail;
}
// Independent decoded checks of the actual output, not manifest claims. The
// central crop avoids the known top brand and lower caption overlay; this
// detects a still image, not facial identity, speech intelligibility or lip sync.
function inspectDecodedMedia(file,narration,duration) {
  const run=(args,maxBuffer)=>execFileSync("ffmpeg",["-nostdin","-v","error","-xerror",...args],{timeout:180000,maxBuffer});
  const side=96, frameSize=side*side;
  const raw=run(["-i",file,"-map","0:v:0","-an","-vf","crop=720:800:180:230,scale=96:96,format=gray,fps=10","-f","rawvideo","pipe:1"],4000000);
  const frames=raw.length/frameSize;
  if(!Number.isInteger(frames)||Math.abs(frames-duration*10)>3)throw Error("DECODED_FRAME_COUNT");
  let moving=0;
  for(let i=1;i<frames;i++){
    let difference=0;
    const offset=i*frameSize;
    for(let p=0;p<frameSize;p++)difference+=Math.abs(raw[offset+p]-raw[offset+p-frameSize]);
    if(difference/frameSize>=0.35)moving++;
  }
  if(moving<Math.ceil((frames-1)*0.1))throw Error("DECODED_MOTION_TOO_LOW");
  const audioStats=(path)=>{
    const pcm=run(["-i",path,"-map","0:a:0","-vn","-ac","1","-ar","16000","-f","s16le","pipe:1"],1200000);
    if(pcm.length%2||Math.abs(pcm.length/32000-duration)>.6)throw Error("DECODED_AUDIO_LENGTH");
    const window=8000;
    let active=0,windows=0;
    for(let start=0;start+window*2<=pcm.length;start+=window*2){
      let squares=0;
      for(let p=start;p<start+window*2;p+=2){const x=pcm.readInt16LE(p)/32768;squares+=x*x;}
      if(Math.sqrt(squares/window)>.003)active++;
      windows++;
    }
    if(!windows||active/windows<.25)throw Error("DECODED_AUDIO_TOO_QUIET");
    return active/windows;
  };
  return {sampledFrames:frames,movingTransitions:moving,videoAudioActiveFraction:audioStats(file),...(narration?{narrationActiveFraction:audioStats(narration)}:{})};
}
const names=["geumun-full-review.mp4","geumun-thumbnail.png","full-narration.wav","captions.srt","full-review-manifest.json"];
// The recovered MP4 is retained; the original PNG/WAV/SRT sidecars were
// intentionally not archived. Recheck only claims supported by actual MP4.
// A new thumbnail is a review frame, never proof that the original PNG passed.
function verifyStored(file){
  const need=(ok,code)=>{if(!ok)throw Error(code)};
  const st=lstatSync(file);
  need(st.isFile()&&!st.isSymbolicLink()&&st.size===2779353,"STORED_VIDEO_SIZE");
  const digest=createHash("sha256").update(readFileSync(file)).digest("hex");
  need(digest==="b275759ec888c860918afd1d52e230e3b93c2b2204b812224c0500840eb92ca0","STORED_VIDEO_HASH");
  const probe=(f,count=false)=>JSON.parse(execFileSync("ffprobe",["-v","error",...(count?["-count_frames"]:[]),"-show_streams","-show_format","-of","json",f],{encoding:"utf8",timeout:120000,maxBuffer:1000000}));
  const p=probe(file,true),v=p.streams?.filter(s=>s.codec_type==="video")??[],a=p.streams?.filter(s=>s.codec_type==="audio")??[];
  need(v.length===1&&a.length===1&&v[0].codec_name==="h264"&&a[0].codec_name==="aac","STORED_STREAMS");
  need(v[0].width===1080&&v[0].height===1920&&v[0].pix_fmt==="yuv420p","STORED_VIDEO_FORMAT");
  const duration=Number(p.format?.duration),vd=Number(v[0].duration),ad=Number(a[0].duration);
  const [n,d]=String(v[0].avg_frame_rate).split("/").map(Number),fps=n/d;
  need(Math.abs(duration-22.36)<=.1&&Math.abs(vd-ad)<=.6&&fps===25&&Number(v[0].nb_read_frames)===559,"STORED_DURATION_OR_FRAME_COUNT");
  const decoded=inspectDecodedMedia(file,null,duration);
  const dir=mkdtempSync(join(tmpdir(),"teacher-thumbnail-review-"));
  try{
    const thumb=join(dir,"replacement-review-frame.png");
    execFileSync("ffmpeg",["-nostdin","-v","error","-xerror","-i",file,"-map","0:v:0","-frames:v","1","-c:v","png","-threads","1",thumb],{timeout:120000,maxBuffer:1000000});
    const t=probe(thumb).streams[0];
    need(t.codec_name==="png"&&t.width===1080&&t.height===1920,"REPLACEMENT_THUMBNAIL_FORMAT");
    execFileSync("ffmpeg",["-nostdin","-v","error","-xerror","-i",thumb,"-f","null","-"],{timeout:30000,maxBuffer:1000000});
    console.log(JSON.stringify({state:"STORED_MP4_TECHNICAL_REVIEW_ONLY",artifactSha256:digest,bytes:st.size,duration,videoCodec:v[0].codec_name,audioCodec:a[0].codec_name,width:v[0].width,height:v[0].height,fps,frames:Number(v[0].nb_read_frames),decoded,replacementThumbnail:{format:"png",width:t.width,height:t.height,decoded:true,sha256:createHash("sha256").update(readFileSync(thumb)).digest("hex"),originalThumbnailRecovered:false,persisted:false},originalSidecarReview:"unavailable; original thumbnail failure remains historical",humanReviewRequired:true,commercialApproval:false,publishAllowed:false}));
  }finally{rmSync(dir,{recursive:true,force:true})}
}
function main(){
  if(process.argv[2]==="--stored-mp4"){verifyStored(process.argv[3]);return;}
  const dir=process.argv[2];
  if(!dir||!lstatSync(dir).isDirectory()||lstatSync(dir).isSymbolicLink())throw Error("Usage: node verify-full-review.mjs PRIVATE_EXTRACTED_DIRECTORY");
  if(readdirSync(dir).sort().join("|")!==[...names].sort().join("|"))throw Error("UNEXPECTED_MEMBERS");
  const files=Object.fromEntries(names.map(n=>{
    const f=join(dir,n),s=lstatSync(f);
    if(!s.isFile()||s.isSymbolicLink()||s.size<=0||s.size>=45000000)throw Error("INVALID_MEMBER:"+n);
    return [n,f];
  }));
  const probe=(name,count=false)=>JSON.parse(execFileSync("ffprobe",["-v","error",...(count?["-count_frames"]:[]),"-show_streams","-show_format","-of","json",files[name]],{encoding:"utf8",timeout:120000,maxBuffer:1000000}));
  const m=JSON.parse(readFileSync(files[names[4]],"utf8"));
  const p=probe(names[0],true),thumb=probe(names[1]).streams[0],wav=Number(probe(names[2]).format.duration);
  const hashes=Object.fromEntries(names.slice(0,4).map(n=>[n,createHash("sha256").update(readFileSync(files[n])).digest("hex")]));
  const sec=s=>{const v=s.match(/^(\d{2}):(\d{2}):(\d{2}),(\d{3})$/);if(!v)return NaN;return Number(v[1])*3600+Number(v[2])*60+Number(v[3])+Number(v[4])/1000};
  const cues=readFileSync(files[names[3]],"utf8").trim().split(/\r?\n\r?\n/).map(block=>{
    const lines=block.split(/\r?\n/),[a,b]=(lines[1]??"").split(" --> ");return [sec(a??""),sec(b??""),lines.slice(2).join(" ")];
  });
  const failures=validate(m,p,thumb,wav,hashes,cues);
  if(failures.length)throw Error(failures.join(","));
  const decoded=inspectDecodedMedia(files[names[0]],files[names[2]],Number(p.format.duration));
  console.log(JSON.stringify({technicalReview:"passed",episodeId:m.episodeId,captionCount:cues.length,captionSha256:hashes[names[3]],thumbnailSha256:hashes[names[1]],duration:Number(p.format.duration),frames:m.frames,motionEvidence:"decoded central crop change; not lip sync certification",decoded,artifactSha256:hashes[names[0]],humanReviewRequired:true,commercialApproval:false,publishAllowed:false}));
}
try{main()}catch(e){console.error("TECHNICAL_REVIEW_FAILED:",e.message);process.exitCode=1}
