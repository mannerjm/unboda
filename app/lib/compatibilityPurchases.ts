import {assertNonConversionOrderAccount} from "./toss/reportOrderRail";
import { DirectOrderChangedError, matchesDirectEdition, matchesDirectPendingOrder, type ConfirmedOrderExpectation } from "./customerEntry/directOrderContract";
import type { PaymentStatus } from "./payment";
import { assertPaidPurchaseEligibility } from "./accounts/server";
import { buildAnalysisInputSnapshot } from "./analysisInputSnapshot";
import {
  buildCompatibilityPaidEditionKey,
  type CompatibilityPaidInputSnapshot,
} from "./compatibilityPaidAnalysis";
import type { ProfileDto } from "./profiles/types";
import { resolveLaunchPurchasableProduct } from "./purchases/products";
import {
  ActiveEditionOrderAlreadyPaidError,
  AlreadyOwnedError,
  AnalysisEditionUnavailableError,
  InvalidProductError,
  getActiveEntitlementForProfileEdition,
  recordTossConfirmationStarted,
} from "./purchases/server";
import type { OrderRecord } from "./purchases/types";
import { isCompatibilityPairProductId } from "./specialAnalysisProducts";
import { createAdminClient } from "./supabase/admin";

type OrderRow = {
  id: string;
  user_id: string;
  profile_id: string;
  product_id: string;
  amount: number;
  status: string;
  payment_provider: string | null;
  transaction_id: string | null;
  created_at: string;
  paid_at: string | null;
  analysis_edition_key: string | null;
  analysis_reference_snapshot: unknown;
  analysis_input_snapshot: unknown;
};

function toOrderRecord(row: OrderRow): OrderRecord {
  return {
    id: row.id,
    userId: row.user_id,
    profileId: row.profile_id,
    productId: row.product_id,
    amount: row.amount,
    status: row.status as PaymentStatus,
    paymentProvider: row.payment_provider,
    transactionId: row.transaction_id,
    createdAt: row.created_at,
    paidAt: row.paid_at,
    analysisEditionKey: row.analysis_edition_key,
    analysisReferenceSnapshot: row.analysis_reference_snapshot,
    analysisInputSnapshot: row.analysis_input_snapshot,
  };
}

async function getActiveCompatibilityOrder(input: {
  userId: string;
  profileId: string;
  productId: string;
  analysisEditionKey: string;
}): Promise<OrderRecord | null> {
  const { data, error } = await createAdminClient()
    .from("orders")
    .select("*")
    .eq("user_id", input.userId)
    .eq("profile_id", input.profileId)
    .eq("product_id", input.productId)
    .eq("analysis_edition_key", input.analysisEditionKey)
    .in("status", ["pending", "paid"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<OrderRow>();

  return error || !data ? null : toOrderRecord(data);
}

/**
 * Dedicated order boundary for paid compatibility. Raw partner birth inputs
 * are validated and converted before this function is called. The order keeps
 * only the derived pair snapshot in analysis_reference_snapshot; the ordinary
 * analysis_input_snapshot remains the user's own canonical profile snapshot so
 * existing purchase/reconciliation integrity checks continue to work.
 */
export async function createCompatibilityPendingOrder(input: {
  userId: string;
  profile: ProfileDto;
  snapshot: CompatibilityPaidInputSnapshot;
  paymentProvider?: string;
  directExpectation?: ConfirmedOrderExpectation;
}): Promise<OrderRecord> {
  assertNonConversionOrderAccount(input.userId);
  await assertPaidPurchaseEligibility(input.userId);

  const productId = input.snapshot.productId;
  if (!isCompatibilityPairProductId(productId)) {
    throw new InvalidProductError(productId);
  }
  const resolved = resolveLaunchPurchasableProduct(productId);
  if (!resolved.ok || resolved.productId !== productId) {
    throw new InvalidProductError(productId);
  }

  let analysisEditionKey: string;
  try {
    analysisEditionKey = buildCompatibilityPaidEditionKey(input.snapshot);
  } catch {
    throw new AnalysisEditionUnavailableError(productId);
  }

  if (await getActiveEntitlementForProfileEdition(
    input.userId,
    input.profile.id,
    productId,
    analysisEditionKey,
  )) {
    throw new AlreadyOwnedError(productId);
  }

  const analysisInputSnapshot = buildAnalysisInputSnapshot(input.profile);
  const direct=input.directExpectation;
  if(direct && (input.paymentProvider!=="toss" || direct.userId!==input.userId || direct.profileId!==input.profile.id || direct.productId!==productId || direct.amount!==resolved.amount || !matchesDirectEdition(direct,{editionKey:analysisEditionKey,inputSnapshot:analysisInputSnapshot,referenceSnapshot:input.snapshot}))) throw new DirectOrderChangedError();
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("orders")
    .insert({
      user_id: input.userId,
      profile_id: input.profile.id,
      product_id: productId,
      amount: resolved.amount,
      status: "pending" satisfies PaymentStatus,
      payment_provider: input.paymentProvider ?? "mock",
      analysis_edition_key: analysisEditionKey,
      analysis_reference_snapshot: input.snapshot,
      analysis_input_snapshot: analysisInputSnapshot,
    })
    .select("*")
    .single<OrderRow>();

  if (error?.code === "23505") {
    const existing = await getActiveCompatibilityOrder({
      userId: input.userId,
      profileId: input.profile.id,
      productId,
      analysisEditionKey,
    });
    if (existing?.status === "pending") {
      // Never send a stale pre-price-change amount to checkout.
      if (existing.amount !== resolved.amount) throw new DirectOrderChangedError();
      if(direct && !matchesDirectPendingOrder(direct,existing)) throw new DirectOrderChangedError();
      return existing;
    }
    if (existing?.status === "paid") throw new ActiveEditionOrderAlreadyPaidError(existing.id);
  }

  if (error || !data) {
    throw new Error(`궁합 주문 생성에 실패했습니다: ${error?.message ?? "unknown"}`);
  }

  const order = toOrderRecord(data);
  if (order.paymentProvider === "toss") {
    await recordTossConfirmationStarted(order);
  }
  return order;
}
