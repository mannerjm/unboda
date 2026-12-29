export type TossSandboxConfig = {
  environment: "sandbox" | "production";
  apiBaseUrl: string;
  secretKey: string;
  clientKey: string;
  isProduction: boolean;
};

export function hasTossSandboxConfig(): boolean {
  return Boolean(process.env.TOSS_SECRET_KEY);
}

export function getTossConfig(): TossSandboxConfig {
  // Next.js uses NODE_ENV=production for every deployed build, including Toss review.
  // A production-hosted TEST checkout must be an explicit, reviewer-only sandbox.
  const reviewSandboxRequested = process.env.TOSS_ENVIRONMENT === "sandbox"
    && process.env.TOSS_REVIEW_MODE === "enabled"
    && process.env.TOSS_ALLOW_LIVE !== "true";
  const isProductionRequest = !reviewSandboxRequested && (
    process.env.NODE_ENV === "production" ||
    process.env.TOSS_ENVIRONMENT === "production" ||
    process.env.TOSS_ALLOW_LIVE === "true"
  );

  const secretKey = process.env.TOSS_SECRET_KEY;
  // TOSS_CLIENT_KEY is server-runtime configuration; NEXT_PUBLIC_ may be absent from an earlier build.
  const clientKey = process.env.TOSS_CLIENT_KEY || process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY;

  if (!secretKey || secretKey.trim().length === 0) {
    throw new Error(
      "TOSS_SECRET_KEY 환경 변수가 설정되지 않았습니다. Toss sandbox secret만 허용됩니다.",
    );
  }

  if (!clientKey || clientKey.trim().length === 0) {
    throw new Error("TOSS_CLIENT_KEY 환경 변수가 설정되지 않았습니다.");
  }

  const isTestPair = clientKey.startsWith("test_ck_") && secretKey.startsWith("test_sk_");
  const isLivePair = clientKey.startsWith("live_ck_") && secretKey.startsWith("live_sk_");

  if (isProductionRequest) {
    if (!isLivePair) {
      throw new Error("Production Toss requires a matching live_ck_ and live_sk_ pair.");
    }
    return {
      environment: "production",
      apiBaseUrl: "https://api.tosspayments.com/v1",
      secretKey,
      clientKey,
      isProduction: true,
    };
  }

  if (!isTestPair) {
    throw new Error("Sandbox Toss requires a matching test_ck_ and test_sk_ pair.");
  }
  if (process.env.NODE_ENV === "production") {
    if (!reviewSandboxRequested || !hasTossReviewAccountAllowlist()) {
      throw new Error("Production TEST checkout requires explicit review mode and reviewer account allowlist.");
    }
  }

  return {
    environment: "sandbox",
    apiBaseUrl: process.env.TOSS_API_BASE_URL?.startsWith("http://127.0.0.1:")
      ? process.env.TOSS_API_BASE_URL
      : "https://api.tosspayments.com/v1",
    secretKey,
    clientKey,
    isProduction: false,
  };
}
/** Do not allow a production TEST payment to mint paid access for ordinary visitors. */
const TOSS_REVIEW_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * An independent, exact-match owner TEST account authorization.
 * Never replaces or rewrites the existing Sensitive reviewer allowlist.
 * Fails closed unless the existing named TEST account, the extra approval,
 * and production hybrid routing all agree on the exact same valid user ID.
 */
function isAdditionalTestReviewAccount(userId: string): boolean {
  if (!isTossHybridRoutingEnabled()) return false;
  const testId = process.env.TOSS_TEST_ACCOUNT_ID?.trim().toLowerCase() ?? "";
  const additionalId = process.env.TOSS_REVIEW_EXTRA_TEST_ACCOUNT_ID?.trim().toLowerCase() ?? "";
  return TOSS_REVIEW_UUID.test(testId)
    && additionalId === testId
    && userId.trim().toLowerCase() === testId;
}

