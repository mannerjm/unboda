-- Narrow Data API bridge. Isolated staging only. Do not expose social_automation schema.
-- Reuse the existing atomic claim and completion functions; no duplicated write logic.
-- V2 history projection. Internal, read-only, service-role only. Each row has
-- its immutable UUID inside the canonical JSON text so the digest binds order,
-- multiplicity and all original fields, including the full legacy text.
CREATE OR REPLACE FUNCTION social_automation.teacher_v3_private_history_rows(p_section text,p_after uuid,p_limit integer)
RETURNS TABLE(history_id uuid,row_text text) LANGUAGE plpgsql STABLE SECURITY INVOKER
SET search_path TO pg_catalog,social_automation
AS $history$
BEGIN
 IF current_user<>'service_role' OR coalesce(p_section,'') NOT IN ('editorial','jobs')
    OR (p_limit IS NOT NULL AND p_limit<>8) OR (p_limit IS NULL AND p_after IS NOT NULL)
 THEN RAISE EXCEPTION 'PRIVATE_HISTORY_INPUT'; END IF;
 IF p_section='editorial' THEN
   RETURN QUERY SELECT c.id,jsonb_build_object('row_id',c.id,'topic_key',c.topic_key,'hook',c.hook,
     'narration_draft',c.narration_draft,'source',c.source)::text
   FROM social_automation.editorial_candidates c
   WHERE p_after IS NULL OR c.id>p_after ORDER BY c.id LIMIT p_limit;
 ELSE
   RETURN QUERY SELECT j.id,jsonb_build_object('row_id',j.id,'topic_key',j.topic_key,'storyboard',j.content->'storyboard',
     'plan',j.content->'teacherV3Plan','has_media',j.media_hash IS NOT NULL)::text
   FROM social_automation.jobs j
   WHERE j.kind='short-video' AND (j.content ? 'storyboard' OR j.content ? 'teacherV3Plan' OR j.media_hash IS NOT NULL)
      AND (p_after IS NULL OR j.id>p_after) ORDER BY j.id LIMIT p_limit;
 END IF;
