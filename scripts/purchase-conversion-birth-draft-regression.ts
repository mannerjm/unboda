import assert from "node:assert/strict";
import { lunarToSolar, calculateSaju } from "@fullstackfamily/manseryeok";
import { getSaju } from "../app/lib/manse";
import { prepareConversionBirthRecord, prepareConversionRangeBirthRecord } from "../app/lib/purchaseConversion/birthProvenance";
import { emptyConversionBirthDraft,validateConversionBirthDraft,conversionRangePreviewTime } from "../app/lib/purchaseConversion/birthDraft";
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

const rangeCases=[
 {...base,birthDate:"1990-01-15",range:"wu"},
 {...base,birthDate:"1990-01-15",range:"early-zi"},
 {...base,birthDate:"1990-01-15",range:"late-zi"},
 {...base,birthDate:"2024-02-04",range:"shen"},
 {...base,birthDate:"2023-02-01",calendarType:"음력" as const,isLeapMonth:true,range:"hai"},
 {...base,birthDate:"2024-01-01",calendarType:"음력" as const,range:"chen"},
];
let rangeMinutes=0;
for(const item of rangeCases){
 const draft={...item,rangeOnly:true,birthTime:conversionRangePreviewTime(item.range)};
 const result=prepareConversionRangeBirthRecord(draft,"wealth",now);assert(result.valid);
 const record=result.record,options=getBirthTimeOptions(item.range);
 assert.deepEqual(record.original,{birthDate:item.birthDate,calendarType:item.calendarType,isLeapMonth:item.isLeapMonth,timePrecision:"range",rangeId:item.range,startTime:options[0],endTime:options[options.length-1]});
 assert.equal(record.preview.minuteCount,options.length);
 assert.equal(record.preview.representativeTime,draft.birthTime);
 assert(!("calculationInput" in record)&&!("birthTime" in record.original));
 assert(!prepareConversionBirthRecord(draft,"wealth",now).valid,"range must never use exact profile persistence");
 assert(!prepareConversionRangeBirthRecord(draft,"daeun-current",now).valid);
 const checked=validateConversionBirthDraft(draft,"wealth",now);assert(checked.valid);
 const actual=new Set(options.map(birthTime=>JSON.stringify(buildConversionChart({...checked.value,birthTime},"wealth",now))));
 assert.equal(record.preview.distinctNatalCharts,actual.size);
 assert.equal(record.preview.stability,actual.size===1?"stable":"varies");
 rangeMinutes+=options.length;
}
const wrongRange={...rangeCases[0],rangeOnly:true,birthTime:"12:11"};
assert(!prepareConversionRangeBirthRecord(wrongRange,"wealth",now).valid);
let rangeExceptional=false;
for(let year=1990;year<=2025&&!rangeExceptional;year++){
 const draft={...base,calendarType:"음력" as const,birthDate:year+"-02-30",range:"wu",rangeOnly:true,birthTime:conversionRangePreviewTime("wu")};
 const pending=validateConversionBirthDraft(draft,"wealth",now);
 if(pending.valid||!pending.solarConfirmation)continue;
 assert(!prepareConversionRangeBirthRecord(draft,"wealth",now).valid);
 const accepted=prepareConversionRangeBirthRecord(draft,"wealth",now,pending.solarConfirmation.solarDate);assert(accepted.valid);
 assert.equal(accepted.record.original.birthDate,draft.birthDate);
 assert.equal(accepted.record.original.calendarType,"음력");
 assert.equal(accepted.record.representation,"confirmed-solar");
 assert.equal(accepted.record.preview.calculationDate,pending.solarConfirmation.solarDate);
 rangeExceptional=true;
}
assert(rangeExceptional);
console.log("range provenance candidate: PASS "+rangeMinutes+" minute comparisons plus confirmed exceptional lunar date; no profile persistence or paid authorization");

