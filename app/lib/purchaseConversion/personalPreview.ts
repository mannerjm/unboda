import {stemElementMap,type Element} from "../elements";
import type {ConversionChart} from "./chartPreview";
const order:Element[]=["목","화","토","금","수"];
const readings:Record<string,string>={甲:"갑",乙:"을",丙:"병",丁:"정",戊:"무",己:"기",庚:"경",辛:"신",壬:"임",癸:"계"};
export type PersonalPreview={fact:string;interpretation:string;question:string;topic:string};
/** A small traditional interpretation, not an AI-generated paid report or financial prediction.
 * The wealth element is the element controlled by the day stem in the five-element cycle.
 * Its share alone cannot determine actual wealth, timing or behavior. */
export function buildPersonalPreview(productId:string,chart:ConversionChart):PersonalPreview|null{
 if(productId!=="wealth"&&productId!=="money-shared-finance")return null;
 const stem=chart.pillars.day[0],day=stemElementMap[stem];
 if(!day)return null;
 const wealth=order[(order.indexOf(day)+2)%5];
 const amount=chart.percentages[wealth];
 if(!Number.isFinite(amount)||amount<0||amount>100)return null;
 const fact="태어난 날의 첫 글자는 "+readings[stem]+"("+stem+"), "+day+" 기운이에요. 전통 사주에서는 이 기운을 기준으로 돈과 관련된 "+wealth+" 기운을 살펴봐요.";
 const scope=chart.birthTimeKnown?"전체 사주에서":"태어난 시간을 뺀 사주에서";
 const interpretation=scope+" "+wealth+" 기운은 "+amount.toFixed(1)+"%예요. "+(productId==="wealth"?"돈을 벌고 관리하는 방식은 이 기운뿐 아니라 다른 기운과의 관계도 함께 살펴봐야 해요.":"함께 쓰는 돈을 살펴볼 때는 이 기운뿐 아니라 내가 돈을 결정하고 책임지는 방식도 함께 봐야 해요.");
 return {fact,interpretation,question:productId==="wealth"?"내 사주에 맞는 돈 관리 방법은 무엇일까요?":"함께 쓰는 돈, 나는 어떤 기준을 세우면 좋을까요?",topic:productId==="wealth"?"내 사주 속 돈의 흐름":"내 사주와 함께 쓰는 돈"};
}
