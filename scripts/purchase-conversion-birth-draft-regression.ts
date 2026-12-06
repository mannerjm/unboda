import assert from "node:assert/strict";
import { lunarToSolar, calculateSaju } from "@fullstackfamily/manseryeok";
import { getSaju } from "../app/lib/manse";
import { prepareConversionBirthRecord } from "../app/lib/purchaseConversion/birthProvenance";
import { emptyConversionBirthDraft,validateConversionBirthDraft } from "../app/lib/purchaseConversion/birthDraft";
import { BIRTH_TIME_RANGES,getBirthTimeOptions } from "../app/lib/guestFreeAnalyses/birthTimeRanges";
const now=new Date("2026-12-05T12:00:00Z");
const base={...emptyConversionBirthDraft(),label:"테스트",gender:"남성" as const,birthDate:"1990-01-01",range:"early-zi",birthTime:"00:00"};
const check=(patch:Partial<typeof base>)=>validateConversionBirthDraft({...base,...patch},"wealth",now);
assert(check({}).valid);
for(const birthDate of ["","1899-12-31","2026-12-06","2023-02-29","1990-13-01"])assert(!check({birthDate}).valid,birthDate);
assert(check({birthDate:"2000-02-29"}).valid);
assert(!check({label:" "}).valid);assert(!check({birthTime:"01:31"}).valid);assert(!check({birthTime:""}).valid);assert(!check({isLeapMonth:true}).valid);
const unknown=check({birthTimeKnown:false,birthTime:"",range:""});assert(unknown.valid&&unknown.value.birthTime==="12:00"&&unknown.value.birthTimeKnown===false);
for(const group of BIRTH_TIME_RANGES)for(const birthTime of getBirthTimeOptions(group.id))assert(check({range:group.id,birthTime}).valid,birthTime);
assert(check({calendarType:"음력",birthDate:"2024-01-01"}).valid);
assert(check({calendarType:"음력",birthDate:"2023-02-01",isLeapMonth:true}).valid);
assert(!check({calendarType:"음력",birthDate:"2024-01-01",isLeapMonth:true}).valid);
assert(!check({calendarType:"음력",birthDate:"2024-01-31"}).valid);
assert(!check({calendarType:"음력",birthDate:"2026-12-05"}).valid);
assert(!validateConversionBirthDraft({...base,birthTimeKnown:false,birthTime:"",range:""},"daeun-current",now).valid);
assert(!validateConversionBirthDraft(base,"unknown",now).valid);
console.log("purchase conversion birth draft: PASS 1440 civil minutes, solar bounds, lunar round-trip, leap month, unknown-time and DAEUN gate");

let convertedCases=0;
for(let year=1990;year<=2025;year++){
 for(const leap of [false,true]){
  for(const day of [29,30]){
   const birthDate=year+"-02-"+day;
   const raw={...base,calendarType:"음력" as const,birthDate,isLeapMonth:leap};
   const pending=validateConversionBirthDraft(raw,"wealth",now);
   if(pending.valid||!pending.solarConfirmation)continue;
   const solarDate=pending.solarConfirmation.solarDate;
   assert.equal(pending.solarConfirmation.originalBirthDate,birthDate);
   assert(!validateConversionBirthDraft(raw,"wealth",now,"1990-01-01").valid);
   for(const [birthTime,birthTimeKnown,range] of [["00:00",true,"early-zi"],["",false,""]] as const){
     const draft={...raw,birthTime,birthTimeKnown,range};
     const accepted=validateConversionBirthDraft(draft,"wealth",now,solarDate);
     assert(!prepareConversionBirthRecord(draft,"wealth",now).valid);
     assert(!prepareConversionBirthRecord(draft,"wealth",now,"1990-01-01").valid);
     const record=prepareConversionBirthRecord(draft,"wealth",now,solarDate);
     assert(record.valid);
     assert.deepEqual(record.record.original,{birthDate,calendarType:"음력",isLeapMonth:leap});
     assert.equal(record.record.representation,"confirmed-solar");
     assert.equal(record.record.calculationInput.birthDate,solarDate);
     assert.equal(record.record.calculationInput.birthTimeKnown,birthTimeKnown);
     assert(accepted.valid);assert.equal(accepted.value.birthDate,solarDate);
     assert.equal(accepted.value.calendarType,"양력");assert.equal(accepted.value.isLeapMonth,false);
     assert.deepEqual(accepted.normalizedFrom,{birthDate,isLeapMonth:leap});
     const clock=birthTimeKnown?birthTime:"12:00";
     const [y,m,d]=birthDate.split("-").map(Number);
     const {solar}=lunarToSolar(y,m,d,leap);
     const [hour,minute]=clock.split(":").map(Number);
     const a=calculateSaju(solar.year,solar.month,solar.day,hour,minute);
     const b=getSaju(solarDate,clock,"양력","평달","남성","2026-12-05",birthTimeKnown);
     for(const k of ["yearPillarHanja","monthPillarHanja","dayPillarHanja"] as const)assert.equal(a[k],b[k],birthDate+" "+k);
     if(birthTimeKnown)assert.equal(a.hourPillarHanja,b.hourPillarHanja,birthDate+" hourPillarHanja");
     else assert(b.hourPillarHanja===undefined||b.hourPillarHanja==="",birthDate+" unknown hour must be absent");
     if(!birthTimeKnown)assert(!b.hourPillarHanja);
     convertedCases++;
   }
  }
 }
}
assert(convertedCases>0,"must exercise real valid lunar dates that cannot fit SQL date");
console.log("purchase conversion lunar storage bridge: PASS "+convertedCases+" chart equivalence cases with explicit confirmation");