/** Range-only precision audit: call the existing deterministic paid-input and
 * consulting response builders, never a model, provider, network or database.
 * The audit is diagnostic, not a new eligibility policy. Comparing natal
 * pillars alone is insufficient because fortune-cycle evidence may vary. */
import {buildPaidAnalysisInputFromProfile} from "../app/lib/paidAnalysisProfileInput";
import {buildSajuResponse} from "../app/lib/buildSajuResponse";
const paidRangeCases=[
 {name:"ordinary-noon",date:"1990-01-15",range:"wu"},
 {name:"early-zi",date:"1990-01-15",range:"early-zi"},
 {name:"late-zi",date:"1990-01-15",range:"late-zi"},
 {name:"solar-term-boundary",date:"2024-02-04",range:"shen"},
];
const rangeAudit: {name:string;minutes:number;natal:number;paidCore:number;paidTiming:number;paidEvidence:number;paidInput:number;consulting:number;startAges:number[]}[]=[];
const savedConsole={log:console.log,info:console.info,debug:console.debug};
try{
 // Canonical getSaju logs verbose deterministic details. Suppress only in
 // this synthetic audit loop; assertion errors still propagate.
 console.log=()=>{};console.info=()=>{};console.debug=()=>{};
 for(const item of paidRangeCases){
  const draft={...base,birthDate:item.date,range:item.range,rangeOnly:true,birthTime:conversionRangePreviewTime(item.range)};
  const prepared=prepareConversionRangeBirthRecord(draft,"wealth",now);assert(prepared.valid);
  const options=getBirthTimeOptions(item.range);
  const core=new Set<string>(),timing=new Set<string>(),evidence=new Set<string>(),full=new Set<string>(),consulting=new Set<string>(),startAge=new Set<number>();
  for(const birthTime of options){
   const profile:ProfileDto={...self,birthDate:item.date,birthTime,birthTimeKnown:true};
   const a=buildPaidAnalysisInputFromProfile(profile,"wealth","2026-12-05");
   const b=buildPaidAnalysisInputFromProfile(profile,"money-shared-finance","2026-12-05");
   // Compare both representative products, not just a manually selected
   // subset of the evidence fields used by the prompt.
   core.add(JSON.stringify([a.originalChart,a.coreInterpretation,b.originalChart,b.coreInterpretation]));
   timing.add(JSON.stringify([a.fortuneTiming,a.v4Context?.currentTiming,b.fortuneTiming,b.v4Context?.currentTiming]));
   evidence.add(JSON.stringify([a.evidenceFacts,b.evidenceFacts]));
   full.add(JSON.stringify([a,b]));
   const saju=getSaju(profile.birthDate,profile.birthTime,profile.calendarType,"평달",profile.gender,"2026-12-05",profile.birthTimeKnown);
   consulting.add(JSON.stringify(buildSajuResponse(saju)));
   if(typeof saju.daeunAnalysis?.startAge==="number")startAge.add(saju.daeunAnalysis.startAge);
  }
  rangeAudit.push({name:item.name,minutes:options.length,natal:prepared.record.preview.distinctNatalCharts,paidCore:core.size,paidTiming:timing.size,paidEvidence:evidence.size,paidInput:full.size,consulting:consulting.size,startAges:[...startAge].sort((a,b)=>a-b)});
 }
}finally{console.log=savedConsole.log;console.info=savedConsole.info;console.debug=savedConsole.debug;}
for(const row of rangeAudit){
 for(const count of [row.natal,row.paidCore,row.paidTiming,row.paidEvidence,row.paidInput,row.consulting])assert(Number.isInteger(count)&&count>=1&&count<=row.minutes);
 assert(row.startAges.length>=1);
}
assert(rangeAudit.reduce((sum,row)=>sum+row.minutes,0)>300);
console.log("range paid/consulting canonical audit: "+JSON.stringify(rangeAudit));
// No assertion that a stable natal range implies stable full input.
// Do not persist a representative minute as exact based on this audit.

