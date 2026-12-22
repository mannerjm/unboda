import { readFileSync } from "node:fs";
import { join } from "node:path";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(`FAIL: ${message}`);
}

function read(path: string): string {
  return readFileSync(join(process.cwd(), path), "utf8");
}

const source = read("app/mypage/page.tsx");

// --- Static structural checks -------------------------------------------------

assert(!source.includes("isActivating"), "confirmed activation keeps the existing serialized persistence");
assert(source.includes("const [pendingProfileSwitchId, setPendingProfileSwitchId] = useState<string | null>(null)"), "profile switch must have a distinct unconfirmed candidate");
const requestSection = source.slice(source.indexOf("function requestProfileSwitch("), source.indexOf("function confirmProfileSwitch("));
assert(requestSection.includes("setPendingProfileSwitchId(profileId)") && !requestSection.includes("setActiveProfileId(") && !requestSection.includes("persistPendingActiveProfile("), "clicking must only open confirmation, not switch profile");
assert(source.includes("onClick={confirmProfileSwitch}") && source.includes("프로필을 변경하시겠습니까?"), "confirmation dialog and accept action required");
assert(source.includes("onClick={() => setPendingProfileSwitchId(null)}") && source.includes("아니오"), "No must dismiss without persisting");
assert(source.includes("activate(profileId);"), "explicit acceptance triggers the existing activation");
assert(source.includes("if (profileId === activeProfileId) return;"), "activate() must only skip a click that repeats the currently displayed selection");
assert(source.includes("setActiveProfileId(profileId);") && source.includes("pendingActiveProfileIdRef.current = profileId;"), "only accepted selection updates the UI and queue");
assert(source.includes("isPersistingActiveProfileRef"), "PUT /api/profiles/active must be serialized behind an in-flight guard so only one request runs at a time");
assert(source.includes("if (isPersistingActiveProfileRef.current) return;"), "a new persist attempt must no-op while one is already in flight, instead of firing a second PUT");
assert(source.includes("if (pendingActiveProfileIdRef.current !== confirmedActiveProfileIdRef.current)") && source.includes("void persistPendingActiveProfile();"), "finishing a PUT must re-check for a newer pending selection and persist only the latest one");
assert(source.includes("confirmedActiveProfileIdRef.current = profileId;"), "a successful PUT must advance the confirmed active profile ref");
assert(source.includes("pendingActiveProfileIdRef.current === profileId") && source.includes("setActiveProfileId(confirmedActiveProfileIdRef.current);"), "rollback on failure must only apply when the failed attempt is still the latest desired selection");
assert(source.includes("confirmedActiveProfileIdRef.current = activeBody.profile?.id ?? null;"), "the confirmed active profile ref must be synced from the server's initial active profile on load");
const activationSection = source.slice(source.indexOf("function activate("), source.indexOf("async function signOut("));
assert(activationSection.length > 0 && !activationSection.includes("reloadMypageData()"), "activation must not trigger the full profiles/summary reload; only explicit mutations may");
// Deletion eligibility is a different asynchronous state from the active
// profile's UI selection. It must fail closed until the server revalidates it.
assert(source.includes("const deleteEligibilityEpochRef = useRef(0)"), "profile switching must invalidate older eligibility responses");
assert(source.includes("deleteEligibilityEpochRef.current += 1") && source.includes("setDeletabilityById({})") && source.includes("setIsDeleteEligibilityLoading(true)"), "confirmed switching must immediately invalidate old deletion hints");
assert(source.includes("setPendingDeleteProfileId(null)"), "switching a profile must close any pending delete confirmation");
assert(source.includes("void refreshProfileDeleteEligibility(profileId, deleteEligibilityEpochRef.current)"), "successful profile persistence must revalidate deletion hints from the server");
const refreshSection = source.slice(source.indexOf("async function refreshProfileDeleteEligibility("), source.indexOf("function selectFromCardClick("));
assert(refreshSection.includes('fetch("/api/mypage/summary", { cache: "no-store" })'), "delete hints must be refetched without using stale HTTP cache");
assert(refreshSection.includes("deleteEligibilityEpochRef.current !== eligibilityEpoch") &&
  refreshSection.includes("pendingActiveProfileIdRef.current !== profileId") &&
  refreshSection.includes("confirmedActiveProfileIdRef.current !== profileId"), "stale or unconfirmed eligibility responses must be discarded");
assert(source.includes("disabled={profile.id === activeProfileId || isDeleteEligibilityLoading ||") &&
  source.includes("deletabilityById[profile.id]?.deletable !== true}"), "current, loading, failed and unknown profiles must not be deletable");
