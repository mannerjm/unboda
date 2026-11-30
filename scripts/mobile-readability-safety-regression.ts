import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p: string) => readFileSync(p, "utf8");
const css = read("app/globals.css");
const marker = "/* Mobile-only storefront and input readability.";
const added = css.slice(css.indexOf(marker));
assert.ok(added.startsWith(marker));
assert.ok(added.includes("@media (max-width: 639px)"));
for (const target of ['[data-home-product-cover]', '[data-recommendation-product-cover]', '[data-interest-product-cover]', '[data-mobile-native-picker] > input', '[data-mobile-profile-dialog]', '[data-section="portfolio-conversation"]', 'nav[aria-label="모바일 네비게이션"]']) {
  assert.ok(added.includes(target), "Missing mobile rule: " + target);
}
const profile = read("app/mypage/page.tsx");
assert.equal((profile.match(/type="date"/g) ?? []).length, 1);
assert.equal((profile.match(/id="profile-birth-time"/g) ?? []).length, 1);
assert.ok(profile.includes('data-mobile-native-picker="date"') && profile.includes('data-mobile-native-picker="time"'));
assert.equal((profile.match(/data-mobile-profile-dialog/g) ?? []).length, 2);
assert.ok(profile.includes('required={formInput.birthTimeKnown !== false}') && profile.includes('birthTime: event.target.checked ? "12:00" : ""'));
assert.ok(read("app/components/FortuneCycleSections.tsx").match(/좌우로 밀어 다른 시기의 운/g)?.length === 2);
assert.ok(read("app/components/FamilyCompatibilityAnalysisClient.tsx").includes("좌우로 밀어 모든 가족 관계"));
assert.ok(read("app/components/AppShell.tsx").includes("grid-cols-7"));
assert.ok(read("app/ai-consulting/AiConsultingPortfolioClient.tsx").includes('onSubmit={submitQuestion}'));
console.log("mobile-readability-safety-regression: PASS (responsive scope, single native controls, dialog, composer, scroll hints)");
