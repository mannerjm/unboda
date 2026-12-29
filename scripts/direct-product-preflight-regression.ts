import assert from "node:assert/strict";
import { getLaunchProductIds } from "../app/lib/paidAnalysisTopicConfig";
import { prepareDirectProductInput, isDirectProductPilotEnabled, isSupportedDirectProduct, DirectProductBirthTimeRequiredError } from "../app/lib/customerEntry/productPreparation";
import { getAnalysisEditionPolicy } from "../app/lib/analysisEditionPolicy";
import { resolveAnalysisInputProfileVersion } from "../app/lib/analysisInputSnapshot";
import type { ProfileDto } from "../app/lib/profiles/types";

const id = "123e4567-e89b-42d3-a456-426614174000";
const userId = "123e4567-e89b-42d3-a456-426614174001";
const base: ProfileDto = { id, label:"synthetic", relationshipType:"self", birthDate:"1990-01-15", birthTime:"12:00", birthTimeKnown:true, gender:"남성", calendarType:"양력", isLeapMonth:false, createdAt:"2026-01-01", updatedAt:"2026-01-01" };
const fixtures: Array<{ name:string; profile:ProfileDto }> = [
  { name:"solar-known", profile:base },
  { name:"solar-unknown", profile:{...base,birthTimeKnown:false} },
  { name:"lunar-known", profile:{...base,calendarType:"음력",gender:"여성"} },
  { name:"lunar-unknown", profile:{...base,calendarType:"음력",gender:"여성",birthTimeKnown:false} },
];
const env = { CUSTOMER_ENTRY_PREPARE_ENABLED:"true", DIRECT_PRODUCT_ENTRY_ENABLED:"true", VERCEL_ENV:"preview", NEXT_PUBLIC_SUPABASE_URL:"https://xdiitqyysmhicjcytckm.supabase.co", TOSS_ENVIRONMENT:"sandbox", TOSS_REVIEW_MODE:"enabled", TOSS_CLIENT_KEY:"test_ck_fixture", TOSS_SECRET_KEY:"test_sk_fixture", TOSS_REVIEW_ACCOUNT_IDS:userId, TOSS_ALLOW_LIVE:"false", TOSS_HYBRID_ROUTING_ENABLED:"false", SOCIAL_PUBLISH_ENABLED:"false" };
async function main() {
  assert(isDirectProductPilotEnabled(env,userId));
  assert(!isDirectProductPilotEnabled(env,id));
  for (const key of Object.keys(env)) assert(!isDirectProductPilotEnabled({...env,[key]:undefined},userId),key);
  assert(!isDirectProductPilotEnabled({...env,VERCEL_ENV:"production"},userId));
  assert(!isSupportedDirectProduct("unknown-product"));
  await assert.rejects(prepareDirectProductInput({userId,profile:base,productId:"unknown-product"}),/DIRECT_PRODUCT_UNSUPPORTED/);
  await assert.rejects(prepareDirectProductInput({userId,profile:{...base,birthTimeKnown:null},productId:"wealth"}),/BIRTH_TIME_CONFIRMATION_REQUIRED/);
  const ids=getLaunchProductIds();
  assert(ids.length>0);
  assert.equal(new Set(ids).size,ids.length);
  let count=0, blocked=0;
  for(const productId of ids) for(const {name,profile} of fixtures) {
    try {
      assert(isSupportedDirectProduct(productId));
      if (getAnalysisEditionPolicy(productId) === "DAEUN" && profile.birthTimeKnown === false) {
        await assert.rejects(prepareDirectProductInput({userId,profile,productId,anchorDate:"2026-12-05"}), (error: unknown) => error instanceof DirectProductBirthTimeRequiredError && error.code === "DIRECT_PRODUCT_BIRTH_TIME_REQUIRED");
        blocked++;
        continue;
      }
      const out=await prepareDirectProductInput({userId,profile,productId,anchorDate:"2026-12-05"});
      assert.equal(out.paidInput.productId,productId);
      assert.equal(resolveAnalysisInputProfileVersion(out.edition.inputSnapshot,profile),"current");
      assert.equal(resolveAnalysisInputProfileVersion(out.edition.inputSnapshot,{...profile,birthDate:"1990-01-16"}),"previous");
      assert(out.edition.editionKey);
      const birth=JSON.parse(out.paidInput.birthData);
      assert.equal(birth.birthTimeKnown,profile.birthTimeKnown);
      if(!profile.birthTimeKnown) assert(!birth.hourPillarHanja);
      count++;
    } catch(error) { throw new Error("direct product input failed: "+productId+" / "+name,{cause:error}); }
  }
  assert.equal(blocked,ids.filter(id=>getAnalysisEditionPolicy(id)==="DAEUN").length*2);
  assert.equal(count+blocked,ids.length*fixtures.length);
  console.log("direct-product preflight regression: PASS "+count+" ready + "+blocked+" expected blocks ("+ids.length+" products, "+fixtures.length+" profiles)");
}
void main().catch(error=>{console.error(error);process.exitCode=1;});

const publicRollout={...{CUSTOMER_ENTRY_PUBLIC_ENABLED:"true",CUSTOMER_ENTRY_PREPARE_ENABLED:"true",VERCEL_ENV:"production",NEXT_PUBLIC_SUPABASE_URL:"https://eiyvdmorqclirvidihlm.supabase.co"},DIRECT_PRODUCT_ENTRY_ENABLED:"true"};
for(const user of ["123e4567-e89b-42d3-a456-426614174000","123e4567-e89b-42d3-a456-426614174001"]){assert(isDirectProductPilotEnabled(publicRollout,user));for(const key of Object.keys(publicRollout))assert(!isDirectProductPilotEnabled({...publicRollout,[key]:undefined},user),key);}
assert(!isDirectProductPilotEnabled(publicRollout,"invalid-user"));
assert(!isDirectProductPilotEnabled({...publicRollout,VERCEL_ENV:"preview"},"123e4567-e89b-42d3-a456-426614174000"));
assert(!isDirectProductPilotEnabled({...publicRollout,NEXT_PUBLIC_SUPABASE_URL:"https://xdiitqyysmhicjcytckm.supabase.co"},"123e4567-e89b-42d3-a456-426614174000"));
