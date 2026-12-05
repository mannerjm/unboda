import React from "react";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import { getLaunchProductIds } from "../app/lib/paidAnalysisTopicConfig";
import { COMPATIBILITY_GUIDE_SLUGS,getCompatibilityPublicGuide } from "../app/lib/compatibilityPublicGuides";
import { getPublicProductPreview } from "../app/lib/publicProductPreview";
import { buildConversionDesignModel } from "../app/lib/purchaseConversion/designModel";
import { getConversionTeacher } from "../app/lib/purchaseConversion/teacherPresentation";
import { ConversionIntroDesign } from "../app/components/purchaseConversion/ConversionDesign";
type Asset={path:string;width:number;height:number;ratio:number;format:string;bytes:number};
const checked=new Map<string,Asset>();
async function inspect(path:string):Promise<Asset>{
  const found=checked.get(path);if(found)return found;
  assert(/^\/(images|teachers)\/[a-zA-Z0-9._/-]+$/.test(path)&&!path.includes(".."),path);
  const bytes=readFileSync("public"+path);
  const image=sharp(bytes,{failOn:"error",limitInputPixels:40000000});
  const meta=await image.metadata();
  assert(meta.width&&meta.height&&meta.format,path);
  // Decode pixels, not just header signatures; SVG is rasterized at intrinsic size.
  const decoded=await image.resize({width:128,height:128,fit:"inside",withoutEnlargement:true}).raw().toBuffer({resolveWithObject:true});
  assert(decoded.data.length>0&&decoded.info.width>0&&decoded.info.height>0,path);
  const swap=meta.orientation!==undefined&&meta.orientation>=5&&meta.orientation<=8;
  const width=swap?meta.height:meta.width,height=swap?meta.width:meta.height;
  const asset={path,width,height,ratio:width/height,format:meta.format,bytes:bytes.length};
  checked.set(path,asset);console.log("ASSET "+JSON.stringify(asset));return asset;
}
async function main(){
  const ids=[...getLaunchProductIds(),...COMPATIBILITY_GUIDE_SLUGS.map(s=>getCompatibilityPublicGuide(s)!.product.id)];
  assert.equal(new Set(ids).size,65);
  const teachers=new Map<string,Asset>(),covers:Asset[]=[];
  for(const id of ids){
    const year=id==="new-year-fortune"?2027:undefined;
    const model=buildConversionDesignModel(id,year);assert(model,id);
    const teacher=getConversionTeacher(model);assert(teacher,id);
    assert.equal(teacher.name,model.teacher,id);
    assert.deepEqual(model.image,getPublicProductPreview(id,year),id);
    const cover=await inspect(model.image.url),portrait=await inspect(teacher.src);
    covers.push(cover);teachers.set(teacher.name,portrait);
    assert(Math.abs(cover.ratio-(id==="new-year-fortune"?16/7:4/3))<0.02,"cover layout ratio "+id);
    const html=renderToStaticMarkup(<ConversionIntroDesign model={model}/>);
    assert(html.includes('data-conversion-cover="contain"')&&html.includes('data-conversion-portrait="contain"')&&html.includes(id==='new-year-fortune'?'aspect-[16/7]':'aspect-[4/3]')&&html.includes('aspect-[1/2]')&&html.includes('sm:w-28')&&html.includes('object-contain object-center'),id);
    assert(html.includes("AI 명리 캐릭터")&&html.includes(teacher.name+" 선생님"),id);
    assert(!html.includes("object-cover")&&!html.includes("object-fill"),id);
  }
  const next=buildConversionDesignModel("new-year-fortune",2028)!;
  assert.notEqual(next.image.url,buildConversionDesignModel("new-year-fortune",2027)!.image.url);
  const nextAsset=await inspect(next.image.url);
  assert(Math.abs(nextAsset.ratio-16/7)<0.02);
  assert(renderToStaticMarkup(<ConversionIntroDesign model={next}/>).includes("aspect-[16/7]"));
  console.log("PORTRAIT_DENSITY "+JSON.stringify([...teachers.entries()].filter(([,x])=>x.width<224||x.height<448).map(([name,x])=>({name,width:x.width,height:x.height}))));
  assert.equal(teachers.size,9);
  assert.equal(new Set([...teachers.values()].map(x=>x.path)).size,9);
  const otherRatio=covers.filter(x=>Math.abs(x.ratio-4/3)>0.02);
  const portraitRatio=[...teachers.values()].filter(x=>Math.abs(x.ratio-0.5)>0.02);
  const lowRes=covers.filter(x=>x.width<760||x.height<(x.path.includes("2027-jeongmi-red-sheep")?Math.ceil(760*7/16):570));
  console.log("MEDIA_SUMMARY "+JSON.stringify({covers:covers.length,uniqueDecodedAssets:checked.size,teachers:teachers.size,non4x3Covers:otherRatio.map(x=>({path:x.path,width:x.width,height:x.height})),non1x2Portraits:portraitRatio.map(x=>({path:x.path,width:x.width,height:x.height})),belowDisplayResolution:lowRes.map(x=>({path:x.path,width:x.width,height:x.height})),coverWidthRange:[Math.min(...covers.map(x=>x.width)),Math.max(...covers.map(x=>x.width))],coverHeightRange:[Math.min(...covers.map(x=>x.height)),Math.max(...covers.map(x=>x.height))]}));
  console.log("purchase conversion media: PASS 65 intro layouts, 9 teacher identities, "+checked.size+" decoded source assets including next-year fallback; no asset rewrites");
}
main().catch(error=>{console.error(error);process.exitCode=1;});
