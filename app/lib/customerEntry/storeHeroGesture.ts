/** Ignore small pointer jitter; a deliberate horizontal drag advances one card. */
export const STORE_HERO_DRAG_START=8;
export function resolveStoreHeroDragIndex(index:number,deltaX:number,cardWidth:number,count:number):number{
  const threshold=Math.max(24,Math.min(64,cardWidth*0.12));
  const next=index+(Math.abs(deltaX)>=threshold?(deltaX<0?1:-1):0);
  return count>0?((next%count)+count)%count:0;
}

// Slot 0 duplicates the final card and slot count+1 duplicates the first.
// The visible logical index is always 0..count-1; rebase only after settling.
export function storeHeroLogicalIndex(slot:number,count:number):number{
  return count>1?((slot-1)%count+count)%count:0;
}
export function storeHeroCanonicalSlot(slot:number,count:number):number{
  return count>1?storeHeroLogicalIndex(slot,count)+1:0;
}
export function resolveStoreHeroDragSlot(slot:number,deltaX:number,cardWidth:number,count:number):number{
  if(count<=1)return 0;
  const threshold=Math.max(24,Math.min(64,cardWidth*0.12));
  return Math.max(0,Math.min(count+1,slot+(Math.abs(deltaX)>=threshold?(deltaX<0?1:-1):0)));
}
