// Exact V3 one-shot provider draft handoff. No public publishing or DM.
const BRAND="7377653",USER="5729495",ORIGIN="https://app.metricool.com";
const SHA="b2c75f4c1aeae6250c3d0452705bd011d8e2191fa757761b489174566c1f0329";
const stop=code=>{throw Error(code)};
const need=(x,code)=>{if(!x)stop(code)};
const id=x=>typeof x==="number"?Number.isSafeInteger(x)&&x>0:typeof x==="string"&&/^[1-9][0-9]{0,14}$/.test(x);
const list=x=>Array.isArray(x)?x:Array.isArray(x?.data)?x.data:Array.isArray(x?.posts)?x.posts:null;
const utcToKst=x=>new Date(x+9*3600000).toISOString().slice(0,19);
function url(path,params={}){
 const u=new URL(path,ORIGIN);
 for(const [k,v] of Object.entries({userId:USER,blogId:BRAND,...params}))u.searchParams.set(k,v);
 return u;
}
function match(p,caption){
 return typeof p?.text==="string"&&(p.text===caption||p.text.includes("돈 잘 벌어도 왜 안 모일까?"))||
  JSON.stringify(p?.media??[]).includes("teacher-v3-01")||JSON.stringify(p?.media??[]).includes(SHA);
}
export function validateDraftAuthorization(a){
 const p=a?.publicationPreparation,d=p?.draftOnlyAuthorization;
 need(a?.episodeId==="teacher-v3-01"&&a?.artifact?.sha256===SHA&&a?.artifact?.bytes===3079571&&
 a?.gates?.ownerAudioVisualApproval==="approved_by_owner"&&a?.gates?.commercialRights==="evidence_verified_for_declared_components"&&
 a.active===false&&a.publicationAllowed===false&&a.dmAllowed===false&&p?.brandId===BRAND&&p.account==="unboda.kr"&&
 p.network==="instagram"&&p.format==="REEL"&&p.firstPilotCount===1&&p.aiGenerated===true&&p.mediaTransferAuthorized===true&&
 p.publicationAuthorized===false&&p.schedulerRequestCreated===false&&p.dmAllowed===false&&
 p.idempotencyKey==="instagram:"+SHA&&p.source?.sha256===SHA&&p.source?.bytes===3079571&&p.source?.publicUrl===null&&
 d?.count===1&&d.sourceSha256===SHA&&d.network==="instagram"&&d.account==="unboda.kr"&&d.draft===true&&d.autoPublish===false&&d.publicationAuthorized===false&&d.dmAllowed===false&&
 typeof p.caption==="string"&&p.caption.startsWith("돈 잘 벌어도 왜 안 모일까?")&&p.caption.endsWith("AI 생성 영상"),"DRAFT_AUTHORIZATION_INVALID");
 return p;
}
export async function createOneDraft({approval,token,claimSource,claimSlot,verifySource,fetcher=fetch,now=Date.now(),audit=()=>{}}={}){
 const p=validateDraftAuthorization(approval);
 need(typeof token==="string"&&token.length>20&&typeof claimSource==="function"&&typeof claimSlot==="function"&&typeof verifySource==="function","DRAFT_CREDENTIALS_OR_CLAIMS_MISSING");
 need(Number.isFinite(now),"INVALID_TIME");
 // Placeholder only, not a schedule. Future KST noon 7 days from now.
 const slotMs=Math.floor((now+9*3600000)/86400000)*86400000+7*86400000+3*3600000;
 const slotUtc=new Date(slotMs).toISOString(),dateTime=utcToKst(slotMs);
 const args={brandId:BRAND,network:"instagram",slotUtc,sourceSha256:SHA,sourceTag:"teacher-v3-01"};
 const request=async(u,method="GET",body,ms=20000)=>{
  const r=await fetcher(u.toString(),{method,redirect:"error",cache:"no-store",signal:AbortSignal.timeout(ms),headers:{"X-Mc-Auth":token,Accept:"application/json",...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
  need(r.ok,"METRICOOL_HTTP_"+r.status+"_STOP_NO_RETRY");
  return r;
 };
 const posts=list(await (await request(url("/api/v2/scheduler/posts",{start:utcToKst(now-8*86400000),end:utcToKst(now+15*86400000),timezone:"Asia/Seoul"}))).json());
 need(posts&&posts.length<1000,"PLANNER_READ_UNVERIFIED");
 need(!posts.some(x=>match(x,p.caption)),"MATCHING_POST_EXISTS_NO_RETRY");
 need(!posts.some(x=>x?.publicationDate?.dateTime===dateTime&&x.providers?.some(y=>y.network==="instagram")),"PLACEHOLDER_SLOT_OCCUPIED");
 // This is the same original hash and slot namespace used by live legacy worker.
 const source=await claimSource(args);need(source?.state==="FIRST_ORIGINAL_CLAIM_GRANTED","SOURCE_CLAIM_EXISTS_OR_UNCERTAIN_NO_RETRY");
 const slot=await claimSlot(args);need(slot?.state==="FIRST_ATOMIC_CLAIM_GRANTED","SLOT_CLAIM_EXISTS_OR_UNCERTAIN_NO_RETRY");
 audit({state:"V3_SOURCE_AND_SLOT_CLAIMS_RESERVED",sourceSha256:SHA,slotUtc});
 const signed=await verifySource();
 need(signed instanceof URL&&signed.origin==="https://xdiitqyysmhicjcytckm.supabase.co"&&signed.pathname==="/storage/v1/object/sign/unboda-social-private-review/teacher-recovery/teacher-v3-01.mp4"&&!!signed.searchParams.get("token"),"SCOPED_SOURCE_INVALID");
 const n=await request(url("/api/actions/normalize/image/url",{url:signed.toString(),folder:"PLANNER"}),"GET",undefined,90000);
 const raw=await n.text();need(raw.length<4096,"NORMALIZATION_RESPONSE_INVALID_NO_RETRY");
 let data;try{data=JSON.parse(raw)}catch{data=raw.trim()}
 const media=typeof data==="string"?data:data?.mediaId??data?.data?.mediaId??data?.id??data?.data?.id??data?.url??data?.data?.url;
 let ref;
 if(typeof media==="string"&&media.startsWith("https://")){
  const u=new URL(media);
  need(!u.username&&!u.password&&!u.hash&&u.origin!==signed.origin&&!u.searchParams.has("token")&&u.href!==signed.href,"NORMALIZED_REFERENCE_NOT_DURABLE_NO_RETRY");
  ref=media;
 }else{
  need((typeof media==="string"||typeof media==="number")&&/^[A-Za-z0-9_-]{4,180}$/.test(String(media)),"NORMALIZED_REFERENCE_INVALID_NO_RETRY");
  ref={mediaId:String(media)};
 }
 audit({state:"V3_MEDIA_NORMALIZED_ONCE",sourceSha256:SHA});
 const body={publicationDate:{dateTime,timezone:"Asia/Seoul"},text:p.caption,providers:[{network:"instagram"}],media:[ref],draft:true,autoPublish:false,saveExternalMediaFiles:true,instagramData:{type:"REEL",autoPublish:false,showReelOnFeed:true,isAiGenerated:true}};
 const response=await (await request(url("/api/v2/scheduler/posts"),"POST",body)).json();
 const postId=response?.id??response?.data?.id;
 need(id(postId),"DRAFT_ID_UNVERIFIED_NO_RETRY");
 audit({state:"V3_DRAFT_WRITE_ACKNOWLEDGED",postId:String(postId),sourceSha256:SHA});
 const check=await (await request(url("/api/v2/scheduler/posts/"+String(postId)))).json();
 const v=check?.data??check;
 const exactMedia=typeof ref==="string"?m=>typeof m==="string"?m===ref:m?.url===ref:m=>typeof m==="object"&&String(m?.mediaId??m?.id??"")===ref.mediaId;
 need(String(v?.id)===String(postId)&&v?.providers?.length===1&&v.providers[0]?.network==="instagram","DRAFT_IDENTITY_UNVERIFIED_NO_RETRY");
 // No automatic deletion/second mutation on ambiguous provider response.
 need(v.draft===true&&v.autoPublish===false&&v.instagramData?.type==="REEL"&&v.instagramData?.isAiGenerated===true&&v.instagramData?.autoPublish!==true&&v.text===p.caption&&v.media?.length===1&&exactMedia(v.media[0]),"DRAFT_READBACK_UNVERIFIED_NO_RETRY");
 return {state:"V3_METRICOOL_DRAFT_VERIFIED",postId:String(postId),sourceSha256:SHA,draft:true,autoPublish:false,mediaAttached:true,actualInstagramPublication:false,dmAllowed:false};
}
