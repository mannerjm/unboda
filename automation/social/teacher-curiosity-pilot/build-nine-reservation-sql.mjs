// Generate a staging-only reviewed replacement from the preserved v1 SQL and
// the exact runtime commerce/QA contract. No live DB connection or DDL execution.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {buildV3LaunchDayReview} from './generate.mjs';
import {NINE_CONTRACT as c,nineArchiveHistory,nineExpandedSources} from './nine-recurring-runtime.mjs';
const read=n=>fs.readFileSync(new URL(n,import.meta.url),'utf8');
const literal=x=>"'"+JSON.stringify(x).replaceAll("'","''")+"'::jsonb";
const norm=s=>s.normalize('NFKC').replace(/[^가-힣a-zA-Z0-9]/g,'').toLowerCase();
const hash=x=>createHash('sha256').update(x).digest('hex');
function one(s,a,b){if(s.split(a).length!==2)throw Error('BASE_SQL_DRIFT:'+a.slice(0,80));return s.replace(a,b)}
export function buildNineReservationSql(){
 const r=JSON.parse(read('./v3-release-review.json')),rr=r.publicationPreparation.firstDayPlan.portraitSourceReadiness;
 const old=buildV3LaunchDayReview().entries.map((p,i)=>{
  const x=i===0?{sha256:r.rights.portrait.sha256,sourceStorage:'existing-geumun-review-asset'}:rr.approvedSources[p.id];
  return [p.category,{teacher:p.teacher,sha256:x.sha256,sourceStorage:x.sourceStorage,sourceEpisodeId:p.id}];
 });
 const sources=Object.fromEntries([...old,...nineExpandedSources()]);
 const archive=nineArchiveHistory().map(x=>({candidateId:x.id,productId:x.productId,normalizedHook:norm(x.hook),fingerprint:hash(norm(x.narration.slice(0,3).join('')))}));
 let sql=read('./recurring-private-reservation.sql');
 sql=one(sql,'-- STAGING REVIEW CANDIDATE ONLY. Do not install in production.','-- GENERATED STAGING REVIEW CANDIDATE ONLY, NOT APPLIED. Do not install in production.\n-- Schema 1 historical guard preserved; schema 2 only after the private rotation boundary.');
 sql=one(sql,'CREATE FUNCTION social_automation.reserve_teacher_v3_private_day','CREATE OR REPLACE FUNCTION social_automation.reserve_teacher_v3_private_day');
 sql=one(sql,' topic text; storyboard jsonb; already_count integer; n integer;',
  ' topic text; storyboard jsonb; already_count integer; n integer;\n nine boolean; idx integer; landing text; source jsonb;\n nine_products constant jsonb := '+literal(c.products)+';\n nine_sources constant jsonb := '+literal(sources)+';\n nine_archive constant jsonb := '+literal(archive)+';');
 sql=one(sql," OR p_plan->>'schemaVersion' IS DISTINCT FROM '1'"," OR coalesce(p_plan->>'schemaVersion','') NOT IN ('1','2')");
 sql=one(sql," d:=(p_plan->>'date')::date;"," d:=(p_plan->>'date')::date;\n nine:=(p_plan->>'schemaVersion'='2');\n IF nine IS DISTINCT FROM (d>='"+c.rotationStartKst+"'::date) THEN RAISE EXCEPTION 'NINE_SCHEMA_DATE_BOUNDARY'; END IF;");
 const oldCase=sql.slice(sql.indexOf('  CASE slot'),sql.indexOf("  t:=(d+slot::time)"));
 const order='ARRAY['+c.order.map(x=>"'"+x+"'").join(',')+']';
 const newCase=`  IF nine THEN
   idx:=CASE slot WHEN '00:00' THEN 0 WHEN '08:00' THEN 1 WHEN '12:00' THEN 2 WHEN '20:00' THEN 3 ELSE NULL END;
   IF idx IS NULL THEN RAISE EXCEPTION 'INVALID_V3_SLOT'; END IF;
   category:=(${order})[1+mod((d-'${c.rotationStartKst}'::date)*4+${c.initialOffset}+idx,9)];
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
`+oldCase+"  END IF;\n";
 sql=one(sql,oldCase,newCase);
 const legacy=sql.slice(sql.indexOf("  OR e->>'landingPath' IS DISTINCT FROM '/paid-analysis/'"),sql.indexOf("  OR jsonb_typeof(e->'narration')"));
 sql=one(sql,legacy,"  OR (NOT nine AND ("+legacy.trimStart().slice(3).trimEnd()+"))\n");
 sql=one(sql,"  IF body='' OR e->>'editorialFingerprint' IS DISTINCT FROM fingerprint THEN RAISE EXCEPTION 'FINGERPRINT_MISMATCH'; END IF;",
 `  IF body='' OR e->>'editorialFingerprint' IS DISTINCT FROM fingerprint THEN RAISE EXCEPTION 'FINGERPRINT_MISMATCH'; END IF;
  IF nine AND EXISTS(SELECT 1 FROM jsonb_array_elements(nine_archive) a WHERE a->>'candidateId'=candidate OR a->>'fingerprint'=fingerprint OR a->>'normalizedHook'=lower(regexp_replace(normalize(cover,NFKC),'[^가-힣a-zA-Z0-9]','','g')))
   THEN RAISE EXCEPTION 'NINE_QA_ALREADY_RENDERED'; END IF;`);
 return sql;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))process.stdout.write(buildNineReservationSql());