function hasTossReviewAccountAllowlist(): boolean {
  return (process.env.TOSS_REVIEW_ACCOUNT_IDS ?? "")
    .split(",")
    .some((id) => TOSS_REVIEW_UUID.test(id.trim()))
    || isAdditionalTestReviewAccount(process.env.TOSS_TEST_ACCOUNT_ID ?? "");
}


/** An optional, fail-closed account split. No user can enable it from a browser. */
export function isTossHybridRoutingEnabled() {
  return process.env.NODE_ENV === "production"
    && process.env.TOSS_HYBRID_ROUTING_ENABLED === "true";
}

/** Explicit second account for first-purchase verification; unset by default.
 * Only configure a newly registered account with no LIVE order history.
 * The original owner TEST account and reviewer allowlist remain unchanged. */
export function isConversionNewTestAccount(env: Record<string,string|undefined>, userId: unknown): boolean {
  const primary = env.TOSS_TEST_ACCOUNT_ID?.trim().toLowerCase() ?? "";
  const extra = env.TOSS_CONVERSION_NEW_TEST_ACCOUNT_ID?.trim().toLowerCase() ?? "";
  return env.TOSS_HYBRID_ROUTING_ENABLED === "true"
    && env.TOSS_ENVIRONMENT === "sandbox" && env.TOSS_REVIEW_MODE === "enabled"
    && env.TOSS_ALLOW_LIVE !== "true"
    && TOSS_REVIEW_UUID.test(primary) && TOSS_REVIEW_UUID.test(extra) && extra !== primary
    && typeof userId === "string" && userId.toLowerCase() === extra;
}

function isTossLivePilotAccount(userId: string): boolean {
  if (process.env.TOSS_LIVE_PILOT_ENABLED !== "true") return false;
  return (process.env.TOSS_LIVE_PILOT_ACCOUNT_IDS ?? "")
    .split(",")
    .map((id) => id.trim().toLowerCase())
    .filter((id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id))
    .includes(userId.toLowerCase());
}

/** A configured second TEST account must not enter the legacy global rail
 * when hybrid routing is disabled. Never interfere with the original owner. */
export function isDesignatedConversionNewTestAccount(userId: string): boolean {
  const extra = process.env.TOSS_CONVERSION_NEW_TEST_ACCOUNT_ID?.trim().toLowerCase();
  const primary = process.env.TOSS_TEST_ACCOUNT_ID?.trim().toLowerCase();
  return Boolean(extra && extra !== primary && userId.toLowerCase() === extra);
}

export function getTossConfigForAccount(userId: string, purpose: "checkout" | "settlement" = "checkout"): TossSandboxConfig {
  if (!isTossHybridRoutingEnabled()) {
    if (isDesignatedConversionNewTestAccount(userId)) throw new Error("TOSS_CONVERSION_NEW_TEST_ACCOUNT_MISCONFIGURED");
    return getTossConfig();
  }
  const testId = process.env.TOSS_TEST_ACCOUNT_ID?.trim().toLowerCase();
  if (!testId || !/^[0-9a-f-]{36}$/.test(testId)) throw new Error("TOSS_TEST_ACCOUNT_ID_REQUIRED");
  if (!/^[0-9a-f-]{36}$/i.test(userId)) throw new Error("TOSS_ACCOUNT_ID_REQUIRED");
  if (userId.toLowerCase() === testId) {
    const config = getTossConfig();
    if (config.environment !== "sandbox") throw new Error("TOSS_TEST_ACCOUNT_MUST_USE_SANDBOX");
    const allowlisted = (process.env.TOSS_REVIEW_ACCOUNT_IDS ?? "").split(",")
      .some((id) => id.trim().toLowerCase() === testId)
      || isAdditionalTestReviewAccount(testId);
    if (!allowlisted) throw new Error("TOSS_TEST_ACCOUNT_ALLOWLIST_MISMATCH");
    return config;
  }
  if (isConversionNewTestAccount(process.env,userId)) {
    // The original owner rail must remain valid; never silently fall back to LIVE.
    const config = getTossConfigForAccount(testId, purpose);
    if (config.environment !== "sandbox") throw new Error("TOSS_TEST_ACCOUNT_MUST_USE_SANDBOX");
    return config;
  }
  // A designated but misconfigured account must not fall through to LIVE.
  if (isDesignatedConversionNewTestAccount(userId)) {
    throw new Error("TOSS_CONVERSION_NEW_TEST_ACCOUNT_MISCONFIGURED");
  }
  if (purpose === "checkout" && process.env.TOSS_LIVE_CHECKOUT_ENABLED !== "true" && !isTossLivePilotAccount(userId)) {
    throw new Error("TOSS_LIVE_CHECKOUT_NOT_APPROVED");
  }
  const clientKey = process.env.TOSS_LIVE_CLIENT_KEY?.trim();
  const secretKey = process.env.TOSS_LIVE_SECRET_KEY?.trim();
  // This integration uses SDK .payment(), not .widgets(); gck/gsk are incompatible.
  if (!clientKey?.startsWith("live_ck_") || !secretKey?.startsWith("live_sk_")) {
    throw new Error("TOSS_LIVE_INDIVIDUAL_KEY_PAIR_REQUIRED");
  }
  return { environment: "production", apiBaseUrl: "https://api.tosspayments.com/v1",
    clientKey, secretKey, isProduction: true };
}

