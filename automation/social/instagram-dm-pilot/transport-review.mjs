// Review-only transport. No route imports this module; no default network client.
// API contract candidate for Unified Login. Actual token scopes and recipient IDs
// must be validated with the operator before a live client is bound.
import {isId} from "./core.mjs";
const FIRST_PREFIX="운보다입니다. 댓글 감사합니다! 영상에서 다룬 유료 분석 상품 안내를 원하시면 '확인 ";
const FIRST_SUFFIX="'라고 답장해 주세요. 원하지 않으시면 답장하지 않으셔도 됩니다.";
const LINK_PREFIX="요청하신 운보다 유료 분석 상품의 상세 안내입니다. 가격과 내용을 확인하신 후 이용 여부를 선택해 주세요.\n";
const fail=reason=>({ok:false,reason});
export async function dispatchClaimed({mode,token,accountId,verified,stage,plan,testerId,recipientId,claim,finish,request}) {
  if(mode!=="pilot"||verified?.accountMatched!==true||verified?.sendPermissionVerified!==true||
    verified.accountId!==accountId||verified.host!=="graph.facebook.com"||verified.version!=="v27.0"||
    !isId(accountId)||!isId(testerId)||!isId(recipientId)||accountId===testerId||accountId===recipientId||
    typeof token!=="string"||token.length<20||typeof claim!=="function"||typeof finish!=="function"||
    typeof request!=="function"||!isId(plan?.commentId))return fail("locked");
  let recipient,text;
  if(stage==="first"){
    if(plan.commenterId!==testerId||!isId(plan.mediaId)||plan.productId!=="money-saving-discipline"||
       !/^[A-Z0-9]{6,12}$/.test(plan.replyCode)||plan.firstText!==FIRST_PREFIX+plan.replyCode+FIRST_SUFFIX)
      return fail("invalid_first");
    recipient={comment_id:plan.commentId};text=plan.firstText;
  }else if(stage==="link"){
    if(plan.recipientId!==recipientId||typeof plan.text!=="string"||
      !/^https:\/\/unboda\.kr\/paid-analysis\/money-saving-discipline\?utm_source=instagram&utm_medium=dm&utm_campaign=reel_[0-9]{5,30}$/.test(plan.text.slice(LINK_PREFIX.length))||
      !plan.text.startsWith(LINK_PREFIX))return fail("invalid_link");
    recipient={id:recipientId};text=plan.text;
  }else return fail("invalid_stage");
  try{if(await claim({stage,plan})!==true)return fail("claim_denied");}catch{return fail("claim_failed");}
  let confirmation=null;
  try{
    const response=await request(new URL("https://graph.facebook.com/v27.0/"+accountId+"/messages"),{
      method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
      redirect:"error",cache:"no-store",signal:AbortSignal.timeout(7000),
      body:JSON.stringify({recipient,message:{text}})
    });
    if(response.ok){
      const data=await response.json();
      if(data?.recipient_id===recipientId&&typeof data.message_id==="string"&&data.message_id.length>0&&data.message_id.length<=512)
        confirmation={recipientId,messageId:data.message_id};
    }
  }catch{/* One attempt only; a lost response is uncertain, never retry. */}
  try{
    if(await finish({stage,commentId:plan.commentId,confirmed:!!confirmation,...(confirmation??{})})!==true)
      return fail("finish_uncertain");
  }catch{return fail("finish_uncertain");}
  return confirmation?{ok:true,reason:"confirmed"}:fail("send_uncertain");
}
