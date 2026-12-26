-- Run only on isolated staging, before the first real render claim.
-- Uses real reserved rows, creates no objects and rolls back every fixture write.
DO $test$
DECLARE j social_automation.jobs%ROWTYPE; a jsonb; evidence jsonb; k text; d text; run text:='fixture-completion-20261215';
BEGIN
 SELECT * INTO STRICT j FROM social_automation.jobs WHERE topic_key='teacher-v3-recurring:teacher-v2-05';
 d:=j.content->>'teacherV3PlanDigest';
 IF EXISTS(SELECT 1 FROM social_automation.jobs WHERE content ? 'teacherV3Render') THEN RAISE EXCEPTION 'REAL_CLAIM_EXISTS_NO_FIXTURE'; END IF;
 BEGIN
  PERFORM social_automation.complete_teacher_v3_private_render(j.job_key,d,run,'{}'::jsonb);
  RAISE EXCEPTION 'UNEXPECTED_NO_CLAIM_ACCEPTED';
 EXCEPTION WHEN others THEN IF SQLERRM<>'PRIVATE_COMPLETION_CLAIM_DRIFT' THEN RAISE; END IF; END;
 BEGIN
  a:=social_automation.claim_teacher_v3_private_render(j.job_key,d,run);
  IF a->>'state' IS DISTINCT FROM 'PRIVATE_RENDER_CLAIMED_ONCE' THEN RAISE EXCEPTION 'FIXTURE_CLAIM_FAILED'; END IF;
  k:=a->'claim'->>'objectKey';
  evidence:=jsonb_build_object('objectKey',k,'candidateId',a->'plan'->>'candidateId','sourceSha256',a->'plan'->'portrait'->>'sha256',
   'artifactSha256',repeat('a',64),'downloadSha256',repeat('a',64),'technicalReview','passed',
   'videoCodec','h264','audioCodec','aac','width',1080,'height',1920,'bytes',123456,'duration',24,
   'humanReviewRequired',true,'commercialApproval',false,'publishAllowed',false);
  BEGIN
   PERFORM social_automation.complete_teacher_v3_private_render(j.job_key,d,'fixture-wrong-run',evidence);
   RAISE EXCEPTION 'UNEXPECTED_WRONG_RUN_ACCEPTED';
  EXCEPTION WHEN others THEN IF SQLERRM<>'PRIVATE_COMPLETION_CLAIM_DRIFT' THEN RAISE; END IF; END;
  BEGIN
   PERFORM social_automation.complete_teacher_v3_private_render(j.job_key,d,run,evidence||jsonb_build_object('downloadSha256',repeat('b',64)));
   RAISE EXCEPTION 'UNEXPECTED_HASH_MISMATCH_ACCEPTED';
  EXCEPTION WHEN others THEN IF SQLERRM<>'PRIVATE_COMPLETION_EVIDENCE_INVALID' THEN RAISE; END IF; END;
  BEGIN
   PERFORM social_automation.complete_teacher_v3_private_render(j.job_key,d,run,evidence||jsonb_build_object('publishAllowed',true));
   RAISE EXCEPTION 'UNEXPECTED_PUBLICATION_ACCEPTED';
  EXCEPTION WHEN others THEN IF SQLERRM<>'PRIVATE_COMPLETION_EVIDENCE_INVALID' THEN RAISE; END IF; END;
  BEGIN
   PERFORM social_automation.complete_teacher_v3_private_render(j.job_key,d,run,evidence);
   RAISE EXCEPTION 'UNEXPECTED_MISSING_OBJECT_ACCEPTED';
  EXCEPTION WHEN others THEN IF SQLERRM<>'PRIVATE_COMPLETION_OBJECT_MISSING' THEN RAISE; END IF; END;
  IF NOT EXISTS(SELECT 1 FROM social_automation.jobs WHERE id=j.id AND content->'teacherV3Render'->>'state'='CLAIMED_NO_AUTOMATIC_RETRY') THEN RAISE EXCEPTION 'FIXTURE_CLAIM_LOST'; END IF;
  RAISE EXCEPTION 'COMPLETION_NEGATIVE_FIXTURES_PASS_ROLLBACK';
 EXCEPTION WHEN others THEN IF SQLERRM<>'COMPLETION_NEGATIVE_FIXTURES_PASS_ROLLBACK' THEN RAISE; END IF; END;
 IF EXISTS(SELECT 1 FROM social_automation.jobs WHERE content ? 'teacherV3Render') THEN RAISE EXCEPTION 'FIXTURE_ROLLBACK_FAILED'; END IF;
END $test$;
SELECT 'COMPLETION_NEGATIVE_FIXTURES_PASS_ROLLBACK' AS verification;