export function isTossCheckoutUserAllowed(userId: string): boolean {
  if (isDesignatedConversionNewTestAccount(userId) && !isTossHybridRoutingEnabled()) return false;
  if (isTossHybridRoutingEnabled()) {
    const config = getTossConfigForAccount(userId, "settlement");
    return (config.environment === "production" && (process.env.TOSS_LIVE_CHECKOUT_ENABLED === "true" || isTossLivePilotAccount(userId))) ||
      (config.environment === "sandbox" && (userId.toLowerCase() === process.env.TOSS_TEST_ACCOUNT_ID?.trim().toLowerCase() || isConversionNewTestAccount(process.env,userId)));
  }
  const config = getTossConfig();
  if (process.env.NODE_ENV !== "production" || config.environment !== "sandbox") return true;
  return (process.env.TOSS_REVIEW_ACCOUNT_IDS ?? "")
    .split(",")
    .some((id) => id.trim().toLowerCase() === userId.toLowerCase());
}

/** Anonymous visitors may enter the login/profile-selection flow, never create an order.
 * Public presentation requires the seasonal release flag and the existing LIVE rail.
 * Actual checkout/order authorization remains account-specific.
 */
export function isNewYearPublicSaleEnabled(): boolean {
  if (process.env.NEW_YEAR_LIVE_CHECKOUT_ENABLED !== "true") return false;
  try {
    if (isTossHybridRoutingEnabled()) {
      return process.env.TOSS_LIVE_CHECKOUT_ENABLED === "true"
        && TOSS_REVIEW_UUID.test(process.env.TOSS_TEST_ACCOUNT_ID?.trim() ?? "")
        && Boolean(process.env.TOSS_LIVE_CLIENT_KEY?.trim().startsWith("live_ck_"))
        && Boolean(process.env.TOSS_LIVE_SECRET_KEY?.trim().startsWith("live_sk_"));
    }
    return getTossConfig().environment === "production";
  } catch { return false; }
}

/** Seasonal checkout uses only the existing authenticated owner TEST rail until explicit live release. */
export function isNewYearCheckoutAllowed(userId: string | null | undefined): boolean {
  if (!userId || !TOSS_REVIEW_UUID.test(userId)) return false;
  try {
    const config = getTossConfigForAccount(userId);
    if (!isTossCheckoutUserAllowed(userId)) return false;
    if (config.environment === "sandbox") {
      const named = process.env.TOSS_TEST_ACCOUNT_ID?.trim().toLowerCase();
      if (named) return TOSS_REVIEW_UUID.test(named) && userId.toLowerCase() === named;
      return (process.env.TOSS_REVIEW_ACCOUNT_IDS ?? "").split(",").some(id => id.trim().toLowerCase() === userId.toLowerCase());
    }
    return config.environment === "production" && process.env.NEW_YEAR_LIVE_CHECKOUT_ENABLED === "true";
  } catch { return false; }
}
