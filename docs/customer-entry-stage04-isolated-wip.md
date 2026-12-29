# Customer entry stage 4 — isolated work in progress
Base: 6756f60031e92e63c69ea0081b03b266730f9660
Branch: feat/unboda-unified-customer-entry-20261205

Adds preparation only: existing verified account/profile lookup, canonical chart engine, active selection and fingerprint recheck, strict return destination, disabled-by-default staging-only endpoint and My Page continuation panel. Existing registration, free analysis, checkout, adult checks, credit/settlement, SEO and scheduler runtime are unchanged. No DB migrations. Both Vercel configs disable automatic deployment of this branch only. Do not merge or deploy until backup, isolated environment, actual engine and full CI/browser tests are verified. No new product/AI access gate is opened. Pair/family flows and auth/adult verification continuation remain future work. No secrets or customer data in changes.
