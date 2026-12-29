import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

export async function middleware(request: NextRequest) {
  // Public editorial and crawler routes contain no user-specific data.
  // They must remain readable without a Supabase token or preview credentials.
  // Every private account, payment and consulting route still uses the existing
  // auth-token refresh middleware unchanged.
  const pathname = request.nextUrl.pathname;
  // The required Vercel CI preview is build-only: never access real services.
  if (process.env.VERCEL_ENV === "preview" && process.env.PURCHASE_CONVERSION_BUILD_ONLY === "true") {
    return new NextResponse("Build validation only", { status: 404, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });
  }
  if (pathname === "/blog" || pathname.startsWith("/blog/") ||
      pathname === "/sitemap.xml" || pathname === "/robots.txt") {
    return NextResponse.next({ request });
  }

  // Preserve the older isolated audit exception only on its own protected
  // preview branch, after the current build-only denial. The route handlers
  // also check that exact branch and keep all production paths authenticated.
  if (process.env.VERCEL_ENV === "preview" &&
      process.env.VERCEL_GIT_COMMIT_REF === "test/social-automation-safety-poc-20261023" &&
      (pathname === "/api/internal/social/buffer-preview-status" ||
       pathname === "/api/internal/social/runway-pilot")) {
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, cacheHeaders) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
          // Apply cache headers to prevent CDN-level session leakage
          Object.entries(cacheHeaders ?? {}).forEach(([key, value]) =>
            supabaseResponse.headers.set(key, value),
          );
        },
      },
    },
  );

  // Refreshes the session token if expired; writes updated cookie to response.
  // IMPORTANT: use getClaims (JWT validation), never getSession (unvalidated).
  await supabase.auth.getClaims();

  return supabaseResponse;
}

export const config = {
  matcher: [
    // Skip static assets, images, and favicon; run on everything else
    "/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
