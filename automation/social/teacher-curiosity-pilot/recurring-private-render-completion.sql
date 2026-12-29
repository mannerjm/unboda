-- Isolated staging only. Trusted server supplies actual decoded QA and independent
-- downloaded-byte hashes. SQL checks identity and Storage metadata, not media bytes.
-- Completion releases the serial render gate, never the publication gate.
CREATE FUNCTION social_automation.complete_teacher_v3_private_render(p_job_key text,p_reservation_digest text,p_run_id text,p_evidence jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET search_path TO pg_catalog,social_automation
AS $fn$
DECLARE j social_automation.jobs%ROWTYPE; e jsonb; m jsonb; k text; o storage.objects%ROWTYPE; n integer; b bigint; duration numeric;
BEGIN
 IF coalesce(p_job_key,'') !~ '^[a-f0-9]{64}$' OR coalesce(p_reservation_digest,'') !~ '^[a-f0-9]{64}$'
 OR coalesce(p_run_id,'') !~ '^[a-zA-Z0-9_-]{8,100}$' THEN RAISE EXCEPTION 'INVALID_PRIVATE_COMPLETION_ID'; END IF;
 PERFORM pg_advisory_xact_lock(64252,7377653);
 SELECT * INTO STRICT j FROM social_automation.jobs WHERE job_key=p_job_key AND kind='short-video' FOR UPDATE;
 e:=j.content->'teacherV3Plan'; m:=j.content->'teacherV3Render';
 k:='teacher-recurring/'||to_char((j.scheduled_for AT TIME ZONE 'Asia/Seoul')::date,'YYYY-MM-DD')||'/'||p_job_key||'.mp4';
 IF j.status<>'REVIEW' OR j.content->>'origin' IS DISTINCT FROM 'isolated-staging-only'
 OR j.content->>'canPublish' IS DISTINCT FROM 'false' OR j.content->>'realMediaReady' IS DISTINCT FROM 'false'
 OR j.content->>'userApprovalGranted' IS DISTINCT FROM 'false' OR j.media_hash IS NOT NULL
 OR j.rights_verified IS DISTINCT FROM false OR j.editorial_approved IS DISTINCT FROM false
 OR j.content->>'teacherV3PlanDigest' IS DISTINCT FROM p_reservation_digest
 OR e->>'jobKey' IS DISTINCT FROM p_job_key OR j.topic_key IS DISTINCT FROM 'teacher-v3-recurring:'||(e->>'candidateId')
 OR e->>'publicationAllowed' IS DISTINCT FROM 'false' OR e->>'dmAllowed' IS DISTINCT FROM 'false'
 OR m->>'runId' IS DISTINCT FROM p_run_id OR m->>'jobKey' IS DISTINCT FROM p_job_key
 OR m->>'reservationDigest' IS DISTINCT FROM p_reservation_digest
 OR m->>'candidateId' IS DISTINCT FROM e->>'candidateId'
 OR m->>'editorialFingerprint' IS DISTINCT FROM e->>'editorialFingerprint'
 OR m->>'objectKey' IS DISTINCT FROM k OR m->>'publicationAllowed' IS DISTINCT FROM 'false'
 OR m->>'dmAllowed' IS DISTINCT FROM 'false'
 OR coalesce(m->>'state','') NOT IN ('CLAIMED_NO_AUTOMATIC_RETRY','VERIFIED_PRIVATE_COMPLETE')
 THEN RAISE EXCEPTION 'PRIVATE_COMPLETION_CLAIM_DRIFT'; END IF;
 IF jsonb_typeof(p_evidence) IS DISTINCT FROM 'object' OR p_evidence->>'objectKey' IS DISTINCT FROM k
 OR p_evidence->>'candidateId' IS DISTINCT FROM e->>'candidateId'
 OR p_evidence->>'sourceSha256' IS DISTINCT FROM e->'portrait'->>'sha256'
 OR coalesce(p_evidence->>'sourceSha256','') !~ '^[a-f0-9]{64}$'
 OR coalesce(p_evidence->>'artifactSha256','') !~ '^[a-f0-9]{64}$'
 OR p_evidence->>'downloadSha256' IS DISTINCT FROM p_evidence->>'artifactSha256'
 OR p_evidence->>'technicalReview' IS DISTINCT FROM 'passed'
 OR p_evidence->>'videoCodec' IS DISTINCT FROM 'h264' OR p_evidence->>'audioCodec' IS DISTINCT FROM 'aac'
 OR p_evidence->>'width' IS DISTINCT FROM '1080' OR p_evidence->>'height' IS DISTINCT FROM '1920'
 OR p_evidence->>'humanReviewRequired' IS DISTINCT FROM 'true'
 OR p_evidence->>'commercialApproval' IS DISTINCT FROM 'false' OR p_evidence->>'publishAllowed' IS DISTINCT FROM 'false'
 OR jsonb_typeof(p_evidence->'bytes') IS DISTINCT FROM 'number'
 OR coalesce(p_evidence->>'bytes','') !~ '^[0-9]{1,8}$'
 OR jsonb_typeof(p_evidence->'duration') IS DISTINCT FROM 'number'
 THEN RAISE EXCEPTION 'PRIVATE_COMPLETION_EVIDENCE_INVALID'; END IF;
 b:=(p_evidence->>'bytes')::bigint; duration:=(p_evidence->>'duration')::numeric;
 IF b NOT BETWEEN 1 AND 45000000 OR duration NOT BETWEEN 18 AND 30
 THEN RAISE EXCEPTION 'PRIVATE_COMPLETION_MEDIA_LIMIT'; END IF;
 IF NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='unboda-social-private-review' AND public=false AND file_size_limit=45000000)
 THEN RAISE EXCEPTION 'PRIVATE_BUCKET_CONTRACT'; END IF;
 SELECT * INTO o FROM storage.objects WHERE bucket_id='unboda-social-private-review' AND name=k;
 IF NOT FOUND THEN RAISE EXCEPTION 'PRIVATE_COMPLETION_OBJECT_MISSING'; END IF;
 IF o.metadata->>'size' IS DISTINCT FROM b::text OR o.metadata->>'mimetype' IS DISTINCT FROM 'video/mp4'
 OR o.created_at < (m->>'claimedAt')::timestamptz
 THEN RAISE EXCEPTION 'PRIVATE_COMPLETION_OBJECT_DRIFT'; END IF;
 IF m->>'state'='VERIFIED_PRIVATE_COMPLETE' THEN
   IF m->'evidence' IS DISTINCT FROM p_evidence OR m->>'storageObjectId' IS DISTINCT FROM o.id::text
   THEN RAISE EXCEPTION 'PRIVATE_COMPLETION_REPLAY_DRIFT'; END IF;
   RETURN jsonb_build_object('state','ALREADY_PRIVATE_COMPLETE_NO_WRITE','written',0,'publicationAllowed',false);
 END IF;
 IF EXISTS(SELECT 1 FROM social_automation.jobs v WHERE v.id<>j.id AND
   (v.content->'teacherV3Render'->'evidence'->>'artifactSha256'=p_evidence->>'artifactSha256'
    OR v.media_hash=p_evidence->>'artifactSha256'))
 THEN RAISE EXCEPTION 'PRIVATE_COMPLETION_DUPLICATE_MEDIA'; END IF;
 UPDATE social_automation.jobs SET content=content||jsonb_build_object('teacherV3Render',
   m||jsonb_build_object('state','VERIFIED_PRIVATE_COMPLETE','evidence',p_evidence,'storageObjectId',o.id::text,
   'completedAt',now(),'publicationAllowed',false,'dmAllowed',false)),updated_at=now()
 WHERE id=j.id AND content->'teacherV3Render'->>'state'='CLAIMED_NO_AUTOMATIC_RETRY';
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>1 THEN RAISE EXCEPTION 'PRIVATE_COMPLETION_RACE'; END IF;
 RETURN jsonb_build_object('state','VERIFIED_PRIVATE_COMPLETE','written',1,'publicationAllowed',false,'dmAllowed',false);
END
$fn$;
REVOKE ALL ON FUNCTION social_automation.complete_teacher_v3_private_render(text,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION social_automation.complete_teacher_v3_private_render(text,text,text,jsonb) TO service_role;
