-- GENERATED STAGING REVIEW CANDIDATE ONLY, NOT APPLIED. Do not install in production.
-- Schema 1 historical guard preserved; schema 2 only after the private rotation boundary.
-- Reuses existing jobs/editorial_candidates; never inserts a new job, starts a
-- renderer, grants publication/rights, or alters the existing claim functions.
CREATE OR REPLACE FUNCTION social_automation.reserve_teacher_v3_private_day(p_plan jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER
SET search_path TO pg_catalog, social_automation
AS $fn$
DECLARE
 d date; e jsonb; j social_automation.jobs%ROWTYPE;
 t timestamptz; slot text; category text; teacher text; keyword text; portrait text;
 candidate text; cover text; body text; fingerprint text; plan_digest text;
 topic text; storyboard jsonb; already_count integer; n integer;
 nine boolean; idx integer; landing text; source jsonb;
 nine_products constant jsonb := '[{"id":"career","category":"career","teacher":"도현","landingPath":"/paid-analysis/career","keyword":"직장"},{"id":"career-job-change","category":"career","teacher":"도현","landingPath":"/paid-analysis/career-job-change","keyword":"직장"},{"id":"career-job-fit","category":"career","teacher":"도현","landingPath":"/paid-analysis/career-job-fit","keyword":"직장"},{"id":"career-specialization","category":"career","teacher":"도현","landingPath":"/paid-analysis/career-specialization","keyword":"직장"},{"id":"career-promotion-readiness","category":"career","teacher":"도현","landingPath":"/paid-analysis/career-promotion-readiness","keyword":"직장"},{"id":"career-workplace-adaptation","category":"career","teacher":"도현","landingPath":"/paid-analysis/career-workplace-adaptation","keyword":"직장"},{"id":"career-leadership-readiness","category":"career","teacher":"도현","landingPath":"/paid-analysis/career-leadership-readiness","keyword":"직장"},{"id":"career-freelance-transition","category":"career","teacher":"도현","landingPath":"/paid-analysis/career-freelance-transition","keyword":"직장"},{"id":"career-workload-recovery","category":"career","teacher":"도현","landingPath":"/paid-analysis/career-workload-recovery","keyword":"직장"},{"id":"career-workplace-relationships","category":"career","teacher":"도현","landingPath":"/paid-analysis/career-workplace-relationships","keyword":"직장"},{"id":"wealth","category":"money","teacher":"금운","landingPath":"/paid-analysis/wealth","keyword":"돈"},{"id":"money-wealth-accumulation","category":"money","teacher":"금운","landingPath":"/paid-analysis/money-wealth-accumulation","keyword":"돈"},{"id":"money-leak-risk","category":"money","teacher":"금운","landingPath":"/paid-analysis/money-leak-risk","keyword":"돈"},{"id":"money-saving-discipline","category":"money","teacher":"금운","landingPath":"/paid-analysis/money-saving-discipline","keyword":"돈"},{"id":"money-income-stability","category":"money","teacher":"금운","landingPath":"/paid-analysis/money-income-stability","keyword":"돈"},{"id":"money-debt-repayment","category":"money","teacher":"금운","landingPath":"/paid-analysis/money-debt-repayment","keyword":"돈"},{"id":"money-emergency-buffer","category":"money","teacher":"금운","landingPath":"/paid-analysis/money-emergency-buffer","keyword":"돈"},{"id":"money-shared-finance","category":"money","teacher":"금운","landingPath":"/paid-analysis/money-shared-finance","keyword":"돈"},{"id":"money-contract-commitment","category":"money","teacher":"금운","landingPath":"/paid-analysis/money-contract-commitment","keyword":"돈"},{"id":"money-spending-decision","category":"money","teacher":"금운","landingPath":"/paid-analysis/money-spending-decision","keyword":"돈"},{"id":"relationship","category":"relationship","teacher":"연화","landingPath":"/paid-analysis/relationship","keyword":"연애"},{"id":"relationship-long-distance","category":"relationship","teacher":"연화","landingPath":"/paid-analysis/relationship-long-distance","keyword":"연애"},{"id":"relationship-unrequited","category":"relationship","teacher":"연화","landingPath":"/paid-analysis/relationship-unrequited","keyword":"연애"},{"id":"relationship-current","category":"relationship","teacher":"연화","landingPath":"/paid-analysis/relationship-current","keyword":"연애"},{"id":"relationship-marriage","category":"relationship","teacher":"연화","landingPath":"/paid-analysis/relationship-marriage","keyword":"연애"},{"id":"relationship-partner-pattern","category":"relationship","teacher":"연화","landingPath":"/paid-analysis/relationship-partner-pattern","keyword":"연애"},{"id":"relationship-new-connection","category":"relationship","teacher":"연화","landingPath":"/paid-analysis/relationship-new-connection","keyword":"연애"},{"id":"relationship-intimacy","category":"relationship","teacher":"연화","landingPath":"/paid-analysis/relationship-intimacy","keyword":"연애"},{"id":"relationship-conflict","category":"relationship","teacher":"연화","landingPath":"/paid-analysis/relationship-conflict","keyword":"연애"},{"id":"relationship-boundary","category":"relationship","teacher":"연화","landingPath":"/paid-analysis/relationship-boundary","keyword":"연애"},{"id":"relationship-reunion","category":"relationship","teacher":"연화","landingPath":"/paid-analysis/relationship-reunion","keyword":"연애"},{"id":"relationship-friendship","category":"social","teacher":"온결","landingPath":"/paid-analysis/relationship-friendship","keyword":"사람"},{"id":"relationship-family-role","category":"social","teacher":"온결","landingPath":"/paid-analysis/relationship-family-role","keyword":"사람"},{"id":"social-helper","category":"social","teacher":"온결","landingPath":"/paid-analysis/social-helper","keyword":"사람"},{"id":"social-conflict","category":"social","teacher":"온결","landingPath":"/paid-analysis/social-conflict","keyword":"사람"},{"id":"social-network-expansion","category":"social","teacher":"온결","landingPath":"/paid-analysis/social-network-expansion","keyword":"사람"},{"id":"health-energy-recovery","category":"health","teacher":"청온","landingPath":"/paid-analysis/health-energy-recovery","keyword":"생활"},{"id":"health-sleep-rhythm","category":"health","teacher":"청온","landingPath":"/paid-analysis/health-sleep-rhythm","keyword":"생활"},{"id":"health-stress-regulation","category":"health","teacher":"청온","landingPath":"/paid-analysis/health-stress-regulation","keyword":"생활"},{"id":"health-burnout-risk","category":"health","teacher":"청온","landingPath":"/paid-analysis/health-burnout-risk","keyword":"생활"},{"id":"health-habit-continuity","category":"health","teacher":"청온","landingPath":"/paid-analysis/health-habit-continuity","keyword":"생활"},{"id":"health-body-signal-review","category":"health","teacher":"청온","landingPath":"/paid-analysis/health-body-signal-review","keyword":"생활"},{"id":"study-learning-strategy","category":"growth","teacher":"문성","landingPath":"/paid-analysis/study-learning-strategy","keyword":"공부"},{"id":"study-exam-preparation","category":"growth","teacher":"문성","landingPath":"/paid-analysis/study-exam-preparation","keyword":"공부"},{"id":"study-focus-routine","category":"growth","teacher":"문성","landingPath":"/paid-analysis/study-focus-routine","keyword":"공부"},{"id":"study-credential-decision","category":"growth","teacher":"문성","landingPath":"/paid-analysis/study-credential-decision","keyword":"공부"},{"id":"business-startup-readiness","category":"business","teacher":"태산","landingPath":"/paid-analysis/business-startup-readiness","keyword":"사업"},{"id":"business-expansion-control","category":"business","teacher":"태산","landingPath":"/paid-analysis/business-expansion-control","keyword":"사업"},{"id":"business-client-relationship","category":"business","teacher":"태산","landingPath":"/paid-analysis/business-client-relationship","keyword":"사업"},{"id":"business-team-management","category":"business","teacher":"태산","landingPath":"/paid-analysis/business-team-management","keyword":"사업"},{"id":"monthly-current","category":"period","teacher":"태운","landingPath":"/paid-analysis/monthly-current","keyword":"시기"},{"id":"monthly-next","category":"period","teacher":"태운","landingPath":"/paid-analysis/monthly-next","keyword":"시기"},{"id":"yearly-current","category":"period","teacher":"태운","landingPath":"/paid-analysis/yearly-current","keyword":"시기"},{"id":"annual-next","category":"period","teacher":"태운","landingPath":"/paid-analysis/annual-next","keyword":"시기"},{"id":"new-year-fortune","category":"period","teacher":"태운","landingPath":"/paid-analysis/new-year-fortune","keyword":"신년"},{"id":"annual-3years","category":"period","teacher":"태운","landingPath":"/paid-analysis/annual-3years","keyword":"시기"},{"id":"daeun-current","category":"period","teacher":"태운","landingPath":"/paid-analysis/daeun-current","keyword":"시기"},{"id":"lifetime-overview","category":"period","teacher":"태운","landingPath":"/paid-analysis/lifetime-overview","keyword":"시기"},{"id":"compatibility-romantic","category":"compatibility","teacher":"화담","landingPath":"/special-analysis/compatibility/guide/romantic","keyword":"관계"},{"id":"compatibility-workplace","category":"compatibility","teacher":"화담","landingPath":"/special-analysis/compatibility/guide/workplace","keyword":"관계"},{"id":"compatibility-friend","category":"compatibility","teacher":"화담","landingPath":"/special-analysis/compatibility/guide/friend","keyword":"관계"},{"id":"compatibility-business","category":"compatibility","teacher":"화담","landingPath":"/special-analysis/compatibility/guide/business","keyword":"관계"},{"id":"compatibility-family-parent-child","category":"compatibility","teacher":"화담","landingPath":"/special-analysis/compatibility/guide/parent-child","keyword":"관계"},{"id":"compatibility-family-siblings","category":"compatibility","teacher":"화담","landingPath":"/special-analysis/compatibility/guide/siblings","keyword":"관계"},{"id":"compatibility-family-other","category":"compatibility","teacher":"화담","landingPath":"/special-analysis/compatibility/guide/other-family","keyword":"관계"}]'::jsonb;
 nine_sources constant jsonb := '{"money":{"teacher":"금운","sha256":"1b09df8e84f98e34c24f3fc41a9cec2854f21a5fa59be623a51c684bfd57a116","sourceStorage":"existing-geumun-review-asset","sourceEpisodeId":"teacher-v3-01"},"relationship":{"teacher":"연화","sha256":"77a466087ac437790fb9d6e852af87ab19defd68037aa5017bd256d6f7114bde","sourceStorage":"staging-private-portrait-chunks","sourceEpisodeId":"teacher-v3-02"},"career":{"teacher":"도현","sha256":"58905266a145ac5c11de78b9374e95d776ddd5fd3f44232de7044d2d0c3d5286","sourceStorage":"staging-private-portrait-chunks","sourceEpisodeId":"teacher-v3-03"},"social":{"teacher":"온결","sha256":"6d83c9a17915f29e0cef1ed12c551796a5c08f46cf1afc4a48453085ab413bb1","sourceStorage":"staging-private-portrait-chunks","sourceEpisodeId":"teacher-v3-04"},"period":{"teacher":"태운","sha256":"b14440d07aa2d8024122d0edc671f8d6391a6a699f97a45eff495b1f406a9ceb","sourceStorage":"staging-private-expansion-portrait-chunks","sourceEpisodeId":"teacher-v3-05"},"compatibility":{"teacher":"화담","sha256":"fc62d76aadae4764e61dcedbe7993f54e8b7b4e11661de9e4ce22ac9f1e10fd8","sourceStorage":"staging-private-expansion-portrait-chunks","sourceEpisodeId":"teacher-v3-06"},"health":{"teacher":"청온","sha256":"87b08881d8faaa40f780870d41dd6888c749114ba50398be5c80e68ae327e51d","sourceStorage":"staging-private-expansion-portrait-chunks","sourceEpisodeId":"teacher-v3-07"},"business":{"teacher":"태산","sha256":"d21acfce38e6b8ef60135102c800014bf61ebd81f554fa32d8cbf066b48e0cf3","sourceStorage":"staging-private-expansion-portrait-chunks","sourceEpisodeId":"teacher-v3-08"},"growth":{"teacher":"문성","sha256":"1d9a251d74645d36014cc78d3514c2c98d1f50e04280839929dbd6564fa53279","sourceStorage":"staging-private-expansion-portrait-chunks","sourceEpisodeId":"teacher-v3-09"}}'::jsonb;
 nine_archive constant jsonb := '[{"candidateId":"teacher-future-20261216-period-seasonal-priorities","productId":"new-year-fortune","normalizedHook":"새해계획이벌써부담스러울까","fingerprint":"61421e4220aa2fbee9c87a4f29d224cf9b3b13d8442dd8b572c034775371ac2e"},{"candidateId":"teacher-v2-06","productId":"compatibility-romantic","normalizedHook":"설레는데만나면자꾸싸운다면","fingerprint":"b5b21bbd510501ac5b19d66058ef9af830858fed51e2e08eaf84d5f045219181"},{"candidateId":"teacher-future-20261218-health-afternoon-pause","productId":"health-energy-recovery","normalizedHook":"오후만되면여유가사라질까","fingerprint":"82a86d8f5e71c16a26cf350e8a07829b0888b434227a25d047572cb55762c8b3"},{"candidateId":"teacher-future-20261216-business-client-scope","productId":"business-client-relationship","normalizedHook":"작은수정이왜큰일이될까","fingerprint":"0e1c191bccac2b4f47ae03724b8ddd88db0ba5c0c7b52e1b57d511b73c1e92d5"},{"candidateId":"teacher-future-20261216-growth-restart-cue","productId":"study-focus-routine","normalizedHook":"공부를다시시작하기어렵다면","fingerprint":"a0fe239c78b2eb9b0fbc7a406bbeed05b424f98dddc36f21611cee5d64f3f58b"}]'::jsonb;
BEGIN
 IF jsonb_typeof(p_plan) IS DISTINCT FROM 'object'
 OR coalesce(p_plan->>'schemaVersion','') NOT IN ('1','2')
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
 nine:=(p_plan->>'schemaVersion'='2');
 IF nine IS DISTINCT FROM (d>='2026-12-27'::date) THEN RAISE EXCEPTION 'NINE_SCHEMA_DATE_BOUNDARY'; END IF;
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
  IF nine THEN
   idx:=CASE slot WHEN '00:00' THEN 0 WHEN '08:00' THEN 1 WHEN '12:00' THEN 2 WHEN '20:00' THEN 3 ELSE NULL END;
   IF idx IS NULL THEN RAISE EXCEPTION 'INVALID_V3_SLOT'; END IF;
   category:=(ARRAY['money','relationship','career','social','health','growth','business','compatibility','period'])[1+mod((d-'2026-12-27'::date)*4+4+idx,9)];
   SELECT v->>'landingPath',v->>'keyword',v->>'teacher' INTO landing,keyword,teacher
   FROM jsonb_array_elements(nine_products) v WHERE v->>'id'=e->>'productId' AND v->>'category'=category;
   IF NOT FOUND THEN RAISE EXCEPTION 'NINE_PRODUCT_SCOPE'; END IF;
   source:=nine_sources->category; portrait:=source->>'sha256';
   IF source IS NULL OR teacher IS DISTINCT FROM source->>'teacher' OR e->'portrait' IS DISTINCT FROM source OR e->>'landingPath' IS DISTINCT FROM landing THEN RAISE EXCEPTION 'NINE_SOURCE_OR_ROUTE_DRIFT'; END IF;
   -- Count only durable regular reservations plus the five verified QA products.
   IF EXISTS(
    WITH seen AS (
     SELECT j2.content->'teacherV3Plan'->>'productId' AS product_id FROM social_automation.jobs j2 WHERE j2.kind='short-video' AND j2.content ? 'teacherV3Plan'
     UNION ALL SELECT a->>'productId' FROM jsonb_array_elements(nine_archive) a
    ), usage AS (SELECT product_id,count(*) AS n FROM seen GROUP BY product_id)
    SELECT 1 FROM jsonb_array_elements(nine_products) p
    LEFT JOIN usage u ON u.product_id=p->>'id'
    WHERE p->>'category'=category AND coalesce(u.n,0)<coalesce((SELECT z.n FROM usage z WHERE z.product_id=e->>'productId'),0)
   ) THEN RAISE EXCEPTION 'NINE_PRODUCT_COVERAGE_DRIFT'; END IF;
  ELSE
  CASE slot
   WHEN '00:00' THEN category:='money';teacher:='금운';keyword:='돈';portrait:='1b09df8e84f98e34c24f3fc41a9cec2854f21a5fa59be623a51c684bfd57a116';
   WHEN '08:00' THEN category:='relationship';teacher:='연화';keyword:='연애';portrait:='77a466087ac437790fb9d6e852af87ab19defd68037aa5017bd256d6f7114bde';
   WHEN '12:00' THEN category:='career';teacher:='도현';keyword:='직장';portrait:='58905266a145ac5c11de78b9374e95d776ddd5fd3f44232de7044d2d0c3d5286';
   WHEN '20:00' THEN category:='social';teacher:='온결';keyword:='사람';portrait:='6d83c9a17915f29e0cef1ed12c551796a5c08f46cf1afc4a48453085ab413bb1';
   ELSE RAISE EXCEPTION 'INVALID_V3_SLOT';
  END CASE;
  END IF;
  t:=(d+slot::time) AT TIME ZONE 'Asia/Seoul';
  candidate:=e->>'candidateId'; cover:=e->>'cover';
  IF coalesce(candidate,'') !~ '^(teacher-v2-(0[5-9]|1[0-9]|2[0-8])|teacher-future-[a-z0-9-]{8,64})$'
  OR e->>'category' IS DISTINCT FROM category OR e->>'teacher' IS DISTINCT FROM teacher
  OR e->>'commentKeyword' IS DISTINCT FROM keyword OR e->'portrait'->>'sha256' IS DISTINCT FROM portrait
  OR e->>'publicationAllowed' IS DISTINCT FROM 'false' OR e->>'dmAllowed' IS DISTINCT FROM 'false'
  OR e->>'paidGenerationAllowed' IS DISTINCT FROM 'false' OR e->>'requiresActualRenderQA' IS DISTINCT FROM 'true'
  OR e->>'reviewState' IS DISTINCT FROM 'PRIVATE_PLAN_ONLY'
  OR (NOT nine AND (e->>'landingPath' IS DISTINCT FROM '/paid-analysis/'||(e->>'productId')
  OR NOT coalesce(CASE category
   WHEN 'money' THEN e->>'productId' IN ('money-saving-discipline','money-contract-commitment','money-leak-risk','money-spending-decision')
   WHEN 'relationship' THEN e->>'productId'='relationship-current'
   WHEN 'career' THEN e->>'productId' IN ('career-workplace-adaptation','career-workplace-relationships','career-workload-recovery')
   WHEN 'social' THEN e->>'productId' IN ('relationship-friendship','relationship-family-role','social-network-expansion') END,false)))
  OR jsonb_typeof(e->'narration') IS DISTINCT FROM 'array'
  THEN RAISE EXCEPTION 'PRIVATE_ENTRY_CONTRACT'; END IF;
  IF jsonb_array_length(e->'narration')<>4 OR cover IS DISTINCT FROM e->'narration'->>0
  OR EXISTS(SELECT 1 FROM jsonb_array_elements(e->'narration') z WHERE jsonb_typeof(z)<>'string' OR length(z#>>'{}') NOT BETWEEN 1 AND 300)
  OR coalesce(e->'narration'->>3,'') NOT LIKE '%댓글에 '''||keyword||''' 남겨 주세요.'
  THEN RAISE EXCEPTION 'NARRATION_CONTRACT'; END IF;
  body:=lower(regexp_replace(normalize((e->'narration'->>0)||(e->'narration'->>1)||(e->'narration'->>2),NFKC),'[^가-힣a-zA-Z0-9]','','g'));
  fingerprint:=encode(sha256(convert_to(body,'UTF8')),'hex');
  IF body='' OR e->>'editorialFingerprint' IS DISTINCT FROM fingerprint THEN RAISE EXCEPTION 'FINGERPRINT_MISMATCH'; END IF;
  IF nine AND EXISTS(SELECT 1 FROM jsonb_array_elements(nine_archive) a WHERE a->>'candidateId'=candidate OR a->>'fingerprint'=fingerprint OR a->>'normalizedHook'=lower(regexp_replace(normalize(cover,NFKC),'[^가-힣a-zA-Z0-9]','','g')))
   THEN RAISE EXCEPTION 'NINE_QA_ALREADY_RENDERED'; END IF;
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
