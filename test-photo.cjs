'use strict';
const assert = require('node:assert/strict');
const G = require('./geometry.js');
const w = 600, h = 800;
function page(cast, light, filter='smart') {
  const pixels = new Uint8ClampedArray(w*h*4);
  const ink = (x,y) => x>45 && x<w-45 && y>45 && y<h-45 && y%19<5 && x%21<14;
  for (let y=0;y<h;y++) for(let x=0;x<w;x++){
    const paper=light(x/w,y/h), gain=ink(x,y)?.77:1;
    const noise=((13*x+17*y)%7)-3;
    const o=(y*w+x)*4;
    for(let c=0;c<3;c++) pixels[o+c]=(paper*cast[c]+noise)*gain;
    pixels[o+3]=255;
    if(x>350&&x<500&&y>480&&y<600)pixels.set([24,80,190,255],o);
  }
  const input=pixels.slice();
  G.improve(pixels,w,h,filter);
  let white=0,inkSum=0,n=0,strokes=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const o=(y*w+x)*4;
    if(x>350&&x<500&&y>480&&y<600){
      for(let c=0;c<4;c++)assert.equal(pixels[o+c],input[o+c]);
    } else if(y%19>6&&y%19<17){
      if(Math.min(...pixels.subarray(o,o+3))>=248)white++;
      n++;
    } else if(ink(x,y)&&x%21>1&&x%21<12&&y%19===2){
      inkSum+=pixels[o+1];strokes++
    }
  }
  return {white:white/n,ink:inkSum/strokes};
}
const results = {
  warm: page([1.1,1,.79],(x,y)=>187-53*y+12*x),
  dim: page([1,1,1],(x,y)=>91+27*x+13*y),
  shadow:page([1,1,1],(x,y)=>224-100*Math.exp(-18*((x-.5)**2+(y-.5)**2))),
  plain:page([1,1,1],(x,y)=>158+21*x+17*y),
};
console.log(results);
for (const [name,v] of Object.entries(results)) {
  assert.ok(v.white>.95, name+' white paper: '+v.white);
  assert.ok(v.ink<120, name+' ink: '+v.ink);
}
// A sharp shadow boundary cannot become a black stripe on an otherwise blank page.
{
  const w=480,h=640,a=new Uint8ClampedArray(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const v=x<240?100:180;
    a.set([v,v,v,255],(y*w+x)*4);
  }
  G.improve(a,w,h,'smart');
  for(let x=180;x<300;x++)assert.ok(a[(200*w+x)*4]>245,'shadow stripe at x='+x+' level '+a[(200*w+x)*4]);
}
// Preserve a printed halftone enclosed by dim paper.
{
  const w=480,h=640,a=new Uint8ClampedArray(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const v=x>=105&&x<375&&y>=205&&y<345 ? 90+((x+y)%2)*18 : 150;
    a.set([v,v,v,255],(y*w+x)*4);
  }
  const raw=a.slice();
  G.improve(a,w,h,'smart');
  for(const [x,y] of [[150,230],[240,250],[330,320]])assert.equal(a[(y*w+x)*4],raw[(y*w+x)*4]);
  assert.equal(a[(100*w+240)*4],255);
}
// Warm paper with faint one-pixel vertical/horizontal marks and broad rules.
// Measure ink and empty background separately, without any OCR dependencies.
function paperProbe(name,light,cast,stroke,noise=4){
  const w=620,h=820,a=new Uint8ClampedArray(w*h*4);
  let seed=101;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const o=(y*w+x)*4,level=light(x/w,y/h)*(stroke(x,y) ? .9 : 1);
    const jitter=(random()+random()-1)*noise;
    for(let c=0;c<3;c++)a[o+c]=level*cast[c]+jitter;
    a[o+3]=255
  }
  const raw=a.slice();
  assert.deepEqual(G.improve(a,w,h,'original'),raw);
  G.improve(a,w,h,'smart');
  let marks=0,contrast=0,white=0,background=0,spots=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const o=(y*w+x)*4,level=Math.min(a[o],a[o+1],a[o+2]);
    if(stroke(x,y)){marks++;contrast+=255-a[o+1]}
    else{background++;white+=Number(level>=248);spots+=Number(level<210)}
    assert.equal(a[o+3],255)
  }
  console.log(name,{contrast:contrast/(marks||1),white:white/background,spots:spots/background});
  return {contrast:contrast/(marks||1),white:white/background,spots:spots/background}
}
const tint=(x,y)=>176+25*x-41*y,neutral=[1,1,1];
const rules=paperProbe('Faint warm rules',tint,[1.1,1,.79],(x,y)=>x%24===2||y%52===0);
const broad=paperProbe('Broad pale marks',(x,y)=>180+15*x-12*y,neutral,(x,y)=>y%80<16);
const gutter=paperProbe('Book shadow',(x,y)=>204-93*Math.exp(-145*(x-.12-.05*y)**2),neutral,()=>false);
const grain=paperProbe('Noise only',tint,neutral,()=>false,14);
assert.ok(rules.contrast>90&&rules.white>.99);
assert.ok(broad.contrast>42);
assert.ok(gutter.white>.995&&gutter.spots<.0001);
assert.ok(grain.white>.999&&grain.spots<.00005);

