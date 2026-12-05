/** Temporary stage-four gate; no production enablement. Explicitly fail closed. */
export function isIsolatedEntryPreparationEnabled(env: Record<string, string | undefined>): boolean {
  return env.CUSTOMER_ENTRY_PREPARE_ENABLED === "true"
    && env.VERCEL_ENV === "preview"
    && env.NEXT_PUBLIC_SUPABASE_URL === "https://xdiitqyysmhicjcytckm.supabase.co"
    && env.TOSS_ENVIRONMENT === "sandbox"
    && env.TOSS_ALLOW_LIVE === "false"
    && env.TOSS_HYBRID_ROUTING_ENABLED === "false"
    && env.SOCIAL_PUBLISH_ENABLED === "false";
}
