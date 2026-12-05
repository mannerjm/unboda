// Navigation groups only: these are familiar civil-clock ranges, not a
// replacement for the existing date-sensitive manseryeok time correction.
const format=(minutes:number)=>String(Math.floor(minutes/60)).padStart(2,"0")+":"+String(minutes%60).padStart(2,"0");
const groups=[
  ["early-zi","조자시(早子)",0,90],["chou","축시(丑)",91,210],["yin","인시(寅)",211,330],
  ["mao","묘시(卯)",331,450],["chen","진시(辰)",451,570],["si","사시(巳)",571,690],
  ["wu","오시(午)",691,810],["wei","미시(未)",811,930],["shen","신시(申)",931,1050],
  ["you","유시(酉)",1051,1170],["xu","술시(戌)",1171,1290],["hai","해시(亥)",1291,1410],
  ["late-zi","야자시(夜子)",1411,1439],
] as const;
export const BIRTH_TIME_RANGES=groups.map(([id,name,start,end])=>({id,start,end,label:name+" ("+format(start)+" ~ "+format(end)+")"}));
export function getBirthTimeOptions(id:string):string[]{
  const range=BIRTH_TIME_RANGES.find(item=>item.id===id);
  return range?Array.from({length:range.end-range.start+1},(_,i)=>format(range.start+i)):[];
}