END
$history$;
REVOKE ALL ON FUNCTION social_automation.teacher_v3_private_history_rows(text,uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION social_automation.teacher_v3_private_history_rows(text,uuid,integer) TO service_role;

CREATE OR REPLACE FUNCTION public.unboda_teacher_recurring_worker(p_action text,p_job_key text,p_reservation_digest text,p_run_id text,p_evidence jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET search_path TO pg_catalog,social_automation
AS $fn$
DECLARE j social_automation.jobs%ROWTYPE; d date; t timestamptz; snap jsonb; snap_digest text; first_reserved date; previous_reserved date; incomplete_days integer;
 header_text text; editorial_hashes text; job_hashes text; page_reply jsonb; page_rows jsonb; section text; cursor_id uuid;
BEGIN
 IF current_user <> 'service_role' THEN RAISE EXCEPTION 'PRIVATE_WORKER_SERVICE_ONLY'; END IF;
 IF coalesce(p_job_key,'') !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'PRIVATE_WORKER_JOB_KEY'; END IF;
 -- The planner uses the existing history query and reservation function.
 -- Plan only tomorrow's four pre-existing slots; inspect existing reserved backlog without writes.
 IF p_action IN ('plan-snapshot','plan-snapshot-manifest','plan-snapshot-page','reserve-day','render-day-check') THEN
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
   IF p_action='reserve-day' THEN
     PERFORM pg_advisory_xact_lock(64252,7377653);
     -- Serialize the exact v2 history verification with writes, not reads.
     -- The existing per-slot locks and duplicate checks remain in reserve_day.
     IF p_evidence->'snapshotVersion'='2'::jsonb THEN
       LOCK TABLE social_automation.jobs, social_automation.editorial_candidates IN SHARE ROW EXCLUSIVE MODE;
     END IF;
   END IF;
   -- Read-only pages need not repeat the full prerequisite scan; the manifest
   -- and locked reservation each perform it before accepting the digest.
   IF p_action='plan-snapshot-page' THEN
     IF p_reservation_digest IS NOT NULL
        OR coalesce(p_evidence->>'section','') NOT IN ('editorial','jobs')
        OR NOT (p_evidence ? 'after') OR (p_evidence - 'date' - 'section' - 'after')<>'{}'::jsonb
        OR (p_evidence->'after'<>'null'::jsonb AND
            (jsonb_typeof(p_evidence->'after') IS DISTINCT FROM 'string' OR
             coalesce(p_evidence->>'after','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'))
     THEN RAISE EXCEPTION 'PRIVATE_HISTORY_PAGE_INPUT'; END IF;
     section:=p_evidence->>'section';
     cursor_id:=(p_evidence->>'after')::uuid;
     SELECT coalesce(jsonb_agg(r.row_text ORDER BY r.history_id),'[]'::jsonb) INTO page_rows
       FROM social_automation.teacher_v3_private_history_rows(section,cursor_id,8) r;
     -- Cap the OUTER envelope, including canonical row JSON escaping. Shrink
     -- only the current prefix; the cursor still visits every remaining row.
     -- One individually oversized row fails closed; it is never skipped.
     LOOP
       page_reply:=jsonb_build_object('state','PRIVATE_HISTORY_PAGE_V2','date',d,'section',section,'after',cursor_id,
         'rows',page_rows,'publicationAllowed',false,'dmAllowed',false);
       IF octet_length(page_reply::text)<=60000 THEN RETURN page_reply; END IF;
       IF jsonb_array_length(page_rows)<=1 THEN RAISE EXCEPTION 'PRIVATE_HISTORY_PAGE_BOUNDARY'; END IF;
       page_rows:=page_rows-(-1);
     END LOOP;
   END IF;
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
   IF p_action='plan-snapshot-manifest' OR (p_action='reserve-day' AND p_evidence->'snapshotVersion'='2'::jsonb) THEN
     -- One SQL snapshot binds the exact slot metadata and ordered per-row hashes.
     -- No full history JSON is transferred or constructed as a giant array.
     WITH e AS (
       SELECT count(*) AS n,coalesce(string_agg(encode(sha256(convert_to(r.row_text,'UTF8')),'hex'),''
         ORDER BY r.history_id),'') AS hashes
       FROM social_automation.teacher_v3_private_history_rows('editorial',NULL,NULL) r
     ), jh AS (
       SELECT count(*) AS n,coalesce(string_agg(encode(sha256(convert_to(r.row_text,'UTF8')),'hex'),''
         ORDER BY r.history_id),'') AS hashes
       FROM social_automation.teacher_v3_private_history_rows('jobs',NULL,NULL) r
     ), target AS (
       SELECT coalesce(jsonb_agg(jsonb_build_object('job_key',job_key,'scheduled_for',scheduled_for,'kind',kind,'status',status,
         'topic_key',topic_key,'origin',content->>'origin','can_publish',content->>'canPublish',
         'rights_verified',rights_verified,'editorial_approved',editorial_approved,
         'has_media',media_hash IS NOT NULL OR content ? 'storyboard' OR content ? 'teacherV3Plan') ORDER BY scheduled_for,id),'[]'::jsonb) AS jobs
       FROM social_automation.jobs WHERE kind='short-video' AND (scheduled_for AT TIME ZONE 'Asia/Seoul')::date=d
     )
     SELECT jsonb_build_object('snapshotVersion',2,'date',d,'source','isolated-staging-review-snapshot',
       'truncated',false,'editorial_count',e.n,'job_count',jh.n,'pageSize',8,'jobs',target.jobs,
       'previousComplete',4,'previousReservedDate',previous_reserved,'calendarGapDays',d-previous_reserved-1)::text,
       e.hashes,jh.hashes INTO header_text,editorial_hashes,job_hashes FROM e,jh,target;
     IF jsonb_array_length(header_text::jsonb->'jobs')<>4 THEN RAISE EXCEPTION 'PRIVATE_PLANNER_SNAPSHOT_BOUNDARY'; END IF;
     snap_digest:=encode(sha256(convert_to(header_text||chr(10)||editorial_hashes||chr(10)||job_hashes,'UTF8')),'hex');
     IF p_action='plan-snapshot-manifest' THEN
       IF p_reservation_digest IS NOT NULL OR (p_evidence - 'date')<>'{}'::jsonb THEN
         RAISE EXCEPTION 'PRIVATE_PLANNER_READ_ONLY'; END IF;
       page_reply:=jsonb_build_object('state','PRIVATE_HISTORY_MANIFEST_V2','headerText',header_text,'digest',snap_digest,
         'publicationAllowed',false,'dmAllowed',false);
       IF octet_length(page_reply::text)>60000 THEN RAISE EXCEPTION 'PRIVATE_HISTORY_MANIFEST_BOUNDARY'; END IF;
       RETURN page_reply;
     END IF;
     IF p_reservation_digest IS DISTINCT FROM snap_digest OR p_evidence->'plan'->>'date' IS DISTINCT FROM d::text
       OR (p_evidence - 'date' - 'plan' - 'snapshotVersion')<>'{}'::jsonb
     THEN RAISE EXCEPTION 'PRIVATE_PLANNER_STALE_SNAPSHOT'; END IF;
     RETURN social_automation.reserve_teacher_v3_private_day(p_evidence->'plan');
   END IF;
   -- Retain the existing size-limited v1 contract for a staged rollout.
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
