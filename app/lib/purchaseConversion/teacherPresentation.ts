import { getTopicTeacher } from "../topicTeachers";
import type { ConversionDesignModel } from "./designModel";

type TeacherPresentation = { name:string; label:string; src:string; intro:string; approach:string; fields:readonly string[]; accent:string; pale:string; border:string };
const topicPortraits:Readonly<Record<string,string>>={health:"cheongon",growth:"munseong",social:"ongyeol",career:"dohyeon",business:"taesan",relationship:"yeonhwa"};
/** New storefront presentation only. Original teacher images and directory retained. */
export function getConversionTeacher(model:ConversionDesignModel):TeacherPresentation|null {
  if(model.kind==="compatibility"&&model.teacher==="화담") return {name:"화담",label:"궁합",src:"/teachers/hwadam-rose-v2.webp",intro:"서로 다른 두 사람의 성향과 대화 방식, 관계의 균형을 살펴봅니다.",approach:"두 사람의 사주를 함께 살펴 잘 맞는 점, 다른 점, 관계에서 확인할 기준을 정리합니다.",fields:["인연","소통","관계의 균형"],accent:"#77558F",pale:"#F4ECF8",border:"#E1CEE9"};
  if(model.kind==="period"&&model.teacher==="태운") return {name:"태운",label:model.id==="new-year-fortune"?"신년운세":"기간별 분석",src:"/teachers/taeun-full-v4.webp",intro:model.id==="new-year-fortune"?"고객님의 사주를 바탕으로 새해 총운과 분야별 흐름, 열두 달의 실천 방향을 안내합니다.":"이번 달부터 평생까지, 시기에 따른 변화와 준비할 일을 쉽게 풀어드립니다.",approach:"사주 풀이를 바탕으로 일상에서 확인할 기준을 안내합니다.",fields:["시기별 흐름","변화","준비"],accent:"#975a33",pale:"#fff1df",border:"#ecd7bf"};
  if(model.category==="money"&&model.teacher==="금운") return {name:"금운",label:"재물운",src:"/teachers/geumun-full-v4.webp",intro:"이 상품에서 궁금한 돈의 흐름과 재정 고민을 짚어드립니다.",approach:"내 사주와 돈을 대하는 습관을 함께 살피고 쉽게 풀어드려요.",fields:["수입·지출","저축·자산 관리","공동 재정","계약·고정비"],accent:"#745083",pale:"#f4eafb",border:"#dbc6e6"};
  const p=getTopicTeacher(model.category),portrait=topicPortraits[model.category];
  if(!p||!portrait||p.name!==model.teacher)return null;
  return {name:p.name,label:p.categoryLabel,src:"/teachers/"+portrait+"-full-v4.webp",intro:p.intro,approach:p.approach,fields:p.fields,accent:p.accent,pale:p.pale,border:p.border};
}
