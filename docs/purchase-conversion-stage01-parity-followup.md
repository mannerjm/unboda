# Stage 01 follow-up — read-only schema parity and isolation

2026-12-05 KST. Production main and domain still match the stage 01 baseline; new branch remains deployment-disabled.

## Catalog metadata comparison (production vs staging)

| Metadata | Production | Staging | Production missing in staging | Shared differences |
|---|---:|---:|---:|---:|
| public base tables (RLS flags) | 42 | 49 | 0 | 0 |
| columns (type, nullability, default, length/precision) | 509 | 596 | 0 | 0 |
| constraints (definition) | 327 | 380 | 0 | 0 |
| indexes (definition) | 175 | 194 | 0 | 0 |
| RLS policies (roles, command, predicates) | 15 | 15 | 0 | 0 |
| functions | 78 | 80 | 0 | 16 raw definition hashes |

The initial constraint/index comparison used identifiers truncated by SQL name coercion; corrected with explicit text casts and uniqueness checks. All 16 differing function source hashes matched after removing whitespace; inspected function attributes, owner and effective EXECUTE ACL matched. This is strong metadata evidence, not proof of semantic identity or full runtime parity. Triggers, table grants, extensions, external services, auth and storage require separate verification. Seven extra staging tables and two extra functions concern social automation/pilots; do not delete or alter them for storefront testing.

## Runtime and recovery gates
New branch has zero branch-specific Preview overrides; a shared sensitive AI variable exists. No secret values fetched or printed. Keep web/scheduler auto deployment disabled. Existing build-only branch settings are not runtime isolation proof. Use a local disposable synthetic test setup or separately provision reviewed staging-only credentials, disabled external publication and payment TEST mode before browser tests. No live calls or production secrets in test.

Previous owner screenshot establishes scheduled backup evidence and PITR disabled at that time. Connected Supabase tools do not expose scheduled backup listing or backup restore-to-new-project verification. No production restore attempted, no paid add-on activated. A restore drill must use an independent approved target (avoid copying real customer data to the application test environment; restrict and remove any recovery copy). Confirm backup timestamp, restore completion, schema and aggregate integrity, separate Storage recovery, and document RPO/RTO. Do not use a database restore for a routine UI rollback. No production writes performed.

Stage 01 remains OPEN pending isolated restore proof and runtime isolation; offline catalog/design preparation only is permitted. Stage 02 preliminary inventory follows; no new storefront functionality or deployment.
