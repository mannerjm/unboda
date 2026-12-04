# UNBODA Instagram comment → DM pilot (LOCKED / controlled tester only)

2026-12-01: controlled production tester E2E confirmed one private reply and one opted-in product link; DB switch was locked afterward. 2026-12-04: read-only DB inspection confirmed switch false, zero active enrollments, one confirmed link row, zero uncertain rows. Public campaigns remain review-only; no public dispatch or posting activation.
2026-12-01: actual app dashboard uses Instagram API setup with Unified login, and shows instagram_basic, instagram_manage_comments, instagram_manage_messages. Existing Instagram Login scope names and host assumptions must not be reused. Validate the issued token's type, granted permissions, official Graph host/version and recipient identifiers in a controlled read-only probe before writing any transport. No ads permission or ads operations required. Do not reuse Metricool token.

## Implementation boundaries
- core.mjs pure planning module; only explicit exact opt-in keyword on enrolled media, pilot tester allowlist, known saleable product catalog, first private reply without sales link; confirmed reply with unique campaign code, strict 24h incoming event and seven-day consent record. No arbitrary URL input.
- schema-review-only.sql is a proposal, not an applied migration. RLS and explicit revokes. Store minimal scoped IDs, no raw comments, no DM body; bounded retention required.
- Before any send, verify X-Hub-Signature-256 HMAC over raw body, account ID, live-vs-development mode, comment creation timestamp from official API. Verify POST signature timing-safe and GET verification token. Durable insert claim with unique(comment_id) and unique(media_id,commenter_id). First response uses recipient.comment_id; persist Meta returned recipient_id only after validated response. Follow-up requires exact code, matched recipient, CAS waiting_reply → link_claimed, still active campaign and same saleable product. Unknown send outcome holds uncertain state for operator reconciliation; never blindly retry or reopen claim. Add global stop, conservative per-hour/daily budget and bounded retention before public launch. No marketing outside opt-in/24h response. No third-party payment information.
- Next adapter: Vercel HTTPS route; service-role DB only; env META_IG_APP_SECRET, META_IG_VERIFY_TOKEN, META_IG_ACCESS_TOKEN, META_IG_ACCOUNT_ID, META_IG_API_VERSION, META_IG_DM_MODE=off. Secrets via Vercel dashboard, never chat. Pilot mode requires own tester allowlist; no public activation until evidence.
- Production publishing requires actual published Instagram media ID from Metricool or official API; map immutable manifest productId + media ID only after post succeeds; unknown media ignored. Do not change existing four daily posts until signed webhook + live tester E2E works.

## Pilot copy
Voice: "내 사주의 재물 성향이 궁금하다면 댓글에 재물운이라고 남겨 주세요. DM으로 유료 분석 안내를 보내드릴게요."
Caption: "전통 명리학에서는 재성뿐 아니라 다른 기운의 균형도 함께 봅니다. 댓글에 ‘재물운’을 남겨 주시면 DM으로 유료 분석 상품 안내를 보내드립니다. 메시지 요청함도 확인해 주세요."
Catalog pilot: money-saving-discipline (저축과 자산 관리 습관), /paid-analysis/money-saving-discipline. This is an existing catalog entry; prior money-wealth-accumulation is not in the current social saleable catalog subset.
Do not render or post this CTA until DM pilot live test passes. Existing real-person pilot needs new spoken CTA and human audiovisual review.

## Gates for 1–10
1 Meta account/app permission evidence: tester token and account proved during controlled test; general customer App Review/Advanced Access, app mode and applicable business verification are NOT established.
2 Signed webhook receiver, dedup and timestamp staging test.
3 Private reply transport (test account only), delivery and message request verification.
4 Confirmed DM product link + UTM, actual product page and price check.
5 Concurrent/replayed event tests, rate budget, privacy retention, stop switch.
6 New real-person saju video + spoken CTA + subtitles; no direct sales pitch in main story.
7 One approved pilot Reel; no unverified public promise.
8 External tester comment → private reply → confirmation → link → site visit, no purchase needed.
9 Seven consecutive KST days (28 distinct video slots), record actual published media IDs and delivery stats, fail closed. Maintain other automations.
10 Activate ongoing only after all checks, no unexpected charge, no duplicate DM, no missing or incorrect link; rollback to off on failure.

