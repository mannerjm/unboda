import {request as httpsRequest} from "node:https";
import {createHmac} from "node:crypto";
const APP_ID="1517285390370088";
const VERSION="v27.0";
const EXPECTED_ACCOUNT="17841436588126954";
const SAFE_TYPES=new Set(["USER","PAGE","SYSTEM_USER","APP","CLIENT"]);
const allowedHosts=new Set(["graph.facebook.com","graph.instagram.com"]);
// Direct HTTPS avoids framework fetch tracing of debug_token query strings.
// Never expose provider error messages, request URLs, headers or raw responses.
export function getGraphJson(url,bearer){
  if(url.protocol!=="https:"||!allowedHosts.has(url.hostname)||url.port||url.username||url.password)return Promise.resolve(null);
  return new Promise(resolve=>{
    const req=httpsRequest(url,{method:"GET",headers:{Authorization:"Bearer "+bearer,Accept:"application/json"}},res=>{
      if(res.statusCode!==200){res.resume();resolve(null);return;}
      let n=0;const chunks=[];
      res.on("data",chunk=>{n+=chunk.length;if(n>65536){res.destroy();resolve(null);}else chunks.push(chunk);});
      res.on("error",()=>resolve(null));
      res.on("end",()=>{try{resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));}catch{resolve(null);}});
    });
    const deadline=setTimeout(()=>{req.destroy();resolve(null);},7000);
    req.on("close",()=>clearTimeout(deadline));
    req.on("error",()=>resolve(null));req.end();
  });
}
export async function inspectToken(env,read=getGraphJson){
  const token=env.META_IG_ACCESS_TOKEN,secret=env.META_IG_APP_SECRET,account=env.META_IG_ACCOUNT_ID;
  if(env.META_IG_DM_MODE!=="receive_only"||typeof token!=="string"||token.length<20||typeof secret!=="string"||secret.length<16||account!==EXPECTED_ACCOUNT)return {status:"not_configured",dispatch:"disabled"};
  try{
    const debug=new URL("https://graph.facebook.com/"+VERSION+"/debug_token");
    debug.searchParams.set("input_token",token);
    const data=(await read(debug,APP_ID+"|"+secret))?.data;
    if(!data||data.is_valid!==true||String(data.app_id)!==APP_ID)return {status:"token_unverified",dispatch:"disabled"};
    const scopes=Array.isArray(data.scopes)?data.scopes:[];
    const unified={basic:scopes.includes("instagram_basic"),comments:scopes.includes("instagram_manage_comments"),messages:scopes.includes("instagram_manage_messages")};
    const instagram={basic:scopes.includes("instagram_business_basic"),comments:scopes.includes("instagram_business_manage_comments"),messages:scopes.includes("instagram_business_manage_messages")};
    const host=Object.values(unified).every(Boolean)?"graph.facebook.com":Object.values(instagram).every(Boolean)?"graph.instagram.com":null;
    let accountMatched=false;
    if(host){
      const url=new URL("https://"+host+"/"+VERSION+"/"+account);
      url.searchParams.set("fields","id");
      if(host==="graph.facebook.com")url.searchParams.set("appsecret_proof",createHmac("sha256",secret).update(token).digest("hex"));
      accountMatched=(await read(url,token))?.id===account;
    }
    return {status:accountMatched?"account_verified":"account_unverified",tokenValid:true,appMatched:true,tokenType:SAFE_TYPES.has(data.type)?data.type:"UNKNOWN",scopeChecks:{unified,instagram},host,accountMatched,dispatch:"disabled",actualSendVerified:false};
  }catch{return {status:"probe_failed",dispatch:"disabled"};}
}