import {prepareConversionProfileStorage,readConversionProfileBirthProvenance,describeConversionProfileBirth} from "../app/lib/purchaseConversion/profileBirthStorage";
import {buildConversionPrecisionSnapshot,parseConversionPrecisionSnapshot,conversionPrecisionSnapshotMatches} from "../app/lib/purchaseConversion/precisionSnapshot";
import {parseAnalysisInputSnapshot} from "../app/lib/analysisInputSnapshot";
for(const item of BIRTH_TIME_RANGES){
 const draft={...base,birthDate:"1990-01-15",range:item.id,rangeOnly:true,birthTime:conversionRangePreviewTime(item.id)};
 const candidate=prepareConversionProfileStorage(draft,"wealth",now);assert(candidate.valid);
 const plan=candidate.plan;assert(plan.requiresPrecisionAwareConsumers);
 assert.equal(plan.profileInput.birthTime,"12:00");assert.equal(plan.profileInput.birthTimeKnown,false);
 assert(plan.provenance?.precision==="range");
 assert.equal(plan.provenance.rangeId,item.id);assert.equal(plan.provenance.startMinute,item.start);assert.equal(plan.provenance.endMinute,item.end);
 assert.equal(plan.provenance.originalDate,draft.birthDate);assert(!("representativeTime" in plan.provenance));
 assert(!prepareConversionProfileStorage(draft,"daeun-current",now).valid);
}
const legacyStorage=prepareConversionProfileStorage(base,"wealth",now);assert(legacyStorage.valid);assert.equal(legacyStorage.plan.provenance,null);assert.equal(legacyStorage.plan.requiresPrecisionAwareConsumers,false);
let originalStorageTested=false;
for(let year=1990;year<=2025&&!originalStorageTested;year++){
 const draft={...base,calendarType:"음력" as const,birthDate:year+"-02-30"};
 const pending=validateConversionBirthDraft(draft,"wealth",now);
 if(pending.valid||!pending.solarConfirmation)continue;
 assert(!prepareConversionProfileStorage(draft,"wealth",now).valid);
 const accepted=prepareConversionProfileStorage(draft,"wealth",now,pending.solarConfirmation.solarDate);assert(accepted.valid);
 assert.equal(accepted.plan.provenance?.originalDate,draft.birthDate);assert.equal(accepted.plan.provenance?.originalCalendar,"lunar");assert.equal(accepted.plan.provenance?.representation,"confirmed-solar");assert.equal(accepted.plan.profileInput.birthDate,pending.solarConfirmation.solarDate);
 assert(accepted.plan.requiresPrecisionAwareConsumers);originalStorageTested=true;
}
assert(originalStorageTested);
console.log("durable birth provenance storage candidate: PASS all 13 civil ranges, legacy shape, explicit lunar normalization, no exact representative minute");

