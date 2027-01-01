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
