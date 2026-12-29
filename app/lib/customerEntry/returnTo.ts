/** Strict new-entry destinations. Never accept birth data or arbitrary redirects. */
const FAMILY_PATH="/special-analysis/compatibility/family/parent-child" as const;
const FAMILY_SIBLINGS_PATH="/special-analysis/compatibility/family/parent-child?relationship=siblings" as const;
const FAMILY_OTHER_PATH="/special-analysis/compatibility/family/parent-child?relationship=other_family" as const;
const COMPATIBILITY_PATHS = ["/special-analysis/compatibility/romantic","/special-analysis/compatibility/workplace","/special-analysis/compatibility/friend","/special-analysis/compatibility/business",FAMILY_PATH,FAMILY_SIBLINGS_PATH,FAMILY_OTHER_PATH] as const;
export type FamilyRelationshipSelection="parent_child"|"siblings"|"other_family";
export function parseFamilyRelationshipSelection(value:unknown):FamilyRelationshipSelection|null{
 return value==="parent_child"||value==="siblings"||value==="other_family"?value:null;
}
export function getFamilyCompatibilityEntryPath(productId:string):typeof FAMILY_PATH|typeof FAMILY_SIBLINGS_PATH|typeof FAMILY_OTHER_PATH|null{
 switch(productId){
 case "compatibility-family-parent-child":return FAMILY_PATH;
 case "compatibility-family-siblings":return FAMILY_SIBLINGS_PATH;
 case "compatibility-family-other":return FAMILY_OTHER_PATH;
 default:return null;
 }
}
export function getFamilyRelationshipEntryPath(relationship:FamilyRelationshipSelection){
 return relationship==="siblings"?FAMILY_SIBLINGS_PATH:relationship==="other_family"?FAMILY_OTHER_PATH:FAMILY_PATH;
}
type CompatibilityPath = typeof COMPATIBILITY_PATHS[number];
export type EntryDestination = { kind: "product"; productId: string } | { kind: "consulting" } | { kind:"compatibility"; path:CompatibilityPath };
const PRODUCT_ID = /^[a-z0-9][a-z0-9-]{0,79}$/;
const PROFILE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function parseEntryDestination(value: unknown): EntryDestination | null {
  if (typeof value !== "string" || value.length > 128 || /[\s\x00-\x1f\x7f]/.test(value)) return null;
  if (value === "/ai-consulting") return { kind: "consulting" };
  const compatibilityPath=COMPATIBILITY_PATHS.find(path=>path===value);
  if(compatibilityPath) return {kind:"compatibility",path:compatibilityPath};
  const match = /^\/checkout\/([a-z0-9][a-z0-9-]{0,79})$/.exec(value);
  return match ? { kind: "product", productId: match[1] } : null;
}
export function buildEntryReturnPath(destination: EntryDestination, profileId: string): string {
  if (!PROFILE_ID.test(profileId)) throw new Error("PROFILE_REQUIRED");
  if (destination.kind === "consulting") return "/ai-consulting?entryProfileId=" + encodeURIComponent(profileId);
  if (destination.kind === "compatibility" && COMPATIBILITY_PATHS.includes(destination.path)) return destination.path;
  if (destination.kind !== "product" || !PRODUCT_ID.test(destination.productId)) throw new Error("INVALID_DESTINATION");
  return "/checkout/" + destination.productId + "?profileId=" + encodeURIComponent(profileId);
}

/** Safe My Page entry for canonical product, plain consulting or an exact compatibility form. */
export function buildEntryProfileHref(destination: EntryDestination): string {
  const target = destination.kind === "consulting" ? "/ai-consulting" : destination.kind==="compatibility"?destination.path:"/checkout/" + destination.productId;
  if (!parseEntryDestination(target)) throw new Error("INVALID_DESTINATION");
  return "/mypage?entryReturnTo=" + target;
}

