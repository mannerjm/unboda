import { makeWebhookHandlers } from "../../../../automation/social/instagram-dm-pilot/webhook.mjs";
import { captureEnrollment } from "../../../../automation/social/instagram-dm-pilot/enrollment.mjs";
import { dispatchEnrolledPilot } from "../../../../automation/social/instagram-dm-pilot/enrolled-dispatch.mjs";
import { dispatchPublicCampaign, selectInstagramDispatchMode } from "../../../../automation/social/instagram-dm-pilot/public-campaign-dispatch.mjs";
import { createPublicCampaignDb } from "../../../../automation/social/instagram-dm-pilot/public-campaign-db.mjs";
import { createAdminClient } from "@/app/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const rpc = (name, args) => createAdminClient().rpc(name, args);
const db = {
  async enrollment() {
    const {data,error}=await createAdminClient().from("instagram_dm_pilot_enrollment")
      .select("expected_username,tester_id,comment_id,media_id,challenge_sha256,expires_at,dm_at,comment_at")
      .eq("singleton",true).maybeSingle();
    if(error)throw Error("enrollment read failed");
    return data;
  },
  async claim(args) {
    const {data,error}=await rpc("ig_dm_enrolled_pilot_claim",args);
    return !error&&data===true;
  },
  async finish(args) {
    const {data,error}=await rpc("ig_dm_enrolled_pilot_finish",args);
    return !error&&data===true;
  }
};
const handlers = makeWebhookHandlers(
  () => process.env,
  (counts) => console.info("IG_WEBHOOK_RECEIVE_ONLY", counts),
  async (payload) => {
    const mode=selectInstagramDispatchMode(process.env);
    if(mode==="locked") {
      console.info("IG_PUBLIC_CAMPAIGN_DISPATCH",{stage:"gate",result:"configuration_locked"});
      return;
    }
    if(mode==="public") {
      await dispatchPublicCampaign(payload,process.env,createPublicCampaignDb(createAdminClient()),
        {audit:(flags)=>console.info("IG_PUBLIC_CAMPAIGN_DISPATCH",flags)});
      return;
    }
    await captureEnrollment(payload,process.env,rpc,(flags)=>console.info("IG_PILOT_ENROLLMENT",flags));
    await dispatchEnrolledPilot(payload,process.env,db,{audit:(flags)=>console.info("IG_ENROLLED_PILOT_DISPATCH",flags)});
  }
);
export const GET = handlers.GET;
export const POST = handlers.POST;
