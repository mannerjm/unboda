import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {HOME_SALE_CATEGORY_LINKS} from "../app/components/HomeMarketplaceContent";
import {buildStoreCategories,getStoreCards,isStoreHomeEnabled,resolveStoreFreeHref,STORE_FEATURED_IDS} from "../app/lib/customerEntry/storeHome";
import {resolveLaunchPurchasableProduct} from "../app/lib/purchases/products";
const id="123e4567-e89b-42d3-a456-426614174000";
const env={CUSTOMER_ENTRY_PREPARE_ENABLED:"true",STORE_HOME_ENABLED:"true",VERCEL_ENV:"preview",NEXT_PUBLIC_SUPABASE_URL:"https://xdiitqyysmhicjcytckm.supabase.co",TOSS_ENVIRONMENT:"sandbox",TOSS_REVIEW_MODE:"enabled",TOSS_CLIENT_KEY:"test_ck_fixture",TOSS_SECRET_KEY:"test_sk_fixture",TOSS_REVIEW_ACCOUNT_IDS:id,TOSS_ALLOW_LIVE:"false",TOSS_HYBRID_ROUTING_ENABLED:"false",SOCIAL_PUBLISH_ENABLED:"false"};
assert(isStoreHomeEnabled(env));assert(!isStoreHomeEnabled({}));assert(!isStoreHomeEnabled({...env,VERCEL_ENV:"production"}));
for(const key of Object.keys(env))assert(!isStoreHomeEnabled({...env,[key]:undefined}),key);
const categories=buildStoreCategories(HOME_SALE_CATEGORY_LINKS,"/guest-saju");
assert.equal(categories.length,12);assert.deepEqual(categories.slice(1),HOME_SALE_CATEGORY_LINKS);assert.equal(new Set(categories.map(c=>c.label)).size,12);
assert.equal(resolveStoreFreeHref({kind:"guest"}),"/guest-saju");
assert.equal(resolveStoreFreeHref({kind:"no_profiles"}),"/mypage");
assert.equal(resolveStoreFreeHref({kind:"analysis_complete",profileId:id}),"/result?profileId="+id);
assert.equal(resolveStoreFreeHref({kind:"analysis_in_progress",profileId:id}),"/loading?profileId="+id);
assert.equal(resolveStoreFreeHref({kind:"analysis_ready",profileId:id}),"/saju");
assert.equal(resolveStoreFreeHref({kind:"analysis_stale",profileId:id}),"/saju");
assert.equal(resolveStoreFreeHref({kind:"analysis_complete",profileId:"bad"}),"/mypage");
const cards=getStoreCards();assert.equal(cards.length,STORE_FEATURED_IDS.length);
for(const card of cards){const p=resolveLaunchPurchasableProduct(card.id);assert(p.ok);assert.equal(card.amount,p.amount);assert(card.image.url.startsWith("/"));assert(readFileSync("public"+card.image.url).length>0);assert(!card.href.includes("profileId="));}
for(const card of getStoreCards(id)){if(card.id!=="compatibility-romantic")assert.equal(card.href,"/paid-analysis/"+card.id+"?profileId="+id);}
assert.equal(getStoreCards("bad").some(c=>c.href.includes("profileId=")),false);
const shell=readFileSync("app/components/HomeExperience.tsx","utf8");
const ui=readFileSync("app/components/HomeStorefrontV2.tsx","utf8");
assert(shell.includes("storeHomeEnabled ? <HomeStorefrontV2")&&shell.includes(": <HomeMarketplaceContent copy={copy}"));
assert(shell.includes("<PublicFeaturedSearchProducts />")&&shell.includes("<Header state={state}/>")&&shell.includes("<Footer/>"));
assert(ui.includes("grid-cols-4")&&ui.includes("grid-cols-2")&&ui.includes("aspect-[4/3]"));
for(const path of ["/deep-analysis","/ai-consulting","/purchased-analyses","/mypage","/today"])assert(ui.includes(path));
assert(!/requestPayment\(|createAdminClient\(|generatePaidReport\(|50%|판매량 1위/.test(ui));
console.log("store home v2 regression: PASS (12 categories, "+cards.length+" canonical cards, isolated flag and existing SEO shell)");

const publicEnv={...{CUSTOMER_ENTRY_PUBLIC_ENABLED:"true",CUSTOMER_ENTRY_PREPARE_ENABLED:"true",VERCEL_ENV:"production",NEXT_PUBLIC_SUPABASE_URL:"https://eiyvdmorqclirvidihlm.supabase.co"},STORE_HOME_ENABLED:"true"};
assert(isStoreHomeEnabled(publicEnv));for(const key of Object.keys(publicEnv))assert(!isStoreHomeEnabled({...publicEnv,[key]:undefined}),key);
assert(!isStoreHomeEnabled({...publicEnv,NEXT_PUBLIC_SUPABASE_URL:"https://xdiitqyysmhicjcytckm.supabase.co"}));
