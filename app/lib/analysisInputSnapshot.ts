import { z } from "zod";
import type { ProfileDto } from "./profiles/types";
import { canonicalAnalysisInputMatches } from "./analysisInputIdentity";
import {assertLegacyBirthPrecision,hasUnsupportedBirthPrecision} from "./profiles/legacyBirthPrecision";

/**
 * Immutable commercial input snapshot (STEP 57D-48F-D2). Captures ONLY the
 * canonical saju calculation inputs actually consumed by getSaju()/
 * buildFreeAnalysis() — never the full profiles row. label/relationshipType/
 * account metadata are presentation/organizational only and are deliberately
 * excluded; freezing them would be unnecessary personal-data retention.
 */
export const ANALYSIS_INPUT_SNAPSHOT_VERSION = 1 as const;

const LegacyAnalysisInputSnapshotSchema = z.object({
  version: z.literal(ANALYSIS_INPUT_SNAPSHOT_VERSION),
  birthData: z.object({
    birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    birthTime: z.string().regex(/^\d{2}:\d{2}$/),
    birthTimeKnown: z.boolean().nullable().optional(),
    calendarType: z.enum(["양력", "음력"]),
    isLeapMonth: z.boolean(),
    gender: z.enum(["남성", "여성"]),
  }),
});

// Reject explicit range metadata before Zod can strip unknown keys.
export const AnalysisInputSnapshotSchema = z.preprocess(raw=>{
 if(hasUnsupportedBirthPrecision(raw))return undefined;
 if(raw&&typeof raw==="object"&&"birthData" in raw&&hasUnsupportedBirthPrecision(raw.birthData))return undefined;
 return raw;
},LegacyAnalysisInputSnapshotSchema);

export type AnalysisInputSnapshot = z.infer<typeof AnalysisInputSnapshotSchema>;
export type AnalysisInputProfileVersion = "current" | "previous" | "unknown";

export class InvalidAnalysisInputSnapshotError extends Error {
  constructor() {
    super("분석 입력 스냅샷이 유효하지 않습니다.");
    this.name = "InvalidAnalysisInputSnapshotError";
  }
}

/** Server-side only; never accepts browser-supplied birth data. */
export function buildAnalysisInputSnapshot(profile: ProfileDto): AnalysisInputSnapshot {
  assertLegacyBirthPrecision(profile);
  return {
    version: ANALYSIS_INPUT_SNAPSHOT_VERSION,
    birthData: {
      birthDate: profile.birthDate,
      birthTime: profile.birthTime,
      birthTimeKnown: profile.birthTimeKnown ?? null,
      calendarType: profile.calendarType,
      isLeapMonth: profile.isLeapMonth,
      gender: profile.gender,
    },
  };
}

/** Fails closed (throws) on malformed/tampered snapshots rather than silently falling back. */
export function parseAnalysisInputSnapshot(raw: unknown): AnalysisInputSnapshot {
  const parsed = AnalysisInputSnapshotSchema.safeParse(raw);

  if (!parsed.success) {
    throw new InvalidAnalysisInputSnapshotError();
  }

  return parsed.data;
}


/**
 * Compares a purchase-time immutable input snapshot to the profile's current
 * canonical saju inputs. Missing/legacy/corrupt snapshots are "unknown" and
 * must never be treated as current automatically.
 */
export function resolveAnalysisInputProfileVersion(
  raw: unknown,
  profile: ProfileDto,
): AnalysisInputProfileVersion {
  if(hasUnsupportedBirthPrecision(profile))return "unknown";
  const parsed = AnalysisInputSnapshotSchema.safeParse(raw);
  if (!parsed.success) return "unknown";
  return canonicalAnalysisInputMatches(parsed.data.birthData, profile)
    ? "current"
    : "previous";
}
