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

// 3.5: an angled page is situated using a rotated working frame, then
// mapped back to the original photo. Orientation is not swapped by 90°.
const n=640;
function diagonal(clipped=false){
 let out=new Uint8ClampedArray(n*n*4),c=Math.cos(.65),s=Math.sin(.65);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  let u=(x/(n-1)-.5+(clipped?.19:0))*c+(y/(n-1)-.5)*s,v=-(x/(n-1)-.5+(clipped?.19:0))*s+(y/(n-1)-.5)*c;
  let inside=Math.abs(u)<.27&&Math.abs(v)<.36,z=inside?230:40,i=(y*n+x)*4;
  if(inside&&u>-.24&&u<.24&&Math.abs(v)<.28&&Math.floor((v+.28)*450)%15<2&&Math.floor((u+.24)*170)%6!==0)z=28;
  out[i]=out[i+1]=out[i+2]=z;out[i+3]=255;
 }
 return out
}
let rotated=G.detectRGBA(diagonal(),n,n);assert.ok(rotated?.rotated,'diagonal paper');assert.ok(Math.abs(G.quadArea(rotated.quad)-.54*.72)<.035,'diagonal area');
let rPage=G.process(diagonal(),n,n,{max:n,enhance:'original'});assert.ok(rPage.status.rotated&&rPage.status.edges);assert.ok(rPage.h>rPage.w,'portrait orientation retained');assert.equal(rPage.status.outline.length,96);
const cutCorner=G.detectRGBA(diagonal(true),n,n);assert.ok(cutCorner?.partial&&cutCorner.quad.some(p=>p[0]<0)&&Math.abs(cutCorner.area-.54*.72)<.025,'extrapolate a clipped diagonal without cropping visible paper');

// Near-edge colored markers must remain; a safety rim is intentional.
const ww=800,hh=1000,edgeDoc=new Uint8ClampedArray(ww*hh*4);
for(let y=0;y<hh;y++)for(let x=0;x<ww;x++){let i=(y*ww+x)*4,z=x>=100&&x<=700&&y>=90&&y<=910?228:55;
 edgeDoc[i]=edgeDoc[i+1]=edgeDoc[i+2]=z;edgeDoc[i+3]=255;
 if(y>=104&&y<=125&&x>=102&&x<=108){edgeDoc[i]=215;edgeDoc[i+1]=30;edgeDoc[i+2]=30}
 if(y>=875&&y<=889&&x>=690&&x<=697){edgeDoc[i]=30;edgeDoc[i+1]=50;edgeDoc[i+2]=220}}
let safe=G.process(edgeDoc,ww,hh,{max:1000,enhance:'original'});assert.ok(safe.status.edges);assert.ok(safe.status.refined);let red=0,blue=0;
for(let i=0;i<safe.data.length;i+=4){if(safe.data[i]>160&&safe.data[i+1]<85&&safe.data[i+2]<85)red++;if(safe.data[i+2]>160&&safe.data[i]<85&&safe.data[i+1]<100)blue++}
assert.ok(red>=105,'red mark next to edge preserved: '+red);assert.ok(blue>=85,'blue mark next to edge preserved: '+blue);
const frame=G.process(edgeDoc,ww,hh,{max:1000,fullFrame:true,enhance:'original'});assert.equal(frame.status.fullFrame,true);assert.equal(frame.status.edges,false);assert.equal(frame.w,ww);assert.equal(frame.h,hh);assert.deepEqual(frame.data,edgeDoc);

// Neutral illumination correction, pencil contrast, chromatic data protection.
const sw=360,sh=500,photo=new Uint8ClampedArray(sw*sh*4);
for(let y=0;y<sh;y++)for(let x=0;x<sw;x++){let i=(y*sw+x)*4,z=x<sw/2?133:224;if(y>=64&&y<=68)z=x<sw/2?90:160;
 photo[i]=photo[i+1]=photo[i+2]=z;photo[i+3]=255;
 if(x>220&&x<315&&y>210&&y<340){photo[i]=32;photo[i+1]=110;photo[i+2]=210}}
