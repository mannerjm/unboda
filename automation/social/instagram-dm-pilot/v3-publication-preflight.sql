-- Read-only V3 publication reconciliation. No scheduling, DM, DDL or writes.
-- provider_id/external_post_id can use different namespaces.
-- post_sha256 describes observed post content, NOT the original video file.
-- Never promote an observation or scheduled post into a verified-publisher receipt.
with target as (
 select 'b2c75f4c1aeae6250c3d0452705bd011d8e2191fa757761b489174566c1f0329'::text as sha,
        3079571::bigint as bytes
), jobs as (
 select j.id,j.status,j.editorial_approved,j.rights_verified
 from social_automation.jobs j cross join target t
 where j.kind='short-video' and j.media_hash=t.sha
), delivery as (
 select d.id,d.status,d.external_post_id,d.last_confirmed_at
 from social_automation.deliveries d join jobs j on j.id=d.job_id
 where d.network='instagram'
), archive as (
 select a.* from social_automation.private_video_archive_receipts a cross join target t
 where a.sha256=t.sha and a.readback_sha256=t.sha and a.file_bytes=t.bytes
   and a.bucket_id='unboda-social-private-review'
   and a.object_key='teacher-recovery/teacher-v3-01.mp4'
), technical as (
 select e.* from social_automation.video_technical_evidence e cross join target t
 where e.sha256=t.sha and e.file_bytes=t.bytes
), counts as (
 select (select count(*) from jobs) as matching_jobs,
 (select count(*) from jobs where editorial_approved and rights_verified) as approved_jobs,
 (select count(*) from delivery) as instagram_deliveries,
 (select count(*) from delivery where status='PUBLISHED' and external_post_id is not null and last_confirmed_at is not null) as published_delivery_candidates,
 (select count(*) from archive) as exact_archive_receipts,
 (select count(*) from technical) as technical_receipts,
 (select count(*) from technical where commercial_rights_approved and korean_voice_human_approved and publish_allowed) as approved_technical_receipts,
 (select count(*) from social_automation.remote_post_observations where network='instagram' and media_kind='reels') as historical_reel_observations
)
select counts.*,
 case
  when matching_jobs=0 then 'BLOCKED_NO_V3_JOB'
  when matching_jobs<>1 then 'BLOCKED_AMBIGUOUS_JOB'
  when approved_jobs<>1 then 'BLOCKED_EDITORIAL_OR_RIGHTS'
  when exact_archive_receipts<>1 or approved_technical_receipts<>1 then 'BLOCKED_ARCHIVE_OR_TECHNICAL_APPROVAL'
  when published_delivery_candidates<>1 then 'BLOCKED_NO_UNIQUE_PUBLISHED_DELIVERY'
  else 'CANDIDATE_REQUIRES_INDEPENDENT_PROVIDER_IDENTITY'
 end as decision,
 false as verified_published_media,
 false as campaign_activation_allowed,
 false as dm_allowed
from counts;
