# Purchase conversion — range-only birth provenance
Status: offline candidate only. Do not deploy a DB migration or enable range-only checkout based on this document or a passing preview test.

## Data contract
- Exact: an explicitly confirmed civil HH:mm; preserve existing exact-time behavior.
- Unknown: existing birth_time_known=false and placeholder 12:00, never imply a known time.
- Legacy unconfirmed: existing nullable birth_time_known; never infer precision retroactively.
- Range: explicit range ID, inclusive civil start/end minutes, original calendar date and leap flag, confirmed conversion date when required, and a separate preview representative minute. Never write the representative as an exact birth time.
- A range candidate is intentionally not a ProfileInput. The pure prepareRangeBirthProvenance function checks every possible minute and classifies natal pillars as invariant or variable. Invariance is not proof of equal daeun or time-dependent report results.

## Required before durable persistence
1. Add a backward-compatible schema with explicit precision, interval bounds and original lunar provenance. Do not rewrite existing profile rows or purchase snapshots. Enforce consistent representation at the database and server boundaries.
2. Trace all profile reads/writes, free-analysis fingerprints, canonical analysis identity, immutable commercial input snapshots, report generation and retry paths, compatibility and consulting. Introduce a versioned range-aware calculation contract; don't reinterpret old versions.
3. Exact-time-dependent products must reject range-only input. For other products, do not assert any time-dependent facts unsupported by the full interval. A variable natal chart needs an explicit uncertainty presentation; a stable natal chart does not authorize all timing-dependent claims.
4. In an isolated environment, test profile creation, modification, retry, ownership/active selection, free analysis, order snapshot, paid generation, existing purchased report replay, and refund. No real payments or fabricated identity verification.
5. Review migration and rollback on synthetic data before applying to production. Do not enable a general customer purchase route until the representative products pass real authenticated TEST checkout.
 
Until then the existing registration flow asks for actual exact time when the preview used a range; an explicit unknown-time selection remains supported under the existing contract. Range-only original input is not discarded or silently relabeled as exact by the candidate.

## Review-only SQL and mapping implementation
- `scripts/purchase-conversion-range-storage-candidate.sql`: additive nullable columns and database constraints. Existing rows are not backfilled. A range row carries explicit precision, validated canonical range bounds, original calendar provenance and a distinct preview minute. The legacy clock is a 12:00 placeholder with birth_time_known=false, not an exact time.
- `app/lib/purchaseConversion/rangeStorageCandidate.ts`: validated draft-to-row mapping only, not a live write API. Never accept browser-supplied row data.
- `scripts/purchase-conversion-range-storage-regression.sql`: actual PostgreSQL candidate execution in disposable CI, using the baseline profiles migration and a synthetic nullable birth_time_known column. Checks old row preservation, all 13 ranges, invalid writes, and owner isolation. It does not simulate the complete production database or actual checkout.
- The candidate must remain outside the active migrations directory until all downstream readers, commercial snapshots and report generation explicitly handle range precision. Do not activate merely because the SQL check passes.

## Interval evidence reader
`rangeAnalysisEvidence.ts` computes common natal pillars and common element proportions over every candidate minute. Variable pillars and element proportions are not asserted as a single value; exact clock and daeun facts are unavailable. `rangeStorageReader.ts` rebuilds and compares every stored provenance field with canonical server validation before yielding that evidence, accepting only the identical legacy placeholder with or without zero seconds. These are isolated calculation/read adapters, not the current profile repository or production report engine. The output explicitly has commercialReady=false. A passing test does not authorize generation or payment for a range profile.
