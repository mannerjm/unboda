import { makeWebhookHandlers } from "../../../../automation/social/instagram-dm-pilot/webhook.mjs";

import { captureEnrollment } from "../../../../automation/social/instagram-dm-pilot/enrollment.mjs";
import { createAdminClient } from "@/app/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const handlers = makeWebhookHandlers(
  () => process.env,
  (counts) => console.info("IG_WEBHOOK_RECEIVE_ONLY", counts),
  (payload) => captureEnrollment(payload, process.env,
    (name, args) => createAdminClient().rpc(name, args),
    (flags) => console.info("IG_PILOT_ENROLLMENT", flags))
);
export const GET = handlers.GET;
export const POST = handlers.POST;
