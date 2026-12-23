// Optional reproducible CPU/raster stress test. No external services,
// no personal images, no mocked pixel processing. Storage/OCR are not tested.
'use strict';
const assert=require('node:assert/strict'),{performance}=require('node:perf_hooks'),G=require('./geometry');
const count=Number(process.argv[2]||300),long=Number(process.argv[3]||640);
assert.ok(Number.isInteger(count)&&count>0&&count<=300);assert.ok(Number.isInteger(long)&&long>=300&&long<=2800);
const w=Math.round(long*.75),h=long;let peak=0,total=0,found=0,curved=0,ms=[];
function photo(i){
 const a=new Uint8ClampedArray(w*h*4),bend=i%3===0?.065:0,slant=((i%13)-6)*.006,shadow=i%4===0?65:25;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let u=x/(w-1),v=y/(h-1),top=.11+slant*u+bend*((u-.5)/.36)**2,bottom=.9+slant*u-bend*((u-.5)/.36)**2,inside=u>.14+.03*v&&u<.86-.027*v&&v>top&&v<bottom,i0=(y*w+x)*4,z=inside?234-shadow*(1-u)+((x*13+y*17+i*7)%7)-3:36+((x*17+y*3)%11);if(inside&&u>.19&&u<.81&&v>.20&&v<.78&&Math.floor((v-bend*((u-.5)/.36)**2)*420)%17<2&&Math.floor(u*270)%10<8)z=34;
 a[i0]=a[i0+1]=a[i0+2]=z;a[i0+3]=255}
 return a
}
for(let i=0;i<count;i++){let p=photo(i),start=performance.now(),out=G.process(p,w,h,{max:long});let dt=performance.now()-start;assert.ok(out.data.length===out.w*out.h*4);assert.equal(Math.max(out.layout.w,out.layout.h),long);if(out.status.edges)found++;if(out.status.curvature==='contour')curved++;ms.push(dt);total+=dt;peak=Math.max(peak,process.memoryUsage().rss);if((i+1)%50===0||i+1===count)console.log(JSON.stringify({finished:i+1,found,curved,meanMs:+(total/(i+1)).toFixed(1),peakRSSMiB:+(peak/1048576).toFixed(1)}))}
ms.sort((a,b)=>a-b);console.log(JSON.stringify({count,w,h,found,curved,p50Ms:+ms[Math.floor(ms.length*.5)].toFixed(1),p95Ms:+ms[Math.floor(ms.length*.95)].toFixed(1),peakRSSMiB:+(peak/1048576).toFixed(1)}));assert.ok(found>=count*.95,'boundary regression');
