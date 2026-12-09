import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {createServer} from "node:http";
import {mkdtemp,readFile,writeFile,rm,mkdir} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";

const require=createRequire(import.meta.url);
const esbuild=createRequire(require.resolve("tsx/package.json"))("esbuild");
const postcss=require("postcss");
const tailwind=require("@tailwindcss/postcss");
const toolRoot=process.env.PURCHASE_BROWSER_TOOLS;
assert(toolRoot,"isolated Playwright tool directory required");
const {chromium}=createRequire(join(toolRoot,"package.json"))("playwright");
for(const name of Object.keys(process.env))assert(!/^(NEXT_PUBLIC_SUPABASE|SUPABASE_|OPENAI_API_KEY|TOSS_(SECRET|CLIENT)_KEY|VERCEL_TOKEN)/.test(name),"unexpected provider credential in harness environment");
const dir=await mkdtemp(join(tmpdir(),"purchase-browser-"));
const artifacts=resolve("purchase-browser-artifacts");
await mkdir(artifacts,{recursive:true});
let server,browser;
// Public images only: no arbitrary file reads or network requests.
const assetPath=path=>/^\/(images|teachers)\/[a-zA-Z0-9_./-]+\.(png|jpe?g|webp|svg)$/i.test(path)&&!path.includes("..");
const assetMime=path=>path.endsWith(".svg")?"image/svg+xml":path.endsWith(".webp")?"image/webp":/\.jpe?g$/i.test(path)?"image/jpeg":"image/png";
try{
 await esbuild.build({entryPoints:["scripts/purchase-conversion-browser-harness.tsx"],outfile:join(dir,"app.js"),bundle:true,platform:"browser",format:"iife",jsx:"automatic",define:{"process.env.NODE_ENV":'"production"'},logLevel:"warning",plugins:[{name:"isolated-next-navigation",setup(build){build.onResolve({filter:/^next\/(link|navigation)$/},args=>({path:args.path,namespace:"shell-shim"}));build.onLoad({filter:/.*/,namespace:"shell-shim"},args=>({loader:"jsx",resolveDir:process.cwd(),contents:args.path==="next/link"?'import React from "react"; export default function Link({href,children,...props}){return <a href={href} {...props}>{children}</a>}':'export function usePathname(){return window.location.pathname} export function useSearchParams(){return new URLSearchParams(window.location.search)}'}));}},{name:"isolated-next-image",setup(build){build.onResolve({filter:/^next\/image$/},()=>({path:"local-image",namespace:"harness"}));build.onLoad({filter:/.*/,namespace:"harness"},()=>({loader:"jsx",resolveDir:process.cwd(),contents:'import React from "react"; export default function LocalImage({fill,sizes,style,...props}){return <img {...props} sizes={sizes} style={{...style,...(fill?{position:"absolute",inset:0,width:"100%",height:"100%"}:{})}}/>}'}));}}]});
 const css=await postcss([tailwind({base:process.cwd()})]).process(await readFile("app/globals.css","utf8"),{from:resolve("app/globals.css"),to:join(dir,"app.css")});
 await writeFile(join(dir,"app.css"),css.css);
 const html='<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>격리 검사</title><link rel="stylesheet" href="/app.css"><div id="root"></div><script src="/app.js"></script></html>';
 const files={"/":[html,"text/html; charset=utf-8"],"/app.js":[await readFile(join(dir,"app.js")),"text/javascript"],"/app.css":[await readFile(join(dir,"app.css")),"text/css"]};
 server=createServer(async(req,res)=>{
   const path=new URL(req.url,"http://127.0.0.1").pathname;
   if(req.method==="GET"&&assetPath(path)){try{const bytes=await readFile(join(process.cwd(),"public",path));res.writeHead(200,{"Content-Type":assetMime(path),"Cache-Control":"no-store"}).end(bytes);}catch{res.writeHead(404).end();}return;}
   const entry=Object.hasOwn(files,path)?files[path]:null;
   if(req.method!=="GET"||!entry){res.writeHead(404).end();return;}
   res.writeHead(200,{"Content-Type":entry[1],"Cache-Control":"no-store","Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'none'; img-src 'self' data:; font-src 'self'; base-uri 'none'; form-action 'none'"}).end(entry[0]);
 });
 await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
 const origin="http://127.0.0.1:"+server.address().port;
 browser=await chromium.launch({headless:true});
 for(const viewport of [{width:390,height:844},{width:1280,height:900}]){
   const context=await browser.newContext({viewport,locale:"ko-KR",timezoneId:"Asia/Seoul",serviceWorkers:"block"});
   const page=await context.newPage();
   const errors=[],forbidden=[];
   page.on("pageerror",e=>errors.push(e.message));
   page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
   await context.route("**/*",route=>{
      const url=new URL(route.request().url());
      if(url.origin!==origin||(!["/","/app.js","/app.css","/favicon.ico"].includes(url.pathname)&&!assetPath(url.pathname))||route.request().method()!=="GET"){forbidden.push(url.origin+url.pathname);return route.abort();}
      if(url.pathname==="/favicon.ico")return route.fulfill({status:204,body:""});
      return route.continue();
   });
   const button=name=>page.getByRole("button",{name,exact:true});
   const chart=page.locator("[data-conversion-chart]");
   const expectChart=async state=>{await page.locator('[data-conversion-chart="'+state+'"]').waitFor();};
   const checkWidth=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),"horizontal overflow "+viewport.width);
   const checkHiddenSteps=async()=>{
     const steps=page.locator("[data-conversion-steps]");
     assert.equal(await steps.count(),1);
     assert(await steps.evaluate(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return r.width<=1&&r.height<=1&&s.position==="absolute"&&s.overflow==="hidden";}),"top progress is visually hidden without occupying layout");
     assert(!/[123]/.test(await steps.textContent()),"no top progress digits");
     assert.equal(await steps.locator("[aria-current=step]").count(),1);
   };
   const checkPreviewReading=async()=>{
     const reading=page.locator("[data-conversion-personal-fact]");
     const heading=reading.getByText("내 사주 풀이 미리보기",{exact:true});
     const body=reading.locator("[data-conversion-preview-reading]");
     await heading.waitFor({state:"visible"});await body.waitFor({state:"visible"});
     assert((await body.innerText()).trim().length>0,"personal reading must not be empty");
     await checkHiddenSteps();
     if(viewport.width<1024){
       assert(parseFloat(await heading.evaluate(el=>getComputedStyle(el).fontSize))>=14,"readable mobile label");
       for(const part of [heading,body]){
         await part.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
         assert(await part.evaluate(el=>{const r=el.getBoundingClientRect();const x=r.left+r.width/2,y=r.top+r.height/2;const top=document.elementFromPoint(x,y);return r.width>0&&r.height>0&&x>=0&&x<innerWidth&&y>=0&&y<innerHeight&&!!top&&(el===top||el.contains(top));}),"mobile personal reading is not covered by navigation or payment bar");
       }
     }
   };
   page.setDefaultTimeout(12000);
   try{
   await page.goto(origin+"/?shell=1&view=guest-inline&product=money-shared-finance");
   assert.equal(await page.locator('[data-conversion-design="intro"]').count(),1);
   assert.equal(await page.locator('[data-conversion-birth-draft="true"]').count(),1);
   assert.equal(await button("내 분석 미리보기").count(),0);
   assert.equal(await page.getByText("구매 인증 후기",{exact:true}).count(),1);
   assert.equal(await button("관심 분석에 저장").count(),1);
   await page.getByLabel("이름 또는 별명",{exact:true}).fill("합성 신규 고객");
   await button("남성").click();
   await page.getByRole("button",{name:"생년월일",exact:true}).click();
   await page.getByLabel("출생 연도",{exact:true}).selectOption("1990");
   await page.getByLabel("출생 월",{exact:true}).selectOption("1");
   await button("1990-01-15").click();
   await page.getByLabel("태어난 시",{exact:true}).fill("22");
   await page.getByLabel("태어난 분",{exact:true}).fill("30");
   await button("사주 미리 보기").click();
   await page.locator('[data-conversion-guest-result="true"]').waitFor();
   assert.equal(await page.locator('[data-conversion-design="intro"]').count(),0);
   assert.equal(await page.locator('[data-conversion-design="preview"]').count(),1);
   assert.equal(await page.locator('[data-conversion-birth-draft="true"]').count(),0);
   await checkPreviewReading();await checkWidth();
   assert.equal(await page.evaluate(()=>document.documentElement.dataset.purchaseIntent),undefined);
   assert(!page.url().includes("1990")&&!page.url().includes(encodeURIComponent("합성 신규 고객")));
   await button("결제하고 전체 풀이 보기").click();
   await page.getByRole("alert").filter({hasText:"구매를 준비하지 못했어요."}).waitFor();
   assert.equal(await page.evaluate(()=>document.documentElement.dataset.purchaseIntent),"confirmed");
   await button("다시 입력 ›").click();
   await page.locator('[data-conversion-birth-draft="true"]').waitFor();
   await page.goto(origin);await expectChart("empty");
   assert(await button("결제하고 전체 풀이 보기").isDisabled());
   const outline=page.locator("[data-conversion-locked-topics]");
   const bar=page.locator('[data-conversion-design="purchase-bar"]');
   assert((await outline.innerText()).includes("나만의 풀이는 결제 후에 볼 수 있어요."));
   const firstPart=outline.locator("details").first();
   await firstPart.locator("summary").click();
   assert(await firstPart.evaluate(el=>el.open));
   assert((await firstPart.innerText()).includes("결제하면 내 사주에 맞춘 풀이를 볼 수 있어요."));
   await firstPart.locator("summary").click();
   assert(!(await firstPart.evaluate(el=>el.open)));
   const wealthOutline=await outline.innerText();
   assert(await outline.locator("[data-locked-topic]").count()>0);
   assert((await bar.innerText()).includes("9,900원"));
   const barInViewport=async()=>assert(await bar.evaluate(el=>{const r=el.getBoundingClientRect();return r.bottom<=innerHeight+1&&r.top>=0;}),"purchase bar outside viewport");
   const checkPurchasePrice=async()=>{
     const amount=bar.locator("[data-conversion-amount]");
     assert(await amount.evaluate(el=>{const r=document.createRange();r.selectNodeContents(el);const text=r.getBoundingClientRect();const rect=el.getBoundingClientRect();const style=getComputedStyle(el);const lh=parseFloat(style.lineHeight)||parseFloat(style.fontSize)*1.5;return text.height<=lh+2&&text.width<=rect.width+1&&style.whiteSpace==="nowrap";}),"price must stay on one line");
     const priceRect=await amount.boundingBox();const buttonRect=await button("결제하고 전체 풀이 보기").boundingBox();
     assert(priceRect&&buttonRect&&priceRect.x+priceRect.width<=buttonRect.x+1,"price and checkout button must not overlap");
   };
   await barInViewport();await checkPurchasePrice();
   await page.getByLabel("이름 또는 별명",{exact:true}).fill("합성 테스트");
   await button("남성").click();
   await page.getByRole("button",{name:"생년월일",exact:true}).click();
   const calendar=page.getByRole("dialog",{name:"생년월일 선택"});
   assert((await calendar.boundingBox()).width<=341,"compact calendar width");
   await checkWidth();
   const calBounds=await calendar.boundingBox();assert(calBounds&&calBounds.width>=200&&calBounds.x>=0&&calBounds.x+calBounds.width<=viewport.width+1,"calendar remains usable and within viewport");
   await page.getByLabel("출생 연도",{exact:true}).selectOption("1990");
   await page.getByLabel("출생 월",{exact:true}).selectOption("1");
   await button("1990-01-15").click();
   const hour=page.getByLabel("태어난 시",{exact:true}),minute=page.getByLabel("태어난 분",{exact:true});
   assert.equal(await page.locator('select[id$="range"]').count(),0);
   const unifiedClock=page.locator("[data-conversion-birth-clock]");
   assert.equal(await unifiedClock.count(),1);
   assert.equal(await unifiedClock.locator("input").count(),2);
   const dateControl=page.locator("[data-conversion-birth-date] button").first();
   const clockRect=await unifiedClock.boundingBox(),dateRect=await dateControl.boundingBox();
   assert(clockRect&&dateRect&&clockRect.width<=112&&dateRect.width<=188,"compact date and time control widths");
   const rowRect=await page.locator("[data-conversion-birth-row]").boundingBox();
   if(rowRect&&rowRect.width>=276){assert(Math.abs(clockRect.y-dateRect.y)<=4&&clockRect.x>=dateRect.x+dateRect.width,"date and clock must sit on one row when room permits");}
   assert.equal(await hour.getAttribute("placeholder"),"__");assert.equal(await minute.getAttribute("placeholder"),"__");
   if(viewport.width===390){await page.setViewportSize({width:320,height:844});await checkWidth();await dateControl.click();await checkWidth();await page.getByRole("button",{name:"달력 닫기"}).click();await page.setViewportSize(viewport);}
   assert.equal(await unifiedClock.locator("input").first().evaluate(el=>getComputedStyle(el).borderTopWidth),"0px");
   assert.equal(await unifiedClock.locator("input").last().evaluate(el=>getComputedStyle(el).borderTopWidth),"0px");
   assert.equal(await hour.inputValue(),"");assert.equal(await minute.inputValue(),"");
   await button("사주 미리 보기").click();await expectChart("empty");
   await hour.click();await page.keyboard.type("45");
   assert(await hour.evaluate(el=>document.activeElement===el),"invalid hour must not advance");
   assert.equal(await hour.getAttribute("aria-invalid"),"true");
   await hour.fill("");assert.equal(await hour.inputValue(),"");
   await hour.click();await page.keyboard.type("0");assert(await hour.evaluate(el=>document.activeElement===el),"one digit must not advance");
   await page.keyboard.type("0");assert(await minute.evaluate(el=>document.activeElement===el),"valid two-digit hour advances to minute");
   await page.keyboard.type("60");assert.equal(await minute.getAttribute("aria-invalid"),"true");
   await button("사주 미리 보기").click();await expectChart("empty");
   await minute.fill("");await minute.click();await page.keyboard.type("21");
   assert.equal(await hour.inputValue(),"00");assert.equal(await minute.inputValue(),"21");
   assert.equal(await minute.getAttribute("aria-invalid"),"false");
   await button("사주 미리 보기").click();await expectChart("calculated");await checkWidth();
   assert((await chart.innerText()).includes("나의 오행 구성"));
   assert.deepEqual(await chart.locator("[data-conversion-element]").allTextContents(),["목 木","화 火","토 土","금 金","수 水"]);
   assert((await chart.innerText()).includes("오행은 목·화·토·금·수"));
   await page.screenshot({path:join(artifacts,"guest-"+viewport.width+".png"),fullPage:true});
   await page.getByLabel("태어난 시간 모름",{exact:true}).check();await expectChart("empty");
   assert(await hour.isDisabled()&&await minute.isDisabled());assert.equal(await hour.inputValue(),"");assert.equal(await minute.inputValue(),"");
   await button("사주 미리 보기").click();await expectChart("calculated");
   assert((await chart.innerText()).includes("시간에 해당하는 두 글자는 빼고 계산했어요"));
   await button("다시 입력").click();await expectChart("empty");
   await page.getByLabel("이름 또는 별명",{exact:true}).fill("합성 음력");
   await button("여성").click();await button("음력").click();
   await page.getByLabel("음력 연도").selectOption("2024");await page.getByLabel("음력 월").selectOption("1");await page.getByLabel("음력 일").selectOption("1");
   await page.getByLabel("윤달",{exact:true}).check();await page.getByLabel("태어난 시간 모름",{exact:true}).check();
   await button("사주 미리 보기").click();await expectChart("empty");
   const lunarError=page.getByRole("status");
   await lunarError.filter({hasText:/음력 생일이나 윤달이 맞지 않아요\. 다시 확인해 주세요\.|이 음력 날짜로는 사주를 볼 수 없어요\. 생일을 다시 확인해 주세요\./}).waitFor({state:"visible"});
   assert.match(await lunarError.innerText(),/^(음력 생일이나 윤달이 맞지 않아요\. 다시 확인해 주세요\.|이 음력 날짜로는 사주를 볼 수 없어요\. 생일을 다시 확인해 주세요\.)$/);
   assert.equal(await page.locator('[data-conversion-chart="calculated"]').count(),0);
   await page.getByLabel("윤달",{exact:true}).uncheck();await button("사주 미리 보기").click();await expectChart("calculated");
   await button("대운 시험").click();await expectChart("empty");assert(await page.getByLabel("태어난 시간 모름",{exact:true}).isDisabled());
   assert.notEqual(await outline.innerText(),wealthOutline);
   assert(await button("결제하고 전체 풀이 보기").isDisabled());
   await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));await barInViewport();await checkWidth();
   await button("재물운 시험").click();await button("회원 시험").click();await expectChart("calculated");
   assert.equal(await outline.innerText(),wealthOutline);
   const member=page.locator("[data-conversion-member-profile]");
   assert(await member.getByText("테스트 본인 (본인)",{exact:true}).isVisible());
   assert.equal(await member.locator("button").count(),0);
   assert.equal(await member.getByRole("link",{name:"마이페이지에서 변경 ›"}).count(),0);
   assert(! (await chart.innerText()).includes("숫자를 반올림해서"));
   assert(! (await chart.innerText()).includes("지금은 사주를 미리 보는 화면이에요."));
   const own=await chart.innerText();
   await button("마이페이지 배우자 선택 시험").click();await expectChart("calculated");
   assert(await member.getByText("테스트 배우자 (배우자)",{exact:true}).isVisible());
   assert.notEqual(await chart.innerText(),own);
   await checkWidth();await barInViewport();await page.screenshot({path:join(artifacts,"member-"+viewport.width+".png"),fullPage:true});
   await button("마이페이지 본인 선택 시험").click();await expectChart("calculated");
   await button("프로필 변경 시험").click();await expectChart("calculated");assert.notEqual(await chart.innerText(),own);
   await button("프로필 변경 시험").click();await expectChart("calculated");
   await button("마이페이지 선택 해제 시험").click();await expectChart("empty");
   assert(await member.getByRole("link",{name:"마이페이지로 이동 ›"}).isVisible());
   await button("마이페이지 시간 미확인 시험").click();await expectChart("empty");
   assert(await button("결제하고 전체 풀이 보기").isDisabled());
   // Full intro and preview, both products; use actual public image files.
   for(const product of ["wealth","money-shared-finance"]){
     await page.goto(origin+"/?view=intro&product="+product);
     const intro=page.locator('[data-conversion-design="intro"]');await intro.waitFor();
     const story=intro.locator("[data-conversion-legacy-story]");
     assert.equal(await intro.locator("[data-conversion-recommendations]").count(),0);
     assert((await story.innerText()).includes("내 이야기처럼 느껴지는 순간"));
     assert((await story.innerText()).includes("이 분석에서 살펴볼 이야기"));
     if(product==="money-shared-finance")for(const value of ["생활비를 함께 쓰는데, 부담은 한쪽으로 쏠리나요?","큰 지출을 결정할 때, 서로의 의견이 엇갈리나요?","수입이 달라졌는데도 예전 약속 그대로인가요?","누가 맞는지보다,","무엇을 함께 정하면 좋을지","누가 결정하나요?","언제, 누가 부담하나요?","상황이 달라지면 어떻게 하나요?"])assert((await story.innerText()).includes(value),value);
     await intro.locator("img").evaluateAll(imgs=>Promise.all(imgs.map(img=>img.decode())));
     assert(await intro.locator("img").evaluateAll(imgs=>imgs.length>=2&&imgs.every(img=>img.naturalWidth>0)));
     await checkWidth();await page.screenshot({path:join(artifacts,product+"-intro-"+viewport.width+".png"),fullPage:true});
     await intro.getByRole("link",{name:/내 분석 미리보기/}).click();
     await page.waitForURL("**/?view=preview&product="+product);
     await expectChart("empty");await checkHiddenSteps();
     assert.equal(await page.locator("[data-conversion-legacy-story]").count(),0);
     await button("회원 시험").click();await expectChart("calculated");
     assert(await button("결제하고 전체 풀이 보기").isDisabled());await checkWidth();await barInViewport();
     await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
     await barInViewport();await checkPurchasePrice();
     await page.screenshot({path:join(artifacts,product+"-preview-"+viewport.width+".png"),fullPage:true});
     if(viewport.width===390){await page.setViewportSize({width:320,height:844});await checkPurchasePrice();await barInViewport();await page.setViewportSize(viewport);}
     await page.getByRole("link",{name:"‹ 상품 설명",exact:true}).click();
     await page.waitForURL("**/?view=intro&product="+product);
     await page.locator('[data-conversion-design="intro"]').waitFor();
   }
   // Actual public list component: same horizontal proportions at desktop and mobile.
   for(const kind of ["period","compatibility"]){
     await page.goto(origin+"/?shell=1&view=public-catalog&kind="+kind);
     const list=page.locator("[data-conversion-horizontal-grid]");await list.waitFor();
     const cards=list.locator("[data-conversion-pilot-product]");
     assert.equal(await cards.count(),7);
     assert.equal(await cards.locator('[data-conversion-pilot-product="new-year-fortune"]').count(),0);
     assert.equal(await list.locator('[data-conversion-pilot-product="new-year-fortune"]').count(),0);
     const first=await cards.first().boundingBox(),second=await cards.nth(1).boundingBox();
     assert(first&&second);
     if(viewport.width>=640)assert(Math.abs(first.y-second.y)<2&&second.x>first.x,"two desktop columns");
     else assert(second.y>first.y&&Math.abs(second.x-first.x)<2,"one mobile column");
     const geometry=await cards.evaluateAll(nodes=>nodes.every(el=>{const a=el.children[0].getBoundingClientRect(),b=el.children[1].getBoundingClientRect();return a.width>0&&Math.abs(a.width/a.height-4/3)<.03&&b.left>=a.right&&b.width>0;}));
     assert(geometry,"all artwork and text remain horizontal, with original 4:3 artwork");
     await cards.locator("img").evaluateAll(imgs=>Promise.all(imgs.map(img=>img.decode())));
     assert(await cards.locator("img").evaluateAll(imgs=>imgs.every(img=>img.naturalWidth>0)));
     await checkWidth();await page.screenshot({path:join(artifacts,"public-"+kind+"-"+viewport.width+".png"),fullPage:true});
     await cards.first().click();await page.locator('[data-conversion-design="intro"]').waitFor();
   }
   // Exercise the actual shared shell around the read-only pilot; never visit other app routes.
   await page.goto(origin+"/?shell=1&view=list");
   const shell=page.locator('[data-conversion-shell="pilot"]');
   await shell.waitFor();
   const catalog=page.locator("[data-conversion-pilot-catalog]");
   await catalog.waitFor();
   assert.equal(await catalog.locator("[data-conversion-pilot-product]").count(),2);
   assert.equal(await shell.locator('a[href^="/checkout"],a[href^="/api"],a[href^="/auth"]').count(),0);
   const shellNav=viewport.width>=1024?page.getByRole("navigation",{name:"메인 네비게이션"}):page.getByRole("navigation",{name:"모바일 네비게이션"});
   assert(await shellNav.isVisible());
   assert(await shellNav.locator('[aria-disabled="true"]').count()>0);
   if(viewport.width>=1024)assert.equal(await shellNav.getByRole("link",{name:"재물운",exact:true}).getAttribute("aria-current"),"page");
   for(const product of ["wealth","money-shared-finance"]){
     await catalog.locator('[data-conversion-pilot-product="'+product+'"]').click();
     await page.locator('[data-conversion-design="intro"]').waitFor();
     await checkWidth();
     await page.screenshot({path:join(artifacts,"shell-"+product+"-intro-"+viewport.width+".png"),fullPage:true});
     await page.getByRole("link",{name:/내 분석 미리보기/}).click();
     await expectChart("calculated");
     assert.equal(await page.locator("[data-conversion-member-profile] button").count(),0);
     assert(await button("결제하고 전체 풀이 보기").isDisabled());
     await checkPreviewReading();
     assert((await page.locator("[data-conversion-personal-fact]").innerText()).includes(product==="wealth"?"내 사주에 맞는 돈 관리 방법은 무엇일까요?":"함께 쓰는 돈, 나는 어떤 기준을 세우면 좋을까요?"));
     const checkNavOverlap=async()=>{await barInViewport();await checkPurchasePrice();if(await page.getByRole("navigation",{name:"모바일 네비게이션"}).isVisible()){const navRect=await page.getByRole("navigation",{name:"모바일 네비게이션"}).boundingBox(),barRect=await bar.boundingBox();assert(navRect&&barRect&&barRect.y+barRect.height<=navRect.y+1,"purchase bar overlaps mobile navigation");}};
     await checkNavOverlap();await checkWidth();
     const previewFrame=page.locator('[data-conversion-design="preview"]');
     assert.equal(await previewFrame.evaluate(el=>getComputedStyle(el).maxWidth),viewport.width>=1024?"836px":"760px","desktop-only preview width");
     const frameRect=await previewFrame.boundingBox(),purchaseRect=await bar.boundingBox();
     assert(frameRect&&purchaseRect&&Math.abs(frameRect.width-purchaseRect.width)<=2,"purchase bar follows preview width");
     if(viewport.width>=1024)assert(Math.abs(frameRect.width-836)<=1,"desktop shell preview uses expanded width");
     await page.screenshot({path:join(artifacts,"shell-"+product+"-preview-"+viewport.width+".png"),fullPage:false});
     await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));await checkNavOverlap();
     if(viewport.width===390){await page.setViewportSize({width:320,height:844});await checkNavOverlap();await checkWidth();await page.setViewportSize(viewport);}
     await page.getByRole("link",{name:"‹ 상품 설명",exact:true}).click();
     await page.getByRole("link",{name:"‹ 상품 목록",exact:true}).click();await catalog.waitFor();
   }
   // Confirmed member can start checkout; fixture denies duplicate purchase, no network.
   await page.goto(origin+"/?shell=1&view=member-checkout&product=money-shared-finance");
   await expectChart("calculated");
   assert(await page.locator("[data-conversion-member-profile]").getByText("테스트 배우자 (배우자)",{exact:true}).isVisible());
   assert.equal(await page.locator("[data-conversion-member-profile] button").count(),0);
   await button("결제하고 전체 풀이 보기").click();
   await bar.getByRole("link",{name:"구매한 풀이 보기 ›"}).waitFor();
   assert.equal(await bar.locator("[data-conversion-amount]").count(),0);
   assert.equal(await button("결제하고 전체 풀이 보기").count(),0);
   assert.equal(await bar.getByRole("link",{name:"구매한 풀이 보기 ›"}).getAttribute("href"),"/paid-analysis/money-shared-finance/report?profileId=123e4567-e89b-42d3-a456-426614174001&edition=YEAR%3A2026");
   assert.equal(await page.evaluate(()=>document.documentElement.dataset.checkoutProfile),"123e4567-e89b-42d3-a456-426614174001");
   assert.equal(await page.evaluate(()=>document.documentElement.dataset.checkoutProduct),"money-shared-finance");
   assert.equal(await page.locator("[data-conversion-member-profile]").getByRole("link",{name:"마이페이지에서 변경 ›"}).count(),0);
   await page.goto(origin+"/?shell=1&view=member-checkout&product=money-shared-finance&owned=1");
   await bar.getByRole("link",{name:"구매한 풀이 보기 ›"}).waitFor();
   assert.equal(await button("결제하고 전체 풀이 보기").count(),0);
   assert.equal(await bar.locator("[data-conversion-amount]").count(),0);
   assert.equal(await page.locator("[data-conversion-locked-cover]").count(),0);
   assert.equal(await bar.getByRole("link",{name:"구매한 풀이 보기 ›"}).getAttribute("href"),"/paid-analysis/money-shared-finance/report?profileId=123e4567-e89b-42d3-a456-426614174001&edition=YEAR%3A2026");
   assert.equal(await page.evaluate(()=>document.documentElement.dataset.checkoutProfile),undefined);
   await checkWidth();await barInViewport();
   // Guest introduction -> birth input -> personal result -> explicit purchase intent only.
   await page.goto(origin+"/?shell=1&view=guest&product=money-shared-finance");
   await page.locator('[data-conversion-design="intro"]').waitFor();
   assert(await page.locator("[data-conversion-legacy-story]").isVisible());
   assert.equal(await page.getByRole("button",{name:"로그인하고 이어서 보기",exact:true}).count(),0);
   assert.equal(await page.locator("[data-conversion-chart]").count(),0);
   await page.getByLabel("이름 또는 별명",{exact:true}).fill("합성 미리보기");
   await button("남성").click();
   await page.getByRole("button",{name:"생년월일",exact:true}).click();
   await page.getByLabel("출생 연도",{exact:true}).selectOption("1990");
   await page.getByLabel("출생 월",{exact:true}).selectOption("1");
   await button("1990-01-15").click();
   await page.getByLabel("태어난 시간 모름",{exact:true}).check();
   await button("사주 미리 보기").click();
   await page.locator("[data-conversion-guest-result]").waitFor();
   await expectChart("calculated");
   assert((await page.locator("[data-conversion-personal-fact]").innerText()).includes("합성 미리보기님의 사주"));
   assert.equal(await page.locator("[data-conversion-range-precision]").count(),0);
   assert(await page.locator("[data-conversion-locked-cover]").isVisible());
   assert((await page.locator("[data-conversion-preview-reading]").innerText()).includes("태어난 시간을 뺀 사주에서"));
   assert((await page.locator("[data-conversion-personal-fact]").innerText()).includes("함께 쓰는 돈, 나는 어떤 기준을 세우면 좋을까요?"));
   assert.equal(await page.locator("[data-conversion-birth-draft]").count(),0);
   assert.equal(await page.getByText("로그인 후 이어서 볼 수 있도록 임시 보관하는 데 동의해요.").count(),0);
   assert.equal(await page.evaluate(()=>document.documentElement.dataset.purchaseIntent),undefined);
   assert(!page.url().includes("1990")&&!page.url().includes(encodeURIComponent("합성 미리보기")));
   await checkWidth();await barInViewport();await checkPurchasePrice();
   await page.screenshot({path:join(artifacts,"guest-purchase-first-"+viewport.width+".png"),fullPage:true});
   await button("결제하고 전체 풀이 보기").click();
   await page.getByRole("alert").filter({hasText:"구매를 준비하지 못했어요."}).waitFor();
   assert.equal(await page.evaluate(()=>document.documentElement.dataset.purchaseIntent),"confirmed");
   await button("다시 입력 ›").click();
   await page.locator('[data-conversion-design="intro"]').waitFor();
   assert.equal(await page.locator("[data-conversion-guest-result]").count(),0);
   // Representative newly enabled member previews: all other categories and seasonal products.
   for(const product of ["career","relationship","relationship-friendship","health-sleep-rhythm","study-focus-routine","business-startup-readiness","monthly-next","new-year-fortune","daeun-current"]){
     await page.goto(origin+"/?shell=1&view=preview&product="+product);
     await expectChart("calculated");await checkPreviewReading();await checkWidth();
     if(product==="new-year-fortune")assert((await page.locator("[data-conversion-personal-fact]").innerText()).includes("2027년 신년운세"));
   }
   for(const product of ["compatibility-romantic","compatibility-workplace","compatibility-friend","compatibility-business","compatibility-family-parent-child","compatibility-family-siblings","compatibility-family-other"]){
     await page.goto(origin+"/?shell=1&view=pair-reading&product="+product);
     const reading=page.locator("[data-conversion-personal-fact]");
     await reading.getByText("내 사주 풀이 미리보기",{exact:true}).waitFor({state:"visible"});
     assert((await reading.locator("[data-conversion-preview-reading]").innerText()).includes("상대의"));
     await checkWidth();
   }
   // Seven actual guest compatibility forms, product-specific roles and consent.
   for(const product of ["compatibility-romantic","compatibility-workplace","compatibility-friend","compatibility-business","compatibility-family-parent-child","compatibility-family-siblings","compatibility-family-other"]){
     await page.goto(origin+"/?shell=1&view=compatibility-guest&product="+product);
     const forms=page.locator('[data-conversion-birth-draft="true"]');
     assert.equal(await forms.count(),2);
     for(const [index,gender,year,month,day] of [[0,"남성","1990","1","1990-01-15"],[1,"여성","1992","2","1992-02-11"]]){
       const form=forms.nth(index);
       await form.getByLabel("이름 또는 별명",{exact:true}).fill(index===0?"합성 본인":"합성 상대");
       await form.getByRole("button",{name:gender,exact:true}).click();
       await form.getByRole("button",{name:"생년월일",exact:true}).click();
       await page.getByLabel("출생 연도",{exact:true}).selectOption(year);
       await page.getByLabel("출생 월",{exact:true}).selectOption(month);
       await button(day).click();
       await form.getByLabel("태어난 시",{exact:true}).fill("12");
       await form.getByLabel("태어난 분",{exact:true}).fill("11");
     }
     if(product==="compatibility-workplace")await page.getByLabel("나를 기준으로 직장 관계").selectOption("peer");
     if(product==="compatibility-family-parent-child")await page.getByLabel("나의 역할").selectOption("parent");
     if(product==="compatibility-family-other"){await page.getByLabel("가족 관계").selectOption("cousins");await page.getByLabel("나의 역할").selectOption("cousin");}
     await button("궁합 미리 보기").click();
     await page.locator('[data-compatibility-guest-preview="true"]').waitFor();
     assert.equal(await page.locator('[data-conversion-chart="calculated"]').count(),2);
     assert((await page.locator('[data-compatibility-guest-preview="true"]').innerText()).includes("합성 상대"));
     await checkPreviewReading();await checkWidth();
     const purchase=button("결제하고 전체 풀이 보기");
     assert(await purchase.isDisabled());
     assert.equal(await page.evaluate(()=>document.documentElement.dataset.compatibilityIntent),undefined);
     await page.getByRole("checkbox",{name:/상대방 정보를 이용할 권한/}).check();
     await purchase.click();
     await page.getByRole("alert").filter({hasText:"구매를 준비하지 못했어요."}).waitFor();
     assert.equal(await page.evaluate(()=>document.documentElement.dataset.compatibilityIntent),"confirmed");
     await button("다시 입력 ›").click();
     await forms.first().waitFor();
     assert.equal(await forms.nth(1).getByLabel("이름 또는 별명",{exact:true}).inputValue(),"합성 상대");
     for(const first of [true,false]){
       await page.goto(origin+"/?shell=1&view=compatibility-resume&product="+product+(first?"&new=1":""));
       const review=page.locator('[data-compatibility-guest-resume="true"]');
       assert(await review.getByText("방금 확인한 두 사람의 사주").isVisible());
       const next=button(first?"내 사주 등록하고 결제 계속하기":"결제 계속하기");
       assert(await next.isDisabled());
       await review.getByRole("checkbox").check();
       await next.click();
       await page.locator('[data-pair-checkout-ready="true"]').waitFor();
       await checkWidth();
       // Remove the synthetic checkout handoff before the original no-persistence assertions.
       await page.evaluate(()=>{for(const key of Object.keys(sessionStorage))if(key.includes('compatibility'))sessionStorage.removeItem(key);});
     }
   }
   // Production-style signed-out route: no action or persistence, both representative products.
   for(const product of ["wealth","money-shared-finance"]){
    await page.goto(origin+"/?shell=1&view=guest-readonly&product="+product);
    await page.locator('[data-conversion-design="intro"]').waitFor();
    assert.equal(await page.locator("[data-conversion-chart]").count(),0);
    await page.getByLabel("이름 또는 별명",{exact:true}).fill("비회원 검증");
    await button("여성").click();
    await page.getByRole("button",{name:"생년월일",exact:true}).click();
    await page.getByLabel("출생 연도",{exact:true}).selectOption("1990");
    await page.getByLabel("출생 월",{exact:true}).selectOption("1");
    await button("1990-01-15").click();
    const hour=page.getByLabel("태어난 시",{exact:true}),minute=page.getByLabel("태어난 분",{exact:true});
    assert.equal(await hour.inputValue(),"");assert.equal(await minute.inputValue(),"");
    await button("사주 미리 보기").click();
    assert.equal(await page.locator("[data-conversion-guest-result]").count(),0);
    await hour.fill("22");await minute.fill("11");
    await button("사주 미리 보기").click();
    await page.locator("[data-conversion-guest-result]").waitFor();await expectChart("calculated");
    assert((await page.locator("[data-conversion-guest-result]").innerText()).includes("22:11"));
    await checkWidth();
    assert(await page.locator("[data-conversion-personal-fact]").isVisible());
    assert(await page.locator("[data-conversion-locked-cover]").isVisible());
    assert(await button("결제하고 전체 풀이 보기").isDisabled());
    assert((await bar.innerText()).includes("결제는 아직 연결하지 않았어요."));
    assert.equal(await page.locator("[data-conversion-member-profile]").count(),0);
    assert.equal(await page.evaluate(()=>document.documentElement.dataset.purchaseIntent),undefined);
    assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length,document.cookie]),[0,0,""]);
    await checkWidth();await barInViewport();await checkPurchasePrice();
    await page.screenshot({path:join(artifacts,"guest-readonly-"+product+"-"+viewport.width+".png"),fullPage:true});
    await button("다시 입력 ›").click();await page.locator('[data-conversion-design="intro"]').waitFor();
    assert.equal(await page.locator("[data-conversion-guest-result]").count(),0);
   }
   // Automatically restore the post-login birth data, then require explicit selection/checkout.
   for(const fresh of [false,true]){
    await page.goto(origin+"/?shell=1&view=guest-resume&product=money-shared-finance"+(fresh?"&new=1":""));
    const resume=page.locator("[data-conversion-guest-resume]");await resume.getByText("테스트 본인님의 사주",{exact:true}).waitFor();
    assert((await resume.innerText()).includes("1990-01-15"));
    assert.equal(await button("전에 입력한 사주 확인하기").count(),0);
    const pay=button("이 사주로 결제하기");
    if(!fresh){assert(await pay.isDisabled());await resume.getByRole("radio",{name:"테스트 배우자"}).check();}
    assert(await pay.isEnabled());
    assert.equal(await page.evaluate(()=>document.documentElement.dataset.guestLink),undefined);
    await pay.click();await resume.getByRole("alert").waitFor();
    assert.deepEqual(JSON.parse(await page.evaluate(()=>document.documentElement.dataset.guestLink)),{productId:"money-shared-finance",profileId:fresh?null:"123e4567-e89b-42d3-a456-426614174001"});
    await checkWidth();
   }
   // First-profile component: explicit consent, real exact selection where
   // required in this pilot, recovery from a simulated write failure, and
   // direct checkout navigation on success, safe preview fallback on unavailable
   // checkout preparation. No actual auth, database or payment call.
   for(const product of ["wealth","money-shared-finance"]){
    await page.goto(origin+"/?shell=1&view=first-profile&product="+product+"&fail=1");
    const review=page.getByRole("region",{name:"최초 사주 등록"});
    await review.waitFor();
    const consent=review.getByRole("checkbox"),save=review.getByRole("button",{name:"사주 등록하고 결제 계속하기"});
    assert.equal(await review.getByRole("combobox").count(),0);
    assert(await save.isDisabled());
    await consent.check();assert(await save.isEnabled());
    await checkWidth();
    await page.screenshot({path:join(artifacts,"first-profile-"+product+"-"+viewport.width+".png"),fullPage:true});
    await save.click();await review.getByRole("alert").waitFor();
    assert.deepEqual(JSON.parse(await page.evaluate(()=>document.documentElement.dataset.firstProfileInput)),{productId:product,revision:"synthetic-revision",consent:true});
    assert.equal(await page.evaluate(()=>document.documentElement.dataset.firstProfileAttempts),"1");
    await consent.uncheck();assert(await save.isDisabled());
    await consent.check();await save.click();
    await page.waitForURL("**/?shell=1&view=checkout-ready&product="+product);
    await page.getByRole("region",{name:"결제 준비 완료"}).waitFor();
    await page.goto(origin+"/?shell=1&view=first-profile&product="+product+"&unknown=1&fallback=1");
    await review.waitFor();assert.equal(await review.getByRole("combobox").count(),0);
    assert(await save.isDisabled());await consent.check();assert(await save.isEnabled());
    await save.click();await page.waitForURL("**/?shell=1&view=preview&product="+product);
    await expectChart("calculated");
   }
   assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length,document.cookie]),[0,0,""]);
   assert.deepEqual(forbidden,[]);assert.deepEqual(errors,[]);
   }catch(error){
      await page.screenshot({path:join(artifacts,"failure-"+viewport.width+".png"),fullPage:true}).catch(()=>{});
      console.error("Synthetic browser failure at "+viewport.width, {errors,forbidden});
      throw error;
   }finally{await context.close();}
   console.log("PASS isolated Chromium "+viewport.width+": solar/lunar validation, unknown hour, reset, product and My Page active profile changes, disabled checkout, no external requests/storage/JS errors");
 }
}finally{
 if(browser)await browser.close();
 if(server)await new Promise(resolve=>server.close(resolve));
 await rm(dir,{recursive:true,force:true});
}
