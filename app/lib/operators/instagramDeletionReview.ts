import "server-only";
import { requireOperator } from "@/app/lib/operators/server";
import { isFinancialMfaVerified } from "@/app/lib/operators/financialMfa";
import { createAdminClient } from "@/app/lib/supabase/admin";
import { makeDeletionRequestRepository } from "../../../automation/social/instagram-dm-pilot/deletion-request-db.mjs";
import { makeDeletionReviewHandler } from "../../../automation/social/instagram-dm-pilot/deletion-request-review.mjs";

type CaseActor = { ticketId: string; operatorId: string; authUserId: string };
type Result = { state: string; challenge?: string; expiresAt?: string } | null;
type Repository = {
  issue(input: CaseActor): Promise<Result>;
  status(input: CaseActor): Promise<Result>;
  execute(input: CaseActor): Promise<Result>;
};

/** Unwired server adapter. The dedicated repository must provide atomic
 * authorization/ticket/proof checks and existing operator audit writes.
 * Do not substitute an unrestricted service-role RPC or expose a route
 * until that repository and the receive-only proof path are verified.
 */
export function makeInstagramDeletionOperatorReview(repository: Repository) {
  const approvers = (process.env.META_IG_DELETION_APPROVER_IDS ?? "")
    .split(",").map((value) => value.trim()).filter(Boolean);
  const handler = makeDeletionReviewHandler({
    enabled: process.env.META_IG_DELETION_OPERATOR_MODE === "review_enabled",
    origin: "https://unboda.kr",
    approvers,
    async authorize() {
      const operator = await requireOperator();
      return { ...operator, mfa: await isFinancialMfaVerified() };
    },
    async readTicket(ticketId: string) {
      const { data, error } = await createAdminClient().from("support_requests")
        .select("id,category,status,order_id").eq("id", ticketId).maybeSingle();
      if (error) throw new Error("IG_DELETION_CASE_LOOKUP_FAILED");
      return data;
    },
    repository,
  });
  return async (request: Request) => {
    const result = await handler(request);
    return Response.json(result.body, { status: result.status, headers: {
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
    } });
  };
}

/** Composition only; no deployed route, credentials, or new database grants. */
export function makeInstagramDeletionReviewFromTrustedRpc(
  rpc: (name: string, args: Record<string, unknown>) => Promise<{data: unknown; error?: unknown}>,
) {
  return makeInstagramDeletionOperatorReview(makeDeletionRequestRepository(rpc));
}