const sample=(a,x,y)=>Array.from(a.slice((y*sw+x)*4,(y*sw+x)*4+3));
const before=photo.slice(),out=G.improve(photo,sw,sh,'smart');
let dark=sample(out,65,100)[0],bright=sample(out,195,100)[0];assert.ok(dark>=220,'strong shadow corrected: '+dark);assert.ok(bright-dark<=30,'lighting uniformity');
assert.ok(dark-sample(out,65,66)[0]>=43,'faint line contrast maintained');let [r,g,b]=sample(out,260,260),[rr,gg,bb]=sample(before,260,260);assert.equal(b-r,bb-rr,'color contrast unchanged');assert.equal(g-r,gg-rr,'hue unchanged');
console.log('3.5 tests passed: diagonal orientation, clipped diagonal, accurate curved outline, markers near edges, full frame, shadow equalization and color retention.');
// Regression: on real-looking document illustration, pastel bars and a gray
// solid figure must not receive a bright center / gradient from tile whitening.
const iw=480,ih=640,fig=new Uint8ClampedArray(iw*ih*4);
function inBox(x,y,l,t,r,b){return x>=l&&x<r&&y>=t&&y<b}
for(let y=0;y<ih;y++)for(let x=0;x<iw;x++){let i=(y*iw+x)*4,v=[236,235,231];
 if(inBox(x,y,45,200,435,465))v=[216,231,224];
 if(inBox(x,y,65,225,170,440))v=[128,157,141];
 if(inBox(x,y,185,270,290,440))v=[164,189,177];
 if(inBox(x,y,305,320,410,440))v=[189,210,197];
 if(inBox(x,y,140,480,335,600))v=[160,160,160];
 fig[i]=v[0];fig[i+1]=v[1];fig[i+2]=v[2];fig[i+3]=255}
const figBefore=fig.slice(),figOut=G.improve(fig,iw,ih,'smart');
const rgb=(a,x,y)=>Array.from(a.slice((y*iw+x)*4,(y*iw+x)*4+3));
for(const [x1,y1,x2,y2] of [[100,300,145,350],[210,325,260,390],[330,355,380,410],[170,510,260,565]]){
 const p=rgb(figBefore,x1,y1),a=rgb(figOut,x1,y1),b=rgb(figOut,x2,y2);
 assert.ok(a.every((v,i)=>Math.abs(v-p[i])<=15),'printed color protected: '+p+' -> '+a);assert.ok(a.every((v,i)=>Math.abs(v-b[i])<=10),'no bright center: '+a+' vs '+b)
}
console.log('3.5.1 regression passed: pastel color and gray figures protected from bleaching / tile halos.');

// Equal-luminance but different-color surroundings: grayscale alone cannot
// identify the paper. The chromatic projection must preserve its outline.
const cw=480,ch=640,chromatic=new Uint8ClampedArray(cw*ch*4);
for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){
 let u=x/cw,t=y/ch,inside=u>.18&&u<.82&&t>.13&&t<.87;
 let color=inside?[160,160,160]:[230,116,203];
 if(inside&&t>.25&&t<.75&&u>.25&&u<.75&&y%31<2&&x%18<13)color=[55,55,55];
 chromatic.set([...color,255],(y*cw+x)*4)
}
const cm=G.detectRGBA(chromatic,cw,ch);assert.ok(cm?.chromatic,'chromatic-only page');
const cq=[[.18,.13],[.82,.13],[.82,.87],[.18,.87]];
assert.ok(cm.quad.every((p,i)=>Math.hypot(p[0]-cq[i][0],p[1]-cq[i][1])<.015),'chromatic crop precision');
const gray=G.grayscale(render(480,640,shapes[0][1],90,175),480,640,400);
const hm=G.houghModel(gray.g,gray.w,gray.h,1);assert.ok(hm?.hough,'global gradient contour');
assert.ok(hm.quad.every((p,i)=>Math.hypot(p[0]-[[.17,.17],[.79,.21],[.82,.81],[.13,.84]][i][0],p[1]-[[.17,.17],[.79,.21],[.82,.81],[.13,.84]][i][1])<.045),'Hough contour precision');
assert.equal(G.houghModel(new Uint8Array(200*300).fill(150),200,300,1),null,'uniform background no invented contour');
console.log('3.6 tests passed: chromatic-only boundaries, global oriented Hough contours, and blank-frame rejection.');

const inner361=[[.39,.4],[.6,.4],[.6,.61],[.39,.61]];
const crop361=G.process(render(W,H,shapes[0][1]),W,H,{max:640,corners:inner361});
assert.deepStrictEqual(crop361.status.quad,inner361);
assert.ok(crop361.status.manual);
assert.throws(()=>G.process(render(W,H,shapes[0][1]),W,H,{max:640,corners:[...inner361].reverse()}));


