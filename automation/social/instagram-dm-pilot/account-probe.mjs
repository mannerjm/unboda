// Read-only account binding probe; not exposed as a route and never invoked automatically.
// Unified login may issue different token types. A successful account lookup is NOT send authorization.
export async function probeAccount({token,accountId,host,version="v27.0"},request=fetch){
  if(typeof token!=="string"||token.length<20||typeof accountId!=="string"||!/^\d{5,30}$/.test(accountId)||!["graph.facebook.com","graph.instagram.com"].includes(host)||version!=="v27.0")return {ok:false,reason:"invalid_config"};
  try{
    const url=new URL("https://"+host+"/"+version+"/"+accountId);
    url.searchParams.set("fields","id");
    const response=await request(url,{method:"GET",headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(7000)});
    if(!response.ok)return {ok:false,reason:"graph_rejected",status:response.status};
    const value=await response.json();
    if(value?.id!==accountId)return {ok:false,reason:"account_mismatch"};
    return {ok:true,accountMatched:true,sendPermissionVerified:false};
  }catch{return {ok:false,reason:"request_failed"};}
}
