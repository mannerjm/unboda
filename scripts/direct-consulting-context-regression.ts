import assert from "node:assert/strict";
import {prepareDirectConsultingContext,directConsultingProfileEngine,isDirectConsultingPilotEnabled,resolveConsultingFoundation} from "../app/lib/customerEntry/consultingPreparation";
import type {ProfileDto} from "../app/lib/profiles/types";
import type {FreeAnalysisResultRecord} from "../app/lib/freeAnalysisResults/server";
const uid="123e4567-e89b-42d3-a456-426614174001",pid="123e4567-e89b-42d3-a456-426614174000";
const base:ProfileDto={id:pid,label:"synthetic",relationshipType:"self",birthDate:"1990-01-15",birthTime:"12:00",birthTimeKnown:true,gender:"남성",calendarType:"양력",isLeapMonth:false,createdAt:"2026-01-01",updatedAt:"2026-01-01"};
function deps(profile:ProfileDto,free:FreeAnalysisResultRecord|null=null){return {...directConsultingProfileEngine,loadOwnedProfile:async(id:string)=>id===profile.id?profile:null,loadActiveProfile:async()=>profile,loadFreeResult:async()=>free};}
async function main(){
  for(const calendarType of ["양력","음력"] as const)for(const birthTimeKnown of [true,false]){
    const profile={...base,calendarType,birthTimeKnown};
    const result=await prepareDirectConsultingContext(uid,pid,deps(profile));
    assert.equal(result.context.foundationSource,"current_chart_only");
    assert.equal(result.free,null);assert.equal(result.context.freeAnalysis,null);assert.equal(result.context.storedAnalysisPeriod,null);
    assert.equal(Boolean(result.chart.hourPillarHanja),birthTimeKnown);
    assert.equal(result.context.birthInputs.birthTime,birthTimeKnown?profile.birthTime:null);
  }
  const chart=directConsultingProfileEngine.calculate(base);
  const free={id:"fixture-free",userId:uid,profileId:pid,profileFingerprint:directConsultingProfileEngine.fingerprint(base),profileSnapshot:base,status:"completed",content:{profile:base,saju:chart},errorCode:null,updatedAt:"2026-01-01"} as unknown as FreeAnalysisResultRecord;
  assert.equal((await prepareDirectConsultingContext(uid,pid,deps(base,free))).context.foundationSource,"current_chart_with_verified_free");
  for(const stale of [{...free,status:"failed" as const},{...free,profileFingerprint:"stale"},{...free,content:null}]){
    const out=await prepareDirectConsultingContext(uid,pid,deps(base,stale));assert.equal(out.free,null);assert.equal(out.context.foundationSource,"current_chart_only");
  }
  await assert.rejects(prepareDirectConsultingContext(uid,pid,deps(base,{...free,userId:pid})),/PROFILE_BOUNDARY_MISMATCH/);
  await assert.rejects(prepareDirectConsultingContext(uid,pid,{...deps(base),loadOwnedProfile:async()=>null}),/PROFILE_BOUNDARY_MISMATCH/);
  await assert.rejects(prepareDirectConsultingContext(uid,pid,{...deps(base),loadActiveProfile:async()=>null}),/PROFILE_BOUNDARY_MISMATCH/);
  await assert.rejects(prepareDirectConsultingContext(uid,pid,deps({...base,birthTimeKnown:null})),/BIRTH_TIME_CONFIRMATION_REQUIRED/);
  let reads=0;
  await assert.rejects(prepareDirectConsultingContext(uid,pid,{...deps(base),loadOwnedProfile:async()=>++reads<3?base:{...base,birthDate:"1990-01-16"}}),/PROFILE_BOUNDARY_MISMATCH/);
  const env={CUSTOMER_ENTRY_PREPARE_ENABLED:"true",DIRECT_AI_ENTRY_ENABLED:"true",VERCEL_ENV:"preview",NEXT_PUBLIC_SUPABASE_URL:"https://xdiitqyysmhicjcytckm.supabase.co",TOSS_ENVIRONMENT:"sandbox",TOSS_REVIEW_MODE:"enabled",TOSS_CLIENT_KEY:"test_ck_fixture",TOSS_SECRET_KEY:"test_sk_fixture",TOSS_REVIEW_ACCOUNT_IDS:uid,TOSS_ALLOW_LIVE:"false",TOSS_HYBRID_ROUTING_ENABLED:"false",SOCIAL_PUBLISH_ENABLED:"false"};
  assert(isDirectConsultingPilotEnabled(env,uid));assert(!isDirectConsultingPilotEnabled(env,pid));
  for(const key of Object.keys(env))assert(!isDirectConsultingPilotEnabled({...env,[key]:undefined},uid),key);
  assert(!isDirectConsultingPilotEnabled({...env,VERCEL_ENV:"production"},uid));
  let directCalls=0;
  const direct=async()=>{directCalls++;return "chart";};
  const noFree=async()=>{throw new Error("AI_CONSULTING_FREE_ANALYSIS_REQUIRED");};
  assert.deepEqual(await resolveConsultingFoundation(true,async()=>"free",direct),{mode:"legacy",value:"free"});
  await assert.rejects(resolveConsultingFoundation(false,noFree,direct),/FREE_ANALYSIS_REQUIRED/);
  for(const code of ["AI_CONSULTING_PROFILE_BOUNDARY_MISMATCH","EMAIL_NOT_VERIFIED","database unavailable"])await assert.rejects(resolveConsultingFoundation(true,async()=>{throw new Error(code);},direct),new RegExp(code));
  assert.equal(directCalls,0);
  assert.deepEqual(await resolveConsultingFoundation(true,noFree,direct),{mode:"direct",value:"chart"});assert.equal(directCalls,1);
  console.log("direct consulting context regression: PASS (canonical chart, optional verified free, profile isolation, fail-closed pilot)");
}
void main().catch(e=>{console.error(e);process.exitCode=1;});

const publicRollout={...{CUSTOMER_ENTRY_PUBLIC_ENABLED:"true",CUSTOMER_ENTRY_PREPARE_ENABLED:"true",VERCEL_ENV:"production",NEXT_PUBLIC_SUPABASE_URL:"https://eiyvdmorqclirvidihlm.supabase.co"},DIRECT_AI_ENTRY_ENABLED:"true"};
for(const user of ["123e4567-e89b-42d3-a456-426614174000","123e4567-e89b-42d3-a456-426614174001"]){assert(isDirectConsultingPilotEnabled(publicRollout,user));for(const key of Object.keys(publicRollout))assert(!isDirectConsultingPilotEnabled({...publicRollout,[key]:undefined},user),key);}
assert(!isDirectConsultingPilotEnabled(publicRollout,"invalid-user"));
assert(!isDirectConsultingPilotEnabled({...publicRollout,VERCEL_ENV:"preview"},"123e4567-e89b-42d3-a456-426614174000"));
assert(!isDirectConsultingPilotEnabled({...publicRollout,NEXT_PUBLIC_SUPABASE_URL:"https://xdiitqyysmhicjcytckm.supabase.co"},"123e4567-e89b-42d3-a456-426614174000"));