// 3.6.4: arbitrary rotation, unreliable edges, and missing margins.
function sheet362(deg,offset=0,hand=false,twist=0){
 const n=440,a=new Uint8ClampedArray(n*n*4),rad=deg*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
 let u=(x/n-.5+offset)*c+(y/n-.5)*s,v=-(x/n-.5+offset)*s+(y/n-.5)*c;
 let z=Math.abs(u)<.262&&Math.abs(v)<.37?230:40;
 if(Math.abs(u)<.21&&Math.abs(v)<.285&&Math.floor((v+.3-twist*u*u)*400)%17<3&&x%10<8)z=24;
 if(hand&&u<-.17&&Math.abs(v)<.07)z=100;
 const i=(y*n+x)*4;a[i]=a[i+1]=a[i+2]=z;a[i+3]=255}
 return a
}

for(const [angle,offset,blocked] of [[0,0,true],[21,0,true],[42,.13,false],[53,0,true],[90,0,true],[125,.13,false],[155,.13,false],[177,0,true]]){
 const model=G.detectRGBA(sheet362(angle,offset,blocked),440,440,true);
 assert.ok(model&&Math.abs(model.area-.524*.74)<.045,'live contour at '+angle)
}
for(const curve of [0,.47]){
 const frame=sheet362(0,0,false,curve);
 for(let i=0;i<frame.length;i+=4)if(frame[i]===40)frame[i]=frame[i+1]=frame[i+2]=230;
 const result=G.process(frame,440,440,{enhance:'original'});
 assert.equal(result.status.textWarp,curve?'corrected':'flat');
 if(curve)assert.ok(result.status.textCurved);
}
const missing362=sheet362(0);
for(let y=58;y<=382;y++)for(let x=0;x<140;x++){
 const i=(y*440+x)*4;missing362[i]=missing362[i+1]=missing362[i+2]=230
}
assert.ok(G.detectRGBA(missing362,440,440).inferred);
console.log('3.6.4: rotation, occlusion, off-frame margins and text-only warp passed');

// White paper without alteration of saturated print.
{const w=180,h=240,a=new Uint8ClampedArray(w*h*4);for(let i=0;i<a.length;i+=4)a.set([220,220,220,255],i);G.improve(a,w,h,'smart');assert.equal(a[(100*w+80)*4],255,'paper white');}

// 3.6.4: a blue-tinted shaded page, with dark text and faint strokes.
// Whites must be normalized beside the letters, not just in empty margins.
{
 const w=720,h=960,a=new Uint8ClampedArray(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const bg=202-Math.round(35*y/h)+Math.round(8*Math.sin(x*.035)),ink=x>75&&x<645&&y>80&&y<880&&y%31<4&&x%23<17;
  const v=bg-(ink?65:0),i=(y*w+x)*4;a.set([v-9,v,v+12,255],i)
 }
 G.improve(a,w,h,'smart');
 let white=0,black=0,nn=0,tt=0;
 for(let y=120;y<840;y++)for(let x=100;x<620;x++){
  let i=(y*w+x)*4;
  if(y%31>6&&y%31<25){nn++;if(a[i]>=248&&a[i+1]>=248&&a[i+2]>=248)white++}
  if(y%31===1&&x%23>2&&x%23<14){tt++;if(a[i]<75)black++}
 }
 assert.ok(white/nn>.95,'paper whitening near text: '+white/nn);assert.ok(black/tt>.90,'dark text contrast: '+black/tt)
}