import {planMemberProfileSelection,planGuestProfileReview} from "../app/lib/purchaseConversion/accountContinuity";
import type {ProfileDto} from "../app/lib/profiles/types";
const fixture = check({});
assert(fixture.valid);
const makeProfile = (n:number, patch:Partial<ProfileDto>={}):ProfileDto => ({...fixture.value,id:"123e4567-e89b-42d3-a456-"+String(n).padStart(12,"0"),createdAt:"2026-01-01",updatedAt:"2026-01-01",...patch});
const self=makeProfile(1),child=makeProfile(2,{relationshipType:"child"}),other=makeProfile(3,{relationshipType:"other"});
const owned=[self,child,other];
const select=(id:string,product="wealth")=>planMemberProfileSelection(owned,id,product);
assert.deepEqual(select(child.id),{kind:"selected",profileId:child.id});
assert.deepEqual(select(makeProfile(99).id),{kind:"blocked",reason:"PROFILE_REQUIRED"});
assert.deepEqual(select("bad"),{kind:"blocked",reason:"PROFILE_REQUIRED"});
assert.deepEqual(select(self.id,"unknown"),{kind:"blocked",reason:"PRODUCT_UNSUPPORTED"});
assert.deepEqual(planMemberProfileSelection([makeProfile(1,{birthTimeKnown:null})],self.id,"wealth"),{kind:"blocked",reason:"BIRTH_TIME_CONFIRMATION_REQUIRED"});
const noonUnknown=makeProfile(4,{birthTime:"12:00",birthTimeKnown:false});
assert.deepEqual(planMemberProfileSelection([noonUnknown],noonUnknown.id,"daeun-current"),{kind:"blocked",reason:"DAEUN_TIME_REQUIRED"});
assert.deepEqual(planGuestProfileReview(owned,{...fixture.value,label:"새 이름"},"wealth"),{kind:"choose-existing",profileIds:[self.id]});
assert.deepEqual(planGuestProfileReview(owned,{...fixture.value,relationshipType:"child"},"wealth"),{kind:"choose-existing",profileIds:[child.id]});
assert.deepEqual(planGuestProfileReview(owned,{...fixture.value,birthDate:"1990-01-02"},"wealth"),{kind:"blocked",reason:"SELF_PROFILE_CONFLICT"});
assert.deepEqual(planGuestProfileReview(owned,{...fixture.value,relationshipType:"parent"},"wealth"),{kind:"new-profile-review"});
assert.deepEqual(planGuestProfileReview([noonUnknown],{...noonUnknown,birthTimeKnown:true},"wealth"),{kind:"blocked",reason:"SELF_PROFILE_CONFLICT"});
assert.deepEqual(planGuestProfileReview(owned,fixture.value,"wealth",{birthDate:"1990-02-30",isLeapMonth:false}),{kind:"blocked",reason:"LUNAR_PROVENANCE_UNRESOLVED"});
const duplicate=makeProfile(5,{relationshipType:"child"});
assert.deepEqual(planGuestProfileReview([child,duplicate],child,"wealth"),{kind:"choose-existing",profileIds:[child.id,duplicate.id]});
assert.deepEqual(planMemberProfileSelection([self,self],self.id,"wealth"),{kind:"blocked",reason:"PROFILE_REQUIRED"});
const full=[self,...Array.from({length:9},(_,i)=>makeProfile(i+10,{relationshipType:"child"}))];
assert.deepEqual(planGuestProfileReview(full,{...fixture.value,relationshipType:"parent"},"wealth"),{kind:"blocked",reason:"PROFILE_LIMIT_REACHED"});
assert.deepEqual(planGuestProfileReview(full,fixture.value,"wealth"),{kind:"choose-existing",profileIds:[self.id]});
console.log("purchase conversion account continuity: PASS synthetic selection, foreign ID exclusion, relationship identity, explicit birth time, duplicate review, self conflict, 10-profile limit and lunar provenance gate");

