import { makeWebhookHandlers } from "../../../../automation/social/instagram-dm-pilot/webhook.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const handlers = makeWebhookHandlers(() => process.env, (counts) => console.info("IG_WEBHOOK_RECEIVE_ONLY", counts));
export const GET = handlers.GET;
export const POST = handlers.POST;
