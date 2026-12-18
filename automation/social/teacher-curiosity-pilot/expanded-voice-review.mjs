// Offline A/B listening only. Never calls storage, TTS, render or social providers.
// Usage: node expanded-voice-review.mjs /path/to/existing-mp4s /path/to/private-review
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const read=name=>JSON.parse(fs.readFileSync(new URL(name,import.meta.url),'utf8'));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const need=(ok,code)=>{if(!ok)throw Error(code)};
const exactFile=file=>{
 const s=fs.lstatSync(file);
 need(s.isFile()&&!s.isSymbolicLink()&&s.size<=10_000_000,'NON_REGULAR_OR_OVERSIZED_SOURCE');
 return fs.readFileSync(file);
};
const manifest=read('./expanded-voice-review.json');
export function validateManifest(m=manifest,portraits=read('./portrait-candidate-receipt.json')){
 need(m.schemaVersion===1&&m.reviewOnly===true&&['renderAllowed','reservationAllowed','publicationAllowed','dmAllowed','voiceIdentityVerified','ownerAudiovisualReview'].every(k=>m[k]===false),'REVIEW_ONLY');
 need(m.evidence.runId===49782555257&&m.evidence.attempt===1&&m.candidates.length===5,'EXACT_EXISTING_SMOKE_RUN');
 need(new Set(m.candidates.map(c=>c.videoSha256)).size===5&&new Set(m.candidates.map(c=>c.profile.pitchSemitones)).size===5,'DUPLICATE_CANDIDATE');
 for(const [i,c] of m.candidates.entries()){
  const p=portraits.candidates[i];
  need(c.episodeId===p.storageEpisodeId&&c.teacher===p.teacher&&c.category===p.category&&c.portraitSha256===p.sha256&&c.privateBytesVerified===true,'PORTRAIT_BINDING');
  need(c.objectKey==='teacher-expansion-smoke/2026-12-16/'+c.episodeId+'.mp4'&&/^[a-f0-9]{64}$/.test(c.videoSha256)&&Number.isSafeInteger(c.bytes)&&c.bytes>0&&c.bytes<10_000_000&&c.seconds>=3&&c.seconds<=4&&c.sourceSpeaker==='KR','SMOKE_BINDING');
  voiceFilter(c.profile);
 }
 return m.candidates;
}
export function voiceFilter(p){
 need([p.pitchSemitones,p.lowGainDb,p.presenceGainDb].every(Number.isFinite)&&Math.abs(p.pitchSemitones)<=1.5&&Math.abs(p.lowGainDb)<=2&&Math.abs(p.presenceGainDb)<=2,'TONE_RANGE');
 const ratio=Math.pow(2,p.pitchSemitones/12).toFixed(6);
 return `rubberband=tempo=1:pitch=${ratio}:formant=preserved:pitchq=quality,equalizer=f=220:t=q:w=1:g=${p.lowGainDb},equalizer=f=2800:t=q:w=1:g=${p.presenceGainDb},alimiter=limit=0.891:level=false:latency=true`;
}
export function verifySource(c,bytes){
 need(c.bytes===bytes.length&&c.videoSha256===sha(bytes),'EXACT_EXISTING_MP4_REQUIRED:'+c.episodeId);
}
function runFfmpeg(args){
 const r=spawnSync('ffmpeg',['-nostdin','-v','error',...args],{encoding:'utf8',timeout:60_000,maxBuffer:1_000_000});
 need(!r.error&&r.status===0,'LOCAL_FFMPEG_FAILED');
}
// Canonical 24 kHz mono PCM samples only. Ignore metadata chunks when measuring.
export function wavSamples(bytes){
 need(bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WAVE','INVALID_WAV');
 let fmt=false, samples;
 for(let i=12;i+8<=bytes.length;){
  const kind=bytes.toString('ascii',i,i+4),n=bytes.readUInt32LE(i+4),o=i+8;
  need(o+n<=bytes.length,'TRUNCATED_WAV');
  if(kind==='fmt '){
   need(n>=16&&bytes.readUInt16LE(o)===1&&bytes.readUInt16LE(o+2)===1&&bytes.readUInt32LE(o+4)===24000&&bytes.readUInt16LE(o+14)===16,'PCM_FORMAT');
   fmt=true;
  } else if(kind==='data'){
   need(n%2===0&&samples===undefined,'PCM_DATA');samples=n/2;
  }
  i=o+n+n%2;
 }
 need(fmt&&samples>0,'PCM_MISSING');return samples;
}
const settings={version:1,sampleRate:24000,channels:1,format:'pcm_s16le'};
function expected(c){return {schemaVersion:1,episodeId:c.episodeId,teacher:c.teacher,videoSha256:c.videoSha256,profile:c.profile,settings,reviewOnly:true,voiceIdentityVerified:false,ownerAudiovisualReview:false,renderAllowed:false,publicationAllowed:false,dmAllowed:false}}
export function compareExistingClip(c,bytes,root){
 verifySource(c,bytes);
 const base=expected(c);
 const target=path.join(root,c.episodeId);
 fs.mkdirSync(root,{recursive:true,mode:0o700});
 try{fs.mkdirSync(target,{mode:0o700});}
 catch(e){
  if(e.code!=='EEXIST')throw e;
  need(fs.lstatSync(target).isDirectory()&&!fs.lstatSync(target).isSymbolicLink(),'INVALID_OUTPUT_DIRECTORY');
  const old=JSON.parse(exactFile(path.join(target,'review.json')).toString('utf8'));
  for(const [key,value] of Object.entries(base))need(JSON.stringify(old[key])===JSON.stringify(value),'EXISTING_REVIEW_MISMATCH');
  for(const name of ['original.wav','proposed.wav']){
   const b=exactFile(path.join(target,name));
   need(sha(b)===old.files[name].sha256&&wavSamples(b)===old.files[name].samples,'EXISTING_REVIEW_HASH_MISMATCH');
  }
  return {episodeId:c.episodeId,state:'REUSED_EXISTING_REVIEW',output:target};
 }
 try{
  const input=path.join(target,'.source.tmp.mp4');
  const original=path.join(target,'original.wav'),proposed=path.join(target,'proposed.wav');
  fs.writeFileSync(input,bytes,{flag:'wx',mode:0o600});
  const outFormat=['-ac','1','-ar','24000','-c:a','pcm_s16le','-f','wav','-n'];
  runFfmpeg(['-i',input,'-map','0:a:0','-vn',...outFormat,original]);
  const a=exactFile(original),n=wavSamples(a);
  need(Math.abs(n/24000-c.seconds)<=0.25,'SMOKE_DURATION_MISMATCH');
  runFfmpeg(['-i',original,'-af',voiceFilter(c.profile)+`,apad,atrim=end_sample=${n}`,...outFormat,proposed]);
  const b=exactFile(proposed);
  need(wavSamples(b)===n&&sha(a)!==sha(b),'TONE_OUTPUT_NOT_DISTINCT_OR_DURATION_CHANGED');
  fs.unlinkSync(input);
  fs.writeFileSync(path.join(target,'review.json'),JSON.stringify({...base,files:{
   'original.wav':{sha256:sha(a),samples:n},'proposed.wav':{sha256:sha(b),samples:n}
  }},null,2)+'\n',{flag:'wx',mode:0o600});
  return {episodeId:c.episodeId,state:'LOCAL_AUDIO_COMPARISON_READY',output:target};
 }catch(e){
  fs.rmSync(target,{recursive:true,force:true});throw e;
 }
}
export function prepareComparisons(inputDir,outputDir){
 need(path.resolve(inputDir)!==path.resolve(outputDir),'SEPARATE_REVIEW_DIRECTORY_REQUIRED');
 const candidates=validateManifest();
 // Verify all five sources before producing even the first local comparison.
 const inputs=candidates.map(c=>{const b=exactFile(path.join(inputDir,c.episodeId+'.mp4'));verifySource(c,b);return b});
 return candidates.map((c,i)=>compareExistingClip(c,inputs[i],outputDir));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{
  need(process.argv.length===4,'USAGE: expanded-voice-review.mjs EXISTING_MP4_DIRECTORY PRIVATE_OUTPUT_DIRECTORY');
  console.log(JSON.stringify(prepareComparisons(process.argv[2],process.argv[3]),null,2));
 }catch(e){console.error(e.code==='ENOENT'?'EXISTING_EXACT_FILES_REQUIRED':e.message);process.exitCode=1}
}