const entered=prepareConversionBirthRecord(base,"wealth",now);
assert(entered.valid&&entered.record.representation==="as-entered");
assert.deepEqual(entered.record.original,{birthDate:base.birthDate,calendarType:"양력",isLeapMonth:false});
const lunarRecord=prepareConversionBirthRecord({...base,calendarType:"음력",birthDate:"2023-02-01",isLeapMonth:true},"wealth",now);
assert(lunarRecord.valid&&lunarRecord.record.representation==="as-entered");
assert.deepEqual(lunarRecord.record.original,{birthDate:"2023-02-01",calendarType:"음력",isLeapMonth:true});
assert(!prepareConversionBirthRecord({...base,calendarType:"음력",birthDate:"2024-01-01",isLeapMonth:true},"wealth",now).valid);
console.log("purchase conversion birth provenance: PASS original calendar, leap flag, explicit conversion and calculation representation; no persistence");

import {issuePurchaseContinuation,proposePurchaseContinuationClaim,reviewClaimedPurchaseContinuation,PURCHASE_CONTINUATION_TTL_MS,PURCHASE_CONTINUATION_COOKIE_OPTIONS,PURCHASE_CONTINUATION_RETURN_PATH} from "../app/lib/purchaseConversion/purchaseContinuation";
const accountA="123e4567-e89b-42d3-a456-426614174001";
const accountB="123e4567-e89b-42d3-a456-426614174002";
const issued=issuePurchaseContinuation(base,"wealth",now);
assert(issued.ok);
const {row,credential}=issued;
assert.equal(row.productId,"wealth");
assert.equal(row.birth.original.birthDate,base.birthDate);
assert.equal(row.expiresAt-row.createdAt,PURCHASE_CONTINUATION_TTL_MS);
assert(!JSON.stringify(row).includes(credential.split(".")[1]));
assert(!credential.includes(base.birthDate)&&!credential.includes(base.label));
assert.equal(PURCHASE_CONTINUATION_RETURN_PATH,"/auth/complete-purchase-preview");
assert(PURCHASE_CONTINUATION_COOKIE_OPTIONS.httpOnly&&PURCHASE_CONTINUATION_COOKIE_OPTIONS.secure);
assert.equal(PURCHASE_CONTINUATION_COOKIE_OPTIONS.sameSite,"lax");
assert(!issuePurchaseContinuation(base,"unknown",now).ok);
assert(!issuePurchaseContinuation({...base,birthDate:"2023-02-29"},"wealth",now).ok);
assert(!issuePurchaseContinuation(base,"wealth",new Date(NaN)).ok);
const claim=(user:string|null,product="wealth",token:unknown=credential,date=now)=>proposePurchaseContinuationClaim(row,token,product,user,date);
assert.deepEqual(claim(null),{ok:false,reason:"AUTH_REQUIRED"});
assert.deepEqual(claim(accountA,"career"),{ok:false,reason:"PRODUCT_MISMATCH"});
assert.deepEqual(claim(accountA,"wealth",credential.slice(0,-2)+"!!"),{ok:false,reason:"INVALID_CREDENTIAL"});
const replacement=issuePurchaseContinuation(base,"wealth",now);assert(replacement.ok);
assert.deepEqual(claim(accountA,"wealth",replacement.credential),{ok:false,reason:"INVALID_CREDENTIAL"});
assert.deepEqual(claim(accountA,"wealth",credential,new Date(row.expiresAt)),{ok:false,reason:"EXPIRED"});
assert.deepEqual(reviewClaimedPurchaseContinuation(row,credential,"wealth",accountA,owned,now),{ok:false,reason:"CLAIM_REQUIRED"});
const claimA=claim(accountA),claimB=claim(accountB);assert(claimA.ok&&claimB.ok);
// Simulated compare-and-swap only: two concurrent proposals cannot both commit.
let stored=row;
const cas=(proposal:typeof claimA)=>{if(stored.revision!==proposal.expectedRevision)return false;stored=proposal.next;return true;};
assert(cas(claimA));assert(!cas(claimB));
assert.equal(stored.claimedBy,accountA);
assert.deepEqual(proposePurchaseContinuationClaim(stored,credential,"wealth",accountB,now),{ok:false,reason:"ACCOUNT_MISMATCH"});
const retry=proposePurchaseContinuationClaim(stored,credential,"wealth",accountA,now);assert(retry.ok);assert.equal(retry.next.revision,stored.revision);
const reviewed=reviewClaimedPurchaseContinuation(stored,credential,"wealth",accountA,owned,now);
assert(reviewed.ok);assert.equal(reviewed.productId,"wealth");assert.deepEqual(reviewed.decision,{kind:"choose-existing",profileIds:[self.id]});
assert.deepEqual(reviewClaimedPurchaseContinuation(stored,credential,"wealth",accountB,owned,now),{ok:false,reason:"ACCOUNT_MISMATCH"});
assert.deepEqual(reviewClaimedPurchaseContinuation({...stored,consumedAt:now.getTime()},credential,"wealth",accountA,owned,now),{ok:false,reason:"CONSUMED"});
let exceptionalTested=false;
for(let year=1990;year<=2025&&!exceptionalTested;year++){
 const draft={...base,calendarType:"음력" as const,birthDate:year+"-02-30"};
 const pending=validateConversionBirthDraft(draft,"wealth",now);
 if(pending.valid||!pending.solarConfirmation)continue;
 assert(!issuePurchaseContinuation(draft,"wealth",now).ok);
 const normalized=issuePurchaseContinuation(draft,"wealth",now,pending.solarConfirmation.solarDate);assert(normalized.ok);
 const claimed=proposePurchaseContinuationClaim(normalized.row,normalized.credential,"wealth",accountA,now);assert(claimed.ok);
 const review=reviewClaimedPurchaseContinuation(claimed.next,normalized.credential,"wealth",accountA,[],now);assert(review.ok);
 assert.deepEqual(review.decision,{kind:"blocked",reason:"LUNAR_PROVENANCE_UNRESOLVED"});
 assert.equal(claimed.next.birth.original.birthDate,draft.birthDate);
 exceptionalTested=true;
}
assert(exceptionalTested);
console.log("purchase continuation: PASS opaque credential, expiry, claim required, product/account mismatch, simulated CAS, replay rejection and lunar provenance gate");

