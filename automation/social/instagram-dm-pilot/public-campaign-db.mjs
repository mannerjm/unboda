// Server-side service-role adapter; only the explicitly gated webhook may dispatch.
const fields="account_id,media_id,job_id,artifact_sha256,product_id,keyword,landing_path,approved_at,published_at,verified_at,active";
export function createPublicCampaignDb(client) {
  const single=async query=>{
    const {data,error}=await query.maybeSingle();
    if(error)throw Error("public_campaign_read_failed");
    return data;
  };
  const call=async (name,args)=>{
    const {data,error}=await client.rpc(name,args);
    return !error&&data===true;
  };
  return {
    async enabled(keyId) {
      const row=await single(client.from("ig_dm_public_control").select("enabled,review_approved,hash_key_id").eq("singleton",true));
      return row?.enabled===true&&row.review_approved===true&&row.hash_key_id===keyId;
    },
    campaign(account,media) {
      return single(client.from("ig_dm_public_campaign").select(fields).eq("account_id",account).eq("media_id",media));
    },
    pending(account,recipientHash,challengeHash) {
      return single(client.from("ig_dm_public_delivery")
        .select("account_id,media_id,comment_id,recipient_hash,challenge_hash,state,sent_at")
        .eq("account_id",account).eq("recipient_hash",recipientHash).eq("challenge_hash",challengeHash).eq("state","waiting_reply"));
    },
    optOut(args) {return call("ig_dm_public_opt_out_record",args);},
    claim(args) {return call("ig_dm_public_claim",args);},
    canSend(args) {return call("ig_dm_public_can_send",args);},
    finish(args) {return call("ig_dm_public_finish",args);},
    async recordInactive(row) {
      // Only canonical, internally verified receipt fields. Never allow active to be written.
      const safe={
        account_id:row.account_id,media_id:row.media_id,job_id:row.job_id,artifact_sha256:row.artifact_sha256,
        product_id:row.product_id,keyword:row.keyword,landing_path:row.landing_path,
        approved_at:row.approved_at,published_at:row.published_at,verified_at:row.verified_at
      };
      const matches=r=>r&&r.active===false&&Object.keys(safe).every(k=>
        k.endsWith("_at")?Number.isFinite(Date.parse(r[k]))&&Date.parse(r[k])===Date.parse(safe[k]):r[k]===safe[k]);
      const existing=await this.campaign(row.account_id,row.media_id);
      // verified_at of a previously successful registration is fixed; never overwrite it.
      if(existing) {
        const previous={...safe,verified_at:existing.verified_at};
        return existing.active===false&&Object.keys(previous).every(k=>k.endsWith("_at")?
          Number.isFinite(Date.parse(existing[k]))&&Date.parse(existing[k])===Date.parse(previous[k]):existing[k]===previous[k]);
      }
      try {await client.from("ig_dm_public_campaign").insert(safe);}catch{/* ambiguous result: only read back, never retry */}
      return !!matches(await this.campaign(row.account_id,row.media_id));
    }
  };
}