for(const range of BIRTH_TIME_RANGES){
 const draft={...base,range:range.id,rangeOnly:true,birthTime:conversionRangePreviewTime(range.id)};
 const saved=prepareConversionProfileStorage(draft,"wealth",now);assert(saved.valid&&saved.plan.provenance);
 const profile:ProfileDto={...self,...saved.plan.profileInput};
 const original=saved.plan.provenance;
 assert.deepEqual(readConversionProfileBirthProvenance(profile,original,now),original);
 assert.equal(describeConversionProfileBirth(profile,original,now)?.timeLabel,range.label);
 const snap=buildConversionPrecisionSnapshot(profile,original,now);assert(snap);
 assert.deepEqual(parseConversionPrecisionSnapshot(snap,now),snap);
 assert(conversionPrecisionSnapshotMatches(snap,profile,original,now));
 assert(!conversionPrecisionSnapshotMatches(buildAnalysisInputSnapshot(profile),profile,original,now));
 assert.throws(()=>parseAnalysisInputSnapshot(snap));
 assert.equal(parseConversionPrecisionSnapshot({...snap,provenance:{...original,startMinute:range.start+1}},now),null);
 assert.equal(parseConversionPrecisionSnapshot({...snap,birthData:{...snap.birthData,birthTimeKnown:true}},now),null);
 assert.equal(parseConversionPrecisionSnapshot({...snap,birthData:{...snap.birthData,extra:true}},now),null);
 assert.equal(readConversionProfileBirthProvenance(profile,{...original,representativeTime:"12:30"},now),null);
 assert(!conversionPrecisionSnapshotMatches(snap,{...profile,gender:"여성"},original,now));
 assert(!conversionPrecisionSnapshotMatches(snap,profile,null,now));
 const other=BIRTH_TIME_RANGES.find(x=>x.id!==range.id)!;
 const changed=prepareConversionProfileStorage({...draft,range:other.id,birthTime:conversionRangePreviewTime(other.id)},"wealth",now);assert(changed.valid);
 assert(!conversionPrecisionSnapshotMatches(snap,{...profile,...changed.plan.profileInput},changed.plan.provenance,now));
}
let lunarRead=false;
for(let year=1990;year<=2025&&!lunarRead;year++){
 const draft={...base,calendarType:"음력" as const,birthDate:year+"-02-30"};
 const pending=validateConversionBirthDraft(draft,"wealth",now);
 if(pending.valid||!pending.solarConfirmation)continue;
 const saved=prepareConversionProfileStorage(draft,"wealth",now,pending.solarConfirmation.solarDate);assert(saved.valid&&saved.plan.provenance);
 const p:ProfileDto={...self,...saved.plan.profileInput};
 const presentation=describeConversionProfileBirth(p,saved.plan.provenance,now);assert(presentation);
 assert.equal(presentation.birthDate,draft.birthDate);assert.equal(presentation.calendarType,"음력");assert.equal(presentation.calculationDate,p.birthDate);
 const snap=buildConversionPrecisionSnapshot(p,saved.plan.provenance,now);assert(snap);
 assert.deepEqual(parseConversionPrecisionSnapshot(snap,now),snap);
 lunarRead=true;
}
assert(lunarRead);
console.log("precision read and snapshot v2 candidate: PASS range identity, original lunar display, malformed metadata, legacy v1 isolation");

