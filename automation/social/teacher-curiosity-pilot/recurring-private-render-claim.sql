-- Isolated staging only. This RPC grants a one-time private render claim,
-- never a publication authorization. Do not automatically clear uncertain claims.
CREATE FUNCTION social_automation.claim_teacher_v3_private_render(p_job_key text,p_reservation_digest text,p_run_id text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET search_path TO pg_catalog,social_automation
AS $fn$
DECLARE j social_automation.jobs%ROWTYPE; e jsonb; k text; d date; n integer; marker jsonb;
BEGIN
 IF coalesce(p_job_key,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_reservation_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(p_run_id,'') !~ '^[a-zA-Z0-9_-]{8,100}$' THEN RAISE EXCEPTION 'INVALID_PRIVATE_RENDER_CLAIM'; END IF;
 PERFORM pg_advisory_xact_lock(64252,7377653);
 SELECT * INTO STRICT j FROM social_automation.jobs WHERE job_key=p_job_key AND kind='short-video' FOR UPDATE;
 e:=j.content->'teacherV3Plan';
 d:=(j.scheduled_for AT TIME ZONE 'Asia/Seoul')::date;
 k:='teacher-recurring/'||to_char(d,'YYYY-MM-DD')||'/'||p_job_key||'.mp4';
 IF j.status<>'REVIEW' OR j.content->>'origin' IS DISTINCT FROM 'isolated-staging-only'
 OR j.content->>'canPublish' IS DISTINCT FROM 'false' OR j.content->>'realMediaReady' IS DISTINCT FROM 'false'
 OR j.content->>'userApprovalGranted' IS DISTINCT FROM 'false'
 OR j.rights_verified IS DISTINCT FROM false OR j.editorial_approved IS DISTINCT FROM false OR j.media_hash IS NOT NULL
 OR j.content->>'teacherV3PlanDigest' IS DISTINCT FROM p_reservation_digest
 OR e->>'jobKey' IS DISTINCT FROM p_job_key OR j.topic_key IS DISTINCT FROM 'teacher-v3-recurring:'||(e->>'candidateId')
 OR e->>'reviewState' IS DISTINCT FROM 'PRIVATE_PLAN_ONLY' OR e->>'publicationAllowed' IS DISTINCT FROM 'false'
 OR e->>'dmAllowed' IS DISTINCT FROM 'false' OR e->>'paidGenerationAllowed' IS DISTINCT FROM 'false'
 OR e->>'requiresActualRenderQA' IS DISTINCT FROM 'true'
 OR coalesce(e->>'editorialFingerprint','') !~ '^[a-f0-9]{64}$'
 THEN RAISE EXCEPTION 'PRIVATE_RENDER_RESERVATION_DRIFT'; END IF;
 IF j.content ? 'teacherV3Render' THEN
   RETURN jsonb_build_object('state','PRIOR_CLAIM_RECONCILIATION_REQUIRED','renderAllowed',false,'publicationAllowed',false,'dmAllowed',false);
 END IF;
 IF EXISTS(SELECT 1 FROM social_automation.jobs v WHERE v.content ? 'teacherV3Render'
  AND (v.content->'teacherV3Render'->>'state' IS DISTINCT FROM 'VERIFIED_PRIVATE_COMPLETE'
   OR v.content->'teacherV3Render'->>'runId'=p_run_id
   OR v.content->'teacherV3Render'->>'candidateId'=e->>'candidateId'
   OR v.content->'teacherV3Render'->>'editorialFingerprint'=e->>'editorialFingerprint'
   OR v.content->'teacherV3Render'->>'objectKey'=k))
 THEN RETURN jsonb_build_object('state','OTHER_RENDER_OR_PRIOR_IDENTITY_RECONCILIATION_REQUIRED','renderAllowed',false,'publicationAllowed',false,'dmAllowed',false); END IF;
 IF NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='unboda-social-private-review' AND public=false AND file_size_limit=45000000)
 THEN RAISE EXCEPTION 'PRIVATE_BUCKET_CONTRACT'; END IF;
 IF EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='unboda-social-private-review' AND name=k)
 THEN RETURN jsonb_build_object('state','EXISTING_OBJECT_RECONCILIATION_REQUIRED','renderAllowed',false,'publicationAllowed',false,'dmAllowed',false); END IF;
 SELECT count(*) INTO n FROM social_automation.editorial_candidates c WHERE c.job_id=j.id AND c.topic_key=j.topic_key AND c.hook=e->>'cover'
  AND c.narration_draft::jsonb=e->'narration' AND c.source='teacher-v3-private-plan-only' AND c.publish_ready=false;
 IF n<>1 THEN RAISE EXCEPTION 'PRIVATE_EDITORIAL_LEDGER_DRIFT'; END IF;
 marker:=jsonb_build_object('state','CLAIMED_NO_AUTOMATIC_RETRY','runId',p_run_id,'jobKey',p_job_key,
  'candidateId',e->>'candidateId','editorialFingerprint',e->>'editorialFingerprint','objectKey',k,
  'reservationDigest',p_reservation_digest,'claimedAt',now(),'publicationAllowed',false,'dmAllowed',false);
 UPDATE social_automation.jobs SET content=content||jsonb_build_object('teacherV3Render',marker),updated_at=now()
 WHERE id=j.id AND NOT (content ? 'teacherV3Render');
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>1 THEN RAISE EXCEPTION 'PRIVATE_RENDER_CLAIM_RACE'; END IF;
 RETURN jsonb_build_object('state','PRIVATE_RENDER_CLAIMED_ONCE','renderAllowed',true,'publicationAllowed',false,'dmAllowed',false,
 'paidGenerationAllowed',false,'maxBytes',45000000,'claim',marker,'plan',e);
END
$fn$;
REVOKE ALL ON FUNCTION social_automation.claim_teacher_v3_private_render(text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION social_automation.claim_teacher_v3_private_render(text,text,text) TO service_role;