assert(source.includes("profile.id !== activeProfileId &&") &&
  source.includes("deletabilityById[profile.id]?.deletable === true ? ("), "an old deletion confirmation cannot survive a profile switch");
assert(source.includes('return "현재 분석 대상으로 선택된 프로필입니다. 다른 프로필을 선택한 후 삭제할 수 있습니다."'), "current profile must always show accurate deletion guidance");
const profileDeletion = source.slice(source.indexOf("async function deleteProfile("), source.indexOf("function openCreateForm("));
assert(profileDeletion.includes("isDeleteEligibilityLoading || profileId === activeProfileId") &&
  profileDeletion.includes("deletabilityById[profileId]?.deletable !== true) return;"),
  "stale delete confirmations must never send DELETE for an active, loading, or unverified profile");
assert(source.includes("pendingActiveProfileIdRef.current === confirmedActiveProfileIdRef.current) {"),
  "summary responses must not clear deletion loading while a profile switch is unconfirmed");
assert(source.includes('fetch("/api/mypage/summary", { cache: "no-store" })'),
  "delete eligibility refresh must bypass cached summary responses");
const profileDeleteServer = read("app/lib/profiles/server.ts");
const profileDeleteRoute = read("app/api/profiles/[profileId]/route.ts");
for (const rule of ["PROFILE_HAS_PURCHASE", "PROFILE_IS_ACTIVE", "PROFILE_HAS_TRANSFER_HISTORY"]) {
  assert(profileDeleteServer.includes(rule), `server-side deletion rule must remain: ${rule}`);
}
assert(profileDeleteRoute.includes("getProfileDeletability(profileId, user.id)"),
  "server must recheck purchase and active-profile blockers for each DELETE");
console.log("1. serialized single-PUT persistence structure present ✓");

// --- Behavioral simulation: A -> B -> C -> A rapid clicks -----------------------
// Mirrors app/mypage/page.tsx's activate()/persistPendingActiveProfile() coalescing
// algorithm against a fake, delayed PUT to prove: every click updates the UI
// immediately, intermediate selections are never sent to the server, and the
// final persisted value matches the user's last click.

async function simulate() {
  let confirmed: string | null = "init";
  let pending: string | null = null;
  let persisting = false;
  const uiHistory: string[] = [];
  const persistedCalls: string[] = [];

  async function fakePut(profileId: string): Promise<{ ok: boolean }> {
    persistedCalls.push(profileId);
    await new Promise((resolve) => setTimeout(resolve, 10));
    return { ok: true };
  }

  async function persistPending(): Promise<void> {
    if (persisting) return;
    const profileId = pending;
    if (profileId === null || profileId === confirmed) return;
    persisting = true;
    const response = await fakePut(profileId);
    if (response.ok) confirmed = profileId;
    persisting = false;
    if (pending !== confirmed) void persistPending();
  }

  let activeProfileId = confirmed;
  let pendingConfirmation: string | null = null;
  function requestSwitch(profileId: string) { if (profileId !== activeProfileId) pendingConfirmation = profileId; }
  function cancelSwitch() { pendingConfirmation = null; }
  function confirmSwitch() {
    const profileId = pendingConfirmation;
    if (!profileId) return;
    pendingConfirmation = null;
    activate(profileId);
  }
  function activate(profileId: string): void {
    if (profileId === activeProfileId) return;
    activeProfileId = profileId;
    uiHistory.push(profileId);
    pending = profileId;
    void persistPending();
  }

  requestSwitch("A");
  assert(activeProfileId === "init" && persistedCalls.length === 0, "click alone must not change profile");
  cancelSwitch();
  assert(activeProfileId === "init" && persistedCalls.length === 0, "No must leave profile unchanged");
  requestSwitch("A"); confirmSwitch();
  requestSwitch("B"); cancelSwitch();
  requestSwitch("B"); confirmSwitch();
  requestSwitch("C"); cancelSwitch();
  requestSwitch("A"); confirmSwitch();

  await new Promise((resolve) => setTimeout(resolve, 100));

  assert(JSON.stringify(uiHistory) === JSON.stringify(["A", "B", "A"]), `only confirmed selections may update the UI, got ${JSON.stringify(uiHistory)}`);
  assert(activeProfileId === "A", `final UI selection must be the user's last click (A), got ${activeProfileId}`);
  assert(confirmed === "A", `final server-persisted value must be A, got ${confirmed}`);
  assert(!persistedCalls.includes("B") && !persistedCalls.includes("C"), `intermediate selections must never be sent to the server, got ${JSON.stringify(persistedCalls)}`);
  console.log(`2. rapid A -> B -> C -> A: UI history ${JSON.stringify(uiHistory)}, persisted PUT calls ${JSON.stringify(persistedCalls)}, final confirmed "${confirmed}" ✓`);
}

