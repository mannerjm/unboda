import {createHmac} from 'node:crypto';
const ACCOUNT='17841436588126954', APP='1517285390370088';
const ID=/^\d{5,30}$/;
const CODE=/^[A-Za-z0-9_-]{5,32}$/;
// Read only. A supplied shortcode must resolve through the owned account media edge.
export async function inspectCommentPath(env,{shortcode,pageId}={}, {read,verify}){
  const out={status:'unverified',dispatch:'disabled',media:'not_checked',comments:'not_checked',testComment:'not_checked',page:'not_checked',pageApp:'not_checked'};
  if(!CODE.test(shortcode||'') || (pageId!=null&&!ID.test(pageId)))return {...out,status:'invalid_target'};
  if(env.META_IG_DM_MODE!=='receive_only'||env.META_IG_ACCOUNT_ID!==ACCOUNT||typeof env.META_IG_ACCESS_TOKEN!=='string'||typeof env.META_IG_APP_SECRET!=='string')return {...out,status:'not_configured'};
  try{
    const v=await verify(env,read);
    if(v?.status!=='account_verified'||v.tokenValid!==true||v.appMatched!==true||v.accountMatched!==true||v.tokenType!=='SYSTEM_USER'||v.host!=='graph.facebook.com'||v.scopeChecks?.unified?.comments!==true)return {...out,status:'token_unverified'};
    const token=env.META_IG_ACCESS_TOKEN;
    const get=(path,params)=>{const u=new URL('https://graph.facebook.com/v27.0/'+path);for(const [k,val] of Object.entries(params))u.searchParams.set(k,val);u.searchParams.set('appsecret_proof',createHmac('sha256',env.META_IG_APP_SECRET).update(token).digest('hex'));return read(u,token);};
    // The November 30 test post may be older than the first 25 media.
    // Follow only bounded opaque cursors, never provider-supplied next URLs.
    let match=null,after=null;const seen=new Set();let scanned=0;
    for(let i=0;i<5;i++){
      const media=await get(ACCOUNT+'/media',{fields:'id,permalink',limit:'50',...(after?{after}:{})});
      if(!Array.isArray(media?.data)){out.media='unreadable';break;}
      scanned+=media.data.length;
      match=media.data.find(m=>{try{const u=new URL(m.permalink);return u.protocol==='https:'&&['www.instagram.com','instagram.com'].includes(u.hostname)&&['p','reel','tv'].includes(u.pathname.split('/')[1])&&u.pathname.split('/')[2]===shortcode&&ID.test(m.id);}catch{return false;}});
      if(match){out.media='owned_target_found';break;}
      out.media='not_found_in_scanned_media';
      if(!media.paging?.next)break;
      const cursor=media.paging?.cursors?.after;
      if(typeof cursor!=='string'||cursor.length>2048||!cursor||seen.has(cursor)){out.media='pagination_incomplete';break;}
      seen.add(cursor);after=cursor;
      if(i===4)out.media='pagination_limit_reached';
    }
    out.mediaScanned=scanned;
    if(match){const c=await get(match.id+'/comments',{fields:'id,from,text,timestamp',limit:'50'});
      if(!Array.isArray(c?.data))out.comments='unreadable';
      else{out.comments='readable';out.testComment=c.data.some(x=>String(x.from?.username||x.username||'').toLowerCase()==='unboda_test'&&x.text==='재물운'&&Date.parse(x.timestamp)>=Date.parse('2026-12-13T12:05:00+09:00')&&Date.parse(x.timestamp)<Date.parse('2026-12-13T12:08:00+09:00'))?'found':'not_found_in_first_50';}
    }
    if(pageId){const page=await get(pageId,{fields:'instagram_business_account{id}'});out.page=page?.instagram_business_account?.id===ACCOUNT?'matched':'unverified';if(out.page==='matched'){const apps=await get(pageId+'/subscribed_apps',{fields:'id,subscribed_fields',limit:'50'});if(!Array.isArray(apps?.data))out.pageApp='unreadable';else{const app=apps.data.find(a=>a.id===APP);out.pageApp=app?'matched':'not_found_in_first_50';if(app)out.pageMessages=Array.isArray(app.subscribed_fields)?app.subscribed_fields.includes('messages'):null;}}}
    return {...out,status:'read_attempt_completed'};
  }catch{return {...out,status:'probe_failed'};}
}
