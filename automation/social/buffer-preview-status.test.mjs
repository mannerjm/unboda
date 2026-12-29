import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const route=await readFile(new URL("../../app/api/internal/social/buffer-preview-status/route.ts",import.meta.url),"utf8");
test("server-only Buffer status GET must fail closed on production and unrelated previews",()=>{
 assert.match(route,/process\.env\.VERCEL_ENV\s*!==\s*"preview"/);
 assert.match(route,/process\.env\.VERCEL_GIT_COMMIT_REF\s*!==\s*AUDITED_BRANCH/);
 assert.match(route,/NOT_AVAILABLE_OUTSIDE_ISOLATED_PREVIEW/);
 assert.match(route,/BUFFER_KEY_MISSING_IN_PREVIEW_RUNTIME/);
});
test("status route uses read-only GraphQL operation and does not mutate social platforms",()=>{
 assert.match(route,/query GetOrganizations/);
 assert.match(route,/query GetChannels/);
 assert.doesNotMatch(route,/\bmutation\s+CreatePost\b|\bcreatePost\s*\(/);
 assert.doesNotMatch(route,/await\s+.*(?:insert|update|delete)\s*\(/);
 assert.match(route,/postsCreated:\s*0/);
 assert.match(route,/autopublishingActivated:\s*false/);
});
test("status route does not return or log API secret",()=>{
 assert.match(route,/process\.env\.BUFFER_API_KEY/);
 assert.doesNotMatch(route,/console\./);
 assert.doesNotMatch(route,/apiKey:\s*token/);
 assert.match(route,/apiKeyPresent:\s*true/);
 assert.match(route,/Cache-Control/);
});

test("middleware limits the diagnostic exception to its own preview and retains private-route authentication",async()=>{
 const middleware=await readFile(new URL("../../middleware.ts",import.meta.url),"utf8");
 assert.match(middleware,/process\.env\.VERCEL_ENV\s*===\s*"preview"/);
 assert.match(middleware,/const pathname\s*=\s*request\.nextUrl\.pathname;/);
 const guard=middleware.indexOf('process.env.PURCHASE_CONVERSION_BUILD_ONLY === "true"');
 const exactPreview=middleware.indexOf('process.env.VERCEL_GIT_COMMIT_REF === "test/social-automation-safety-poc-20261023"');
 const auth=middleware.indexOf("await supabase.auth.getClaims()");
 assert.ok(guard>=0 && guard<exactPreview && exactPreview<auth,"Build-only denial must precede isolated preview exception, then auth");
 assert.match(middleware,/if\s*\(process\.env\.VERCEL_ENV\s*===\s*"preview"\s*&&\s*process\.env\.VERCEL_GIT_COMMIT_REF\s*===\s*"test\/social-automation-safety-poc-20261023"\s*&&\s*\(pathname\s*===\s*"\/api\/internal\/social\/buffer-preview-status"\s*\|\|\s*pathname\s*===\s*"\/api\/internal\/social\/runway-pilot"\)\)\s*\{\s*return NextResponse\.next\(\{ request \}\);/);
 assert.match(middleware,/await supabase\.auth\.getClaims\(\)/);
 assert.doesNotMatch(middleware,/VERCEL_ENV\s*!==\s*"production"/);
});

test("Runway preflight calls only read-only GET organization and does not spend credits",()=>{
 assert.match(route,/fetch\("https:\/\/api\.dev\.runwayml\.com\/v1\/organization"/);
 assert.match(route,/method:\s*"GET"/);
 assert.match(route,/"X-Runway-Version":\s*"2024-11-06"/);
 assert.match(route,/process\.env\.RUNWAY_API_KEY/);
 assert.match(route,/generationCreditsSpentByThisCheck:\s*0/);
 assert.doesNotMatch(route,/image_to_video|text_to_video|\/v1\/uploads|\/v1\/text_to_speech/);
 assert.doesNotMatch(route,/runway:\s*key|JSON\.stringify\(key\)/);
});