import {buildConversionChart} from "../app/lib/purchaseConversion/chartPreview";
import {getLaunchProductIds} from "../app/lib/paidAnalysisTopicConfig";
const chartFixtures=[
 {...base,birthDate:"1990-01-15",birthTime:"00:00",range:"early-zi"},
 {...base,birthDate:"2000-02-29",birthTime:"00:00",range:"early-zi",gender:"여성" as const},
 {...base,calendarType:"음력" as const,birthDate:"2023-02-01",isLeapMonth:true},
 {...base,calendarType:"음력" as const,birthDate:"2024-01-01"},
 {...base,birthTimeKnown:false,birthTime:"",range:""},
];
let chartCases=0;
for(const draft of chartFixtures){
 const checked=validateConversionBirthDraft(draft,"wealth",now);assert(checked.valid);
 const p=checked.value;
 const expected=getSaju(p.birthDate,p.birthTime,p.calendarType,p.isLeapMonth?"윤달":"평달",p.gender,"2026-12-05",p.birthTimeKnown);
 for(const productId of getLaunchProductIds()){
   const chart=buildConversionChart(p,productId,now);
   if(productId==="daeun-current"&&!p.birthTimeKnown){assert.equal(chart,null);continue;}
   assert(chart,productId);
   assert.deepEqual(chart.pillars,{year:expected.yearPillarHanja,month:expected.monthPillarHanja,day:expected.dayPillarHanja,hour:expected.hourPillarHanja||null});
   assert.deepEqual(chart.percentages,expected.elementAnalysis.percentages);
   assert.equal(chart.birthTimeKnown,p.birthTimeKnown);
   assert.deepEqual(Object.keys(chart).sort(),["birthTimeKnown","percentages","pillars"]);
   chartCases++;
 }
}
assert.equal(buildConversionChart({...fixture.value,birthTimeKnown:null},"wealth",now),null);
assert.equal(buildConversionChart({...fixture.value,calendarType:"음력",birthDate:"2024-01-01",isLeapMonth:true},"wealth",now),null);
assert.equal(buildConversionChart({...fixture.value,birthDate:"2026-12-06"},"wealth",now),null);
assert.equal(buildConversionChart(fixture.value,"unknown",now),null);
assert.equal(buildConversionChart(fixture.value,"compatibility-romantic",now),null);
assert.notDeepEqual(buildConversionChart(fixture.value,"wealth",now),buildConversionChart({...fixture.value,birthDate:"1990-01-02"},"wealth",now));
assert.equal(chartCases,5*58-1);
console.log("purchase conversion natal preview: PASS "+chartCases+" canonical product/fixture comparisons against getSaju, unknown hour excluded, invalid input blocked");

