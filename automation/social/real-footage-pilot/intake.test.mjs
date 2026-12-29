import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {assessIntake,inspectLocalClip} from "./intake.mjs";
const manifest=JSON.parse(readFileSync(new URL("./money-pilot.json",import.meta.url),"utf8"));
const assets=manifest.scenes.map((s,i)=>({sourceId:s.sourceId,sourceUrl:s.sourceUrl,creator:s.creator,licenseUrl:manifest.sourceLicense,sha256:String(i+1).repeat(64),kind:"recorded-live-action",rightsReviewed:true,motionHumanReviewed:true,neutralContextReviewed:true,noIdentifiablePersonOrBrand:true,noImpliedEndorsement:true,probeVerified:true,width:1080,height:1920,duration:9}));
test("candidate manifest alone cannot pass; no synthetic test can authorize publishing",()=>{assert.equal(assessIntake({manifest,assets:[]}).ok,false);const r=assessIntake({manifest,assets});assert.equal(r.ok,true);assert.equal(r.publicationAllowed,false)});
test("duplicate source, same bytes, prior use, unverified rights and synthetic animation fail",()=>{for(const a of [{...assets[1],sourceId:assets[0].sourceId},{...assets[1],sha256:assets[0].sha256},{...assets[1],rightsReviewed:false},{...assets[1],kind:"moving-graphics"},{...assets[1],motionHumanReviewed:false},{...assets[1],noImpliedEndorsement:false},{...assets[1],noIdentifiablePersonOrBrand:false},{...assets[1],probeVerified:false},{...assets[1],duration:4}])assert.equal(assessIntake({manifest,assets:[assets[0],a,...assets.slice(2)]}).ok,false);assert.equal(assessIntake({manifest,assets,priorSourceIds:[assets[0].sourceId]}).ok,false)});
test("missing local original is not treated as verified",async()=>{await assert.rejects(inspectLocalClip("/tmp/no-unboda-real-clip.mp4","1".repeat(64)))});
