import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readExactExpansionOriginal} from './recovery-private-transfer.mjs';
import {validateManifest} from './expanded-voice-review.mjs';
const body=Buffer.alloc(2048);body.write('ftyp',4);
const original=validateManifest()[0];
const fixture={...original,bytes:body.length,videoSha256:createHash('sha256').update(body).digest('hex')};
function response(bytes=body,headers={}){return new Response(bytes,{status:200,headers})}
test('exact existing MP4 uses a single authenticated GET and checks all bytes',async()=>{
 let calls=0;
 const b=await readExactExpansionOriginal(fixture,async(p,opts)=>{
  calls++;
  assert.equal(p,'/object/authenticated/unboda-social-private-review/'+original.objectKey);
  assert.equal(opts.method,'GET');
  assert.equal(opts.headers['Cache-Control'],'no-store');
  return response(body,{'content-length':String(body.length)});
 });
 assert.deepEqual(b,body);
 assert.equal(calls,1);
});
test('refuses different path, missing size, altered digest, excessive stream and HTTP failure',async()=>{
 await assert.rejects(readExactExpansionOriginal({...fixture,objectKey:'teacher-recovery/teacher-v3-01.mp4'},()=>{throw Error('must not request')}),/EXPANSION_REVIEW_SCOPE/);
 await assert.rejects(readExactExpansionOriginal(fixture,async()=>response(body,{'content-length':'1'})),/EXPANSION_REVIEW_READ_SIZE/);
 await assert.rejects(readExactExpansionOriginal(fixture,async()=>response(Buffer.alloc(body.length))),/EXPANSION_REVIEW_HASH_OR_FORMAT/);
 await assert.rejects(readExactExpansionOriginal(fixture,async()=>response(Buffer.concat([body,Buffer.from('extra')]))),/EXPANSION_REVIEW_READ_CAP/);
 await assert.rejects(readExactExpansionOriginal(fixture,async()=>new Response('forbidden',{status:403})),/EXPANSION_REVIEW_READ_FAILED/);
});
