/** Pure preparation contract. No database writes, payments or AI calls. */
export type EntryPurpose = "product" | "consulting";
export type BirthProfile = { id: string; birthTimeKnown?: boolean | null };
export type Chart = { yearPillarHanja?: unknown; monthPillarHanja?: unknown; dayPillarHanja?: unknown; hourPillarHanja?: unknown };
export type FoundationErrorCode = "PROFILE_REQUIRED" | "PROFILE_BOUNDARY_MISMATCH" | "PROFILE_INPUT_INVALID" | "BIRTH_TIME_CONFIRMATION_REQUIRED" | "CHART_UNAVAILABLE" | "PROFILE_CHANGED";
export class EntryFoundationError extends Error {
  constructor(readonly code: FoundationErrorCode) { super(code); this.name = "EntryFoundationError"; }
}
export type FoundationDependencies<P extends BirthProfile, C extends Chart> = {
  loadOwnedProfile: (profileId: string) => Promise<P | null>;
  loadActiveProfile: () => Promise<P | null>;
  validate: (profile: P) => boolean;
  calculate: (profile: P) => C;
  fingerprint: (profile: P) => string;
};
function validPillar(value: unknown): boolean {
  return typeof value === "string" && /^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/u.test(value);
}
export async function prepareFoundation<P extends BirthProfile, C extends Chart>(
  deps: FoundationDependencies<P, C>, profileId: string, purpose: EntryPurpose,
): Promise<{ purpose: EntryPurpose; profile: P; fingerprint: string; chart: C }> {
  if (!profileId) throw new EntryFoundationError("PROFILE_REQUIRED");
  if (purpose !== "product" && purpose !== "consulting") throw new EntryFoundationError("PROFILE_INPUT_INVALID");
  const profile = await deps.loadOwnedProfile(profileId);
  if (!profile || profile.id !== profileId) throw new EntryFoundationError("PROFILE_BOUNDARY_MISMATCH");
  if ((await deps.loadActiveProfile())?.id !== profileId) throw new EntryFoundationError("PROFILE_BOUNDARY_MISMATCH");
  if (!deps.validate(profile)) throw new EntryFoundationError("PROFILE_INPUT_INVALID");
  if (profile.birthTimeKnown == null) throw new EntryFoundationError("BIRTH_TIME_CONFIRMATION_REQUIRED");
  const fingerprint = deps.fingerprint(profile);
  let chart: C;
  try { chart = deps.calculate(profile); } catch { throw new EntryFoundationError("CHART_UNAVAILABLE"); }
  if (!chart || ![chart.yearPillarHanja, chart.monthPillarHanja, chart.dayPillarHanja].every(validPillar) ||
      (profile.birthTimeKnown === true && !validPillar(chart.hourPillarHanja)) ||
      (profile.birthTimeKnown === false && Boolean(chart.hourPillarHanja))) throw new EntryFoundationError("CHART_UNAVAILABLE");
  const latest = await deps.loadOwnedProfile(profileId);
  if (!latest || latest.id !== profileId || deps.fingerprint(latest) !== fingerprint) throw new EntryFoundationError("PROFILE_CHANGED");
  if ((await deps.loadActiveProfile())?.id !== profileId) throw new EntryFoundationError("PROFILE_BOUNDARY_MISMATCH");
  return { purpose, profile, fingerprint, chart };
}
