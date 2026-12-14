import test from 'node:test';
import assert from 'node:assert/strict';
import {buildBatch,buildV3Review,buildV3LaunchDayReview,buildAdditionalV3Review,validateAdditionalPortrait,validateEditorial,splitCaption} from './generate.mjs';
test('7 days, 28 curiosity-first unique scripts, four categories per day, eight teachers, existing catalog',()=>{
 const all=[];for(let day=0;day<7;day++){const batch=buildBatch(day,{usedIds:all.map(x=>x.id),usedHooks:all.map(x=>x.cover)});assert.equal(batch.length,4);all.push(...batch)}
 assert.equal(new Set(all.map(x=>x.id)).size,28);assert.equal(new Set(all.map(x=>x.cover)).size,28);assert.equal(new Set(all.map(x=>x.teacher)).size,8);
 for(const x of all){assert.equal(x.cover,x.narration[0]);assert.equal(x.ctaMode,'topic-comment-only');assert.match(x.narration[3],/댓글에/);assert.doesNotMatch(x.narration.join(' '),/운보다|사주|명리|운세|팔자|궁합|재성|재다신약|일간|일지|관성|식상|비견|겁재|대운|오행|구매|링크|DM|디엠/);assert.ok(['돈','연애','직장','사람','관계','사업','생활','공부'].includes(x.commentKeywordFuture));assert.ok(x.narration[3].endsWith("댓글에 '"+x.commentKeywordFuture+"' 남겨 주세요."));assert.equal(x.campaignStatus,'INACTIVE_NO_DM');assert.equal(x.automatedPublicationAllowed,false);assert.equal(x.dmAllowed,false);assert.equal(x.paidGenerationAllowed,false);assert.equal(x.renderStatus,'NOT_RENDERED');assert.equal(x.rightsStatus,'UNVERIFIED');assert.equal(x.mediaKind,'ai-talking-avatar');assert.match(x.disclosure,/AI 생성/);assert.deepEqual(x.captionPhrases.map(p=>p.join(' ')),x.narration);assert.ok(x.captionPhrases.flat().every(p=>p.length<=18))}
});
test('never loop a finite library or repeat an existing script including its superseded predecessor',()=>{
 for(const d of [-1,7,112,1.5,NaN])assert.throws(()=>buildBatch(d));
 const a=buildBatch(0)[0];assert.throws(()=>buildBatch(0,{usedIds:[a.id]}));assert.throws(()=>buildBatch(0,{usedIds:[a.supersedes]}));assert.throws(()=>buildBatch(0,{usedHooks:[a.cover]}));
});
test('blocks advertising, false promises, wrong keywords, collecting personal data and guaranteed fortune',()=>{
 const a=buildBatch(0)[0],t={keyword:a.commentKeywordFuture};
 const e={id:a.id,category:a.category,hook:a.narration[0],answer:a.narration[1],example:a.narration[2],cta:a.narration[3],keyword:t.keyword};
 assert.doesNotThrow(()=>validateEditorial(e,t));
 for(const cta of ["운보다 무료 사주에서 함께하세요.","댓글에 '연애' 남겨 주세요.","댓글에 '돈' 남겨 주세요. 링크를 보내 드려요.","댓글에 생년월일을 남겨 주세요.","무조건 부자가 된다. 댓글에 '돈' 남겨 주세요."])assert.throws(()=>validateEditorial({...e,cta},t));
 assert.throws(()=>validateEditorial({...e,hook:'운보다 홈페이지에서 만나요?'},t));
});
test('short captions preserve wording without fake timing or word truncation',()=>{
 const line='돈이 들어와도 나가는 곳은 사람마다 달라요.';
 const p=splitCaption(line);assert.equal(p.join(' '),line);assert.ok(p.every(s=>s.length<=18));assert.throws(()=>splitCaption('가'.repeat(19)));
});

test('rejects jargon in hook, narration and closing even with punctuation or spaces; no legacy keyword',()=>{
 const a=buildBatch(0)[0],t={keyword:a.legacyTopicKeyword};
 const e={id:a.id,category:a.category,hook:a.narration[0],answer:a.narration[1],example:a.narration[2],cta:a.narration[3],keyword:a.commentKeywordFuture};
 assert.doesNotThrow(()=>validateEditorial(e,t));
 for(const term of ['재다신약','재 성','비·견','명리','일지','관성','대운','궁합','오행','도화살','용신','세운','재물운'])for(const field of ['hook','answer','example','cta'])assert.throws(()=>validateEditorial({...e,[field]:term+' '+e[field]},t),/EVERYDAY_KOREAN_REQUIRED/);
 assert.throws(()=>validateEditorial({...e,keyword:'재물운',cta:"댓글에 '재물운' 남겨 주세요."},t));
});

