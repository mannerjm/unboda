# UNBODA Instagram comment → DM pilot (LOCKED / review only)

No live send, no cron, no production DB migration, no posting change in this branch.
Meta Instagram Login official path: https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/messaging-api/private-replies
Permissions: instagram_business_basic, instagram_business_manage_comments, instagram_business_manage_messages. Verify app/Instagram account access level, live comments and messages webhooks, and real account recipient identifiers before activation. Do not reuse Metricool token.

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
1 Meta account/app permission evidence; currently not established.
2 Signed webhook receiver, dedup and timestamp staging test.
3 Private reply transport (test account only), delivery and message request verification.
4 Confirmed DM product link + UTM, actual product page and price check.
5 Concurrent/replayed event tests, rate budget, privacy retention, stop switch.
6 New real-person saju video + spoken CTA + subtitles; no direct sales pitch in main story.
7 One approved pilot Reel; no unverified public promise.
8 External tester comment → private reply → confirmation → link → site visit, no purchase needed.
9 Seven consecutive KST days (28 distinct video slots), record actual published media IDs and delivery stats, fail closed. Maintain other automations.
10 Activate ongoing only after all checks, no unexpected charge, no duplicate DM, no missing or incorrect link; rollback to off on failure.
