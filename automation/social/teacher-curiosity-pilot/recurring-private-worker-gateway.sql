-- Narrow Data API bridge. Isolated staging only. Do not expose social_automation schema.
-- Reuse the existing atomic claim and completion functions; no duplicated write logic.
CREATE OR REPLACE FUNCTION public.unboda_teacher_recurring_worker(p_action text,p_job_key text,p_reservation_digest text,p_run_id text,p_evidence jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET search_path TO pg_catalog,social_automation
AS $fn$
DECLARE j social_automation.jobs%ROWTYPE; d date; t timestamptz; snap jsonb; snap_digest text; first_reserved date; previous_reserved date; incomplete_days integer;
BEGIN
 IF current_user <> 'service_role' THEN RAISE EXCEPTION 'PRIVATE_WORKER_SERVICE_ONLY'; END IF;
 IF coalesce(p_job_key,'') !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'PRIVATE_WORKER_JOB_KEY'; END IF;
 -- The planner uses the existing history query and reservation function.
 -- Plan only tomorrow's four pre-existing slots; inspect existing reserved backlog without writes.
 IF p_action IN ('plan-snapshot','reserve-day','render-day-check') THEN
   IF jsonb_typeof(p_evidence) IS DISTINCT FROM 'object'
      OR coalesce(p_evidence->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
      OR p_run_id IS NOT NULL THEN RAISE EXCEPTION 'PRIVATE_PLANNER_INPUT'; END IF;
   d:=(p_evidence->>'date')::date;
   IF p_action='render-day-check' THEN
     IF d<'2026-12-17'::date OR d>(now() AT TIME ZONE 'Asia/Seoul')::date+1
       OR p_reservation_digest IS NOT NULL OR (p_evidence - 'date')<>'{}'::jsonb
     THEN RAISE EXCEPTION 'PRIVATE_RENDER_DATE_OR_INPUT'; END IF;
   ELSIF d<>(now() AT TIME ZONE 'Asia/Seoul')::date+1 THEN RAISE EXCEPTION 'PRIVATE_PLANNER_TOMORROW_ONLY'; END IF;
   t:=d::timestamp AT TIME ZONE 'Asia/Seoul';
   IF p_job_key<>encode(sha256(convert_to('7377653|short-video|'||to_char(t AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),'UTF8')),'hex')
   THEN RAISE EXCEPTION 'PRIVATE_PLANNER_DATE_KEY'; END IF;
   IF p_action='reserve-day' THEN PERFORM pg_advisory_xact_lock(64252,7377653); END IF;
   -- A missed, never-reserved calendar day is not a prerequisite. All earlier
   -- RESERVED days must be complete, with four distinct storage-backed receipts.
   -- The 12/16 pilot remains the anchor; incomplete or uncertain work blocks.
   WITH earlier AS (
     SELECT src.*, (src.scheduled_for AT TIME ZONE 'Asia/Seoul')::date AS day,
       src.content->'teacherV3Plan' AS plan, src.content->'teacherV3Render' AS claim,
       src.content->'teacherV3Render'->'evidence' AS proof
     FROM social_automation.jobs src
     WHERE src.kind='short-video' AND src.content ? 'teacherV3Plan'
       AND (src.scheduled_for AT TIME ZONE 'Asia/Seoul')::date < d
   ), daily AS (
     SELECT v.day, count(*) AS reserved,
       count(DISTINCT to_char(v.scheduled_for AT TIME ZONE 'Asia/Seoul','HH24:MI')) AS slots,
       count(DISTINCT v.plan->>'candidateId') AS candidates,
       count(DISTINCT v.proof->>'artifactSha256') AS hashes,
       count(*) FILTER (WHERE
         to_char(v.scheduled_for AT TIME ZONE 'Asia/Seoul','HH24:MI') IN ('00:00','08:00','12:00','20:00')
         AND v.status='REVIEW' AND v.content->>'origin'='isolated-staging-only'
         AND v.content->>'canPublish'='false' AND v.content->>'realMediaReady'='false'
         AND v.content->>'userApprovalGranted'='false' AND NOT v.rights_verified AND NOT v.editorial_approved
         AND v.media_hash IS NULL AND v.plan->>'jobKey'=v.job_key
         AND v.claim->>'state'='VERIFIED_PRIVATE_COMPLETE'
         AND v.claim->>'jobKey'=v.job_key AND v.claim->>'candidateId'=v.plan->>'candidateId'
         AND v.claim->>'reservationDigest'=v.content->>'teacherV3PlanDigest'
         AND v.claim->>'publicationAllowed'='false' AND v.claim->>'dmAllowed'='false'
         AND v.proof->>'technicalReview'='passed' AND v.proof->>'candidateId'=v.plan->>'candidateId'
         AND v.proof->>'sourceSha256'=v.plan->'portrait'->>'sha256'
         AND v.proof->>'artifactSha256' ~ '^[a-f0-9]{64}$'
         AND v.proof->>'artifactSha256'=v.proof->>'downloadSha256'
         AND v.proof->>'publishAllowed'='false' AND v.proof->>'commercialApproval'='false'
         AND v.proof->>'humanReviewRequired'='true'
         AND v.claim->>'objectKey'=o.name AND v.proof->>'objectKey'=o.name
         AND v.claim->>'storageObjectId'=o.id::text
         AND v.proof->>'bytes'=o.metadata->>'size' AND o.metadata->>'mimetype'='video/mp4'
       ) AS verified
     FROM earlier v
     LEFT JOIN storage.objects o ON o.bucket_id='unboda-social-private-review'
       AND o.name='teacher-recurring/'||v.day::text||'/'||v.job_key||'.mp4'
     GROUP BY v.day
   )
   SELECT min(day), max(day), count(*) FILTER (WHERE reserved<>4 OR slots<>4 OR candidates<>4 OR hashes<>4 OR verified<>4)
   INTO first_reserved, previous_reserved, incomplete_days FROM daily;
   IF first_reserved IS DISTINCT FROM '2026-12-16'::date OR previous_reserved IS NULL
      OR incomplete_days<>0 OR NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='unboda-social-private-review' AND public=false AND file_size_limit=45000000)
      OR EXISTS(SELECT 1 FROM social_automation.jobs WHERE content ? 'teacherV3Render'
           AND content->'teacherV3Render'->>'state' IS DISTINCT FROM 'VERIFIED_PRIVATE_COMPLETE')
   THEN RAISE EXCEPTION 'PRIVATE_PRIOR_RESERVED_DAY_NOT_VERIFIED'; END IF;
   IF p_action='render-day-check' THEN
     -- Only a whole existing untouched batch can be started. Partial/uncertain
     -- batches or unreserved dates cannot use this path.
     IF (SELECT count(*) FROM social_automation.jobs WHERE kind='short-video' AND (scheduled_for AT TIME ZONE 'Asia/Seoul')::date=d)<>4
       OR (SELECT count(*) FROM (
          SELECT count(DISTINCT content->>'teacherV3PlanDigest') AS digests,
            count(DISTINCT content->'teacherV3Plan'->>'candidateId') AS candidates,
            count(DISTINCT content->'teacherV3Plan'->>'editorialFingerprint') AS fingerprints
          FROM social_automation.jobs WHERE kind='short-video' AND (scheduled_for AT TIME ZONE 'Asia/Seoul')::date=d
       ) batch WHERE digests=1 AND candidates=4 AND fingerprints=4)<>1
       OR (SELECT count(DISTINCT to_char(src.scheduled_for AT TIME ZONE 'Asia/Seoul','HH24:MI')) FROM social_automation.jobs src
         WHERE src.kind='short-video' AND (src.scheduled_for AT TIME ZONE 'Asia/Seoul')::date=d
         AND to_char(src.scheduled_for AT TIME ZONE 'Asia/Seoul','HH24:MI') IN ('00:00','08:00','12:00','20:00')
         AND src.status='REVIEW' AND src.content ? 'teacherV3Plan' AND src.content ? 'storyboard' AND NOT (src.content ? 'teacherV3Render')
         AND src.content->>'origin'='isolated-staging-only' AND src.content->>'canPublish'='false'
         AND src.content->>'realMediaReady'='false' AND src.content->>'userApprovalGranted'='false'
         AND NOT src.rights_verified AND NOT src.editorial_approved AND src.media_hash IS NULL
         AND NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='unboda-social-private-review'
             AND o.name='teacher-recurring/'||d::text||'/'||src.job_key||'.mp4'))<>4
     THEN RAISE EXCEPTION 'PRIVATE_RENDER_DAY_NOT_UNTOUCHED'; END IF;
     RETURN jsonb_build_object('state','PRIVATE_RESERVED_DAY_READY','date',d,'previousReservedDate',previous_reserved,
       'previousComplete',4,'calendarGapDays',d-previous_reserved-1,'publicationAllowed',false,'dmAllowed',false);
   END IF;
   SELECT jsonb_build_object('history',to_jsonb(h),
    'jobs',(SELECT coalesce(jsonb_agg(jsonb_build_object('job_key',job_key,'scheduled_for',scheduled_for,'kind',kind,'status',status,
       'topic_key',topic_key,'origin',content->>'origin','can_publish',content->>'canPublish',
       'rights_verified',rights_verified,'editorial_approved',editorial_approved,
       'has_media',media_hash IS NOT NULL OR content ? 'storyboard' OR content ? 'teacherV3Plan') ORDER BY scheduled_for),'[]'::jsonb)
     FROM social_automation.jobs WHERE kind='short-video' AND (scheduled_for AT TIME ZONE 'Asia/Seoul')::date=d),
    'previousComplete',4,'previousReservedDate',previous_reserved,'calendarGapDays',d-previous_reserved-1)
    INTO snap FROM (SELECT 'isolated-staging-review-snapshot' AS source, false AS truncated,
 (SELECT count(*) FROM social_automation.editorial_candidates) AS editorial_count,
 (SELECT coalesce(jsonb_agg(jsonb_build_object('topic_key',topic_key,'hook',hook,'narration_draft',narration_draft,'source',source) ORDER BY topic_key),'[]'::jsonb) FROM social_automation.editorial_candidates) AS editorial_rows,
 (SELECT count(*) FROM social_automation.jobs WHERE kind='short-video' AND (content ? 'storyboard' OR content ? 'teacherV3Plan' OR media_hash IS NOT NULL)) AS job_count,
 (SELECT coalesce(jsonb_agg(jsonb_build_object('topic_key',topic_key,'storyboard',content->'storyboard','plan',content->'teacherV3Plan','has_media',media_hash IS NOT NULL) ORDER BY topic_key),'[]'::jsonb) FROM social_automation.jobs WHERE kind='short-video' AND (content ? 'storyboard' OR content ? 'teacherV3Plan' OR media_hash IS NOT NULL)) AS job_rows) h;
   IF (snap->>'previousComplete')::integer<>4 OR jsonb_array_length(snap->'jobs')<>4
      OR octet_length(snap::text)>60000 THEN RAISE EXCEPTION 'PRIVATE_PLANNER_SNAPSHOT_BOUNDARY'; END IF;
   snap_digest:=encode(sha256(convert_to(snap::text,'UTF8')),'hex');
   IF p_action='plan-snapshot' THEN
     IF p_reservation_digest IS NOT NULL OR (p_evidence - 'date')<>'{}'::jsonb THEN RAISE EXCEPTION 'PRIVATE_PLANNER_READ_ONLY'; END IF;
     RETURN snap||jsonb_build_object('state','PRIVATE_PLANNER_SNAPSHOT','digest',snap_digest,'publicationAllowed',false,'dmAllowed',false);
   END IF;
   IF p_reservation_digest IS DISTINCT FROM snap_digest OR p_evidence->'plan'->>'date' IS DISTINCT FROM d::text
      OR (p_evidence - 'date' - 'plan')<>'{}'::jsonb THEN RAISE EXCEPTION 'PRIVATE_PLANNER_STALE_SNAPSHOT'; END IF;
   RETURN social_automation.reserve_teacher_v3_private_day(p_evidence->'plan');
 END IF;
 IF p_action='read' THEN
   SELECT * INTO STRICT j FROM social_automation.jobs WHERE job_key=p_job_key AND kind='short-video'
    AND status='REVIEW' AND content ? 'teacherV3Plan' AND content->>'origin'='isolated-staging-only'
    AND content->>'canPublish'='false' AND content->>'realMediaReady'='false'
    AND content->>'userApprovalGranted'='false' AND NOT rights_verified AND NOT editorial_approved AND media_hash IS NULL;
   RETURN jsonb_build_object('state','PRIVATE_RESERVATION_READ','plan',j.content->'teacherV3Plan',
    'reservationDigest',j.content->>'teacherV3PlanDigest','claim',j.content->'teacherV3Render','publicationAllowed',false);
 ELSIF p_action='claim' THEN
   RETURN social_automation.claim_teacher_v3_private_render(p_job_key,p_reservation_digest,p_run_id);
 ELSIF p_action='complete' THEN
   RETURN social_automation.complete_teacher_v3_private_render(p_job_key,p_reservation_digest,p_run_id,p_evidence);
 END IF;
 RAISE EXCEPTION 'PRIVATE_WORKER_ACTION_NOT_ALLOWED';
END
$fn$;
REVOKE ALL ON FUNCTION public.unboda_teacher_recurring_worker(text,text,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.unboda_teacher_recurring_worker(text,text,text,text,jsonb) TO service_role;
