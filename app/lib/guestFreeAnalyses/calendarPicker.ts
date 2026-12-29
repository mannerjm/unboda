/** UTC arithmetic prevents browser time zone shifts in a civil birth date. */
export function birthCalendarDate(year:number,month:number,day:number):string{
  return String(year).padStart(4,"0")+"-"+String(month).padStart(2,"0")+"-"+String(day).padStart(2,"0");
}
export function birthMonthDays(year:number,month:number):number{
  return new Date(Date.UTC(year,month,0)).getUTCDate();
}
export function isSelectableBirthDate(value:string,min:string,max:string):boolean{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<min||value>max)return false;
  const [year,month,day]=value.split("-").map(Number);
  return month>=1&&month<=12&&day>=1&&day<=birthMonthDays(year,month);
}
export function birthCalendarCells(year:number,month:number):(string|null)[]{
  const offset=new Date(Date.UTC(year,month-1,1)).getUTCDay();
  const dates=Array.from({length:birthMonthDays(year,month)},(_,i)=>birthCalendarDate(year,month,i+1));
  return [...Array<null>(offset).fill(null),...dates,...Array<null>((7-(offset+dates.length)%7)%7).fill(null)];
}
