import {getStoreSeason,MONTHLY_STORE_PRODUCTS,STORE_EVERGREEN_IDS,selectSeasonalStoreIds} from "../app/lib/customerEntry/storeSeason";
import {getServerAnchorDate} from "../app/lib/analysisReferencePeriod";
import assert from "node:assert/strict";
import {resolveStoreHeroDragIndex,resolveStoreHeroDragSlot,storeHeroCanonicalSlot,storeHeroLogicalIndex,STORE_HERO_DRAG_START} from "../app/lib/customerEntry/storeHeroGesture";
import {readFileSync} from "node:fs";
import {HOME_SALE_CATEGORY_LINKS} from "../app/components/HomeMarketplaceContent";
import {buildStoreCategories,getStoreCards,getStoreHeroCards,isStoreHomeEnabled,resolveStoreFreeHref,STORE_CARD_COUNT} from "../app/lib/customerEntry/storeHome";
import {resolveLaunchPurchasableProduct} from "../app/lib/purchases/products";
import {buildPublicProductListStructuredData} from "../app/lib/structuredData";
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
const cards=getStoreCards();assert.equal(cards.length,STORE_CARD_COUNT);
for(const card of cards){const p=resolveLaunchPurchasableProduct(card.id);assert(p.ok);assert.equal(card.amount,p.amount);assert.equal(card.previousAmount,p.previousAmount);assert.equal(card.discountPercent,p.discountPercent);assert(card.image.url.startsWith("/"));assert(readFileSync("public"+card.image.url).length>0);assert(!card.href.includes("profileId="));}
for(const card of getStoreCards(id)){if(!card.id.startsWith("compatibility-"))assert.equal(card.href,"/paid-analysis/"+card.id+"?profileId="+id);}
assert.equal(getStoreCards("bad").some(c=>c.href.includes("profileId=")),false);
const shell=readFileSync("app/components/HomeExperience.tsx","utf8");
const ui=readFileSync("app/components/HomeStorefrontV2.tsx","utf8");
assert(shell.includes("storeHomeEnabled ? <HomeStorefrontV2")&&shell.includes(": <HomeMarketplaceContent copy={copy}"));
assert(shell.includes("<PublicFeaturedSearchProducts />")&&shell.includes("<Header state={state}/>")&&shell.includes("<Footer/>"));
assert(ui.includes("grid-cols-4")&&ui.includes("grid-cols-2")&&ui.includes("aspect-[4/3]"));
assert(ui.includes("/deep-analysis") && ui.includes("지금 주목할 사주"));
assert(!ui.includes('aria-label="기존 서비스"') && !ui.includes('aria-label="무료 사주, 상품 분석, AI 상담 바로가기"'));
assert(shell.includes('!storeHomeEnabled && state.kind === "guest" ? <PublicFeaturedSearchProducts /> : null') && !shell.includes(' personal='));
const hero=readFileSync("app/components/HomeStoreHero.tsx","utf8");assert(hero.includes("snap-x")&&hero.includes("snap-center")&&hero.includes("object-contain")&&!hero.includes("이전 배너")&&!hero.includes("다음 배너"));
assert(ui.indexOf("지금 주목할 사주")<ui.indexOf("기존 분석 이어보기"));
assert(ui.includes("StructuredData")&&ui.includes("buildPublicProductListStructuredData")&&ui.includes("path:card.canonicalPath")&&ui.includes("getStoreHeroCards(cards)")&&ui.includes('ul id="featured-products"'));
assert(ui.includes("price:<ProductPrice price={card} dark/>") && ui.includes("priceLabel:") && hero.includes('data-store-hero-price="true"') && hero.includes("{slide.price}") && hero.includes("slide.priceLabel"), "Hero must display canonical comparison pricing and an accessible price label using shared ProductPrice");
assert(hero.includes("min-w-0 flex-1 flex-col") && hero.includes("text-lg leading-tight text-white sm:text-xl"), "Hero price must remain readable and able to wrap on narrow screens");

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

