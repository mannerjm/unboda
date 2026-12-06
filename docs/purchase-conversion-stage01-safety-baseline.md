# Purchase conversion redesign — stage 01 safety baseline

Date: 2026-12-05 KST. This is a development-only record; no production deployment or database mutation is authorized by this record.

## Baseline
- Production main and unboda.kr matched commit 971fb59bb0d0d9980c0af7b13a19e2c994395acc; web deployment READY.
- Horoscope scheduler deployment READY at the same commit. Social worker deployment READY on its existing separate branch; leave it untouched. READY is not evidence of successful individual posts.
- Latest PR #615: AI Consulting E2E Contract (47498138077) and Launch Security Audit (47498138006) succeeded on the PR head. This is historical CI evidence, not a new real-browser E2E run.
- Production and staging Supabase projects were ACTIVE_HEALTHY. Read-only schema check: public base tables 42 and 49 respectively; RLS enabled on all 18 inspected core profile, financial, report and consultation tables in both. orders/purchases/entitlements.profile_id are non-null uuid. RLS enabled alone is not proof of all policies being correct.
- Owner-provided backup dashboard evidence earlier today showed seven scheduled physical backups, latest 2026-12-04 20:44:31 UTC (2026-12-05 05:44:31 KST). PITR not enabled at screenshot time. Storage objects not included. Current backup listing and isolated restore drill not independently verified.
- Prior branch-scoped build-only Preview configuration points to staging with live payment and social publication disabled. Do not copy credentials or assume this proves full runtime isolation.

## Scope
Keep home and product listings, seasonal merchandising, existing product artwork and AI teacher identities. Two distinct pages: product introduction with preview CTA, then profile selection/guest input, real deterministic chart, locked product-specific report outline and actual-price sticky purchase CTA. No AI paid report generated or delivered before payment. No fake discount countdowns, purchase notices, credentials or promised outcomes. Preserve current authentication, eligibility, checkout, refunds, paid reports, profile ownership and credit logic.

## Release gates (not all passed)
1. Keep production main unchanged and automatic Git deployment disabled for this branch in web and scheduler configs. No branch Preview activation until reviewed full environment isolation (including service-role, payment, email, analytics, storage, AI and SNS). Do not merge branch isolation configuration blindly.
2. Confirm recovery evidence and non-destructive isolated restore procedure; never restore production for routine testing. Storage recovery separately assessed.
3. Compare relevant staging schema, policies and functions with production. Synthetic accounts only. No real customer data in test fixtures, logs or analytics.
4. Freeze product IDs, canonical URLs, prices, editions, teacher and artwork mapping. Audit actual 65-product inventory rather than assume all labels.
5. Feature default OFF; pilot only for agreed wealth product. Preserve old paths, existing paid entitlements and back navigation. No change to main or scheduled workflows before reviewed release gates.
6. Validate guest expiry, CSRF, replay, account binding and no PII in URLs/logs; authenticated ownership, A/B profile isolation, exact product/edition/amount, duplicate confirmation and refund/credit semantics.
7. Offline CI and actual desktop/mobile browser E2E in isolated test setup, Toss TEST success/failure/cancel and report/consulting regression. Do not treat static checks as browser success.
8. Re-check SEO/canonical/indexing and SNS publishing configuration; compare pre-release baseline. Only staged production promotion after gates, monitor and roll back to known-good application deployment if needed. App rollback does not undo database writes; prefer no destructive schema changes.

## Current stage
Stage 01 baseline recorded; restore proof and runtime isolation remain OPEN, production rollout blocked. Design/catalog work may be performed offline after scope review. Stage 02 through 16 not marked complete. No production config, data, payment or social changes.
