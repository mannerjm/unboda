import {getConversionResumeProduct,getPublicConversionResumeProduct,getCompatibilityGuestResumeSlug} from "./customerEntry/returnTo";
import type { UserAccessLevel } from "./userAccess";

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  accessLevel: UserAccessLevel;
};

export type AuthState =
  | {
      status: "guest";
      user: null;
    }
  | {
      status: "authenticated";
      user: AuthUser;
    };

export const guestAuthState: AuthState = {
  status: "guest",
  user: null,
};

export function isAuthenticated(
  authState: AuthState
): authState is Extract<AuthState, { status: "authenticated" }> {
  return authState.status === "authenticated";
}

export function getAuthUserAccessLevel(
  authState: AuthState
): UserAccessLevel {
  return authState.status === "authenticated"
    ? authState.user.accessLevel
    : "guest";
}

export function getSafeReturnTo(
  returnTo: string | undefined,
  fallback = "/result"
): string {
  if (typeof returnTo !== "string" || !returnTo) return fallback;

  let normalized = returnTo;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const decoded = decodeURIComponent(normalized);
      if (decoded === normalized) break;
      normalized = decoded;
    } catch {
      return fallback;
    }
  }

  if (!normalized.startsWith("/") || normalized.startsWith("//") || normalized.includes("\\") || /[\u0000-\u001f\u007f]/.test(normalized)) {
    return fallback;
  }

  try {
    const resolved = new URL(normalized, "https://internal.invalid");
    return resolved.origin === "https://internal.invalid" ? normalized : fallback;
  } catch {
    return fallback;
  }
}

/**
 * The unauthenticated back link is not the post-authentication destination.
 * Return to a public entry page for protected consulting and compatibility routes.
 */
export function getAuthBackHref(returnTo: string | undefined, origin?: string | null): string {
  const safe = getSafeReturnTo(returnTo, "/");
  if(getConversionResumeProduct(safe))return safe.replace("view=resume","view=preview");
  const publicProduct=getPublicConversionResumeProduct(safe);
  if(publicProduct)return "/paid-analysis/"+publicProduct+"/preview/guest";
  const compatibilitySlug=getCompatibilityGuestResumeSlug(safe);
  if(compatibilitySlug)return "/special-analysis/compatibility/guide/"+compatibilitySlug;
  const pathname = new URL(safe, "https://internal.invalid").pathname.replace(/\/+$/, "") || "/";
  const compatibility = "/special-analysis/compatibility";
  if (pathname.startsWith(compatibility + "/")) return compatibility;
  if (origin === "guest-result" || origin === "guest-result-navigation") return "/guest-result";
  if (origin === "guest-navigation") return "/guest-saju";
  if (pathname === "/ai-consulting" || pathname.startsWith("/ai-consulting/")) return "/";
  return safe;
}

// ---------------------------------------------------------------------------
// localStorage-based auth functions REMOVED in Phase 3A.
// Authentication is now handled by Supabase Auth (see app/lib/supabase/).
// These stubs prevent import errors in any code not yet migrated.
// ---------------------------------------------------------------------------

/** @deprecated Use Supabase browser client directly. */
export function saveAuthState(_authState: AuthState): void {
  // no-op: localStorage auth is no longer the source of truth
}

/** @deprecated Use createClient().auth.getUser() from app/lib/supabase/client.ts */
export function loadAuthState(): AuthState {
  // Always returns guest; components must switch to Supabase session
  return guestAuthState;
}

/** @deprecated Use createClient().auth.signOut() from app/lib/supabase/client.ts */
export function clearAuthState(): void {
  // no-op: handled by Supabase signOut
  if (typeof window !== "undefined") {
    window.localStorage.removeItem("unboda-auth-state");
  }
}
