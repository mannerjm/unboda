/* Execute the real refund/purchase services against an isolated in-memory DB.
 * All provider and database imports are replaced; no keys, network or real money.
 * The companion staging SQL test verifies the actual revocation RPC separately.
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const crypto = require("node:crypto");
const vm = require("node:vm");
const ts = require("typescript");

const BUYER = "11111111-1111-4111-8111-111111111111";
const PROFILE = "22222222-2222-4222-8222-222222222222";
const OTHER_USER = "33333333-3333-4333-8333-333333333333";
const OTHER_PROFILE = "44444444-4444-4444-8444-444444444444";

function harness(options = {}) {
  const targetOrder = crypto.randomUUID();
  const otherOrder = crypto.randomUUID();
  const targetPurchase = crypto.randomUUID();
  const otherPurchase = crypto.randomUUID();
  const paymentId = crypto.randomUUID();
  const edition = options.legacy ? null : "YEAR:2025";
  const now = new Date().toISOString();
  const state = {
    cancelCalls: 0, lookupCalls: 0, rpcCalls: 0, failRpc: false,
    activeProfile: options.activeProfile ?? null, activeReads: 0,
    failVerification: false, failPurchase: false, failWorkflowLookup: false,
    skipRevocation: false, filters: [], events: [],
    tables: {
      orders: [
        { id: targetOrder, user_id: BUYER, profile_id: PROFILE, product_id: "career",
          amount: 9900, status: "paid", payment_provider: "synthetic", transaction_id: null,
          created_at: now, paid_at: now, analysis_edition_key: edition,
          analysis_reference_snapshot: null, analysis_input_snapshot: null },
        { id: otherOrder, user_id: BUYER, profile_id: PROFILE, product_id: "career",
          amount: 9900, status: "paid", analysis_edition_key: "YEAR:2026" },
      ],
      purchases: [
        { id: targetPurchase, order_id: targetOrder, user_id: BUYER, profile_id: PROFILE,
          product_id: "career", analysis_edition_key: edition },
        { id: otherPurchase, order_id: otherOrder, user_id: BUYER, profile_id: PROFILE,
          product_id: "career", analysis_edition_key: "YEAR:2026" },
      ],
      entitlements: [
        { id: "target", user_id: BUYER, profile_id: PROFILE, resource_id: "career",
          resource_type: "paid_analysis", purchase_id: targetPurchase,
          analysis_edition_key: edition, is_active: true },
        { id: "other-edition", user_id: BUYER, profile_id: PROFILE, resource_id: "career",
          resource_type: "paid_analysis", purchase_id: otherPurchase,
          analysis_edition_key: "YEAR:2026", is_active: true },
        { id: "other-user", user_id: OTHER_USER, profile_id: OTHER_PROFILE,
          resource_id: "career", resource_type: "paid_analysis", purchase_id: otherPurchase,
          analysis_edition_key: edition, is_active: true },
        { id: "other-profile", user_id: BUYER, profile_id: OTHER_PROFILE,
          resource_id: "career", resource_type: "paid_analysis", purchase_id: otherPurchase,
          analysis_edition_key: edition, is_active: true },
      ],
      toss_payment_records: [{ id: paymentId, order_id: targetOrder,
        payment_key: "synthetic-payment-reference", provider_order_id: targetOrder,
        confirmed_amount: 9900, expected_amount: 9900, currency: "KRW", provider_status: "DONE" }],
      refund_workflows: [],
    },
  };
  const matches = (row, filters) => filters.every(([key, value]) => Array.isArray(value) ? value.includes(row[key]) : (row[key] ?? null) === value);
  const db = {
    from(table) {
      assert(table in state.tables, "Unexpected table: " + table);
      const filters = [];
      let mode = "select", values, maximum, conflictKeys, ignoreDuplicates=false;
      function execute(single) {
        if (table === "purchases" && state.failPurchase)
          return { data: null, error: { message: "Synthetic purchase outage" } };
        if (table === "refund_workflows" && mode === "select" && state.failWorkflowLookup)
          return { data: null, error: { message: "Synthetic workflow outage" } };
        if (table === "entitlements" && mode === "select" && state.failVerification)
          return { data: null, error: { message: "Synthetic verification outage" } };
        let rows;
        if (mode === "insert") {
          if (table === "orders" && state.tables.orders.some(row => row.user_id === values.user_id && row.profile_id === values.profile_id && row.product_id === values.product_id && row.analysis_edition_key === values.analysis_edition_key && ["pending","paid"].includes(row.status))) return { data:null,error:{code:"23505",message:"Synthetic order uniqueness"} };
          if (table === "refund_workflows" && state.tables[table].some(row =>
            row.order_id === values.order_id && row.status !== "REFUND_COMPLETED"))
            return { data: null, error: { message: "Synthetic active order uniqueness" } };
          const row = { id: crypto.randomUUID(), requested_at: now, retry_count: 0,
            max_retry_count: 5, next_retry_at: now, ...values };
          state.tables[table].push(row);
          rows = [row];
        } else if (mode === "upsert") {
          const expectedKeys={toss_payment_records:"order_id",purchases:"order_id",entitlements:"user_id,profile_id,resource_id,resource_type,analysis_edition_key"};
          assert.equal(conflictKeys,expectedKeys[table],"exact upsert scope: "+table);
          assert(conflictKeys,"upsert must specify scope");
          const keys=conflictKeys.split(",");
          const existing=state.tables[table].find(row=>keys.every(key=>row[key]===values[key]));
          const row=existing||{id:crypto.randomUUID(),created_at:now};
          if(!existing||!ignoreDuplicates)Object.assign(row,values);
          if(!existing)state.tables[table].push(row);
          rows=[row];
        } else {
          rows = state.tables[table].filter(row => matches(row, filters));
          if (mode === "update") {
            state.filters.push({ table, filters: [...filters] });
            for (const row of rows) Object.assign(row, values);
          }
        }
        if (maximum !== undefined) rows = rows.slice(0, maximum);
        if (single === "single" && rows.length !== 1)
          return { data: null, error: { message: "Synthetic single row mismatch" } };
        if (single && rows.length > 1)
          return { data: null, error: { message: "Synthetic multiple rows" } };
        return { data: single ? rows[0] ?? null : rows, error: null };
      }
      const query = {
        select() { return this; },
        eq(key, value) { filters.push([key, value]); return this; },
        is(key, value) { filters.push([key, value]); return this; },
        in(key, value) { filters.push([key,value]); return this; },
        or(expression) { assert.match(expression,/^service_expires_at\.is\.null,service_expires_at\.gt\./); return this; },
        upsert(value,options={}) { mode="upsert"; values=value; conflictKeys=options.onConflict; ignoreDuplicates=options.ignoreDuplicates===true; return this; },
        order() { return this; },
        limit(value) { maximum = value; return this; },
        insert(value) { mode = "insert"; values = value; return this; },
        update(value) { mode = "update"; values = value; return this; },
        async maybeSingle() { return execute("maybe"); },
        async single() { return execute("single"); },
        then(resolve, reject) { return Promise.resolve(execute()).then(resolve, reject); },
      };
      return query;
    },
    async rpc(name, args) {
      if(name==="create_conversion_pending_order_v1"){
        state.activeReads++;
        const active=options.readActiveProfile?options.readActiveProfile(state):state.activeProfile;
        const matches=active&&active.id===args.p_profile_id&&active.updatedAt===args.p_profile_updated_at&&
          Object.entries(args.p_input.birthData).every(([k,v])=>(active[k]??null)===(v??null));
        if(options.atomicUnavailable)return {data:null,error:{message:"RPC unavailable"}};
        if(!matches||args.p_generation!==1)return {data:null,error:{message:"CONVERSION_ORDER_CHANGED"}};
        const previous=state.tables.orders.find(row=>row.user_id===args.p_user_id&&row.profile_id===args.p_profile_id&&row.product_id===args.p_product_id&&row.analysis_edition_key===args.p_edition&&["pending","paid"].includes(row.status));
        if(previous&&(previous.status!=="pending"||previous.payment_provider!=="toss"||previous.amount!==args.p_amount||JSON.stringify(previous.analysis_input_snapshot)!==JSON.stringify(args.p_input)||JSON.stringify(previous.analysis_reference_snapshot)!==JSON.stringify(args.p_reference)))return {data:null,error:{message:"CONVERSION_ORDER_CHANGED"}};
        const order=previous??{id:crypto.randomUUID(),user_id:args.p_user_id,profile_id:args.p_profile_id,product_id:args.p_product_id,amount:args.p_amount,status:"pending",payment_provider:"toss",analysis_edition_key:args.p_edition,analysis_input_snapshot:args.p_input,analysis_reference_snapshot:args.p_reference};
        if(!previous)state.tables.orders.push(order);
        if(!state.tables.toss_payment_records.some(row=>row.order_id===order.id))state.tables.toss_payment_records.push({id:crypto.randomUUID(),order_id:order.id,expected_amount:order.amount});
        return {data:[order],error:null};
      }
      assert.equal(name, "revoke_refund_entitlement");
      state.rpcCalls++;
      if (state.failRpc) return { data: null, error: { message: "Synthetic RPC outage" } };
      if (state.skipRevocation) return { data: [], error: null };
      const workflow = state.tables.refund_workflows.find(row =>
        row.order_id === args.target_order_id && row.reconciliation_claim_token === args.claim_token
        && ["REFUND_REQUESTED", "REFUND_PROCESSING", "REFUND_FAILED_RETRYING"].includes(row.status));
      const order = workflow && state.tables.orders.find(row => row.id === workflow.order_id);
      const purchase = order && state.tables.purchases.find(row => row.order_id === order.id
        && row.user_id === order.user_id && row.profile_id === order.profile_id
        && row.product_id === order.product_id && row.analysis_edition_key === order.analysis_edition_key);
      if (!workflow || !order || !purchase || workflow.user_id !== order.user_id
        || workflow.profile_id !== order.profile_id || workflow.product_id !== order.product_id)
        return { data: [], error: null };
      const rows = state.tables.entitlements.filter(row => row.is_active
        && row.purchase_id === purchase.id && row.user_id === purchase.user_id
        && row.profile_id === purchase.profile_id && row.resource_id === purchase.product_id
        && row.resource_type === "paid_analysis" && row.analysis_edition_key === purchase.analysis_edition_key);
      for (const row of rows) Object.assign(row, { is_active: false, revocation_reason: args.reason });
      return { data: rows, error: null };
    },
  };
  class TossCancellationError extends Error {
    constructor(failure) { super("Synthetic cancellation failure"); this.failure = failure; }
  }
  const provider = {
    TossCancellationError,
    async cancelPaymentWithToss(input) {
      state.cancelCalls++;
      const workflow = state.tables.refund_workflows.find(row => row.id === input.idempotencyKey);
      assert(workflow, "A persisted workflow supplies provider idempotency");
      assert(workflow.reconciliation_claim_token, "The initial request owns a claim before cancellation");
      assert(Date.parse(workflow.reconciliation_claim_expires_at) > Date.now());
      return { orderId: targetOrder, totalAmount: 9900, currency: "KRW", status: "CANCELED",
        cancels: [{ cancelAmount: 9900, cancelStatus: "DONE", transactionKey: "synthetic-cancel" }] };
    },
    async getPaymentByOrderIdFromToss() {
      state.lookupCalls++;
      return { orderId: targetOrder, totalAmount: 9900, currency: "KRW", status: "CANCELED",
        cancels: [{ cancelAmount: 9900, cancelStatus: "DONE", transactionKey: "synthetic-cancel" }] };
    },
  };
  const shared = {
    "../supabase/admin": { createAdminClient: () => db },
    "../toss/server": provider,
    "../toss/config": { getTossConfigForAccount: () => ({ environment: "mock" }) },
    "../payments/observability": { emitPaymentEvent: (name) => state.events.push(name) },
  };
  function load(path, dependencies) {
    const compiled = ts.transpileModule(fs.readFileSync(path, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const module = { exports: {} };
    vm.runInNewContext(compiled, {
      module, exports: module.exports,
      require(name) {
        assert(name in dependencies, "Unmocked import: " + name);
        return dependencies[name];
      },
      Date, Buffer, process: { env: {} },
      fetch() { throw Error("Network is forbidden in this regression"); },
    }, { filename: path });
    return module.exports;
  }
  const directContract = load("app/lib/customerEntry/directOrderContract.ts", {"node:crypto":crypto});
  const resolveProduct = options.resolveProduct || (productId => ({ok:true,productId,amount:9900}));
  const purchases = load("app/lib/purchases/server.ts", {
    ...shared, "../newYearFortune": load("app/lib/newYearFortune.ts", {}), "./products": {resolveLaunchPurchasableProduct:resolveProduct,resolvePurchasableProduct:resolveProduct}, "./types": { PAID_ANALYSIS_RESOURCE_TYPE: "paid_analysis" },
    "../premiumProductRegistry": {}, "../analysisEditionForOrder": {resolveAnalysisEditionForOrder:async input => { if(!options.directEdition) throw Error("Unexpected edition computation"); return typeof options.directEdition==="function"?options.directEdition(input):options.directEdition; }},
    "../analysisInputSnapshot": { parseAnalysisInputSnapshot: value => value, resolveAnalysisInputProfileVersion: (snapshot, profile) => snapshot?.version === 1 && snapshot.birthData && ["birthDate","birthTime","birthTimeKnown","calendarType","isLeapMonth","gender"].every(key => (snapshot.birthData[key] ?? null) === (profile[key] ?? null)) ? "current" : "previous" },
    "../profiles/activeServer": { getActiveProfile: async userId => { assert.equal(userId, BUYER); state.activeReads++; return options.readActiveProfile ? options.readActiveProfile(state) : state.activeProfile; } },
    "../analysisEditionLabel": load("app/lib/analysisEditionLabel.ts",{}), "../accounts/server": {assertPaidPurchaseEligibility:async () => { if(options.denyPaid) throw Error("Synthetic paid eligibility denial"); return {account:{generation:1}}; }},
    "../customerEntry/directOrderContract":directContract,
  });
  const refunds = load("app/lib/refunds/server.ts", {
    ...shared, "node:crypto": { randomUUID: crypto.randomUUID }, "../purchases/server": purchases,
    "../purchases/types": { PAID_ANALYSIS_RESOURCE_TYPE: "paid_analysis" },
    "./policy": { assessFullRefundEligibility: async () => ({ eligible: true }) },
    "./status": { getRefundCustomerMessage: () => "Synthetic status" },
  });
  async function initial() {
    const order = await purchases.getOrderForUser(targetOrder, BUYER);
    return refunds.requestFullRefund({ order, reasonCategory: "CONTENT_NOT_PROVIDED", reasonText: "Synthetic regression only" });
  }
  function recovery() {
    if (!state.tables.refund_workflows.length) state.tables.refund_workflows.push({
      id: crypto.randomUUID(), order_id: targetOrder, payment_record_id: paymentId,
      user_id: BUYER, profile_id: PROFILE, product_id: "career", requested_amount: 9900,
      currency: "KRW", reason_category: "CONTENT_NOT_PROVIDED", status: "REFUND_PROCESSING",
      reconciliation_claim_token: crypto.randomUUID(), retry_count: 0, max_retry_count: 5,
    });
    return refunds.getRefundWorkflowForOrder(targetOrder);
  }
  function unchangedOthers() {
    assert(state.tables.entitlements.filter(row => row.id !== "target").every(row => row.is_active));
    for (const id of [targetPurchase, otherPurchase])
      assert(state.tables.purchases.some(row => row.id === id), "Original purchases remain intact");
  }
  return { state, initial, recovery, refunds, purchases, unchangedOthers,
    order: () => state.tables.orders[0], target: () => state.tables.entitlements[0] };
}

let count = 0;
async function check(name, run) {
  await run();
  count++;
  console.log("PASS " + name);
}

(async () => {
  await check("initial refund preserves other editions, profiles and users", async () => {
    const h = harness();
    assert.equal((await h.initial()).status, "REFUND_COMPLETED");
    assert.equal(h.target().is_active, false);
    h.unchangedOthers();
    assert.equal(h.state.cancelCalls, 1);
    assert.equal(h.state.rpcCalls, 1);
    await h.initial();
    assert.equal(h.state.cancelCalls, 1, "A replay cannot cancel twice");
  });
  await check("recovery completes while another edition stays active, without cancellation", async () => {
    const h = harness();
    assert.equal((await h.refunds.reconcileRefundWorkflow(await h.recovery())).status, "REFUND_COMPLETED");
    assert.equal(h.target().is_active, false);
    h.unchangedOthers();
    assert.equal(h.state.lookupCalls, 1);
    assert.equal(h.state.cancelCalls, 0);
  });
  await check("recovery tolerates an already-revoked target", async () => {
    const h = harness(); h.target().is_active = false;
    assert.equal((await h.refunds.reconcileRefundWorkflow(await h.recovery())).status, "REFUND_COMPLETED");
    h.unchangedOthers();
  });
  await check("legacy null edition recovery stays purchase-scoped", async () => {
    const h = harness({ legacy: true });
    assert.equal((await h.refunds.reconcileRefundWorkflow(await h.recovery())).status, "REFUND_COMPLETED");
    assert.equal(h.target().is_active, false); h.unchangedOthers();
  });
  await check("a replacement purchase of the same legacy edition remains accessible", async () => {
    const h = harness({ legacy: true });
    const replacementOrder = { ...h.order(), id: crypto.randomUUID() };
    const replacementPurchase = { ...h.state.tables.purchases[0],
      id: crypto.randomUUID(), order_id: replacementOrder.id };
    h.state.tables.orders.push(replacementOrder);
    h.state.tables.purchases.push(replacementPurchase);
    h.target().purchase_id = replacementPurchase.id;
    assert.equal((await h.refunds.reconcileRefundWorkflow(await h.recovery())).status, "REFUND_COMPLETED");
    assert.equal(h.target().is_active, true); h.unchangedOthers();
  });
  await check("missing purchase blocks before any provider or workflow write", async () => {
    const h = harness(); h.state.tables.purchases.shift();
    await assert.rejects(h.initial(), /REFUND_PURCHASE_SCOPE_NOT_FOUND/);
    assert.equal(h.state.cancelCalls, 0); assert.equal(h.state.tables.refund_workflows.length, 0);
  });
  await check("mismatched purchase owner blocks before cancellation", async () => {
    const h = harness(); h.state.tables.purchases[0].user_id = OTHER_USER;
    await assert.rejects(h.initial(), /REFUND_PURCHASE_SCOPE_NOT_FOUND/);
    assert.equal(h.state.cancelCalls, 0);
  });
  await check("mismatched purchase edition blocks before cancellation", async () => {
    const h = harness(); h.state.tables.purchases[0].analysis_edition_key = "YEAR:2024";
    await assert.rejects(h.initial(), /REFUND_PURCHASE_SCOPE_NOT_FOUND/);
    assert.equal(h.state.cancelCalls, 0);
  });
  await check("purchase lookup errors fail closed", async () => {
    const h = harness(); h.state.failPurchase = true;
    await assert.rejects(h.initial(), /REFUND_PURCHASE_SCOPE_NOT_FOUND/);
    assert.equal(h.state.cancelCalls, 0);
  });
  await check("workflow lookup errors are not treated as no prior refund", async () => {
    const h = harness(); h.state.failWorkflowLookup = true;
    await assert.rejects(h.initial(), /REFUND_WORKFLOW_LOOKUP_FAILED/);
    assert.equal(h.state.cancelCalls, 0);
  });
  await check("revocation outage cannot mark complete; recovery does not cancel again", async () => {
    const h = harness(); h.state.failRpc = true;
    await assert.rejects(h.initial(), /REFUND_ENTITLEMENT_REVOCATION_FAILED/);
    assert.notEqual(h.state.tables.refund_workflows[0].status, "REFUND_COMPLETED");
    assert.equal(h.target().is_active, true); h.unchangedOthers();
    h.state.failRpc = false;
    assert.equal((await h.refunds.reconcileRefundWorkflow(await h.recovery())).status, "REFUND_COMPLETED");
    assert.equal(h.state.cancelCalls, 1); assert.equal(h.state.lookupCalls, 1);
    h.unchangedOthers();
  });
  await check("verification outage cannot mark a refund complete", async () => {
    const h = harness(); h.state.failVerification = true;
    await assert.rejects(h.initial(), /REFUND_ENTITLEMENT_VERIFICATION_FAILED/);
    assert.notEqual(h.state.tables.refund_workflows[0].status, "REFUND_COMPLETED");
    h.unchangedOthers();
  });
  await check("a still-active target blocks completion", async () => {
    const h = harness(); h.state.skipRevocation = true;
    await assert.rejects(h.initial(), /환불 확정 후 이용 권한/);
    assert.notEqual(h.state.tables.refund_workflows[0].status, "REFUND_COMPLETED");
    assert.equal(h.target().is_active, true); h.unchangedOthers();
  });
  await check("a stale worker cannot revoke or complete after claim takeover", async () => {
    const h = harness(); const workflow = await h.recovery();
    await assert.rejects(h.refunds.reconcileRefundWorkflow(workflow, {
      beforeEntitlementRevocation: async () => {
        h.state.tables.refund_workflows[0].reconciliation_claim_token = crypto.randomUUID();
      },
    }));
    assert.equal(h.target().is_active, true); h.unchangedOthers();
    assert.notEqual(h.state.tables.refund_workflows[0].status, "REFUND_COMPLETED");
    assert.equal(h.state.cancelCalls, 0);
  });
  await check("wrong workflow profile escalates before provider access", async () => {
    const h = harness(); const workflow = await h.recovery(); workflow.profileId = OTHER_PROFILE;
    assert.equal((await h.refunds.reconcileRefundWorkflow(workflow)).status, "OWNER_REVIEW_REQUIRED");
    assert.equal(h.state.lookupCalls, 0); assert.equal(h.state.cancelCalls, 0);
    assert.equal(h.target().is_active, true); h.unchangedOthers();
  });
  await check("missing order or claim never falls through to account-wide revocation", async () => {
    const h = harness();
    for (const scope of [{}, { orderId: h.order().id }]) {
      await assert.rejects(h.purchases.revokeEntitlementForRefund({ userId: BUYER,
        profileId: PROFILE, productId: "career", ...scope }), /REFUND_REVOCATION_SCOPE_REQUIRED/);
    }
    assert.equal(h.state.rpcCalls, 0);
    assert(h.state.tables.entitlements.every(row => row.is_active));
  });
  await check("account closure still revokes all editions of the selected profile", async () => {
    const h = harness();
    await h.purchases.revokeEntitlementForAccountClosure({ userId: BUYER, profileId: PROFILE, productId: "career" });
    assert(h.state.tables.entitlements.filter(row => row.profile_id === PROFILE).every(row => !row.is_active));
    assert(h.state.tables.entitlements.filter(row => row.profile_id !== PROFILE).every(row => row.is_active));
  });
  const directEdition={editionKey:"YEAR:2027",referenceSnapshot:{anchorDate:"2027-01-01"},inputSnapshot:{version:1,birthData:{birthDate:"1990-01-15",birthTime:"12:00",birthTimeKnown:true,calendarType:"양력",isLeapMonth:false,gender:"남성"}}};
  const directExpectation={userId:BUYER,profileId:PROFILE,productId:"career",amount:9900,edition:directEdition};
  const input={userId:BUYER,profileId:PROFILE,productId:"career",paymentProvider:"toss",directExpectation};
  await check("direct order freezes confirmed server inputs and exact duplicate reuses only matching order",async()=>{
    const h=harness({directEdition});const first=await h.purchases.createPendingOrder(input);
    assert.equal(first.analysisEditionKey,directEdition.editionKey);
    assert.deepEqual(JSON.parse(JSON.stringify(first.analysisInputSnapshot)),directEdition.inputSnapshot);
    const second=await h.purchases.createPendingOrder(input);assert.equal(first.id,second.id);
    assert.equal(h.state.tables.orders.length,3);assert.equal(h.state.tables.toss_payment_records.length,2);
    h.unchangedOthers();
  });
  await check("conversion order requires active profile and unchanged birth inputs at persistence",async()=>{
    const active={id:PROFILE,updatedAt:"2026-12-06T00:00:00Z",...directEdition.inputSnapshot.birthData};
    const guarded={...input,requireActiveProfile:{updatedAt:active.updatedAt}};
    for(const bad of [null,{...active,id:OTHER_PROFILE},{...active,updatedAt:"2026-12-07T00:00:00Z"},{...active,birthTime:"12:10"}]){
      const h=harness({directEdition,activeProfile:bad});
      await assert.rejects(h.purchases.createPendingOrder(guarded),{name:"DirectOrderChangedError"});
      assert.equal(h.state.tables.orders.length,2);
      assert.equal(h.state.tables.toss_payment_records.length,1);
    }
    const h=harness({directEdition,activeProfile:active});
    const order=await h.purchases.createPendingOrder(guarded);
    assert.equal(order.profileId,PROFILE);
    assert.equal((await h.purchases.createPendingOrder(guarded)).id,order.id);
    assert.equal(h.state.tables.orders.length,3);
    h.state.activeProfile={...active,id:OTHER_PROFILE};
    await assert.rejects(h.purchases.createPendingOrder(guarded),{name:"DirectOrderChangedError"});
    assert.equal(h.state.tables.orders.length,3);
    assert.equal(h.state.tables.toss_payment_records.length,2);
    h.unchangedOthers();
  });
  await check("conversion duplicate order rechecks active profile before returning pending order",async()=>{
    const active={id:PROFILE,updatedAt:"2026-12-06T00:00:00Z",...directEdition.inputSnapshot.birthData};
    const h=harness({directEdition,readActiveProfile:state=>state.activeReads===4?{...active,id:OTHER_PROFILE}:active});
    const guarded={...input,requireActiveProfile:{updatedAt:active.updatedAt}};
    await h.purchases.createPendingOrder(guarded);
    await assert.rejects(h.purchases.createPendingOrder(guarded),{name:"DirectOrderChangedError"});
    assert.equal(h.state.tables.orders.length,3);
    assert.equal(h.state.tables.toss_payment_records.length,2);
  });
  await check("conversion atomic RPC unavailable never falls back to legacy insert",async()=>{
    const active={id:PROFILE,updatedAt:"2026-12-06T00:00:00Z",...directEdition.inputSnapshot.birthData};
    const h=harness({directEdition,activeProfile:active,atomicUnavailable:true});
    await assert.rejects(h.purchases.createPendingOrder({...input,requireActiveProfile:{updatedAt:active.updatedAt}}),{name:"AnalysisEditionUnavailableError"});
    assert.equal(h.state.tables.orders.length,2);
    assert.equal(h.state.tables.toss_payment_records.length,1);
  });
  await check("direct order rejects changed server birth inputs before insert",async()=>{
    const h=harness({directEdition:{...directEdition,inputSnapshot:{...directEdition.inputSnapshot,birthData:{...directEdition.inputSnapshot.birthData,birthDate:"1990-01-16"}}}});
    await assert.rejects(h.purchases.createPendingOrder(input),{name:"DirectOrderChangedError"});assert.equal(h.state.tables.orders.length,2);assert.equal(h.state.tables.toss_payment_records.length,1);
  });
  await check("direct order rejects pending snapshot mismatch without rewriting it",async()=>{
    const h=harness({directEdition});const first=await h.purchases.createPendingOrder(input);
    const row=h.state.tables.orders.find(r=>r.id===first.id);row.analysis_input_snapshot=null;
    await assert.rejects(h.purchases.createPendingOrder(input),{name:"DirectOrderChangedError"});assert.equal(row.analysis_input_snapshot,null);assert.equal(h.state.tables.orders.length,3);
  });
  await check("direct order retains paid eligibility and price boundary",async()=>{
    const h=harness({directEdition,denyPaid:true});await assert.rejects(h.purchases.createPendingOrder(input),/Synthetic paid eligibility denial/);assert.equal(h.state.tables.orders.length,2);
    const h2=harness({directEdition});await assert.rejects(h2.purchases.createPendingOrder({...input,directExpectation:{...directExpectation,amount:100}}),{name:"DirectOrderChangedError"});assert.equal(h2.state.tables.orders.length,2);
  });
  await check("same-account A/B profiles independently buy same product and edition; settlement replay stays scoped",async()=>{
    const spouseEdition={...directEdition,inputSnapshot:{...directEdition.inputSnapshot,birthData:{...directEdition.inputSnapshot.birthData,birthDate:"1992-02-11",gender:"여성"}}};
    const h=harness({directEdition:ctx=>ctx.profileId===PROFILE?directEdition:spouseEdition});
    const a=PROFILE,b=OTHER_PROFILE,key=directEdition.editionKey;
    const lookup=(id,userId=BUYER)=>h.purchases.getActiveEntitlementForProfileEdition(userId,id,"career",key);
    const settle=async order=>{
      const paid=await h.purchases.markOrderPaid(order,"fixture-payment-"+order.id);
      const purchase=await h.purchases.createPurchaseFromPaidOrder(paid);
      const entitlement=await h.purchases.grantEntitlement({userId:paid.userId,profileId:paid.profileId,resourceId:paid.productId,analysisEditionKey:purchase.analysisEditionKey,purchaseId:purchase.id,source:"purchase"});
      assert.equal(purchase.profileId,order.profileId);assert.equal(entitlement.profileId,order.profileId);assert.equal(entitlement.purchaseId,purchase.id);
      assert.deepEqual(JSON.parse(JSON.stringify(purchase.analysisInputSnapshot)),JSON.parse(JSON.stringify(order.analysisInputSnapshot)));
      return {paid,purchase,entitlement};
    };
    assert.equal(await lookup(a),null);assert.equal(await lookup(b),null);
    const orderA=await h.purchases.createPendingOrder(input);
    const settledA=await settle(orderA);
    assert.equal((await lookup(a)).id,settledA.entitlement.id);assert.equal(await lookup(b),null);assert.equal(await lookup(a,OTHER_USER),null);
    await assert.rejects(h.purchases.createPendingOrder(input),{name:"AlreadyOwnedError"});
    const bInput={...input,profileId:b,directExpectation:{...directExpectation,profileId:b,edition:spouseEdition}};
    await assert.rejects(h.purchases.createPendingOrder({...bInput,directExpectation}),{name:"DirectOrderChangedError"});
    const orderB=await h.purchases.createPendingOrder(bInput);assert.notEqual(orderA.id,orderB.id);
    const settledB=await settle(orderB);assert.notEqual(settledA.purchase.id,settledB.purchase.id);
    assert.equal((await lookup(a)).purchaseId,settledA.purchase.id);assert.equal((await lookup(b)).purchaseId,settledB.purchase.id);
    const replay=await settle(settledA.paid);assert.equal(replay.purchase.id,settledA.purchase.id);assert.equal(replay.entitlement.id,settledA.entitlement.id);
    assert.equal((await lookup(b)).purchaseId,settledB.purchase.id);
    assert.equal(h.state.tables.purchases.filter(p=>p.order_id===orderA.id).length,1);
    assert.equal(h.state.tables.purchases.filter(p=>p.order_id===orderB.id).length,1);
    assert.equal(await h.purchases.getOrderForUser(orderA.id,OTHER_USER),null);
  });
  await check("wealth pilot: guest preview to claimed profile to signed checkout to scoped settlement",async()=>{
    // Register the existing pinned tsx loader; no app server, auth or provider is started.
    require("tsx/cjs");
    const {issuePurchaseContinuation,proposePurchaseContinuationClaim,reviewClaimedPurchaseContinuation}=require("../app/lib/purchaseConversion/purchaseContinuation.ts");
    const {buildConversionChart}=require("../app/lib/purchaseConversion/chartPreview.ts");
    const {planMemberProfileSelection}=require("../app/lib/purchaseConversion/accountContinuity.ts");
    const {prepareDirectProductInput}=require("../app/lib/customerEntry/productPreparation.ts");
    const {issueConversionCheckoutReview,confirmConversionCheckoutReview}=require("../app/lib/purchaseConversion/checkoutReview.ts");
    const {issueDirectConfirmation,verifyDirectConfirmation}=require("../app/lib/customerEntry/directOrderContract.ts");
    const {resolveLaunchPurchasableProduct}=require("../app/lib/purchases/products.ts");
    const productId="wealth", clock=new Date("2026-12-05T12:00:00Z"), ms=clock.getTime();
    const draft={label:"synthetic-self",relationshipType:"self",birthDate:"1990-01-15",birthTime:"00:00",birthTimeKnown:true,gender:"남성",calendarType:"양력",isLeapMonth:false,range:"early-zi"};
    const guest=issuePurchaseContinuation(draft,productId,clock);assert(guest.ok);
    const self={...guest.row.birth.calculationInput,id:PROFILE,createdAt:"2026-01-01",updatedAt:"2026-01-01"};
    const spouse={...self,id:OTHER_PROFILE,label:"synthetic-spouse",relationshipType:"spouse",birthDate:"1992-05-20",gender:"여성"};
    const chart=buildConversionChart(guest.row.birth.calculationInput,productId,clock);assert(chart);
    assert.deepEqual(chart,buildConversionChart(self,productId,clock));
    assert.notDeepEqual(chart,buildConversionChart(spouse,productId,clock));
    assert.equal(proposePurchaseContinuationClaim(guest.row,guest.credential,productId,null,clock).ok,false);
    const claim=proposePurchaseContinuationClaim(guest.row,guest.credential,productId,BUYER,clock);assert(claim.ok);
    assert.equal(reviewClaimedPurchaseContinuation(claim.next,guest.credential,productId,OTHER_USER,[self],clock).ok,false);
    const review=reviewClaimedPurchaseContinuation(claim.next,guest.credential,productId,BUYER,[self,spouse],clock);
    assert(review.ok);assert.deepEqual(review.decision,{kind:"choose-existing",profileIds:[PROFILE]});
    assert.deepEqual(reviewClaimedPurchaseContinuation(claim.next,guest.credential,productId,BUYER,[],clock).decision,{kind:"new-profile-review"});
    assert.equal(planMemberProfileSelection([self,spouse],PROFILE,productId).kind,"selected");
    const selfPrepared=await prepareDirectProductInput({userId:BUYER,profile:self,productId,anchorDate:"2026-12-05"});
    const spousePrepared=await prepareDirectProductInput({userId:BUYER,profile:spouse,productId,anchorDate:"2026-12-05"});
    const price=resolveLaunchPurchasableProduct(productId);assert(price.ok);assert.equal(price.amount,9900);
    assert.equal(selfPrepared.edition.editionKey,"YEAR:2026");
    assert.equal(spousePrepared.edition.editionKey,selfPrepared.edition.editionKey);
    const h=harness({resolveProduct:resolveLaunchPurchasableProduct,directEdition:ctx=>ctx.profileId===PROFILE?selfPrepared.edition:spousePrepared.edition});
    const env={CUSTOMER_ENTRY_PREPARE_ENABLED:"true",VERCEL_ENV:"preview",NEXT_PUBLIC_SUPABASE_URL:"https://xdiitqyysmhicjcytckm.supabase.co",TOSS_ENVIRONMENT:"sandbox",TOSS_REVIEW_MODE:"enabled",TOSS_CLIENT_KEY:"test_ck_fixture",TOSS_SECRET_KEY:"test_sk_fixture",TOSS_REVIEW_ACCOUNT_IDS:BUYER,TOSS_ALLOW_LIVE:"false",TOSS_HYBRID_ROUTING_ENABLED:"false",SOCIAL_PUBLISH_ENABLED:"false",DIRECT_PRODUCT_ENTRY_ENABLED:"true",DIRECT_PRODUCT_CONFIRMATION_SECRET:"synthetic-only-secret-never-for-production-12345"};
    const lookup=(id,owner=BUYER)=>h.purchases.getActiveEntitlementForProfileEdition(owner,id,productId,selfPrepared.edition.editionKey);
    const state={userId:BUYER,activeProfileId:PROFILE,profile:self,productId,edition:selfPrepared.edition,saleAllowed:true,accountEligible:true,alreadyOwned:Boolean(await lookup(PROFILE))};
    const spouseState={...state,activeProfileId:OTHER_PROFILE,profile:spouse,edition:spousePrepared.edition};
    const issued=issueConversionCheckoutReview(state,env,ms);assert(issued.ok);
    assert.equal(confirmConversionCheckoutReview(spouseState,env,issued.confirmation,ms).ok,false);
    assert.equal(confirmConversionCheckoutReview(state,{...env,TOSS_ALLOW_LIVE:"true"},issued.confirmation,ms).ok,false);
    const handoff=confirmConversionCheckoutReview(state,env,issued.confirmation,ms);assert(handoff.ok);
    assert.equal(handoff.checkoutHref,"/checkout/wealth?profileId="+PROFILE);
    const expected={userId:BUYER,profileId:PROFILE,productId,amount:price.amount,edition:selfPrepared.edition};
    // Preview signature cannot substitute for the existing checkout's own signature.
    assert(!verifyDirectConfirmation(env.DIRECT_PRODUCT_CONFIRMATION_SECRET,issued.confirmation,expected,ms));
    const checkoutToken=issueDirectConfirmation(env.DIRECT_PRODUCT_CONFIRMATION_SECRET,expected,ms);
    assert(verifyDirectConfirmation(env.DIRECT_PRODUCT_CONFIRMATION_SECRET,checkoutToken,expected,ms));
    const input={userId:BUYER,profileId:PROFILE,productId,paymentProvider:"toss",directExpectation:expected};
    const settle=async order=>{
      const paid=await h.purchases.markOrderPaid(order,"fixture-wealth-"+order.id);
      const purchase=await h.purchases.createPurchaseFromPaidOrder(paid);
      const entitlement=await h.purchases.grantEntitlement({userId:paid.userId,profileId:paid.profileId,resourceId:paid.productId,analysisEditionKey:purchase.analysisEditionKey,purchaseId:purchase.id,source:"purchase"});
      assert.equal(paid.profileId,order.profileId);assert.equal(purchase.profileId,order.profileId);
      assert.equal(entitlement.profileId,order.profileId);
      assert.deepEqual(JSON.parse(JSON.stringify(purchase.analysisInputSnapshot)),JSON.parse(JSON.stringify(order.analysisInputSnapshot)));
      return {purchase,entitlement};
    };
    assert.equal(await lookup(PROFILE),null);assert.equal(await lookup(OTHER_PROFILE),null);
    const order=await h.purchases.createPendingOrder(input);assert.equal(order.amount,price.amount);
    assert.equal(order.analysisEditionKey,selfPrepared.edition.editionKey);
    const a=await settle(order);
    assert.equal((await lookup(PROFILE)).id,a.entitlement.id);
    assert.equal(await lookup(OTHER_PROFILE),null);assert.equal(await lookup(PROFILE,OTHER_USER),null);
    assert.deepEqual(confirmConversionCheckoutReview({...state,alreadyOwned:Boolean(await lookup(PROFILE))},env,issued.confirmation,ms),{ok:false,reason:"ALREADY_OWNED"});
    await assert.rejects(h.purchases.createPendingOrder(input),{name:"AlreadyOwnedError"});
    const spouseReview=issueConversionCheckoutReview(spouseState,env,ms);assert(spouseReview.ok);
    assert.equal(confirmConversionCheckoutReview(spouseState,env,spouseReview.confirmation,ms).checkoutHref,"/checkout/wealth?profileId="+OTHER_PROFILE);
    const otherInput={...input,profileId:OTHER_PROFILE,directExpectation:{...expected,profileId:OTHER_PROFILE,edition:spousePrepared.edition}};
    const otherOrder=await h.purchases.createPendingOrder(otherInput);const b=await settle(otherOrder);
    assert.notEqual(a.purchase.id,b.purchase.id);
    assert.equal((await settle(order)).purchase.id,a.purchase.id);
    assert.equal((await lookup(PROFILE)).purchaseId,a.purchase.id);
    assert.equal((await lookup(OTHER_PROFILE)).purchaseId,b.purchase.id);
    assert.equal(h.state.tables.purchases.filter(p=>p.product_id===productId).length,2);
    assert.equal(h.state.cancelCalls,0);assert.equal(h.state.lookupCalls,0);
  });
  console.log("refund-purchase-edition-regression: PASS (" + count + " scenarios; no network, real DB or money)");
})().catch(error => { console.error(error); process.exitCode = 1; });