// Validate every day across three years: month changes, event overlaps, year rollover, no duplicate or unavailable products.
const uniquePlans=new Set<string>();
const visibleIds=new Set<string>();
const checkedAssets=new Set<string>();
for(const year of [2026,2027,2028]){
  for(let day=Date.UTC(year,0,1);day<Date.UTC(year+1,0,1);day+=86400000){
    const anchor=new Date(day).toISOString().slice(0,10);
    const list=getStoreCards(undefined,anchor);
    assert.equal(list.length,8,anchor);assert.equal(new Set(list.map(x=>x.id)).size,8,anchor);
    assert.equal(buildPublicProductListStructuredData("지금 주목할 사주",list.map(card=>({name:card.title,path:card.canonicalPath,imagePath:card.image.url}))).numberOfItems,8,anchor);
    assert.deepEqual(getStoreHeroCards(list).map(x=>x.id),list.slice(0,4).map(x=>x.id));
    const expected=getStoreSeason(anchor).priority.slice(0,6);
    assert.deepEqual(list.slice(0,6).map(x=>x.id),expected,anchor);
    const evergreen=STORE_EVERGREEN_IDS.filter(x=>!expected.includes(x)).slice(0,2);
    assert.deepEqual(list.slice(6).map(x=>x.id),evergreen,anchor);
    uniquePlans.add(list.map(x=>x.id).join(","));
    for(const card of list){
      visibleIds.add(card.id);
      const resolved=resolveLaunchPurchasableProduct(card.id);assert(resolved.ok,card.id);assert.equal(card.amount,resolved.amount);assert.equal(card.previousAmount,resolved.previousAmount);assert.equal(card.discountPercent,resolved.discountPercent);
      assert.equal(card.href,card.canonicalPath);
      assert(card.canonicalPath.startsWith(card.id.startsWith("compatibility-")?"/special-analysis/compatibility/guide/":"/paid-analysis/"));
      if(!checkedAssets.has(card.image.url)){assert(readFileSync("public"+card.image.url).length>0,card.image.url);checkedAssets.add(card.image.url);}
    }
  }
}
assert.equal(Object.keys(MONTHLY_STORE_PRODUCTS).length,12);
assert(uniquePlans.size>=12);assert(visibleIds.size>=30);
assert.equal(getStoreSeason("2027-02-07").campaign,"seollal");
assert.equal(getStoreSeason("2027-09-15").campaign,"chuseok");
assert.equal(getStoreSeason("2027-11-18").campaign,"csat");
assert.equal(getStoreSeason("2028-11-16").campaign,"csat");
assert.equal(getStoreSeason("2029-11-18").campaign,"monthly-11");
assert.equal(getStoreSeason("2026-12-25").campaign,"christmas");
assert.equal(getStoreSeason("2027-03-14").campaign,"white-day");
assert.equal(getStoreSeason("2027-02-25").campaign,"school-start");
assert.equal(getStoreSeason("2027-05-08").campaign,"family-month");
assert.equal(getStoreSeason("2027-06-30").campaign,"half-year");
assert.equal(getServerAnchorDate(new Date("2027-01-31T14:59:59Z")),"2027-01-31");
assert.equal(getServerAnchorDate(new Date("2027-01-31T15:00:00Z")),"2027-02-01");
assert.equal(getStoreCards(undefined,"2027-10-31").some(x=>x.id==="new-year-fortune"),false);
assert.equal(getStoreCards(undefined,"2027-11-01").find(x=>x.id==="new-year-fortune")?.title,"2028년 신년운세");
const fallback=selectSeasonalStoreIds("2027-12-05",x=>x!=="new-year-fortune",["wealth","career","relationship","monthly-current","monthly-next","yearly-current","study-learning-strategy","business-startup-readiness","money-saving-discipline"]);
assert.equal(fallback.length,8);assert(!fallback.includes("new-year-fortune"));assert.equal(new Set(fallback).size,8);
console.log("seasonal storefront: PASS (1096 daily plans, "+uniquePlans.size+" distinct plans, "+visibleIds.size+" saleable products, "+checkedAssets.size+" assets; 6 seasonal + 2 evergreen and aligned 4 hero cards)");
