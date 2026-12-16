-- Narrow Data API bridge. Isolated staging only. Do not expose social_automation schema.
-- Reuse the existing atomic claim and completion functions; no duplicated write logic.
CREATE OR REPLACE FUNCTION public.unboda_teacher_recurring_worker(p_action text,p_job_key text,p_reservation_digest text,p_run_id text,p_evidence jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET search_path TO pg_catalog,social_automation
AS $fn$
DECLARE j social_automation.jobs%ROWTYPE; d date; t timestamptz; snap jsonb; snap_digest text;
BEGIN
 IF current_user <> 'service_role' THEN RAISE EXCEPTION 'PRIVATE_WORKER_SERVICE_ONLY'; END IF;
 IF coalesce(p_job_key,'') !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'PRIVATE_WORKER_JOB_KEY'; END IF;
 -- The planner uses the existing history query and reservation function.
 -- Only tomorrow's four pre-existing slots, no job creation or render claim.
 IF p_action IN ('plan-snapshot','reserve-day') THEN
   IF jsonb_typeof(p_evidence) IS DISTINCT FROM 'object'
      OR coalesce(p_evidence->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}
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

      OR p_run_id IS NOT NULL THEN RAISE EXCEPTION 'PRIVATE_PLANNER_INPUT'; END IF;
   d:=(p_evidence->>'date')::date;
   IF d<>(now() AT TIME ZONE 'Asia/Seoul')::date+1 THEN RAISE EXCEPTION 'PRIVATE_PLANNER_TOMORROW_ONLY'; END IF;
   t:=d::timestamp AT TIME ZONE 'Asia/Seoul';
   IF p_job_key<>encode(sha256(convert_to('7377653|short-video|'||to_char(t AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),'UTF8')),'hex')
   THEN RAISE EXCEPTION 'PRIVATE_PLANNER_DATE_KEY'; END IF;
   IF p_action='reserve-day' THEN PERFORM pg_advisory_xact_lock(64252,7377653); END IF;
   SELECT jsonb_build_object('history',to_jsonb(h),
    'jobs',(SELECT coalesce(jsonb_agg(jsonb_build_object('job_key',job_key,'scheduled_for',scheduled_for,'kind',kind,'status',status,
       'topic_key',topic_key,'origin',content->>'origin','can_publish',content->>'canPublish',
       'rights_verified',rights_verified,'editorial_approved',editorial_approved,
       'has_media',media_hash IS NOT NULL OR content ? 'storyboard' OR content ? 'teacherV3Plan') ORDER BY scheduled_for),'[]'::jsonb)
     FROM social_automation.jobs WHERE kind='short-video' AND (scheduled_for AT TIME ZONE 'Asia/Seoul')::date=d),
    'previousComplete',(SELECT count(*) FROM social_automation.jobs WHERE kind='short-video'
      AND (scheduled_for AT TIME ZONE 'Asia/Seoul')::date=d-1
      AND content->>'origin'='isolated-staging-only' AND content->>'canPublish'='false'
      AND content->'teacherV3Render'->>'state'='VERIFIED_PRIVATE_COMPLETE'
      AND content->'teacherV3Render'->'evidence'->>'technicalReview'='passed'
      AND content->'teacherV3Render'->'evidence'->>'artifactSha256'=content->'teacherV3Render'->'evidence'->>'downloadSha256'
      AND NOT rights_verified AND NOT editorial_approved))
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
     RETURN snap||jsonb_build_object('state','PRIVATE_PLANNER_SNAPSHOT','digest',snap_digest,'publicationAllowed',false);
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