import {preparePrecisionRangeAnalysis} from "../app/lib/purchaseConversion/precisionRangeAnalysis";
import {collectRangeReportEvidence,assessRangeReportEvidence,validateRangeReportEvidenceSelection,prepareRangeReportPrompt} from "../app/lib/purchaseConversion/precisionReportPreparation";
import type {PaidAnalysisEvidenceFacts} from "../app/lib/paidAnalysisEvidenceFacts";
import {resolvePaidAnalysisEvidence} from "../app/lib/paidAnalysisEvidenceResolver";
import {getPaidAnalysisTopicConfig} from "../app/lib/paidAnalysisTopicConfig";
const consensusLog=console.log,consensusInfo=console.info,consensusDebug=console.debug;
try{
 console.log=()=>{};console.info=()=>{};console.debug=()=>{};
 for(const item of paidRangeCases){
  const draft={...base,birthDate:item.date,range:item.range,rangeOnly:true,birthTime:conversionRangePreviewTime(item.range)};
  const stored=prepareConversionProfileStorage(draft,"wealth",now);assert(stored.valid&&stored.plan.provenance);
  const p:ProfileDto={...self,...stored.plan.profileInput};
  const snap=buildConversionPrecisionSnapshot(p,stored.plan.provenance,now);assert(snap);
  for(const id of ["wealth","money-shared-finance"]){
   const facts=preparePrecisionRangeAnalysis(snap,id,"2026-12-05",now);assert(facts);
   assert.equal(facts.minuteCount,getBirthTimeOptions(item.range).length);
   assert.equal(facts.legacyGenerationAllowed,false);
   assert(facts.reportDraft);
   assert.equal(facts.reportEvidence.available.length+facts.reportEvidence.withheld.length,10);
   for(const key of facts.reportEvidence.available)assert.equal(resolvePaidAnalysisEvidence([{evidenceKey:key,meaning:"",linkage:""}],facts.reportEvidence.facts).resolved.length,1);
   if(facts.reportDraft.status==="prompt-ready"){
    assert(facts.reportDraft.prompt.includes("[출생 시간대 분석 제한]"));
    assert(facts.reportDraft.prompt.includes("무료 분석을 이용하지 않았을 수도"));
    assert(facts.reportDraft.prompt.includes("허용 근거 key: "+facts.reportEvidence.available.join(", ")));
    assert.equal(facts.reportDraft.legacyGenerationAllowed,false);
    const selected=[...new Set(["seun" as const,...facts.reportEvidence.available])].slice(0,facts.reportDraft.gate.requiredCount).map(evidenceKey=>({evidenceKey,meaning:"",linkage:""}));
    assert(validateRangeReportEvidenceSelection(id,facts.reportEvidence,selected));
    assert(!validateRangeReportEvidenceSelection(id,facts.reportEvidence,[selected[0],selected[0],selected[0]]));
    assert(!validateRangeReportEvidenceSelection(id,facts.reportEvidence,selected.filter(x=>x.evidenceKey!=="seun")));
   }else assert(!facts.reportDraft.gate.ready);
   assert(!("birthData" in facts.paid)&&!("birthTime" in facts));
   const audit=rangeAudit.find(x=>x.name===item.name)!;
   assert.equal(facts.free.pillars.status,audit.natal===1?"common":"varies");
   assert.equal(facts.paid.coreInterpretation.status,audit.paidCore===1?"common":"varies");
   assert.equal(facts.paid.evidenceFacts.status,audit.paidEvidence===1?"common":"varies");
   for(const group of [facts.free,facts.paid,facts.consulting,facts.compatibility]){
    for(const fact of Object.values(group)){
     if(fact.status!=="common")assert(!("value" in fact));
    }
   }
  }
  assert.equal(preparePrecisionRangeAnalysis(snap,"daeun-current","2026-12-05",now),null);
  assert.equal(preparePrecisionRangeAnalysis(snap,"wealth","2026-02-31",now),null);
  assert.equal(preparePrecisionRangeAnalysis({...snap,provenance:{...snap.provenance,rangeId:"invalid"}},"wealth","2026-12-05",now),null);
 }
}finally{console.log=consensusLog;console.info=consensusInfo;console.debug=consensusDebug;}
console.log("precision range analysis contract: PASS both pilot products; common whole sections only, varying sections omitted, no legacy generation");

const unchangedFacts:PaidAnalysisEvidenceFacts={seun:{year:2026,age:36,ganji:"丙午"},strength:{level:"중화",dayElement:"목",supportScore:3,opposingScore:3}};
const changedFacts:PaidAnalysisEvidenceFacts={...unchangedFacts,strength:{...unchangedFacts.strength!,supportScore:4}};
const partial=collectRangeReportEvidence([unchangedFacts,changedFacts]);
assert.deepEqual(partial.available,["seun"]);
assert(partial.withheld.includes("strength")&&!partial.facts.strength);
assert.deepEqual(partial.facts.seun,unchangedFacts.seun);
assert.equal(collectRangeReportEvidence([unchangedFacts,undefined]).available.length,0);
assert.equal(collectRangeReportEvidence([]).available.length,0);
assert.equal(assessRangeReportEvidence("wealth",partial)?.ready,false);
assert.equal(prepareRangeReportPrompt("wealth",partial,{}, {})?.status,"blocked");
assert.equal(prepareRangeReportPrompt("daeun-current",partial,{}, {}),null);
assert(getPaidAnalysisTopicConfig("money-shared-finance"));
console.log("precision report prompt/evidence candidate: PASS existing V4 resolver, common item only, mandatory annual evidence, duplicate/insufficient gate");
