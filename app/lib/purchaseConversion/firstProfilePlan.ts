import {validateConversionBirthDraft,type ConversionBirthDraft} from "./birthDraft";
import {matchesActiveGuestBirth,openGuestPreview} from "./productionGuestContinuation";
import type {ProfileDto,ProfileInput} from "../profiles/types";

export type FirstProfilePlan =
 | {kind:"create";input:ProfileInput}
 | {kind:"reuse";profile:ProfileDto;activate:boolean}
 | {kind:"exact-time-required"}
 | {kind:"blocked"};

/** Pure first-registration decision. Caller must independently verify account,
 * explicit consent, cookie integrity, ownership and current active selection.
 * No representative minute or converted lunar date is persisted as exact. */
export function planFirstConversionProfile(intent:NonNullable<ReturnType<typeof openGuestPreview>>,owned:readonly ProfileDto[],activeId:string|null,exactTime?:string,now=new Date()):FirstProfilePlan{
 if(intent.draft.relationshipType!=="self")return {kind:"blocked"};
 const matches=(profile:ProfileDto)=>matchesActiveGuestBirth(intent,profile,now)&&(!intent.draft.rangeOnly||exactTime===undefined||profile.birthTime===exactTime);
 const active=activeId?owned.find(p=>p.id===activeId):null;
 if(activeId)return active&&matches(active)?{kind:"reuse",profile:active,activate:false}:{kind:"blocked"};
 // Only recover a single matching self profile after a partial registration;
 // never change an existing selection or choose among multiple profiles.
 if(owned.length!==0){
  const only=owned.length===1?owned[0]:null;
  return only&&matches(only)?{kind:"reuse",profile:only,activate:true}:{kind:"blocked"};
 }
 let draft:ConversionBirthDraft=intent.draft;
 if(draft.rangeOnly){
  if(!exactTime)return {kind:"exact-time-required"};
  draft={...draft,birthTime:exactTime,rangeOnly:false};
 }
 const checked=validateConversionBirthDraft(draft,intent.productId,now,intent.confirmedSolarDate);
 if(!checked.valid||checked.normalizedFrom||typeof checked.value.birthTimeKnown!=="boolean")return {kind:"blocked"};
 return {kind:"create",input:checked.value};
}
