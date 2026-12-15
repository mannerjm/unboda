-- Narrow Data API bridge. Isolated staging only. Do not expose social_automation schema.
-- Reuse the existing atomic claim and completion functions; no duplicated write logic.
CREATE FUNCTION public.unboda_teacher_recurring_worker(p_action text,p_job_key text,p_reservation_digest text,p_run_id text,p_evidence jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET search_path TO pg_catalog,social_automation
AS $fn$
DECLARE j social_automation.jobs%ROWTYPE;
BEGIN
 IF current_user <> 'service_role' THEN RAISE EXCEPTION 'PRIVATE_WORKER_SERVICE_ONLY'; END IF;
 IF coalesce(p_job_key,'') !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'PRIVATE_WORKER_JOB_KEY'; END IF;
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
