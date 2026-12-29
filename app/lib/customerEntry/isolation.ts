/** Temporary stage-four gate; no production enablement. Explicitly fail closed. */
export function isIsolatedEntryPreparationEnabled(env: Record<string, string | undefined>): boolean {
  return env.CUSTOMER_ENTRY_PREPARE_ENABLED === "true"
    && env.VERCEL_ENV === "preview"
    && env.NEXT_PUBLIC_SUPABASE_URL === "https://xdiitqyysmhicjcytckm.supabase.co"
    && env.TOSS_ENVIRONMENT === "sandbox"
    && env.TOSS_REVIEW_MODE === "enabled"
    && (env.TOSS_CLIENT_KEY || env.NEXT_PUBLIC_TOSS_CLIENT_KEY || "").startsWith("test_ck_")
    && (env.TOSS_SECRET_KEY || "").startsWith("test_sk_")
    && (env.TOSS_REVIEW_ACCOUNT_IDS || "").split(",").some(id => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id.trim()))
    && env.TOSS_ALLOW_LIVE === "false"
    && env.TOSS_HYBRID_ROUTING_ENABLED === "false"
    && env.SOCIAL_PUBLISH_ENABLED === "false";
}

// Public rollout is separate from the isolated pilot. Never infer public access
// from NODE_ENV, a test key, or a user-controlled request. Payment authorization
// remains with the existing account-specific Toss and eligibility checks.
export function isPublicCustomerEntryEnabled(env: Record<string, string | undefined>): boolean {
  return env.CUSTOMER_ENTRY_PUBLIC_ENABLED === "true"
    && env.CUSTOMER_ENTRY_PREPARE_ENABLED === "true"
    && env.VERCEL_ENV === "production"
    && env.NEXT_PUBLIC_SUPABASE_URL === "https://eiyvdmorqclirvidihlm.supabase.co";
}

export function isCustomerEntryPreparationEnabled(env: Record<string, string | undefined>): boolean {
  return isPublicCustomerEntryEnabled(env) || isIsolatedEntryPreparationEnabled(env);
}

export function isDirectEntryAccountEnabled(env: Record<string, string | undefined>, userId: string): boolean {
  return isPublicCustomerEntryEnabled(env) || (isIsolatedEntryPreparationEnabled(env)
    && (env.TOSS_REVIEW_ACCOUNT_IDS || "").split(",").some(id => id.trim().toLowerCase() === userId.toLowerCase()));
}

/** Callers must separately verify Toss routing and checkout eligibility for the authenticated account. */
export function isCustomerEntryPaymentEnvironmentAllowed(env: Record<string, string | undefined>, environment: string): boolean {
  return (environment === "sandbox" && isCustomerEntryPreparationEnabled(env))
    || (environment === "production" && isPublicCustomerEntryEnabled(env));
}
