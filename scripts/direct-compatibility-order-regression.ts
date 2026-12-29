import assert from "node:assert/strict";
import { prepareDirectCompatibilityInput,isDirectCompatibilityPilotEnabled } from "../app/lib/customerEntry/compatibilityPreparation";
import { issueDirectConfirmation,verifyDirectConfirmation,matchesDirectPendingOrder,matchesDirectEdition,type ConfirmedOrderExpectation } from "../app/lib/customerEntry/directOrderContract";
import type {ProfileDto} from "../app/lib/profiles/types";
import type {OrderRecord} from "../app/lib/purchases/types";
const uid="123e4567-e89b-42d3-a456-426614174001",pid="123e4567-e89b-42d3-a456-426614174000";
const profile:ProfileDto={id:pid,label:"fixture",relationshipType:"self",birthDate:"1990-01-15",birthTime:"12:00",birthTimeKnown:true,gender:"남성",calendarType:"양력",isLeapMonth:false,createdAt:"2026-01-01",updatedAt:"2026-01-01"};
const partner={label:"synthetic",birthDate:"1992-02-11",birthTimeKnown:true,birthTime:"10:00",gender:"여성",calendarType:"음력",isLeapMonth:false};
const ids=["compatibility-romantic","compatibility-workplace","compatibility-friend","compatibility-business","compatibility-family-parent-child","compatibility-family-siblings","compatibility-family-other"];
const secret="fixture-confirmation-key-not-real-123456789";
const now=1760000000000;
for(const productId of ids){
  const other={...partner,...(productId==="compatibility-workplace"?{workplaceRelation:"peer"}:{})};
  const args={productId,profile,partner:other,evaluationDate:"2026-12-05",...(productId==="compatibility-family-parent-child"?{userRole:"parent"}:productId==="compatibility-family-other"?{userRole:"grandparent",relationshipKind:"grandparent_grandchild"}:{})};
  const p=prepareDirectCompatibilityInput(args);
  const expected:ConfirmedOrderExpectation={userId:uid,profileId:pid,productId,amount:p.amount,edition:{editionKey:p.editionKey,inputSnapshot:p.inputSnapshot,referenceSnapshot:p.referenceSnapshot},context:{purpose:"compatibility-v1",partner:other,profileLabel:profile.label}};
  const token=issueDirectConfirmation(secret,expected,now);
  assert(verifyDirectConfirmation(secret,token,expected,now));
  assert(!verifyDirectConfirmation(secret,token,{...expected,context:{purpose:"compatibility-v1",partner:{...other,birthDate:"1992-02-12"},profileLabel:profile.label}},now));
  assert(!verifyDirectConfirmation(secret,token,{...expected,userId:pid},now));
  assert(!verifyDirectConfirmation(secret,token,{...expected,amount:p.amount+1},now));
  assert(!verifyDirectConfirmation(secret,token,expected,now+900001));
  const order:OrderRecord={id:"fixture",userId:uid,profileId:pid,productId,amount:p.amount,status:"pending",paymentProvider:"toss",transactionId:null,createdAt:"2026-12-05",paidAt:null,analysisEditionKey:p.editionKey,analysisInputSnapshot:p.inputSnapshot,analysisReferenceSnapshot:p.referenceSnapshot};
  assert(matchesDirectPendingOrder(expected,order));
  assert(!matchesDirectPendingOrder(expected,{...order,analysisReferenceSnapshot:null}));
  assert(!matchesDirectPendingOrder(expected,{...order,analysisInputSnapshot:null}));
  assert(!matchesDirectPendingOrder(expected,{...order,amount:p.amount+1}));
  assert(!matchesDirectEdition(expected,{...expected.edition,referenceSnapshot:{...p.referenceSnapshot,evaluationYear:2027}}));
}
const env={CUSTOMER_ENTRY_PREPARE_ENABLED:"true",DIRECT_COMPATIBILITY_ENTRY_ENABLED:"true",VERCEL_ENV:"preview",NEXT_PUBLIC_SUPABASE_URL:"https://xdiitqyysmhicjcytckm.supabase.co",TOSS_ENVIRONMENT:"sandbox",TOSS_REVIEW_MODE:"enabled",TOSS_CLIENT_KEY:"test_ck_fixture",TOSS_SECRET_KEY:"test_sk_fixture",TOSS_REVIEW_ACCOUNT_IDS:uid,TOSS_ALLOW_LIVE:"false",TOSS_HYBRID_ROUTING_ENABLED:"false",SOCIAL_PUBLISH_ENABLED:"false"};
assert(isDirectCompatibilityPilotEnabled(env,uid));assert(!isDirectCompatibilityPilotEnabled(env,pid));assert(!isDirectCompatibilityPilotEnabled({...env,VERCEL_ENV:"production"},uid));assert(!isDirectCompatibilityPilotEnabled({...env,DIRECT_COMPATIBILITY_ENTRY_ENABLED:"false"},uid));
console.log("compatibility order confirmation regression: PASS (7 products, token and snapshot boundaries)");

const publicRollout={...{CUSTOMER_ENTRY_PUBLIC_ENABLED:"true",CUSTOMER_ENTRY_PREPARE_ENABLED:"true",VERCEL_ENV:"production",NEXT_PUBLIC_SUPABASE_URL:"https://eiyvdmorqclirvidihlm.supabase.co"},DIRECT_COMPATIBILITY_ENTRY_ENABLED:"true"};
for(const user of ["123e4567-e89b-42d3-a456-426614174000","123e4567-e89b-42d3-a456-426614174001"]){assert(isDirectCompatibilityPilotEnabled(publicRollout,user));for(const key of Object.keys(publicRollout))assert(!isDirectCompatibilityPilotEnabled({...publicRollout,[key]:undefined},user),key);}
assert(!isDirectCompatibilityPilotEnabled(publicRollout,"invalid-user"));
assert(!isDirectCompatibilityPilotEnabled({...publicRollout,VERCEL_ENV:"preview"},"123e4567-e89b-42d3-a456-426614174000"));
assert(!isDirectCompatibilityPilotEnabled({...publicRollout,NEXT_PUBLIC_SUPABASE_URL:"https://xdiitqyysmhicjcytckm.supabase.co"},"123e4567-e89b-42d3-a456-426614174000"));
