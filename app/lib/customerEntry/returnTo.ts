/** Strict new-entry destinations. Never accept birth data or arbitrary redirects. */
export type EntryDestination = { kind: "product"; productId: string } | { kind: "consulting" };
const PRODUCT_ID = /^[a-z0-9][a-z0-9-]{0,79}$/;
const PROFILE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function parseEntryDestination(value: unknown): EntryDestination | null {
  if (typeof value !== "string" || value.length > 128 || /[\s\x00-\x1f\x7f]/.test(value)) return null;
  if (value === "/ai-consulting") return { kind: "consulting" };
  const match = /^\/checkout\/([a-z0-9][a-z0-9-]{0,79})$/.exec(value);
  return match ? { kind: "product", productId: match[1] } : null;
}
export function buildEntryReturnPath(destination: EntryDestination, profileId: string): string {
  if (!PROFILE_ID.test(profileId)) throw new Error("PROFILE_REQUIRED");
  if (destination.kind === "consulting") return "/ai-consulting?entryProfileId=" + encodeURIComponent(profileId);
  if (destination.kind !== "product" || !PRODUCT_ID.test(destination.productId)) throw new Error("INVALID_DESTINATION");
  return "/checkout/" + destination.productId + "?profileId=" + encodeURIComponent(profileId);
}

/** Safe My Page entry, only for canonical single-person product or plain consulting. */
export function buildEntryProfileHref(destination: EntryDestination): string {
  const target = destination.kind === "consulting" ? "/ai-consulting" : "/checkout/" + destination.productId;
  if (!parseEntryDestination(target)) throw new Error("INVALID_DESTINATION");
  return "/mypage?entryReturnTo=" + target;
}