import {issueConversionCheckoutReview,confirmConversionCheckoutReview} from "../app/lib/purchaseConversion/checkoutReview";
import {buildAnalysisInputSnapshot} from "../app/lib/analysisInputSnapshot";
const checkoutEnv={CUSTOMER_ENTRY_PREPARE_ENABLED:"true",VERCEL_ENV:"preview",NEXT_PUBLIC_SUPABASE_URL:"https://xdiitqyysmhicjcytckm.supabase.co",TOSS_ENVIRONMENT:"sandbox",TOSS_REVIEW_MODE:"enabled",TOSS_CLIENT_KEY:"test_ck_synthetic",TOSS_SECRET_KEY:"test_sk_synthetic",TOSS_REVIEW_ACCOUNT_IDS:accountA,TOSS_ALLOW_LIVE:"false",TOSS_HYBRID_ROUTING_ENABLED:"false",SOCIAL_PUBLISH_ENABLED:"false",DIRECT_PRODUCT_ENTRY_ENABLED:"true",DIRECT_PRODUCT_CONFIRMATION_SECRET:"synthetic-only-secret-never-for-production-12345"};
const reviewTime=now.getTime();
const reviewState={userId:accountA,activeProfileId:self.id,profile:self,productId:"wealth",edition:{editionKey:"LIFETIME",referenceSnapshot:null,inputSnapshot:buildAnalysisInputSnapshot(self)},saleAllowed:true,accountEligible:true,alreadyOwned:false};
const checkoutReview=issueConversionCheckoutReview(reviewState,checkoutEnv,reviewTime);assert(checkoutReview.ok);
assert.equal(checkoutReview.amount,9900);
assert(!checkoutReview.confirmation.includes(self.birthDate)&&!checkoutReview.confirmation.includes(self.id)&&!checkoutReview.confirmation.includes(self.label));
const confirmReview=(state:Parameters<typeof confirmConversionCheckoutReview>[0]=reviewState,env:Record<string,string|undefined>=checkoutEnv,token:unknown=checkoutReview.confirmation,time=reviewTime)=>confirmConversionCheckoutReview(state,env,token,time);
assert.deepEqual(confirmReview(),{ok:true,checkoutHref:"/checkout/wealth?profileId="+self.id});
assert.deepEqual(confirmReview({...reviewState,userId:null}),{ok:false,reason:"AUTH_REQUIRED"});
assert.deepEqual(confirmReview({...reviewState,userId:accountB}),{ok:false,reason:"ISOLATION_REQUIRED"});
assert.deepEqual(confirmReview(reviewState,{...checkoutEnv,VERCEL_ENV:"production"}),{ok:false,reason:"ISOLATION_REQUIRED"});
assert.deepEqual(confirmReview(reviewState,{...checkoutEnv,CUSTOMER_ENTRY_PUBLIC_ENABLED:"true"}),{ok:false,reason:"ISOLATION_REQUIRED"});
assert.deepEqual(confirmReview(reviewState,{...checkoutEnv,NEXT_PUBLIC_SUPABASE_URL:"https://eiyvdmorqclirvidihlm.supabase.co"}),{ok:false,reason:"ISOLATION_REQUIRED"});
assert.deepEqual(confirmReview(reviewState,{...checkoutEnv,TOSS_ALLOW_LIVE:"true"}),{ok:false,reason:"ISOLATION_REQUIRED"});
assert.deepEqual(confirmReview(reviewState,{...checkoutEnv,SOCIAL_PUBLISH_ENABLED:"true"}),{ok:false,reason:"ISOLATION_REQUIRED"});
assert.deepEqual(confirmReview({...reviewState,saleAllowed:false}),{ok:false,reason:"SALE_UNAVAILABLE"});
assert.deepEqual(confirmReview({...reviewState,accountEligible:false}),{ok:false,reason:"ACCOUNT_INELIGIBLE"});
assert.deepEqual(confirmReview({...reviewState,alreadyOwned:true}),{ok:false,reason:"ALREADY_OWNED"});
assert.deepEqual(confirmReview({...reviewState,activeProfileId:child.id}),{ok:false,reason:"PROFILE_REQUIRED"});
assert.deepEqual(confirmReview({...reviewState,profile:null}),{ok:false,reason:"PROFILE_REQUIRED"});
assert.deepEqual(confirmReview({...reviewState,productId:"unknown"}),{ok:false,reason:"PRODUCT_UNSUPPORTED"});
assert.deepEqual(confirmReview({...reviewState,profile:{...self,birthDate:"1990-01-02"}}),{ok:false,reason:"PROFILE_CHANGED"});
assert.deepEqual(confirmReview({...reviewState,edition:null}),{ok:false,reason:"EDITION_UNAVAILABLE"});
assert.deepEqual(confirmReview({...reviewState,productId:"career"}),{ok:false,reason:"CONFIRMATION_CHANGED"});
assert.deepEqual(confirmReview({...reviewState,activeProfileId:child.id,profile:child,edition:{...reviewState.edition,inputSnapshot:buildAnalysisInputSnapshot(child)}}),{ok:false,reason:"CONFIRMATION_CHANGED"});
assert.deepEqual(confirmReview({...reviewState,profile:{...self,updatedAt:"2026-12-06",label:"변경된 구분"}}),{ok:false,reason:"CONFIRMATION_CHANGED"});
assert.deepEqual(confirmReview({...reviewState,edition:{...reviewState.edition,editionKey:"YEAR:2027"}}),{ok:false,reason:"CONFIRMATION_CHANGED"});
assert.deepEqual(confirmReview(reviewState,checkoutEnv,"forged"),{ok:false,reason:"CONFIRMATION_CHANGED"});
assert.deepEqual(confirmReview(reviewState,checkoutEnv,checkoutReview.confirmation,reviewTime+15*60*1000),{ok:false,reason:"CONFIRMATION_CHANGED"});
console.log("purchase conversion checkout handoff: PASS isolated signed review, canonical price, explicit active profile, sale/account/ownership/edition gates, changed state and expiration");

