'use strict';
const assert=require('node:assert/strict'),G=require('./geometry.js');
function render(w,h,shape,back=35,paper=226){
 const a=new Uint8ClampedArray(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let u=x/(w-1),v=y/(h-1),inside=shape(u,v),z=inside?paper-24*v:back+10*u,i=(y*w+x)*4;a[i]=a[i+1]=a[i+2]=z;a[i+3]=255;
 if(inside&&v>.29&&v<.72&&u>.25&&u<.73&&((Math.floor(v*240)%13)<2)&&Math.floor(u*130)%5!==0)a[i]=a[i+1]=a[i+2]=44}
 return a
}
const W=480,H=640;
const shapes=[
 ['perspective',(x,y)=>y>.16+.065*x&&y<.85-.045*x&&x>.18-.060*y&&x<.79+.035*y,35,226],
 ['curved',(x,y)=>y>.17+.14*(x-.50)**2/.32**2&&y<.84-.09*(x-.50)**2/.32**2&&x>.17+.015*Math.sin(y*Math.PI)&&x<.83-.016*Math.sin(y*Math.PI),35,226],
 ['light desk',(x,y)=>y>.15+.05*x&&y<.85-.04*x&&x>.18-.04*y&&x<.80+.03*y,244,177],
];
for(const [name,shape,bg,paper] of shapes){
 const img=render(W,H,shape,bg,paper),m=G.detectRGBA(img,W,H);assert.ok(m,name+' boundary');console.log(name,m.quad.map(p=>p.map(x=>+x.toFixed(3))),m.curved,'score',m.score);
 assert.ok(G.quadArea(m.quad)>.28&&G.quadArea(m.quad)<.65,name+' size');
 assert.ok(G.mapFor(m),name+' valid map');
 if(name==='curved')assert.equal(m.curved,true,'curved edges');
 const result=G.process(img,W,H,{max:640});assert.ok(result.status.edges,name+' processed');assert.equal(Math.max(result.layout.h,result.layout.w),640);assert.equal(Math.min(result.layout.h,result.layout.w),453);assert.ok(Math.abs(result.layout.drawW/result.layout.drawH-result.w/result.h)<1e-9,'uniform scale');
}
const flat=render(W,H,()=>false,220,220);assert.equal(G.detectRGBA(flat,W,H),null);
const clipped=render(W,H,(x,y)=>x<.8&&y<.8);const clip=G.process(clipped,W,H,{max:640});assert.equal(clip.status.edges,false);assert.equal(clip.w,W);assert.equal(clip.h,H);
const manual=G.process(render(W,H,shapes[0][1]),W,H,{max:640,corners:[[.17,.17],[.79,.21],[.82,.81],[.13,.84]]});assert.ok(manual.status.manual&&manual.status.edges);
const shadow=new Uint8ClampedArray(160*200*4);for(let y=0;y<200;y++)for(let x=0;x<160;x++){let i=(y*160+x)*4,z=x<80?155:225;if(y===100)z=30;shadow[i]=shadow[i+1]=shadow[i+2]=z;shadow[i+3]=255}
const lit=G.improve(shadow,160,200,'smart');assert.ok(lit[(50*160+30)*4]>190);assert.ok(lit[(100*160+30)*4]<55);
console.log('Geometry tests passed: perspective, curved outline, light background, clipped edge fallback, manual corners, A4, shadow/ink.');
const tw=450,th=600,lines=new Uint8Array(tw*th).fill(235),rows=[74,103,121,151,178,202,228,245,270,302,325,356,377,405,421,451,478,505,529];
for(let x=25;x<tw-25;x++){const d=Math.round(24*((x-tw/2)/(tw*.43))**2);for(const y of rows)for(let k=0;k<4;k++)if(x%19<14)lines[(y+d+k)*tw+x]=35}
const warp=G.estimateWarp(lines,tw,th);assert.ok(warp&&!warp.flat);assert.ok(G.warpOffset(warp,.12,.5)*th>12);assert.ok(Math.abs(G.warpOffset(warp,.5,.5)*th)<2);assert.equal(G.estimateWarp(new Uint8Array(tw*th).fill(240),tw,th),null);
console.log('Text-line dewarping test passed (synthetic baselines, no OCR).');