## Receive-only endpoint (implemented, not yet production enabled)
GET /api/webhooks/instagram accepts Meta subscription challenge only with matching verify token. POST verifies HMAC SHA256 against the exact raw request body, caps input at 256 KiB, checks object and account, and emits aggregate counts only. No raw event storage, no send, no DB, no queue. Missing configuration or any mode other than receive_only returns 503. This is not a live DM implementation. To enable receive-only in a reviewed production deployment, configure META_IG_ACCESS_TOKEN (already registered by operator), META_IG_APP_SECRET (operator registers directly), META_IG_VERIFY_TOKEN (random 24+ character value, same in Meta and Vercel), META_IG_ACCOUNT_ID (actual connected IG ID), META_IG_DM_MODE=receive_only. Do not turn on Meta subscriptions before the endpoint is deployed, verified, and app review requirements are checked. Do not paste credentials into chat. Future outbound adapter and DB dedup/rate caps require separate verified changes.

## Public release decision (2026-12-04)
- Do not turn on general customer dispatch based solely on a successful tester E2E. Verify actual app dashboard access levels and review status for Unified Login permissions, live mode where applicable, ownership and business verification requirements. See https://developers.facebook.com/docs/graph-api/webhooks/getting-started/webhooks-for-instagram and https://developers.facebook.com/docs/messenger-platform/send-messages/.
- Keep private reply single, explicitly requested by a campaign comment; follow-up only after explicit inbound confirmation, inside applicable messaging window. No unsolicited broadcast, reminders or marketing messages outside the allowed window. Confirm privacy/advertising requirements before public launch.
- A future general-customer flow requires immutable published media→saleable product mapping, a bounded durable claim and stop switch, opt-out handling, replay/concurrency and uncertain-send tests, separate staging review. Never enable a public path by removing the tester check. No generic public dispatch adapter is wired by this change.
- Tester confirmation still requires the explicit Korean word and exact 8-hex code, with ordinary spaces and hex case accepted. This does not broaden authorized recipients or remove expiry, signature, scope or claim checks. Temporary enrollment diagnostics removed; aggregate receive and boolean result audits retained.

## 2026-12-04: post-publication receive check and inactive campaign contract
- Operator dashboard shows published; app role list shows official account only as Instagram tester, not the external test account. Operator's test comment and DM align with production signed aggregate receive logs at 20:45:35 and 20:46:44 KST. Sender identity and general Advanced Access are not independently proven by aggregate logs. No new delivery records, switch false. Do not equate incoming event reception with unrestricted private replies or App Review approval.
- campaign-mapping.mjs is a pure, inactive mapping contract. It binds one approved artifact digest, job, exact opt-in keyword, known product, account and verified published Instagram media receipt. URLs are derived from the saleable catalog and media ID; no arbitrary URL. Reject scheduled, unknown or mismatched receipts and conflicting existing associations. All 19 catalog routes are cross-checked against the current commerce registry.
- The trusted publication receipt adapter and durable unique constraints are NOT implemented by this module; receipt fields in unit tests are fixtures, not real publication proof. Do not accept external receipt assertions. Require verified official media ownership and job/artifact binding from the publisher before persistence, and separate explicit activation after review. No public dispatch wiring, no DB migration, no old posting activation.
- Next: build and test durable campaign storage, verified publisher adapter, consent/opt-out and global/per-recipient limits in isolated staging; confirm applicable Meta permission status and privacy disclosures before any public send. The current policy page describes tester-only operation and must be updated before public activation.