// 3.7: a clipped corner becomes a frame-side segment; manual curves and masks.
{
 const q=[[-.2,.2],[.7,-.2],[.9,.8],[.1,.95]],p=G.clipPolygon(q);
 assert.ok(p.length>4&&G.validPolygon(p));
 assert.ok(p.every(v=>v.every(x=>x>=0&&x<=1)));
 assert.ok(p.filter(x=>x[0]===0).length===2&&p.filter(x=>x[1]===0).length===2);
 const quad=[[.1,.1],[.9,.1],[.9,.9],[.1,.9]],mids=[[.5,.16],[.86,.5],[.5,.85],[.14,.5]];
 const manual={quad,mids},model=G.manualBoundaryModel(manual),map=G.mapFor(model);
 assert.ok(model&&map);assert.deepStrictEqual(map(.5,0),mids[0]);
 assert.ok(!G.manualBoundaryModel({quad,mids:[[.5,.99],mids[1],mids[2],mids[3]]}));
 const source=new Uint8ClampedArray(300*400*4).fill(255);
 const corrected=G.process(source,300,400,{manualBoundary:manual,enhance:'original',max:400});
 assert.ok(corrected.status.manual&&corrected.status.edges);
 const polygon={polygon:p,base:q};
 assert.ok(G.manualBoundaryModel(polygon));
 const clipped=G.process(source,300,400,{manualBoundary:polygon,enhance:'original',max:400});
 assert.ok(clipped.status.manual&&clipped.status.partial&&clipped.status.visible.length===p.length);
}
{
 const w=480,h=640,q=[[.21,.17],[.38,.22],[.86,.66],[.09,.69]];
 const a=new Uint8ClampedArray(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const p=[x/(w-1),y/(h-1)],inside=q.every((v,i)=>{let z=q[(i+1)%4];return(z[0]-v[0])*(p[1]-v[1])-(z[1]-v[1])*(p[0]-v[0])>=0}),v=inside?228:45;a.set([v,v,v,255],(y*w+x)*4)
 }
 const gray=G.grayscale(a,w,h,480),model=G.segmentSheet(gray.g,gray.w,gray.h);
 assert.ok(model&&model.segmented,'strong perspective segmentation fallback');
 assert.ok(q.every(v=>model.quad.some(p=>Math.hypot(p[0]-v[0],p[1]-v[1])<.045)),'strong perspective corners');
}

// Recover actual rectangle proportions under combined pitch/yaw, without forcing A4.
{
 const w=1200,h=1600,f=1250,r=.71,theta=.45,phi=.55,c=Math.cos(theta),s=Math.sin(theta),C=Math.cos(phi),S=Math.sin(phi);
 const project=(u,v)=>{const x=(u-.5)*r,y=v-.5,z=2.1-S*x+C*s*y;return [.5+f*(C*x+S*s*y)/z/(w-1),.5+f*c*y/z/(h-1)]};
 const q=[[0,0],[1,0],[1,1],[0,1]].map(p=>project(...p));
 const recovered=G.metricAspect({quad:q},w,h);
 assert.ok(recovered&&Math.abs(recovered-r)<.002,'metric ratio: '+recovered);
 assert.equal(G.metricAspect({quad:q,partial:true},w,h),null);
 assert.equal(G.metricAspect({quad:q,curved:true},w,h),null);
}

// Gray halftone panel with light lettering: protect panel as a region.
{
 const w=480,h=640,a=new Uint8ClampedArray(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  let v=218;
  if(x>=105&&x<375&&y>=205&&y<345)v=158+((x+y)%2)*18;
  if(x>=160&&x<320&&y>=270&&y<277)v=224;
  const i=(y*w+x)*4;a.set([v,v,v,255],i)
 }
 const raw=a.slice();G.improve(a,w,h,'smart');
 for(const [x,y] of [[150,230],[240,250],[240,273],[330,320]])assert.ok(Math.abs(a[(y*w+x)*4]-raw[(y*w+x)*4])<=4,'preserve halftone/light print');
 assert.ok(a[(190*w+240)*4]>=248,'white margin above panel');
 assert.ok(a[(360*w+240)*4]>=248,'white margin below panel')
}

// Camera A4 fit stretches a detected sheet, without clipping edges or forcing
// a receipt or explicit original to fill the entire output.
{
 const source=()=>render(W,H,shapes[0][1]);
 for(const turned of [false,true]){
  const l=G.a4Layout(turned?800:600,turned?600:800,2600,true);
  assert.equal(l.x,0);assert.equal(l.y,0);
  assert.equal(l.drawW,l.w);assert.equal(l.drawH,l.h);
  assert.equal(l.w,turned?2600:1838)
 }
 const a=G.process(source(),W,H,{max:640,fillA4:true,cameraPage:true});
 assert(a.status.fillA4&&a.layout.drawW===a.layout.w&&a.layout.drawH===a.layout.h);
 for(const opts of [{enhance:'original'},{fullFrame:true},{corners:[[.3,.1],[.6,.1],[.6,.9],[.3,.9]]}]){
  const b=G.process(source(),W,H,{...opts,max:640,fillA4:true,cameraPage:true});
  assert(!b.status.fillA4);assert(Math.abs(b.layout.drawW/b.layout.drawH-b.w/b.h)<1e-8)
 }
 console.log('PASS: A4 page coverage, landscape, original, receipt and full frame')
}
