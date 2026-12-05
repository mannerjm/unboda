import {createAdminClient} from "../supabase/admin";
import {listUserPaidAnalysisSummaries} from "../paidReports/server";
import {getActiveProfile} from "../profiles/activeServer";
import {getProfileFingerprint} from "../freeAnalysisResults/server";
import {isProfileId,type ProfileDto} from "../profiles/types";
import {buildStorePersonalCard,type StorePersonalCard,type StoreCreditLot} from "./storePersonalization";

/** Only called with authenticated user and server-owned active profile. Read-only.
 * Do not call getAiConsultingCreditBalance here: that function expires lots and writes the ledger.
 * Purchased lot indication is not a balance or authority to use credits.
 */
export async function loadStorePersonalCard(userId:string,profile:ProfileDto,kind:string,freeStatus?:string):Promise<StorePersonalCard|null>{
  if(!isProfileId(userId)||!isProfileId(profile.id))return null;
  const client=createAdminClient();
  const profileId=profile.id;
  const [paid,history,lots]=await Promise.allSettled([
    listUserPaidAnalysisSummaries(userId),
    client.from("ai_consulting_messages").select("id",{count:"exact",head:true}).eq("user_id",userId).eq("profile_id",profileId).eq("role","assistant"),
    client.from("ai_credit_lots").select("profile_id,purchased_quantity,consumed_quantity,held_quantity,refunded_quantity,expired_quantity,expires_at").eq("user_id",userId).eq("profile_id",profileId),
  ]);
  // Selection can change from a second tab while reads are in flight. Do not render old profile data.
  const latest=await getActiveProfile(userId);
  if(!latest||latest.id!==profileId||getProfileFingerprint(latest)!==getProfileFingerprint(profile))return null;
  const incomplete=paid.status==="rejected"||history.status==="rejected"||Boolean(history.status==="fulfilled"&&history.value.error)||lots.status==="rejected"||Boolean(lots.status==="fulfilled"&&lots.value.error);
  return buildStorePersonalCard({kind,profileId,profileLabel:latest.label,freeStatus,signals:{
    paid:paid.status==="fulfilled"?paid.value:[],
    historyProfileId:history.status==="fulfilled"&&!history.value.error&&(history.value.count??0)>0?profileId:null,
    lots:lots.status==="fulfilled"&&!lots.value.error?(lots.value.data??[]) as StoreCreditLot[]:[],
    now:Date.now(),lookupIncomplete:incomplete,
  }});
}
