-- STAGING REVIEW CANDIDATE ONLY. Do not install in production.
-- Reuses existing jobs/editorial_candidates; never inserts a new job, starts a
-- renderer, grants publication/rights, or alters the existing claim functions.
CREATE FUNCTION social_automation.reserve_teacher_v3_private_day(p_plan jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET search_path TO pg_catalog, social_automation
AS $fn$
DECLARE
 d date; e jsonb; j social_automation.jobs%ROWTYPE;
 t timestamptz; slot text; category text; teacher text; keyword text; portrait text;
 candidate text; cover text; body text; fingerprint text; plan_digest text;
 topic text; storyboard jsonb; already_count integer; n integer;
BEGIN
 IF jsonb_typeof(p_plan) IS DISTINCT FROM 'object'
 OR p_plan->>'schemaVersion' IS DISTINCT FROM '1'
 OR p_plan->>'state' IS DISTINCT FROM 'PRIVATE_DRY_RUN_ONLY'
 OR p_plan->>'timezone' IS DISTINCT FROM 'Asia/Seoul'
 OR p_plan->>'publicationAllowed' IS DISTINCT FROM 'false'
 OR p_plan->>'dmAllowed' IS DISTINCT FROM 'false'
 OR p_plan->>'paidGenerationAllowed' IS DISTINCT FROM 'false'
 OR p_plan->>'renderStarted' IS DISTINCT FROM 'false'
 OR p_plan->>'claimsWritten' IS DISTINCT FROM '0'
 OR p_plan->>'existingJobsOnly' IS DISTINCT FROM 'true'
 OR jsonb_typeof(p_plan->'entries') IS DISTINCT FROM 'array'
 OR coalesce(p_plan->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
 THEN RAISE EXCEPTION 'PRIVATE_BATCH_CONTRACT'; END IF;
 IF jsonb_array_length(p_plan->'entries')<>4 THEN RAISE EXCEPTION 'EXACT_FOUR_REQUIRED'; END IF;
 d:=(p_plan->>'date')::date;
 IF d < (now() AT TIME ZONE 'Asia/Seoul')::date+1
 OR d > (now() AT TIME ZONE 'Asia/Seoul')::date+2
 THEN RAISE EXCEPTION 'PRIVATE_BATCH_OUTSIDE_WINDOW'; END IF;
 IF (SELECT count(DISTINCT x->>'slotKst') FROM jsonb_array_elements(p_plan->'entries') x)<>4
 OR (SELECT count(DISTINCT x->>'candidateId') FROM jsonb_array_elements(p_plan->'entries') x)<>4
 THEN RAISE EXCEPTION 'PRIVATE_BATCH_DISTINCTNESS'; END IF;
 plan_digest:=encode(sha256(convert_to(p_plan::text,'UTF8')),'hex');
 -- Serialize V3 reservations across dates; row locks also exclude legacy workers.
 PERFORM pg_advisory_xact_lock(64252,7377653);
 PERFORM 1 FROM social_automation.jobs
 WHERE kind='short-video' AND (scheduled_for AT TIME ZONE 'Asia/Seoul')::date=d
 ORDER BY scheduled_for,id FOR UPDATE;
 SELECT count(*) INTO n FROM social_automation.jobs
 WHERE kind='short-video' AND (scheduled_for AT TIME ZONE 'Asia/Seoul')::date=d;
 IF n<>4 THEN RAISE EXCEPTION 'EXISTING_FOUR_SLOTS_REQUIRED'; END IF;
 SELECT count(*) INTO already_count FROM social_automation.jobs
 WHERE kind='short-video' AND (scheduled_for AT TIME ZONE 'Asia/Seoul')::date=d
 AND content->>'teacherV3PlanDigest'=plan_digest AND status='REVIEW'
 AND content->>'canPublish'='false' AND NOT rights_verified AND NOT editorial_approved
 AND media_hash IS NULL;
 IF already_count=4 THEN
  RETURN jsonb_build_object('state','ALREADY_RESERVED_NO_WRITE','written',0,'publicationAllowed',false);
 ELSIF already_count<>0 THEN RAISE EXCEPTION 'PARTIAL_EXISTING_RESERVATION'; END IF;
 FOR e IN SELECT x FROM jsonb_array_elements(p_plan->'entries') x ORDER BY x->>'slotKst'
 LOOP
  slot:=e->>'slotKst';
  CASE slot
   WHEN '00:00' THEN category:='money';teacher:='금운';keyword:='돈';portrait:='1b09df8e84f98e34c24f3fc41a9cec2854f21a5fa59be623a51c684bfd57a116';
   WHEN '08:00' THEN category:='relationship';teacher:='연화';keyword:='연애';portrait:='77a466087ac437790fb9d6e852af87ab19defd68037aa5017bd256d6f7114bde';
   WHEN '12:00' THEN category:='career';teacher:='도현';keyword:='직장';portrait:='58905266a145ac5c11de78b9374e95d776ddd5fd3f44232de7044d2d0c3d5286';
   WHEN '20:00' THEN category:='social';teacher:='온결';keyword:='사람';portrait:='6d83c9a17915f29e0cef1ed12c551796a5c08f46cf1afc4a48453085ab413bb1';
   ELSE RAISE EXCEPTION 'INVALID_V3_SLOT';
  END CASE;
  t:=(d+slot::time) AT TIME ZONE 'Asia/Seoul';
  candidate:=e->>'candidateId'; cover:=e->>'cover';
  IF coalesce(candidate,'') !~ '^(teacher-v2-(0[5-9]|1[0-9]|2[0-8])|teacher-future-[a-z0-9-]{8,64})$'
  OR e->>'category' IS DISTINCT FROM category OR e->>'teacher' IS DISTINCT FROM teacher
  OR e->>'commentKeyword' IS DISTINCT FROM keyword OR e->'portrait'->>'sha256' IS DISTINCT FROM portrait
  OR e->>'publicationAllowed' IS DISTINCT FROM 'false' OR e->>'dmAllowed' IS DISTINCT FROM 'false'
  OR e->>'paidGenerationAllowed' IS DISTINCT FROM 'false' OR e->>'requiresActualRenderQA' IS DISTINCT FROM 'true'
  OR e->>'reviewState' IS DISTINCT FROM 'PRIVATE_PLAN_ONLY'
  OR e->>'landingPath' IS DISTINCT FROM '/paid-analysis/'||(e->>'productId')
  OR NOT coalesce(CASE category
   WHEN 'money' THEN e->>'productId' IN ('money-saving-discipline','money-contract-commitment','money-leak-risk','money-spending-decision')
   WHEN 'relationship' THEN e->>'productId'='relationship-current'
   WHEN 'career' THEN e->>'productId' IN ('career-workplace-adaptation','career-workplace-relationships','career-workload-recovery')
   WHEN 'social' THEN e->>'productId' IN ('relationship-friendship','relationship-family-role','social-network-expansion') END,false)
  OR jsonb_typeof(e->'narration') IS DISTINCT FROM 'array'
  THEN RAISE EXCEPTION 'PRIVATE_ENTRY_CONTRACT'; END IF;
  IF jsonb_array_length(e->'narration')<>4 OR cover IS DISTINCT FROM e->'narration'->>0
  OR EXISTS(SELECT 1 FROM jsonb_array_elements(e->'narration') z WHERE jsonb_typeof(z)<>'string' OR length(z#>>'{}') NOT BETWEEN 1 AND 300)
  OR coalesce(e->'narration'->>3,'') NOT LIKE '%댓글에 '''||keyword||''' 남겨 주세요.'
  THEN RAISE EXCEPTION 'NARRATION_CONTRACT'; END IF;
  body:=lower(regexp_replace(normalize((e->'narration'->>0)||(e->'narration'->>1)||(e->'narration'->>2),NFKC),'[^가-힣a-zA-Z0-9]','','g'));
  fingerprint:=encode(sha256(convert_to(body,'UTF8')),'hex');
  IF body='' OR e->>'editorialFingerprint' IS DISTINCT FROM fingerprint THEN RAISE EXCEPTION 'FINGERPRINT_MISMATCH'; END IF;
  SELECT * INTO j FROM social_automation.jobs WHERE kind='short-video' AND scheduled_for=t;
  IF NOT FOUND OR j.job_key IS DISTINCT FROM e->>'jobKey'
  OR j.job_key IS DISTINCT FROM encode(sha256(convert_to('7377653|short-video|'||to_char(t AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),'UTF8')),'hex')
  OR j.status<>'PENDING' OR j.topic_key IS DISTINCT FROM 'staging-unassigned:short-video:'||to_char(t AT TIME ZONE 'UTC','YYYYMMDDHH24MISS')
  OR j.content->>'origin' IS DISTINCT FROM 'isolated-staging-only' OR j.content->>'canPublish' IS DISTINCT FROM 'false'
  OR j.rights_verified OR j.editorial_approved OR j.media_hash IS NOT NULL
  OR j.content ? 'teacherV3Plan' OR j.content ? 'storyboard'
  THEN RAISE EXCEPTION 'EXISTING_SLOT_NOT_VACANT'; END IF;
  IF EXISTS(SELECT 1 FROM social_automation.jobs v WHERE v.id<>j.id AND
    (v.content->'teacherV3Plan'->>'candidateId'=candidate OR v.content->'teacherV3Plan'->>'editorialFingerprint'=fingerprint))
  OR EXISTS(SELECT 1 FROM social_automation.editorial_candidates c WHERE c.job_id=j.id OR
    lower(regexp_replace(normalize(c.hook,NFKC),'[^가-힣a-zA-Z0-9]','','g'))=lower(regexp_replace(normalize(cover,NFKC),'[^가-힣a-zA-Z0-9]','','g')))
  THEN RAISE EXCEPTION 'DUPLICATE_OR_OCCUPIED_EDITORIAL'; END IF;
  topic:='teacher-v3-recurring:'||candidate;
  storyboard:=jsonb_build_object('topicKey',topic,'hook',cover,'narrationDraft',e->'narration');
  INSERT INTO social_automation.editorial_candidates(job_id,topic_key,hook,narration_draft,source,visually_reviewed,korean_voice_reviewed,rights_approved,owner_approved,publish_ready)
  VALUES(j.id,topic,cover,(e->'narration')::text,'teacher-v3-private-plan-only',false,false,false,false,false);
  UPDATE social_automation.jobs SET topic_key=topic, status='REVIEW',
   content=j.content||jsonb_build_object('teacherV3Plan',e,'teacherV3PlanDigest',plan_digest,'storyboard',storyboard,
    'draftHash',encode(sha256(convert_to(storyboard::text,'UTF8')),'hex'),'canPublish',false,'realMediaReady',false,'userApprovalGranted',false),
   error_code=NULL,updated_at=now()
   WHERE id=j.id AND status='PENDING';
  GET DIAGNOSTICS n=ROW_COUNT;
  IF n<>1 THEN RAISE EXCEPTION 'SLOT_WRITE_RACE'; END IF;
 END LOOP;
 RETURN jsonb_build_object('state','PRIVATE_DAY_RESERVED','written',4,'publicationAllowed',false,'renderStarted',false);
END
$fn$;
REVOKE ALL ON FUNCTION social_automation.reserve_teacher_v3_private_day(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION social_automation.reserve_teacher_v3_private_day(jsonb) TO service_role;