// Blur pairs of 2 px stems separated by a 2 px gap with a binomial kernel.
// Compare the rendered core and counter rather than global page contrast.
// In 4.0.7 the dark case turned both stems and their gap solid black.
function stemProbe(ink){
  const w=440,h=592,pixels=new Uint8ClampedArray(w*h*4);
  const kernel=[1,4,6,4,1],paper=201;
  const stem=x=>x===4||x===5||x===8||x===9;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const u=x%44,v=y%32;
    let coverage=0;
    if(v>=4&&v<=15)for(let j=0;j<5;j++){
      const q=u+j-2;
      if(stem(q)||q>=4&&q<=9&&v<=5)coverage+=kernel[j]
    }
    const z=paper-(paper-ink)*coverage/16;
    pixels.set([z,z,z,255],(y*w+x)*4)
  }
  G.improve(pixels,w,h,'smart');
  let dark=0,gap=0,count=0,background=255;
  for(let y=9;y<h-10;y+=32)for(let x=0;x<w-24;x+=44){
    const k=(y*w+x)*4;
    dark+=pixels[k+5*4];gap+=pixels[k+6*4];count++;
    // Start on the very first unblurred paper sample next to each pair.
    for(let u=12;u<24;u++)background=Math.min(background,pixels[k+u*4])
  }
  return {edge:(gap-dark)/count,core:dark/count,background}
}
for(const [ink,minEdge,maxCore] of [[36,100,10],[88,95,10],[136,95,70],[163,45,165]]){
  const v=stemProbe(ink);
  console.log('Fine type, ink '+ink,v);
  assert.ok(v.edge>=minEdge&&v.core<=maxCore,'retain counters and stroke density');
  assert.ok(v.background>=250,'no halo beyond the measured stroke')
}
// Textured monochrome and colour panels must not receive type sharpening.
{
  const w=448,h=592,a=new Uint8ClampedArray(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const o=(y*w+x)*4;
    if(y<150||y>=370||x<76||x>=320){a.set([198,198,198,255],o);continue}
    const t=(13*x+7*y)%36;
    if(x<216){const v=90+t;a.set([v,v,v,255],o)}
    else a.set([41+t,83+t,169+t,255],o)
  }
  const raw=a.slice();
  G.improve(a,w,h,'smart');
  for(let y=160;y<360;y++){
    const start=(y*w+86)*4,end=(y*w+310)*4;
    assert.deepEqual(a.subarray(start,end),raw.subarray(start,end),'panel row '+y)
  }
}