import {purchaseContinuationLookup} from "../app/lib/purchaseConversion/purchaseContinuation";
const lookupDraft=issuePurchaseContinuation(base,"wealth",now);assert(lookupDraft.ok);
assert.deepEqual(purchaseContinuationLookup(lookupDraft.credential),{id:lookupDraft.row.id,secretHash:lookupDraft.row.secretHash});
assert.equal(purchaseContinuationLookup("invalid"),null);
assert.notEqual(purchaseContinuationLookup(lookupDraft.credential.slice(0,-1)+(lookupDraft.credential.endsWith("A")?"B":"A"))?.secretHash,lookupDraft.row.secretHash);
assert(!JSON.stringify(purchaseContinuationLookup(lookupDraft.credential)).includes(lookupDraft.credential.split(".")[1]));
console.log("guest pilot cookie lookup: PASS opaque identifier and hash only");

import {prepareRangeBirthProvenance} from "../app/lib/purchaseConversion/birthProvenance";
import {conversionRangePreviewTime as rangeRepresentative} from "../app/lib/purchaseConversion/birthDraft";
import {buildConversionChart as rangeChart} from "../app/lib/purchaseConversion/chartPreview";
for(const productId of ["wealth","money-shared-finance"]){
 for(const range of BIRTH_TIME_RANGES){
  const draft={...base,range:range.id,rangeOnly:true,birthTime:rangeRepresentative(range.id)};
  const candidate=prepareRangeBirthProvenance(draft,productId,now);
  assert(candidate.valid,range.id);
  const r=candidate.record;
  assert.equal(r.precision,"range");
  assert.deepEqual(r.range,{id:range.id,startMinute:range.start,endMinute:range.end});
  assert.equal(r.previewRepresentativeMinute,draft.birthTime);
  assert(!("birthTime" in r)&&!("birthTimeKnown" in r)&&!("calculationInput" in r));
  assert(!prepareConversionBirthRecord(draft,productId,now).valid,"range must never become exact via legacy persistence");
  const pillars=getBirthTimeOptions(range.id).map(birthTime=>{
   const checked=validateConversionBirthDraft({...draft,birthTime,rangeOnly:false},productId,now);
   assert(checked.valid);
   const chart=rangeChart(checked.value,productId,now);assert(chart);
   return JSON.stringify(chart.pillars);
  });
  assert.equal(r.natalPillarConsistency,new Set(pillars).size===1?"invariant":"variable");
 }
}
const rangeFixture={...base,range:"wu",rangeOnly:true,birthTime:rangeRepresentative("wu")};
assert(!prepareRangeBirthProvenance({...rangeFixture,birthTime:"12:00"},"wealth",now).valid);
assert(!prepareRangeBirthProvenance({...rangeFixture,rangeOnly:false},"wealth",now).valid);
assert(!prepareRangeBirthProvenance({...rangeFixture,birthTimeKnown:false},"wealth",now).valid);
assert(!prepareRangeBirthProvenance({...rangeFixture,range:"invalid"},"wealth",now).valid);
assert(!prepareRangeBirthProvenance(rangeFixture,"daeun-current",now).valid);
assert(!prepareRangeBirthProvenance(rangeFixture,"unknown",now).valid);
const lunarRange=prepareRangeBirthProvenance({...rangeFixture,calendarType:"음력",birthDate:"2023-02-01",isLeapMonth:true},"wealth",now);
assert(lunarRange.valid&&lunarRange.record.original.isLeapMonth);
assert(!prepareRangeBirthProvenance({...rangeFixture,calendarType:"음력",birthDate:"2024-01-01",isLeapMonth:true},"wealth",now).valid);
console.log("range-only provenance: PASS distinct precision, canonical range bounds, all civil minutes, no exact-time persistence, lunar validation and DAEUN denial");