test('V3 is a distinct private, plain-language comparison sample with unchanged historical V2',()=>{
 const v=buildV3Review(),prior=buildBatch(0)[0];
 assert.equal(v.id,'teacher-v3-01');assert.equal(v.supersedes,prior.id);assert.notEqual(v.cover,prior.cover);assert.equal(v.productId,prior.productId);assert.equal(v.commentKeywordFuture,'돈');
 assert.deepEqual(v.captionPhrases.map(g=>g.join(' ')),v.narration);assert.ok(v.captionPhrases.flat().every(s=>s.length<=18));assert.ok(v.emphasis.every(s=>v.narration.join(' ').includes(s)));assert.equal(v.disclosure,'AI 생성 영상');
 assert.equal(v.automatedPublicationAllowed,false);assert.equal(v.paidGenerationAllowed,false);assert.equal(v.dmAllowed,false);assert.equal(v.renderStatus,'NOT_RENDERED');assert.equal(v.rightsStatus,'UNVERIFIED');
 assert.throws(()=>buildV3Review({usedIds:[v.id]}));assert.throws(()=>buildV3Review({usedHooks:[v.cover]}));assert.equal(buildBatch(0)[0].id,'teacher-v2-01');
});

test('V3 launch day reuses exact midnight draft and only prepares three distinct unpublished scripts',()=>{
 const plan=buildV3LaunchDayReview(),e=plan.entries;
 assert.deepEqual(e.map(x=>x.slotKst),['00:00','08:00','12:00','20:00']);
 assert.deepEqual(e.map(x=>x.id),['teacher-v3-01','teacher-v3-02','teacher-v3-03','teacher-v3-04']);
 assert.deepEqual(e.map(x=>x.commentKeywordFuture),['돈','연애','직장','사람']);
 assert.deepEqual(e.map(x=>x.productId),['money-saving-discipline','relationship-current','career-workplace-adaptation','social-network-expansion']);
 assert.equal(e[0].existingDraftUuid,'5982762385008249915');
 assert.equal(e[0].artifactSha256,'b2c75f4c1aeae6250c3d0452705bd011d8e2191fa757761b489174566c1f0329');
 assert.equal(e[0].renderStatus,'EXISTING_APPROVED_MP4_DO_NOT_RENDER');
 assert.deepEqual(e[0].narration,buildV3Review().narration);
 assert.equal(new Set(e.map(x=>x.teacher)).size,4);
 for(const [i,x] of e.entries()){
  assert.equal(x.launchDate,null);assert.equal(x.launchAuthorized,false);assert.equal(x.dmAllowed,false);assert.equal(x.automatedPublicationAllowed,false);assert.equal(x.paidGenerationAllowed,false);
  assert.deepEqual(x.captionPhrases.map(g=>g.join(' ')),x.narration);assert.ok(x.captionPhrases.flat().every(p=>p.length<=18));assert.ok(x.emphasis.every(s=>x.narration.join(' ').includes(s)));
  if(i){assert.equal(x.existingDraftUuid,null);assert.equal(x.artifactSha256,null);assert.equal(x.renderStatus,'NOT_RENDERED');assert.equal(x.rightsStatus,'UNVERIFIED');assert.equal(x.requiresNewPortraitAndAudiovisualReview,true);assert.deepEqual(x.narration,buildBatch(0)[i].narration);}
  assert.throws(()=>buildV3LaunchDayReview({usedIds:[x.id]}));assert.throws(()=>buildV3LaunchDayReview({usedHooks:[x.cover]}));
 }
 assert.equal(plan.publicationAllowed,false);assert.equal(plan.dmAllowed,false);
});

test('additional V3 source gate blocks missing or mismatched approval, low resolution and Geumun reuse',()=>{
 const plan=buildV3LaunchDayReview().entries;
 for(const e of plan.slice(1))assert.throws(()=>validateAdditionalPortrait(e,undefined),/V3_ADDITIONAL_PORTRAIT_NOT_APPROVED/);
 assert.throws(()=>buildAdditionalV3Review('teacher-v3-01'),/V3_ADDITIONAL_EPISODE_ONLY/);
 const e=plan[1],r={episodeId:e.id,teacher:e.teacher,path:'review-assets/yeonhwa-video-candidate.png',sha256:'a'.repeat(64),bytes:100000,dimensions:[1024,1536],sourceKind:'generated-resemblance-candidate',sourceStorage:'staging-private-portrait-chunks',privateMotionReviewAuthorized:true,publicSourceReleaseAllowed:false,commercialAnimationPermitted:false,approvalEvidence:'synthetic fixture only'};
 assert.equal(validateAdditionalPortrait(e,r).sha256,r.sha256);
 for(const bad of [{teacher:'금운'},{episodeId:'teacher-v3-03'},{path:'../public/teachers/yeonhwa-full-v4.webp'},{dimensions:[128,257]},{privateMotionReviewAuthorized:false},{publicSourceReleaseAllowed:true},{commercialAnimationPermitted:true},{sourceStorage:'public-github'},{approvalEvidence:''},{sha256:'1b09df8e84f98e34c24f3fc41a9cec2854f21a5fa59be623a51c684bfd57a116'}])assert.throws(()=>validateAdditionalPortrait(e,{...r,...bad}),/V3_ADDITIONAL_PORTRAIT_NOT_APPROVED/);
});
