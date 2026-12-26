import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {validateManifest,voiceFilter,verifySource,compareExistingClip,prepareComparisons} from './expanded-voice-review.mjs';

test('exact five existing source records, modest distinct proposals, review only',()=>{
 const c=validateManifest();
 assert.deepEqual(c.map(x=>x.teacher),['태운','화담','청온','태산','문성']);
 for(const x of c)assert.match(voiceFilter(x.profile),/tempo=1:.*formant=preserved/);
 assert.throws(()=>voiceFilter({pitchSemitones:7,lowGainDb:0,presenceGainDb:0}),/TONE_RANGE/);
 assert.throws(()=>verifySource(c[0],Buffer.from('wrong')),/EXACT_EXISTING_MP4_REQUIRED/);
});
test('missing original blocks the entire comparison before output creation',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'teacher-voice-test-'));
 try{
  const out=path.join(dir,'review');
  assert.throws(()=>prepareComparisons(dir,out),/ENOENT/);
  assert.equal(fs.existsSync(out),false);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
const ffmpeg=spawnSync('ffmpeg',['-hide_banner','-filters'],{encoding:'utf8'});
test('synthetic waveform fixture only: preserves sample count, refuses altered output and reuses exact comparison',{skip:!ffmpeg.stdout?.includes('rubberband')},()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'teacher-voice-test-'));
 try{
  const clip=path.join(dir,'fixture.mp4'),out=path.join(dir,'review');
  const r=spawnSync('ffmpeg',['-nostdin','-v','error','-f','lavfi','-i','sine=frequency=220:sample_rate=24000:duration=3.2','-c:a','aac',clip],{encoding:'utf8'});
  assert.equal(r.status,0,r.stderr);
  const b=fs.readFileSync(clip),hash=createHash('sha256').update(b).digest('hex');
  const c={...validateManifest()[0],episodeId:'synthetic-only',videoSha256:hash,bytes:b.length,seconds:3.2};
  const first=compareExistingClip(c,b,out);
  assert.equal(first.state,'LOCAL_AUDIO_COMPARISON_READY');
  const receipt=JSON.parse(fs.readFileSync(path.join(first.output,'review.json')));
  assert.equal(receipt.files['original.wav'].samples,receipt.files['proposed.wav'].samples);
  assert.equal(receipt.voiceIdentityVerified,false);
  assert.equal(receipt.publicationAllowed,false);
  assert.equal(compareExistingClip(c,b,out).state,'REUSED_EXISTING_REVIEW');
  fs.appendFileSync(path.join(first.output,'proposed.wav'),'tamper');
  assert.throws(()=>compareExistingClip(c,b,out),/EXISTING_REVIEW_HASH_MISMATCH/);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
