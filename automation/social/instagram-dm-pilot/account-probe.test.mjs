import {test} from "node:test";
import assert from "node:assert/strict";
import {probeAccount} from "./account-probe.mjs";
const config={token:"synthetic_token_not_a_real_secret",accountId:"12345678",host:"graph.facebook.com"};
test("probe is GET only and never puts token in URL or output",async()=>{
 let calls=0;const out=await probeAccount(config,async(url,opts)=>{calls++;assert.equal(url.origin,"https://graph.facebook.com");assert.equal(url.search,"?fields=id");assert.equal(opts.method,"GET");assert.equal(opts.redirect,"error");assert.equal(opts.headers.Authorization,"Bearer "+config.token);return Response.json({id:config.accountId,unused:config.token})});
 assert.equal(calls,1);assert.deepEqual(out,{ok:true,accountMatched:true,sendPermissionVerified:false});
});
test("invalid config never requests",async()=>{for(const c of [{...config,host:"evil.example"},{...config,accountId:"/me"},{...config,token:""},{...config,version:"v1.0"}])assert.deepEqual(await probeAccount(c,()=>{throw Error("must not call")}),{ok:false,reason:"invalid_config"});});
test("wrong account, rejection and exception fail closed without leaking provider body",async()=>{
 assert.deepEqual(await probeAccount(config,async()=>Response.json({id:"9999999"})),{ok:false,reason:"account_mismatch"});
 assert.deepEqual(await probeAccount(config,async()=>Response.json({error:{message:config.token}},{status:403})),{ok:false,reason:"graph_rejected",status:403});
 assert.deepEqual(await probeAccount(config,async()=>{throw Error(config.token)}),{ok:false,reason:"request_failed"});
});
