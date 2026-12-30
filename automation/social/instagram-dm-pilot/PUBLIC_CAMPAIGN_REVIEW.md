# General Instagram campaign DM — locked review candidate (2026-12-29)

## Scope and status

Reuses the current signed webhook, Meta System User token probe, enrolled-pilot transport, inactive campaign/product mapping, and product catalog. The existing tester-only flow remains unchanged when the new explicit public mode is not enabled. No new credentials, live sends, published media, production migration, Meta submission, or activation are part of this review branch.

The new general-recipient path is designed for a keyword comment on a verified, active owned-account publication, followed by a private confirmation request and a single canonical paid-product link only after an exact confirmation reply within 24 hours. Opt-out is processed before any send within a callback. Database claims serialize duplicate suppression and budgets across invocations; ambiguous provider outcomes close the attempt without resending. A last-moment suppression/control check cannot recall a network request already in flight. The default database flags and all new campaign bindings are disabled. The existing pilot and public modes cannot run simultaneously.

## Verification performed

- 20 new local Node mock tests: dispatcher and DB adapter, signed ingress, mode selection, consent, no duplicate transport, wrong account/keyword/recipient, rate/age, opt-out, ambiguous replies, catalog and published-media readback, immutable registration.
- Three existing mapping tests exercised for regression compatibility.
- Route syntax checked. Full app build and CI have not yet been verified.
- On the identified **staging** database, transaction-only schema and synthetic test SQL: default off, RLS and service-role ACL, wrong key and foreign/stale events, inactive campaign, exact claim, repeat, opt-out, limits, kill switch, uncertain finish, seven-day expiry, suppression, key rotation guard, candidate pg_cron schedule. Result: PUBLIC_DM_ROLLBACK_TESTS_PASSED; residual candidate tables = 0 and candidate jobs = 0. No permanent staging or production migration.
- Re-run Node tests using `node --test automation/social/instagram-dm-pilot/public-campaign-{dispatch,db}.test.mjs`. SQL fixtures require a clean, disposable transaction, not the deployed database. Never commit the test activation/fixtures.

## Remaining release gates — do not activate yet

1. Connect `registerPublishedCampaign` to the real trusted teacher publisher receipt source; match exact completed approved video artifact and official owned-account media readback, not a scheduled or simulated success. Existing teacher publisher work is separate; no fake receipt is provided. Registration must remain inactive.
2. Verify completed publisher/teacher checks and full build/CI against current main. Confirm staging concurrency and retry behavior at the webhook boundary, without a general live send.
3. Verify Meta review scope, permission tier and currently deployed reviewer-accessible end-to-end flow. Confirm privacy notice, suppression and data deletion handling, stable independent high-entropy HMAC key and pinned fingerprint. Do not change or delete suppression records just to rotate secrets.
4. Only after approval of the appropriate Meta permissions and a separate operator go/no-go: approved schema migration, retention job and monitoring verification, isolated authorized QA, then distinct explicit control configuration. Never turn on production send or activate a campaign from the webhook. Default budgets 2/hour, 4/day count attempts; any higher setting requires separate operator review. Do not assume those defaults are Meta policy limits.

No actual Meta review submission or production release is claimed by this branch.

## Continuation: nine-teacher catalogue and real-provider reconciliation

- The private nine-teacher runtime projection from PR #651 (pinned commit 913fb98cf6ead2e9ceaf6c0471096a5208b08378) has 65 saleable products. It differs from the existing 19-product legacy mapping (single-character money keyword, new products and compatibility guide paths).
- Added a narrowly projected teacher catalogue, unchanged legacy catalogue and explicit teacher kind; build-time TS check against current launch eligibility, pricing resolution, canonical route/guide registry and existing teacher directory. Exactly 65/65 and 9 teachers verified, 19 legacy IDs retained. This projection is **not** permission or publisher approval.
- New server-side `reconcileTeacherPublishedCampaign` consumes an exact original approved scheduler ledger row, not browser input. Metricool's documented `GET /v2/scheduler/posts/{id}` must return the exact original post, attachment reference hash, caption hash, scheduled slot, Instagram REEL, automatic mode, PUBLISHED and public URL. It then independently checks owned Meta media with the exact reel permalink, caption, media type and actual timestamp. A notification-only PUBLISHED state without public URL is insufficient. Provider response shapes must still be validated with an actual authorized published teacher post before release.
- Candidate ledger `ig_dm_public_teacher_receipt` has no public/anon/authenticated access; webhook service role has SELECT only, not a writer. Candidate teacher campaign insert is guarded by matching original receipt and remains inactive. The teacher reconciler requires a separate explicit reconciliation configuration and is **not** called by public webhook or cron. No candidate receipts have been written to a real database.
- Actual integration dependency: #648's worker only confirms PENDING schedules and still refuses teacher live publication; #651's 9-teacher archive/worker is private-only. The approved publisher must eventually persist authenticated original schedule evidence (exact job/artifact, source+slot claims, owner/rights/QA authorization, exact normalized media and caption hash, post ID and readback time). Neither a private-review job, Metricool draft nor a synthetic fixture qualifies. No privileged writer or fake record has been provisioned. Pending approved actual teacher-publication handoff is the remaining blocker; no posting or DM activation yet.
- 32 Node tests passed including new teacher 65-item coverage, exact money keyword and compatibility guide, legacy separation, proof conditions, no live transport, ambiguous/timeout denial. Current commerce check passed. Staging rollback-only SQL verified ledger ACL, missing proof block and inactive synthetic teacher mapping (money + family guide); candidate tables/jobs remained 0. Previous PR head CI/security and Vercel checks succeeded before this continuation; new head needs its own checks.

Metricool official reference: https://help.metricool.com/basic-guide-for-api-integration-r97af (check a post's publication status).