import {buildRangeStorageCandidate} from "../app/lib/purchaseConversion/rangeStorageCandidate";
const storedRange=buildRangeStorageCandidate(rangeFixture,"wealth",now);
assert(storedRange.valid);
assert.equal(storedRange.row.birth_time_precision,"range");
assert.equal(storedRange.row.birth_time_known,false);
assert.equal(storedRange.row.birth_time,"12:00");
assert.equal(storedRange.row.birth_range_preview_minute,750);
assert.equal(storedRange.row.birth_range_start_minute,691);
assert.equal(storedRange.row.birth_range_end_minute,810);
assert.equal(storedRange.row.birth_range_original_date,rangeFixture.birthDate);
assert.equal(storedRange.row.birth_range_original_calendar,"solar");
assert(!buildRangeStorageCandidate({...rangeFixture,birthTime:"12:00"},"wealth",now).valid);
assert(!buildRangeStorageCandidate(rangeFixture,"daeun-current",now).valid);
const storedLunarRange=buildRangeStorageCandidate({...rangeFixture,calendarType:"음력",birthDate:"2023-02-01",isLeapMonth:true},"wealth",now);
assert(storedLunarRange.valid&&storedLunarRange.row.birth_range_original_calendar==="lunar"&&storedLunarRange.row.birth_range_original_leap);
console.log("range storage candidate: PASS validated SQL row mapping; legacy placeholder never represents preview time");

import {buildRangeAnalysisEvidence} from "../app/lib/purchaseConversion/rangeAnalysisEvidence";
let stableEvidence=0,variableEvidence=0;
for(const group of BIRTH_TIME_RANGES){
 const draft={...base,range:group.id,rangeOnly:true,birthTime:rangeRepresentative(group.id)};
 const result=buildRangeAnalysisEvidence(draft,"wealth",now);
 assert(result.valid);
 const ev=result.evidence;
 assert.equal(ev.minuteCount,group.end-group.start+1);
 assert.equal(ev.commercialReady,false);
 assert.deepEqual(ev.timing,{daeun:"unavailable",exactBirthTime:"unavailable"});
 const charts=getBirthTimeOptions(group.id).map(birthTime=>{
  const check=validateConversionBirthDraft({...draft,birthTime,rangeOnly:false},"wealth",now);
  assert(check.valid);
  const chart=rangeChart(check.value,"wealth",now);assert(chart);return chart;
 });
 for(const key of ["year","month","day","hour"] as const){
  const expected=[...new Set(charts.map(c=>c.pillars[key]!))].sort();
  assert.deepEqual(ev.possiblePillars[key],expected);
  assert.equal(ev.commonPillars[key],expected.length===1?expected[0]:null);
 }
 const distinct=new Set(charts.map(c=>JSON.stringify(c.percentages)));
 assert.deepEqual(ev.commonElementPercentages,distinct.size===1?charts[0].percentages:null);
 if(ev.provenance.natalPillarConsistency==="invariant")stableEvidence++;else variableEvidence++;
}
assert(stableEvidence+variableEvidence===13);
assert(!buildRangeAnalysisEvidence(rangeFixture,"daeun-current",now).valid);
assert(!buildRangeAnalysisEvidence({...rangeFixture,birthTime:"12:00"},"wealth",now).valid);
console.log("interval evidence: PASS common facts only, no exact-time or daeun claims, stable="+stableEvidence+", variable="+variableEvidence);

