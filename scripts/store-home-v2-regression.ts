import assert from "node:assert/strict";
import {resolveStoreHeroDragIndex,resolveStoreHeroDragSlot,storeHeroCanonicalSlot,storeHeroLogicalIndex,STORE_HERO_DRAG_START} from "../app/lib/customerEntry/storeHeroGesture";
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
assert(ui.includes("/deep-analysis") && ui.includes("지금 주목할 사주"));
assert(!ui.includes('aria-label="기존 서비스"') && !ui.includes('aria-label="무료 사주, 상품 분석, AI 상담 바로가기"'));
assert(shell.includes('!storeHomeEnabled && state.kind === "guest" ? <PublicFeaturedSearchProducts /> : null') && shell.includes('personal={state.kind==="guest"?undefined:'));
const hero=readFileSync("app/components/HomeStoreHero.tsx","utf8");assert(hero.includes("snap-x")&&hero.includes("snap-center")&&hero.includes("object-contain")&&!hero.includes("이전 배너")&&!hero.includes("다음 배너"));
assert(ui.indexOf("지금 주목할 사주")<ui.indexOf("기존 분석 이어보기"));
assert(ui.includes("StructuredData")&&ui.includes("FEATURED_SEARCH_PRODUCTS"));

assert(!/requestPayment\(|createAdminClient\(|generatePaidReport\(|50%|판매량 1위/.test(ui));
console.log("store home v2 regression: PASS (12 categories, "+cards.length+" canonical cards, isolated flag and existing SEO shell)");

const publicEnv={...{CUSTOMER_ENTRY_PUBLIC_ENABLED:"true",CUSTOMER_ENTRY_PREPARE_ENABLED:"true",VERCEL_ENV:"production",NEXT_PUBLIC_SUPABASE_URL:"https://eiyvdmorqclirvidihlm.supabase.co"},STORE_HOME_ENABLED:"true"};
assert(isStoreHomeEnabled(publicEnv));for(const key of Object.keys(publicEnv))assert(!isStoreHomeEnabled({...publicEnv,[key]:undefined}),key);
assert(!isStoreHomeEnabled({...publicEnv,NEXT_PUBLIC_SUPABASE_URL:"https://xdiitqyysmhicjcytckm.supabase.co"}));

assert.equal(STORE_HERO_DRAG_START,8);
for(const [from,dx,expected] of [[0,-100,1],[1,100,0],[1,-100,2],[3,-100,0],[0,100,3],[2,9,2],[2,-9,2],[2,50,2],[2,-64,3]])assert.equal(resolveStoreHeroDragIndex(from,dx,550,4),expected);
assert.equal(resolveStoreHeroDragIndex(0,-40,300,4),1);
assert(hero.includes("onPointerDown={begin}")&&hero.includes("onPointerMove={move}")&&hero.includes("setPointerCapture")&&hero.includes("onClickCapture")&&hero.includes("suppressClick.current")&&hero.includes("onPointerCancel")&&hero.includes("draggable={false}")&&hero.includes('e.pointerType!=="mouse"'));
assert(ui.includes('card.id==="new-year-fortune"?"object-contain object-center"'));
console.log("store hero gesture regression: PASS (left/right, bounds, jitter, mobile width, link protection, original image aspect)");

// Both boundary duplicates rebase to their identical real card.
for(const [slot,logical,canonical] of [[0,3,4],[1,0,1],[2,1,2],[3,2,3],[4,3,4],[5,0,1]]) {
  assert.equal(storeHeroLogicalIndex(slot,4),logical);
  assert.equal(storeHeroCanonicalSlot(slot,4),canonical);
}
assert.equal(resolveStoreHeroDragSlot(4,-100,550,4),5);
assert.equal(resolveStoreHeroDragSlot(1,100,550,4),0);
assert.equal(resolveStoreHeroDragSlot(2,10,550,4),2);
assert.equal(resolveStoreHeroDragSlot(0,100,550,1),0);
assert(hero.includes("[slides[count-1],...slides,slides[0]]")&&hero.includes("onScroll={handleScroll}")&&hero.includes("storeHeroCanonicalSlot")&&hero.includes('behavior:"instant"')&&hero.includes("tabIndex="));
console.log("store hero continuous loop: PASS (forward/reverse boundary slots, canonical rebase and duplicate focus exclusion)");
