import { createHmac, timingSafeEqual } from "node:crypto";
import type { ResolvedAnalysisEditionForOrder } from "../analysisEditionForOrder";
import type { OrderRecord } from "../purchases/types";

export type DirectOrderExpectation = { userId: string; profileId: string; productId: string; amount: number; edition: ResolvedAnalysisEditionForOrder };
export type ConfirmedOrderExpectation = Omit<DirectOrderExpectation,"edition"> & { edition: {editionKey:string; inputSnapshot:unknown; referenceSnapshot:unknown}; context?:unknown };
const TTL = 15 * 60 * 1000;
export function getDirectConfirmationSecret(env: Record<string,string|undefined>): string | null {
  const key=env.DIRECT_PRODUCT_CONFIRMATION_SECRET;
  return typeof key==="string" && key.length>=32 ? key : null;
}
function canonical(value: unknown): string {
  if (Array.isArray(value)) return "["+value.map(canonical).join(",")+"]";
  if (value && typeof value==="object") {
    const obj=value as Record<string,unknown>;
    return "{"+Object.keys(obj).filter(k=>obj[k]!==undefined).sort().map(k=>JSON.stringify(k)+":"+canonical(obj[k])).join(",")+"}";
  }
  return JSON.stringify(value) ?? "null";
}
function mac(secret:string, expected:ConfirmedOrderExpectation, expires:number): string {
  return createHmac("sha256",secret).update(canonical({ purpose:"direct-product-v1", expires, expected })).digest("hex");
}
/** Opaque signature only: no birth data or unsalted profile fingerprints leave the server. */
export function issueDirectConfirmation(secret:string, expected:ConfirmedOrderExpectation, now=Date.now()): string {
  if(secret.length<32) throw new Error("DIRECT_CONFIRMATION_UNAVAILABLE");
  const expires=now+TTL;
  return expires+"."+mac(secret,expected,expires);
}
export function verifyDirectConfirmation(secret:string, token:unknown, expected:ConfirmedOrderExpectation, now=Date.now()): boolean {
  if(secret.length<32 || typeof token!=="string" || !/^\d{13}\.[0-9a-f]{64}$/.test(token)) return false;
  const [raw,sig]=token.split(".");
  const expires=Number(raw);
  if(!Number.isSafeInteger(expires)||expires<=now||expires>now+TTL) return false;
  return timingSafeEqual(Buffer.from(sig,"hex"),Buffer.from(mac(secret,expected,expires),"hex"));
}
export function matchesDirectEdition(expected: ConfirmedOrderExpectation, actual: ConfirmedOrderExpectation["edition"]): boolean {
  return expected.edition.editionKey===actual.editionKey
    && canonical(expected.edition.inputSnapshot)===canonical(actual.inputSnapshot)
    && canonical(expected.edition.referenceSnapshot)===canonical(actual.referenceSnapshot);
}
export function matchesDirectPendingOrder(expected:ConfirmedOrderExpectation, order:OrderRecord): boolean {
  return order.status==="pending" && order.paymentProvider==="toss"
    && order.userId===expected.userId && order.profileId===expected.profileId
    && order.productId===expected.productId && order.amount===expected.amount
    && order.analysisEditionKey===expected.edition.editionKey
    && canonical(order.analysisInputSnapshot)===canonical(expected.edition.inputSnapshot)
    && canonical(order.analysisReferenceSnapshot)===canonical(expected.edition.referenceSnapshot);
}
export class DirectOrderChangedError extends Error {
  constructor(){super("분석 대상 또는 주문 정보가 변경되었습니다. 결제 화면을 다시 확인해 주세요.");this.name="DirectOrderChangedError";}
}
