import assert from "node:assert/strict";
import { prepareFoundation } from "../app/lib/customerEntry/foundation";
import { parseEntryDestination, buildEntryReturnPath, buildEntryProfileHref } from "../app/lib/customerEntry/returnTo";
import { isIsolatedEntryPreparationEnabled, isPublicCustomerEntryEnabled, isCustomerEntryPreparationEnabled, isCustomerEntryPaymentEnvironmentAllowed } from "../app/lib/customerEntry/isolation";
import { buildVerifiedConsultingChart } from "../app/lib/aiConsulting/consultingFoundation";
import { validateProfileInput, type ProfileDto } from "../app/lib/profiles/types";
const id = "123e4567-e89b-42d3-a456-426614174000";
const profile: ProfileDto = { id, label:"test", relationshipType:"self", birthDate:"1990-01-15", birthTime:"12:00", birthTimeKnown:false, gender:"남성", calendarType:"양력", isLeapMonth:false, createdAt:"2026-01-01", updatedAt:"2026-01-01" };
const deps = { loadOwnedProfile: async () => profile, loadActiveProfile: async () => profile, validate: (p: ProfileDto) => validateProfileInput(p).valid, calculate: buildVerifiedConsultingChart, fingerprint: (p: ProfileDto) => JSON.stringify([p.birthDate,p.birthTime,p.birthTimeKnown]) };
async function main() {
  for (const purpose of ["product","consulting"] as const) {
    const ready = await prepareFoundation(deps, id, purpose);
    assert(!ready.chart.hourPillarHanja);
    await assert.rejects(prepareFoundation({...deps, loadOwnedProfile:async()=>null}, id, purpose), /PROFILE_BOUNDARY_MISMATCH/);
    await assert.rejects(prepareFoundation({...deps, loadActiveProfile:async()=>null}, id, purpose), /PROFILE_BOUNDARY_MISMATCH/);
  }
  const known = {...profile,birthTimeKnown:true};
  assert((await prepareFoundation({...deps,loadOwnedProfile:async()=>known},id,"product")).chart.hourPillarHanja);
  await assert.rejects(prepareFoundation({...deps,loadOwnedProfile:async()=>({...profile,birthTimeKnown:null})},id,"product"),/BIRTH_TIME_CONFIRMATION_REQUIRED/);
  let reads=0;
  await assert.rejects(prepareFoundation({...deps,loadOwnedProfile:async()=>++reads===1?profile:{...profile,birthDate:"1990-01-16"}},id,"product"),/PROFILE_CHANGED/);
  for(const s of ["//evil.test","/checkout/foo?birthDate=x","/checkout/../admin","/checkout/%2fadmin","/admin","/ai-consulting?x=y","/checkout/foo\n"]) assert.equal(parseEntryDestination(s),null);
  assert.equal(buildEntryReturnPath({kind:"product",productId:"wealth"},id),"/checkout/wealth?profileId="+id);
  assert.equal(buildEntryReturnPath({kind:"consulting"},id),"/ai-consulting?entryProfileId="+id);
  assert.equal(buildEntryProfileHref({kind:"product",productId:"wealth"}),"/mypage?entryReturnTo=/checkout/wealth");
  assert.equal(buildEntryProfileHref({kind:"consulting"}),"/mypage?entryReturnTo=/ai-consulting");
  const env={CUSTOMER_ENTRY_PREPARE_ENABLED:"true",VERCEL_ENV:"preview",NEXT_PUBLIC_SUPABASE_URL:"https://xdiitqyysmhicjcytckm.supabase.co",TOSS_ENVIRONMENT:"sandbox",TOSS_REVIEW_MODE:"enabled",TOSS_CLIENT_KEY:"test_ck_fixture",TOSS_SECRET_KEY:"test_sk_fixture",TOSS_REVIEW_ACCOUNT_IDS:id,TOSS_ALLOW_LIVE:"false",TOSS_HYBRID_ROUTING_ENABLED:"false",SOCIAL_PUBLISH_ENABLED:"false"};
  assert(isIsolatedEntryPreparationEnabled(env));
  assert(!isIsolatedEntryPreparationEnabled({}));
  for(const key of Object.keys(env)) assert(!isIsolatedEntryPreparationEnabled({...env,[key]:undefined}),key);
  assert(!isIsolatedEntryPreparationEnabled({...env,VERCEL_ENV:"production"}));
  assert(!isIsolatedEntryPreparationEnabled({...env,TOSS_SECRET_KEY:"live_sk_fixture"}));
  assert(!isIsolatedEntryPreparationEnabled({...env,TOSS_CLIENT_KEY:"live_ck_fixture"}));
  assert(!isIsolatedEntryPreparationEnabled({...env,TOSS_REVIEW_ACCOUNT_IDS:"bad"}));
  console.log("customer-entry-preparation regression: PASS");
}
void main().catch(error=>{console.error(error);process.exitCode=1;});

const publicLaunch={CUSTOMER_ENTRY_PUBLIC_ENABLED:"true",CUSTOMER_ENTRY_PREPARE_ENABLED:"true",VERCEL_ENV:"production",NEXT_PUBLIC_SUPABASE_URL:"https://eiyvdmorqclirvidihlm.supabase.co"};
assert(isPublicCustomerEntryEnabled(publicLaunch));assert(isCustomerEntryPreparationEnabled(publicLaunch));
assert(isCustomerEntryPaymentEnvironmentAllowed(publicLaunch,"production"));assert(isCustomerEntryPaymentEnvironmentAllowed(publicLaunch,"sandbox"));assert(!isCustomerEntryPaymentEnvironmentAllowed(publicLaunch,"unknown"));
for(const key of Object.keys(publicLaunch)){const disabled={...publicLaunch,[key]:undefined};assert(!isCustomerEntryPreparationEnabled(disabled),key);assert(!isCustomerEntryPaymentEnvironmentAllowed(disabled,"production"),key);}
assert(!isCustomerEntryPaymentEnvironmentAllowed({...publicLaunch,VERCEL_ENV:"preview"},"production"));
assert(!isCustomerEntryPaymentEnvironmentAllowed({...publicLaunch,NEXT_PUBLIC_SUPABASE_URL:"https://xdiitqyysmhicjcytckm.supabase.co"},"production"));
