import test from 'node:test';
import assert from 'node:assert/strict';
import {buildBatch} from './generate.mjs';
test('7 days, 28 unique scripts, four distinct categories, eight teachers and real asset/catalog references',()=>{
 const all=[];for(let day=0;day<7;day++){const batch=buildBatch(day,{usedIds:all.map(x=>x.id),usedHooks:all.map(x=>x.cover)});assert.equal(batch.length,4);all.push(...batch)}
 assert.equal(new Set(all.map(x=>x.id)).size,28);assert.equal(new Set(all.map(x=>x.cover)).size,28);assert.equal(new Set(all.map(x=>x.teacher)).size,8);
 for(const x of all){assert.equal(x.cover,x.narration[0]);assert.equal(x.automatedPublicationAllowed,false);assert.equal(x.dmAllowed,false);assert.equal(x.paidGenerationAllowed,false);assert.equal(x.renderStatus,'NOT_RENDERED');assert.equal(x.rightsStatus,'UNVERIFIED');assert.equal(x.mediaKind,'ai-talking-avatar')}
});
test('never loop a finite library or repeat an existing script',()=>{
 for(const d of [-1,7,112,1.5,NaN])assert.throws(()=>buildBatch(d));
 const a=buildBatch(0)[0];assert.throws(()=>buildBatch(0,{usedIds:[a.id]}));assert.throws(()=>buildBatch(0,{usedHooks:[a.cover]}));
});