/** Exact purchase preview return paths only. No birth or authentication token in URLs. */
export function getConversionResumeProduct(value:unknown):"wealth"|"money-shared-finance"|null{
 if(value==="/internal/purchase-conversion/wealth?view=resume")return "wealth";
 if(value==="/internal/purchase-conversion/wealth?product=money-shared-finance&view=resume")return "money-shared-finance";
 return null;
}
/** Shape parser only; public route integration must separately verify canonical product and readiness. */
export function getPublicConversionResumeProduct(value:unknown):string|null{
 if(typeof value!=="string"||value.length>128)return null;
 return /^\/paid-analysis\/([a-z0-9][a-z0-9-]{0,79})\/preview\/resume$/.exec(value)?.[1]??null;
}
/** Exact public compatibility continuation. Product slug only, no personal information. */
export function getCompatibilityGuestResumeSlug(value:unknown):string|null{
 if(typeof value!=="string")return null;
 return /^\/special-analysis\/compatibility\/guide\/(romantic|workplace|friend|business|parent-child|siblings|other-family)\/resume$/.exec(value)?.[1]??null;
}
/** Strict continuation allowlist, no birth information or arbitrary query strings. */
export function getCustomerContinuation(value:unknown):string|null {
  if(typeof value!=="string" || value.length>240 || /[\s%\\#\x00-\x1f\x7f]/.test(value)) return null;
  if(getConversionResumeProduct(value)||getPublicConversionResumeProduct(value)||getCompatibilityGuestResumeSlug(value)||parseEntryDestination(value)) return value;
  const checkout=/^(\/checkout\/[a-z0-9][a-z0-9-]{0,79})\?profileId=([0-9a-f-]+)$/i.exec(value);
  if(checkout && parseEntryDestination(checkout[1]) && PROFILE_ID.test(checkout[2])) return value;
  const conversion=/^\/checkout\/(wealth|money-shared-finance)\?profileId=([0-9a-f-]+)&source=conversion$/.exec(value);
  if(conversion&&PROFILE_ID.test(conversion[2]))return value;
  const consulting=/^\/ai-consulting\?entryProfileId=([0-9a-f-]+)$/i.exec(value);
  if(consulting && PROFILE_ID.test(consulting[1])) return value;
  const mypage="/mypage?entryReturnTo=";
  if(value.startsWith(mypage) && parseEntryDestination(value.slice(mypage.length))) return value;
  return null;
}
export function buildCustomerAccountHref(returnTo:string):string {
  const target=getCustomerContinuation(returnTo);
  return target?"/account?entryReturnTo="+encodeURIComponent(target):"/account";
}
export function getCustomerProfileLoginHref(entryReturnTo:unknown):string {
  const destination=parseEntryDestination(entryReturnTo);
  return destination?"/auth/login?returnTo="+encodeURIComponent(buildEntryProfileHref(destination)):"/auth/login?returnTo=/mypage&origin=guest-navigation";
}

/** Only the two conversion TEST journeys may use the optional NICE recovery.
 * Reuse the existing strict customer continuation parser; never a generic URL. */
export function getConversionNiceContinuation(value:unknown):{productId:"wealth"|"money-shared-finance";path:string}|null {
 const path=getCustomerContinuation(value);if(!path)return null;
 const resume=getConversionResumeProduct(path);
 if(resume)return {productId:resume,path};
 const checkout=/^\/checkout\/(wealth|money-shared-finance)\?profileId=([0-9a-f-]+)&source=conversion$/.exec(path);
 if(!checkout||!PROFILE_ID.test(checkout[2]))return null;
 return {productId:checkout[1] as "wealth"|"money-shared-finance",path};
}

/** Canonical single-profile checkout candidate. Never grants access; server
 * must validate canonical product, account and public conversion readiness. */
export function getPublicConversionNiceContinuation(value:unknown):{productId:string;profileId:string;path:string}|null{
 const path=getCustomerContinuation(value);if(!path)return null;
 const match=/^\/checkout\/([a-z0-9][a-z0-9-]{0,79})\?profileId=([0-9a-f-]+)$/.exec(path);
 return match&&PROFILE_ID.test(match[2])?{productId:match[1],profileId:match[2],path}:null;
}
