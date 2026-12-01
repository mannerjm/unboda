import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {makeWebhookHandlers,MAX_BODY} from "./webhook.mjs";
const env={META_IG_VERIFY_TOKEN:"fixture-verify-token-not-real-123",META_IG_APP_SECRET:"fixture-secret-not-real-123",META_IG_ACCOUNT_ID:"123456",META_IG_DM_MODE:"receive_only"};
const url="https://unboda.kr/api/webhooks/instagram";
const sign=body=>"sha256="+createHmac("sha256",env.META_IG_APP_SECRET).update(body).digest("hex");
const req=(body,sig=sign(body))=>new Request(url,{method:"POST",body,headers:{"x-hub-signature-256":sig}});
const valid=JSON.stringify({object:"instagram",entry:[{id:"123456",changes:[{field:"comments",value:{text:"private comment",from:{id:"987654"}}},{field:"messages"}],messaging:[{message:{text:"private dm"}}]},{id:"111111",changes:[{field:"comments"}]}]});
const challenge=token=>new Request(url+"?hub.mode=subscribe&hub.challenge=12345&hub.verify_token="+encodeURIComponent(token));
test("GET only configured receive-only challenge",async()=>{const h=makeWebhookHandlers(()=>env);const res=h.GET(challenge(env.META_IG_VERIFY_TOKEN));assert.equal(res.status,200);assert.equal(await res.text(),"12345");assert.equal(res.headers.get("cache-control"),"no-store");assert.equal(h.GET(challenge("wrong")).status,403);});
test("all other modes and absent secrets fail closed",async()=>{for(const e of [{},{...env,META_IG_DM_MODE:"off"},{...env,META_IG_DM_MODE:"live"},{...env,META_IG_APP_SECRET:""},{...env,META_IG_VERIFY_TOKEN:"short"}]){const h=makeWebhookHandlers(()=>e);assert.equal(h.GET(challenge(env.META_IG_VERIFY_TOKEN)).status,503);assert.equal((await h.POST(req(valid))).status,503);}});
test("signature verified against original raw bytes, no send or PII in audit",async()=>{const logs=[];const h=makeWebhookHandlers(()=>env,x=>logs.push(x));const r=await h.POST(req(valid));assert.equal(r.status,200);assert.deepEqual(await r.json(),{status:"received",dispatch:"disabled"});assert.deepEqual(logs,[{event:"instagram_webhook_receive_only",comments:1,messages:2,other:0}]);assert.equal((await h.POST(req(valid+" ",sign(valid)))).status,403);assert.equal((await h.POST(req(valid,"sha256="+"0".repeat(64)))).status,403);assert.equal(logs.length,1);});
test("invalid JSON, unexpected object and missing signature rejected",async()=>{const h=makeWebhookHandlers(()=>env);assert.equal((await h.POST(req("{"))).status,400);assert.equal((await h.POST(req('{"object":"page","entry":[]}'))).status,400);assert.equal((await h.POST(new Request(url,{method:"POST",body:valid}))).status,403);});
test("oversized body rejected",async()=>{const h=makeWebhookHandlers(()=>env);assert.equal((await h.POST(req("x".repeat(MAX_BODY+1)))).status,413);});
test("replayed signed event remains receive-only, cannot send",async()=>{const h=makeWebhookHandlers(()=>env);for(let i=0;i<3;i++)assert.deepEqual(await (await h.POST(req(valid))).json(),{status:"received",dispatch:"disabled"});});

test("enrollment callback sees only authenticated matching account events",async()=>{let n=0;const h=makeWebhookHandlers(()=>env,()=>{},async()=>{n++});assert.equal((await h.POST(req(valid,"sha256="+"0".repeat(64)))).status,403);assert.equal((await h.POST(req(JSON.stringify({object:"instagram",entry:[{id:"999999",changes:[{field:"comments"}]}]})))).status,200);assert.equal(n,0);assert.equal((await h.POST(req(valid))).status,200);assert.equal(n,1);});