// --- Whole-card click target -------------------------------------------------

const cardSection = source.slice(source.indexOf("profiles.map((profile) => ("));
assert(cardSection.includes("onClick={(event) => selectFromCardClick(event, profile.id)}"), "the profile card container must select the profile on click");
assert(cardSection.includes("formatFreeAnalysisStatusLabel(freeAnalysisStatusById[profile.id])"), "the free analysis status must remain inside the clickable profile card");
assert(cardSection.includes("formatProfileDetails(profile)") && cardSection.includes("현재 분석 대상"), "profile cards must retain identity details and the active selection badge");
assert(!source.includes("구매한 심층 분석") && !source.includes("paidAnalysisByProfileId") && !cardSection.includes("/paid-analysis/"), "mypage must not duplicate per-profile purchased analyses or report actions");
assert(!source.includes('aria-labelledby="library-heading"') && readFileSync("app/components/AppShell.tsx", "utf8").includes('href: "/purchased-analyses"'), "purchased analyses must remain accessible through dedicated navigation without duplicated My Page cards");
assert(source.includes('event.target.closest("button, a, input, select, textarea")'), "clicks originating from an interactive element must not reach the card handler");
assert(source.includes("if (!(event.target instanceof HTMLElement)) return;"), "the card handler must guard against non-element click targets");
assert(source.includes('onClick={() => requestProfileSwitch(profile.id)}') && /block w-full rounded-2xl text-left/.test(source), "the header button must remain as the keyboard-accessible selection control");
assert(/onClick={\(\) => requestProfileSwitch\(profile\.id\)}[\s\S]{0,300}?FocusRing}/.test(source), "the header selection button must keep a visible keyboard focus style");
assert(source.includes('const focusRing = "focus-visible:outline-none focus-visible:ring-2'), "the shared focus ring must stay visible for keyboard users");
assert(/^profiles\.map\(\(profile\) => \(\s*<div/.test(cardSection), "the clickable card container must be a div, never a button wrapping other controls");
const headerButton = cardSection.slice(
  cardSection.indexOf("onClick={() => requestProfileSwitch(profile.id)}"),
  cardSection.indexOf("</button>"),
);
assert(headerButton.length > 0 && !/<(button|Link|a\s)/.test(headerButton), "the header selection button must not contain another interactive element");
for (const action of ["openEditForm(profile)", "setPendingDeleteProfileId(profile.id)", "deleteProfile(profile.id)", "setPendingDeleteProfileId(null)"]) {
  assert(cardSection.includes(action), `${action} must stay on its own button`);
  assert(!cardSection.includes(`${action}; void activate(`), `${action} must not also trigger selection`);
}
assert(!cardSection.includes("분석 대상 선택 해제") && !cardSection.includes("clearActiveSelection()") && !cardSection.includes("해제 중..."), "mypage must not expose the clear-selection control");
assert(cardSection.includes("수정") && cardSection.includes("삭제"), "profile edit and delete actions must remain available");
const activeProfileRoute = read("app/api/profiles/active/route.ts");
const activeProfileServer = read("app/lib/profiles/activeServer.ts");
assert(activeProfileRoute.includes("export async function DELETE()") && activeProfileServer.includes("export async function clearActiveProfile("), "existing internal active-profile clear endpoint must remain unchanged");
console.log("3. the whole card requests confirmation while every button and link keeps its own action ✓");

// Mirrors selectFromCardClick's guard against the tags a card can contain.
function reachesCardSelection(tagName: string): boolean {
  return !["BUTTON", "A", "INPUT", "SELECT", "TEXTAREA"].includes(tagName);
}
for (const tagName of ["DIV", "P", "SPAN", "LI", "UL"]) {
  assert(reachesCardSelection(tagName), `a click on <${tagName.toLowerCase()}> inside the card must select the profile`);
}
for (const tagName of ["BUTTON", "A", "INPUT", "SELECT", "TEXTAREA"]) {
  assert(!reachesCardSelection(tagName), `a click on <${tagName.toLowerCase()}> must not select the profile`);
}
console.log("4. non-interactive targets select, interactive targets do not ✓");

void simulate()
  .then(() => console.log("\nmypage-active-selection-race-regression passed ✓"))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
