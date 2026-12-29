function clean(s){return typeof s==="string"?s.normalize("NFKC").trim().replace(/\s+/g," "):""}

function isId(s){return typeof s==="string"&&/^[0-9]{5,30}$/.test(s)}

function fresh(t,now,windowMs){const n=Number(t);const ms=n<1e12?n*1000:n;return Number.isFinite(ms)&&ms>0&&ms<=now+60000&&now-ms<=windowMs}

function planComment({accountId,entry,change,campaign,products,testers,now}){
 const v=change?.value;
 if(entry?.id!==accountId||change?.field!=="comments"||!isId(v?.id)||!isId(v?.from?.id)||!isId(v?.media?.id)||v.parent_id||v.from.id===accountId||!testers.includes(v.from.id)||!fresh(entry.time,now,3600000))return null;
 if(!campaign||campaign.active!==true||campaign.media_id!==v.media.id||!isId(campaign.media_id)||!/^[-a-z0-9]{3,80}$/.test(campaign.product_id)||!/^[A-Z0-9]{6,12}$/.test(campaign.reply_code)||clean(v.text)!==clean(campaign.keyword)||!clean(campaign.keyword))return null;
 const product=products.find(p=>p.id===campaign.product_id);
 if(!product||!/^\/(?:paid-analysis\/[-a-z0-9]+|special-analysis\/compatibility\/[-a-z0-9]+)$/.test(product.landingPath))return null;
 return {commentId:v.id,mediaId:v.media.id,commenterId:v.from.id,replyCode:campaign.reply_code,productId:product.id,link:"https://unboda.kr"+product.landingPath+"?utm_source=instagram&utm_medium=dm&utm_campaign=reel_"+v.media.id,firstText:"운보다입니다. 댓글 감사합니다! 영상에서 다룬 유료 분석 상품 안내를 원하시면 '확인 "+campaign.reply_code+"'라고 답장해 주세요. 원하지 않으시면 답장하지 않으셔도 됩니다."}
}

function planReply({accountId,entry,event,pending,now}){
 if(entry?.id!==accountId||!isId(event?.sender?.id)||event.sender.id===accountId||event?.recipient?.id!==accountId||event?.message?.is_echo||event?.message?.is_deleted||!event?.message?.mid||!fresh(event.timestamp,now,24*3600000))return null;
 if(!pending||pending.state!=="waiting_reply"||pending.recipient_id!==event.sender.id||!fresh(Date.parse(pending.sent_at),now,7*86400000)||clean(event.message.text)!=="확인 "+pending.reply_code||!/^https:\/\/unboda\.kr\/(?:paid-analysis\/[-a-z0-9]+|special-analysis\/compatibility\/[-a-z0-9]+)\?utm_source=instagram&utm_medium=dm&utm_campaign=reel_[0-9]+$/.test(pending.link))return null;
 return {commentId:pending.comment_id,recipientId:event.sender.id,text:"요청하신 운보다 유료 분석 상품의 상세 안내입니다. 가격과 내용을 확인하신 후 이용 여부를 선택해 주세요.\n"+pending.link}
}

export { clean, isId, fresh, planComment, planReply };
