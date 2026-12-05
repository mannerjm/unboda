// Offline technical review only. Never decrypt, publish, or change approval flags.
import {readFileSync,lstatSync,readdirSync} from "node:fs";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
function validate(m,p,thumb,wav,hashes,cues) {
  const fail = [];
  const need = (ok,code)=>{if(!ok)fail.push(code)};
  const v=p.streams?.filter(s=>s.codec_type==="video")??[], a=p.streams?.filter(s=>s.codec_type==="audio")??[];
  const duration=Number(p.format?.duration), vd=Number(v[0]?.duration), ad=Number(a[0]?.duration);
  const close=(x,y,t)=>Number.isFinite(x)&&Number.isFinite(y)&&Math.abs(x-y)<=t;
  need(m.episodeId==="teacher-v1-01"&&m.fullVideoRendered===true,"EPISODE_OR_RENDER");
  need(["humanLipSyncReview","commercialApproval","publishAllowed"].every(k=>m[k]===false),"REVIEW_FLAGS");
  need(m.sourceSha256==="1b09df8e84f98e34c24f3fc41a9cec2854f21a5fa59be623a51c684bfd57a116","SOURCE_HASH");
  need(v.length===1&&a.length===1&&v[0]?.codec_name==="h264"&&a[0]?.codec_name==="aac","STREAMS");
  need(v[0]?.width===1080&&v[0]?.height===1920&&v[0]?.pix_fmt==="yuv420p","VIDEO_FORMAT");
  need(duration>=20&&duration<=30&&close(duration,m.durationSeconds,.1),"DURATION");
  need(close(vd,ad,.6)&&close(duration,wav,.6),"AUDIO_VIDEO_DURATION");
  const [n,d]=String(v[0]?.avg_frame_rate??"0/1").split("/").map(Number), fps=n/d;
  need(fps>=20&&fps<=60&&close(fps,m.fps,.1),"FPS");
  need(Number.isInteger(m.frames)&&m.frames>0&&close(m.frames/fps,duration,.6)&&Number(v[0]?.nb_read_frames)===m.frames,"FRAME_COUNT");
  need(Number.isInteger(m.distinctUncaptionedFrameHashes)&&m.distinctUncaptionedFrameHashes>=150&&m.distinctUncaptionedFrameHashes<=m.frames&&m.distinctUncaptionedFrameHashes/m.frames>.3,"MOTION_MANIFEST");
  need(thumb.width===1080&&thumb.height===1920&&thumb.codec_name==="png","THUMBNAIL");
  need(Object.keys(hashes).length===4&&Object.entries(hashes).every(([k,h])=>/^[a-f0-9]{64}$/.test(h)&&m.fileSha256?.[k]===h),"FILE_HASHES");
  need(cues.length===4&&cues.every((c,i)=>Number.isFinite(c[0])&&Number.isFinite(c[1])&&c[0]>=0&&c[1]>c[0]&&c[2].trim().length>0&&(i===0||c[0]>=cues[i-1][1]))&&close(cues.at(-1)?.[1],wav,.03),"CAPTIONS");
  return fail;
}
const names=["geumun-full-review.mp4","geumun-thumbnail.png","full-narration.wav","captions.srt","full-review-manifest.json"];
function main(){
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
  execFileSync("ffmpeg",["-nostdin","-v","error","-xerror","-i",files[names[0]],"-map","0:v:0","-map","0:a:0","-f","null","-"],{timeout:180000,maxBuffer:1000000});
  console.log(JSON.stringify({technicalReview:"passed",duration:Number(p.format.duration),frames:m.frames,motionEvidence:"manifest only",humanReviewRequired:true,commercialApproval:false,publishAllowed:false}));
}
try{main()}catch(e){console.error("TECHNICAL_REVIEW_FAILED:",e.message);process.exitCode=1}
