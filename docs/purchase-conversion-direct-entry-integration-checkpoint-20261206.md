# Direct entry integration checkpoint — 2026-12-06 KST

## Confirmed production baseline (read-only)
- main 9f352eeab8934f63e5c9185fc43aa6ad7c955abd; PR #624, production domain READY at the same SHA.
- At 19:45 KST, GET https://unboda.kr/api/customer-entry/prepare returned 200 and {"enabled":true}; common public preparation is already enabled. Do not reimplement or toggle it. Individual DIRECT_PRODUCT_ENTRY_ENABLED / DIRECT_AI_ENTRY_ENABLED / DIRECT_COMPATIBILITY_ENTRY_ENABLED values are not visible in the available production environment listing, and authenticated end-to-end operation is not proven.
- Public GET checks: /, /paid-analysis/wealth, /paid-analysis/money-shared-finance, /internal/purchase-conversion/wealth, /special-analysis/compatibility, /saju returned 200. /ai-consulting returned the login page (200 after redirect). HTTP checks are not browser interaction checks. Vercel recent one-hour runtime-error query returned no errors; this is not a general uptime guarantee.
- Existing tests: customer-entry-preparation-regression, direct-product-preflight-regression, direct-consulting-context-regression, direct-compatibility-preparation-regression. Reuse existing preparation, profile ownership and confirmation contracts. Do not create fake free analysis results.
- Existing PR #625 initial head d584846 had successful Launch Security Audit run 47638295268 and both Vercel checks. Review found a remaining fail-closed gap if hybrid routing is disabled: designated new account could reach legacy global config. This checkpoint extends the same PR, not a duplicate branch; new CI is required.

## Stop conditions
No production merge, configuration change, DB mutation, new TEST account designation, real payment or publication in this checkpoint. The new TEST designation must not be removed/reassigned after TEST orders exist until a durable settlement/refund routing policy is proven; the account must have no existing LIVE orders before designation. The new guard covers misconfiguration while designation is present, not removal of the designation. Do not claim real money separation verified solely from synthetic tests.

## Next sequential gate
1. Verify individual production direct-entry flags and authenticated entry (profile with no free report) for product, consulting and compatibility. Preserve existing free path. Reuse existing scripts and auth/return paths. No automatic model calls just to satisfy a free-report gate.
2. Reuse existing profiles/active_profiles, account continuity and birthProvenance; inspect atomic first-profile creation, explicit consent and duplicate prevention. Preserve current active profile for existing members. Do not store representative hour as verified exact time, or lose original lunar date; no schema change without review and backup/recovery proof.
3. Wire new conversion handoff to canonical direct purchase only after profile and exact edition checks; keep provider, email, NICE, ownership, price, and existing report checks. Complete real authenticated TEST E2E before public widening.
4. Continue the agreed nine-stage plan and fifteen final acceptance checks. Do not start 65-product rollout before the earlier gates pass.
