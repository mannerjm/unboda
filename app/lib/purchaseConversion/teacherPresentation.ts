import { getTopicTeacher } from "../topicTeachers";
import type { ConversionDesignModel } from "./designModel";

type TeacherPresentation = { name:string; label:string; src:string; intro:string; approach:string; fields:readonly string[]; accent:string; pale:string; border:string };
const topicPortraits:Readonly<Record<string,string>>={health:"cheongon",growth:"munseong",social:"ongyeol",career:"dohyeon",business:"taesan",relationship:"yeonhwa"};
/** New storefront presentation only. Original teacher images and directory retained. */
export function getConversionTeacher(model:ConversionDesignModel):TeacherPresentation|null {
  if(model.kind==="compatibility"&&model.teacher==="화담") return {name:"화담",label:"궁합",src:"/teachers/hwadam-rose-v2.webp",intro:"두 사람의 성격과 대화하는 방법, 서로 잘 지내는 방법을 살펴봐요.",approach:"두 사람의 사주에서 잘 맞는 점과 다른 점, 함께 지낼 때 살펴볼 점을 알려드려요.",fields:["인연","대화","서로 잘 지내기"],accent:"#77558F",pale:"#F4ECF8",border:"#E1CEE9"};
  if(model.kind==="period"&&model.teacher==="태운") return {name:"태운",label:model.id==="new-year-fortune"?"신년운세":"기간별 분석",src:"/teachers/taeun-full-v4.webp",intro:model.id==="new-year-fortune"?"내 사주에 맞춰 새해에는 어떤 흐름이 있는지, 매달 무엇을 준비하면 좋을지 알려드려요.":"이번 달부터 평생까지, 시기에 따른 변화와 준비할 일을 쉽게 풀어드립니다.",approach:"사주를 보고 생활 속에서 무엇을 살피면 좋을지 알려드려요.",fields:["시기별 흐름","변화","준비"],accent:"#975a33",pale:"#fff1df",border:"#ecd7bf"};
  if(model.category==="money"&&model.teacher==="금운") return {name:"금운",label:"재물운",src:"/teachers/geumun-full-v4.webp",intro:"돈이 들어오고 나가는 흐름과 돈 때문에 생기는 고민을 함께 살펴봐요.",approach:"내 사주와 돈을 대하는 습관을 함께 살피고 쉽게 풀어드려요.",fields:["버는 돈·쓰는 돈","돈 모으고 관리하기","함께 쓰는 돈","계약·매달 나가는 돈"],accent:"#745083",pale:"#f4eafb",border:"#dbc6e6"};
  const p=getTopicTeacher(model.category),portrait=topicPortraits[model.category];
  if(!p||!portrait||p.name!==model.teacher)return null;
  return {name:p.name,label:p.categoryLabel,src:"/teachers/"+portrait+"-full-v4.webp",intro:p.intro,approach:p.approach,fields:p.fields,accent:p.accent,pale:p.pale,border:p.border};
}