import {readRangeAnalysisEvidence} from "../app/lib/purchaseConversion/rangeStorageReader";
const rangeContext={label:base.label,relationshipType:base.relationshipType,gender:base.gender};
const readBack=readRangeAnalysisEvidence(storedRange.row,rangeContext,"wealth",now);
assert(readBack.valid);
assert.deepEqual(readBack,buildRangeAnalysisEvidence(rangeFixture,"wealth",now));
assert.deepEqual(readRangeAnalysisEvidence({...storedRange.row,birth_time:"12:00:00"},rangeContext,"wealth",now),readBack);
assert(!readRangeAnalysisEvidence({...storedRange.row,birth_time:"12:00:01"},rangeContext,"wealth",now).valid);
for(const patch of [
 {birth_time_known:true},{birth_time:"12:30"},{birth_range_start_minute:690},
 {birth_range_preview_minute:751},{birth_date:"1990-01-02"},
 {birth_range_original_calendar:"lunar"},{birth_range_original_leap:true},
 {birth_range_representation:"confirmed-solar"},{birth_range_natal_consistency:"exact"},
 {birth_range_id:null},{birth_time_precision:null}
])assert(!readRangeAnalysisEvidence({...storedRange.row,...patch},rangeContext,"wealth",now).valid,JSON.stringify(patch));
assert(!readRangeAnalysisEvidence(storedRange.row,rangeContext,"daeun-current",now).valid);
assert(!readRangeAnalysisEvidence(null,rangeContext,"wealth",now).valid);
console.log("range storage read-back: PASS round trip and altered/partial provenance denial");

import {hasUnsupportedBirthPrecision,assertLegacyBirthPrecision} from "../app/lib/profiles/legacyBirthPrecision";
import {validateProfileInput as validateLegacyProfile} from "../app/lib/profiles/types";
import {parseAnalysisInputSnapshot,resolveAnalysisInputProfileVersion} from "../app/lib/analysisInputSnapshot";
import {canonicalAnalysisInputMatches} from "../app/lib/analysisInputIdentity";
const knownLegacy=makeProfile(40);
const unknownLegacy=makeProfile(41,{birthTime:"12:00",birthTimeKnown:false});
const unconfirmedLegacy=makeProfile(42,{birthTimeKnown:null});
for(const profile of [knownLegacy,unknownLegacy,unconfirmedLegacy]){
 assert(!hasUnsupportedBirthPrecision(profile));
 assert(!hasUnsupportedBirthPrecision({...profile,birth_time_precision:null,birth_range_id:null}));
 assert.doesNotThrow(()=>assertLegacyBirthPrecision(profile));
 const snapshot=buildAnalysisInputSnapshot(profile);
 assert.deepEqual(parseAnalysisInputSnapshot(snapshot),snapshot);
 assert.equal(resolveAnalysisInputProfileVersion(snapshot,profile),"current");
 assert(canonicalAnalysisInputMatches(profile,profile));
}
const taggedRange={...unknownLegacy,birthTimePrecision:"range",birthRangeId:"wu"};
const legacyUnknownSnapshot=buildAnalysisInputSnapshot(unknownLegacy);
assert(hasUnsupportedBirthPrecision(storedRange.row));
assert.throws(()=>assertLegacyBirthPrecision(storedRange.row),/RANGE_BIRTH_INPUT_NOT_SUPPORTED/);
assert(!validateLegacyProfile(taggedRange).valid);
assert.throws(()=>buildAnalysisInputSnapshot(taggedRange),/RANGE_BIRTH_INPUT_NOT_SUPPORTED/);
assert.equal(resolveAnalysisInputProfileVersion(legacyUnknownSnapshot,taggedRange),"unknown");
assert(!canonicalAnalysisInputMatches(unknownLegacy,taggedRange));
for(const invalid of [
 {...legacyUnknownSnapshot,birthTimePrecision:"range"},
 {...legacyUnknownSnapshot,birthData:{...legacyUnknownSnapshot.birthData,birthRangeId:"wu"}},
 {...legacyUnknownSnapshot,birthData:{...legacyUnknownSnapshot.birthData,birth_time_precision:"range"}},
 {...legacyUnknownSnapshot,version:2}
]){
 assert.throws(()=>parseAnalysisInputSnapshot(invalid));
 assert.equal(resolveAnalysisInputProfileVersion(invalid,unknownLegacy),"unknown");
}
console.log("legacy precision boundaries: PASS exact/unknown/unconfirmed preserved, range and future snapshot inputs rejected");
