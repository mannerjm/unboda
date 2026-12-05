/** Ignore small pointer jitter; a deliberate horizontal drag advances one card. */
export const STORE_HERO_DRAG_START=8;
export function resolveStoreHeroDragIndex(index:number,deltaX:number,cardWidth:number,count:number):number{
  const threshold=Math.max(24,Math.min(64,cardWidth*0.12));
  const next=index+(Math.abs(deltaX)>=threshold?(deltaX<0?1:-1):0);
  return Math.max(0,Math.min(count-1,next));
}
