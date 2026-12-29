-- Read-only, one MVCC snapshot. Isolated staging only.
SELECT 'isolated-staging-review-snapshot' AS source, false AS truncated,
 (SELECT count(*) FROM social_automation.editorial_candidates) AS editorial_count,
 (SELECT coalesce(jsonb_agg(jsonb_build_object('topic_key',topic_key,'hook',hook,'narration_draft',narration_draft,'source',source) ORDER BY topic_key),'[]'::jsonb) FROM social_automation.editorial_candidates) AS editorial_rows,
 (SELECT count(*) FROM social_automation.jobs WHERE kind='short-video' AND (content ? 'storyboard' OR content ? 'teacherV3Plan' OR media_hash IS NOT NULL)) AS job_count,
 (SELECT coalesce(jsonb_agg(jsonb_build_object('topic_key',topic_key,'storyboard',content->'storyboard','plan',content->'teacherV3Plan','has_media',media_hash IS NOT NULL) ORDER BY topic_key),'[]'::jsonb) FROM social_automation.jobs WHERE kind='short-video' AND (content ? 'storyboard' OR content ? 'teacherV3Plan' OR media_hash IS NOT NULL)) AS job_rows;
