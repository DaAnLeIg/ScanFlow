/* ScanFlow 3.6.4 — independent, local pixel geometry and document normalization.
   No OCR, generative reconstruction or network access. Pure raster functions
   work both in a Worker and in the Node regression tests. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.ScanGeometry=api})(typeof self!=='undefined'?self:globalThis,function(){
'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),median=a=>{const s=Array.from(a).sort((x,y)=>x-y);return s[Math.floor(s.length/2)]||0},distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function grayscale(data,w,h,max=480){
 const k=Math.min(1,max/Math.max(w,h)),W=Math.max(1,Math.round(w*k)),H=Math.max(1,Math.round(h*k)),g=new Uint8Array(W*H);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   let xx=Math.min(w-1,Math.floor((x+.5)*w/W)),yy=Math.min(h-1,Math.floor((y+.5)*h/H)),i=(yy*w+xx)*4;
   g[y*W+x]=Math.round(.299*data[i]+.587*data[i+1]+.114*data[i+2]);
 }
 return {g,w:W,h:H}
}
function smooth(g,w,h){const a=new Uint8Array(g.length);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let sum=0,n=0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(y+dy>=0&&y+dy<h&&x+dx>=0&&x+dx<w){sum+=g[(y+dy)*w+x+dx];n++}}a[y*w+x]=Math.round(sum/n)}return a}
function otsu(g){const hist=new Uint32Array(256);let sum=0;for(let x of g){hist[x]++;sum+=x}let left=0,ls=0,best=-1,t=127;for(let i=0;i<255;i++){left+=hist[i];ls+=i*hist[i];if(!left||left===g.length)continue;let n=g.length-left,sep=left*n*(ls/left-(sum-ls)/n)**2;if(sep>best){best=sep;t=i}}return t}
function extrema(labels,w,h,lab,box){
 const [x0,y0,x1,y1]=box,loY=new Int32Array(w).fill(h),hiY=new Int32Array(w).fill(-1),loX=new Int32Array(h).fill(w),hiX=new Int32Array(h).fill(-1);
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(labels[y*w+x]===lab){if(x<loX[y])loX[y]=x;if(x>hiX[y])hiX[y]=x;if(y<loY[x])loY[x]=y;if(y>hiY[x])hiY[x]=y}
 return {loY,hiY,loX,hiX}
}
function solve3(a,b){let m=a.map((r,i)=>[...r,b[i]]);for(let i=0;i<3;i++){let j=i;for(let k=i+1;k<3;k++)if(Math.abs(m[k][i])>Math.abs(m[j][i]))j=k;[m[i],m[j]]=[m[j],m[i]];let pivot=m[i][i];if(Math.abs(pivot)<1e-10)return null;for(let k=i;k<4;k++)m[i][k]/=pivot;for(let j=0;j<3;j++)if(j!==i){let t=m[j][i];for(let k=i;k<4;k++)m[j][k]-=t*m[i][k]}}
 return m.map(x=>x[3])
}
function fitCurve(points,n,dependent){
 if(points.length<12)return null;
 // Robust line and quadratic fits in normalized coordinates. Keep the quadratic
 // only when curvature is supported by samples instead of a few edge outliers.
 const pts=points.map(([x,y])=>[x/n,y/dependent]);let inliers=pts;
 function fit(ps,degree){let M=Array.from({length:3},()=>[0,0,0]),b=[0,0,0];for(const [x,y] of ps){let z=[1,x,degree===2?x*x:0];for(let i=0;i<3;i++){b[i]+=z[i]*y;for(let j=0;j<3;j++)M[i][j]+=z[i]*z[j]}}if(degree===1)M[2][2]=1;return solve3(M,b)}
 const evalAt=(f,x)=>f[0]+f[1]*x+f[2]*x*x;let line=fit(inliers,1),quad=fit(inliers,2);if(!line||!quad)return null;
 for(let k=0;k<3;k++){let res=pts.map(([x,y])=>Math.abs(y-evalAt(quad,x))),m=median(res),tol=Math.max(2.4/dependent,m*3.2);inliers=pts.filter((p,i)=>res[i]<=tol);if(inliers.length<pts.length*.72)return null;quad=fit(inliers,2);if(!quad)return null}
 line=fit(inliers,1);if(!line)return null;let e1=median(inliers.map(([x,y])=>Math.abs(y-evalAt(line,x)))),e2=median(inliers.map(([x,y])=>Math.abs(y-evalAt(quad,x)))),span=inliers[inliers.length-1][0]-inliers[0][0];
 let f=span>.38&&Math.abs(quad[2])*span*span/4>2/dependent&&e2<e1*.70?quad:line;
 let err=median(inliers.map(([x,y])=>Math.abs(y-evalAt(f,x))));
 if(err>Math.max(2.7/dependent,.008)||Math.abs(f[1]+f[2])>1.15||Math.abs(f[2])>2.4)return null;
 return {f,curved:f===quad,support:inliers.length/pts.length,error:err};
}
const val=(fit,x)=>fit.f[0]+fit.f[1]*x+fit.f[2]*x*x;
function intersect(v,h,seedX,seedY){let x=seedX,y=seedY;for(let i=0;i<22;i++){let nx=val(v,y),ny=val(h,nx);if(!Number.isFinite(nx+ny)||nx<-.12||nx>1.12||ny<-.12||ny>1.12)return null;if(Math.abs(nx-x)+Math.abs(ny-y)<1e-6){x=nx;y=ny;break}x=(x+nx)/2;y=(y+ny)/2}if(Math.abs(x-val(v,y))+Math.abs(y-val(h,x))>.008)return null;return [x,y]}
function quadArea(q){if(!Array.isArray(q)||q.length!==4||q.some(p=>!p||p.some(v=>!Number.isFinite(v)||v<0||v>1)))return 0;let a=0;for(let i=0;i<4;i++){let p=q[i],b=q[(i+1)%4],c=q[(i+2)%4];if((b[0]-p[0])*(c[1]-b[1])-(b[1]-p[1])*(c[0]-b[0])<=0)return 0;a+=p[0]*b[1]-p[1]*b[0]}return a/2}
function homography(q){let [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=q,dx1=x1-x2,dx2=x3-x2,dx3=x0-x1+x2-x3,dy1=y1-y2,dy2=y3-y2,dy3=y0-y1+y2-y3,det=dx1*dy2-dx2*dy1;
 if(Math.abs(det)<1e-10)return null;let g=(dx3*dy2-dx2*dy3)/det,h=(dx1*dy3-dx3*dy1)/det,a=x1-x0+g*x1,b=x3-x0+h*x3,d=y1-y0+g*y1,e=y3-y0+h*y3;if([1,1+g,1+h,1+g+h].some(z=>z<.14))return null;
 return(u,v)=>{let z=1+g*u+h*v;return[(a*u+b*v+x0)/z,(d*u+e*v+y0)/z]}
}

function clipPolygon(points){
 if(!Array.isArray(points)||points.length<3||points.some(p=>!Array.isArray(p)||p.length!==2||p.some(x=>!Number.isFinite(x))))return [];
 let out=points.map(p=>p.slice());
 for(const [axis,bound,sign] of [[0,0,1],[0,1,-1],[1,0,1],[1,1,-1]]){
  const input=out;out=[];if(!input.length)break;
  let p=input[input.length-1],inside=sign*(p[axis]-bound)>=0;
  for(const q of input){
   const next=sign*(q[axis]-bound)>=0;
   if(next!==inside){const t=(bound-p[axis])/(q[axis]-p[axis]);let r=[p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])];r[axis]=bound;out.push(r)}
   if(next)out.push(q.slice());p=q;inside=next
  }
 }
 return out.filter((p,i)=>Math.hypot(p[0]-out[(i+out.length-1)%out.length][0],p[1]-out[(i+out.length-1)%out.length][1])>1e-7)
}
function polygonArea(p){return p.reduce((sum,q,i)=>{const r=p[(i+1)%p.length];return sum+q[0]*r[1]-q[1]*r[0]},0)/2}
function validPolygon(p){
 if(!Array.isArray(p)||p.length<3||p.length>12||p.some(q=>!Array.isArray(q)||q.length!==2||q.some(v=>!Number.isFinite(v)||v<0||v>1)))return false;
 if(polygonArea(p)<.01)return false;
 for(let i=0;i<p.length;i++){const q=p[i],r=p[(i+1)%p.length];if(distance(q,r)<.003)return false;
  for(const t of p)if((r[0]-q[0])*(t[1]-q[1])-(r[1]-q[1])*(t[0]-q[0])<-.000001)return false}
 return true
}
function manualCurveMap(q,mids){
 const base=homography(q);if(!base||!Array.isArray(mids)||mids.length!==4||mids.some(p=>!Array.isArray(p)||p.length!==2||p.some(v=>!Number.isFinite(v)||v<0||v>1)))return null;
 const uv=[[.5,0],[1,.5],[.5,1],[0,.5]],d=mids.map((p,i)=>{const v=base(...uv[i]);return[p[0]-v[0],p[1]-v[1]]});
 const f=(u,v)=>{const p=base(u,v),weights=[4*u*(1-u)*(1-v),4*v*(1-v)*u,4*u*(1-u)*v,4*v*(1-v)*(1-u)];return p.map((z,i)=>z+weights.reduce((n,w,j)=>n+w*d[j][i],0))};
 for(let y=0;y<=20;y++)for(let x=0;x<=20;x++){let u=x/20,v=y/20,p=f(u,v),r=f(u+.0001,v),s=f(u,v+.0001);if(p.some(z=>!Number.isFinite(z)||z<-.001||z>1.001)||((r[0]-p[0])*(s[1]-p[1])-(r[1]-p[1])*(s[0]-p[0]))<1e-11)return null}
 return f
}
function inverseQuad(q){
 if(!Array.isArray(q)||q.length!==4||q.some(p=>!Array.isArray(p)||p.length!==2||p.some(v=>!Number.isFinite(v))))return null;
 const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=q,dx1=x1-x2,dx2=x3-x2,dx3=x0-x1+x2-x3,dy1=y1-y2,dy2=y3-y2,dy3=y0-y1+y2-y3,det=dx1*dy2-dx2*dy1;
 if(Math.abs(det)<1e-10)return null;
 const g=(dx3*dy2-dx2*dy3)/det,h=(dx1*dy3-dx3*dy1)/det,a=x1-x0+g*x1,b=x3-x0+h*x3,d=y1-y0+g*y1,e=y3-y0+h*y3;
 return(x,y)=>{let A=a-x*g,B=b-x*h,C=d-y*g,D=e-y*h,z=A*D-B*C;return Math.abs(z)<1e-10?[NaN,NaN]:[((x-x0)*D-B*(y-y0))/z,(A*(y-y0)-C*(x-x0))/z]}
}
function manualBoundaryModel(boundary){
 if(!boundary)return null;
 if(boundary.polygon){
  const p=boundary.polygon;if(!validPolygon(p))return null;
  let q=boundary.base,base=Array.isArray(q)&&q.length===4?homography(q):null,inv=base&&inverseQuad(q);
  if(!inv){q=[[0,0],[1,0],[1,1],[0,1]];base=homography(q);inv=inverseQuad(q)}
  const uv=p.map(q=>inv(...q));if(uv.some(p=>p.some(v=>!Number.isFinite(v)||Math.abs(v)>4)))return null;
  const l=Math.min(...uv.map(p=>p[0])),r=Math.max(...uv.map(p=>p[0])),t=Math.min(...uv.map(p=>p[1])),b=Math.max(...uv.map(p=>p[1]));
  const quad=[[l,t],[r,t],[r,b],[l,b]].map(p=>base(...p));
  if(quad.some(p=>p.some(v=>!Number.isFinite(v)||Math.abs(v)>5))||!homography(quad))return null;
  return {quad,curved:false,partial:true,polygon:p,manual:true}
 }
 const q=boundary.quad;
 if(quadArea(q)<.01)return null;
 if(boundary.mids&&!manualCurveMap(q,boundary.mids))return null;
 return {quad:q,mids:boundary.mids,curved:!!boundary.mids,manual:true}
}
function visibleOutline(model){return model?.polygon||clipPolygon(outline(model)||[])}
function polygonContains(p,x,y){for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];if((b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0])<-.000001)return false}return true}
// Independent segmentation fallback for foreshortened and off-center sheets.
// Fit a quadrilateral to the convex hull of a connected paper-like region.
function segmentSheet(g,w,h){
 if(Math.min(w,h)<70)return null;
 const blurred=smooth(g,w,h),hist=new Uint32Array(256);
 for(const x of blurred)hist[x]++;
 let min=0,max=255;while(min<255&&!hist[min])min++;while(max>0&&!hist[max])max--;
 if(max-min<26)return null;
 const thresholds=[otsu(blurred),Math.round((min+max)/2),Math.round(min*.35+max*.65)];
 const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 function hull(p){p.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);let low=[],high=[];for(const q of p){while(low.length>1&&cross(low[low.length-2],low[low.length-1],q)<=0)low.pop();low.push(q)}for(let i=p.length-1;i>=0;i--){let q=p[i];while(high.length>1&&cross(high[high.length-2],high[high.length-1],q)<=0)high.pop();high.push(q)}return low.slice(0,-1).concat(high.slice(0,-1))}
 let best=null;
 for(const threshold of [...new Set(thresholds)])for(const polarity of [1,-1]){
  const seen=new Uint8Array(w*h),queue=new Int32Array(w*h),on=i=>polarity>0?blurred[i]>threshold:blurred[i]<=threshold;
  for(let i=0;i<seen.length;i++){
   if(seen[i]||!on(i))continue;
   let head=0,tail=1,minX=w,minY=h,maxX=0,maxY=0;queue[0]=i;seen[i]=1;
   const loX=new Int32Array(h).fill(w),hiX=new Int32Array(h).fill(-1),loY=new Int32Array(w).fill(h),hiY=new Int32Array(w).fill(-1);
   while(head<tail){let k=queue[head++],x=k%w,y=(k-x)/w;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);loX[y]=Math.min(loX[y],x);hiX[y]=Math.max(hiX[y],x);loY[x]=Math.min(loY[x],y);hiY[x]=Math.max(hiY[x],y);
    for(const z of [x?k-1:-1,x<w-1?k+1:-1,y?k-w:-1,y<h-1?k+w:-1])if(z>=0&&!seen[z]&&on(z)){seen[z]=1;queue[tail++]=z}
   }
   if(tail<w*h*.055||tail>w*h*.91||minX<2||minY<2||maxX>w-3||maxY>h-3||maxX-minX<w*.13||maxY-minY<h*.13)continue;
   let pts=[];for(let y=minY;y<=maxY;y++)if(hiX[y]>=0)pts.push([loX[y]/(w-1),y/(h-1)],[hiX[y]/(w-1),y/(h-1)]);
   for(let x=minX;x<=maxX;x++)if(hiY[x]>=0)pts.push([x/(w-1),loY[x]/(h-1)],[x/(w-1),hiY[x]/(h-1)]);
   const poly=hull(pts),area=polygonArea(poly);
   if(poly.length<4||area<.065||tail/(w*h*area)<.55)continue;
   const q=poly.map(p=>p.slice());
   while(q.length>4){let at=0,m=Infinity;for(let j=0;j<q.length;j++){let v=Math.abs(cross(q[(j+q.length-1)%q.length],q[j],q[(j+1)%q.length]));if(v<m){m=v;at=j}}q.splice(at,1)}
   const qa=quadArea(q);if(qa<.055||qa/area<.84)continue;
   let turn=0,bestTop=-Infinity;for(let j=0;j<4;j++){const p=q[j],r=q[(j+1)%4],s=(r[0]-p[0])*w/Math.max(1,Math.hypot((r[0]-p[0])*w,(r[1]-p[1])*h));if(s>bestTop){turn=j;bestTop=s}}
   const model={quad:q.slice(turn).concat(q.slice(0,turn)),area:qa,curved:false,polarity,segmented:true};
   const edge=scoreEdges(blurred,w,h,model,polarity);if(!edge||edge.weakest<12)continue;
   model.score=edge.weakest+edge.contrast*.35+qa*25;if(!best||model.score>best.score)best=model
  }
 }
 return best
}

function mapFor(model){if(model.mids)return manualCurveMap(model.quad,model.mids);if(model.rotated){const inner=mapFor(model.rotated.model),t=model.rotated.transform;if(!inner)return null;return(u,v)=>{const turn=model.rotated.turn||0,[x,y]=turn===1?inner(1-v,u):turn===2?inner(1-u,1-v):turn===3?inner(v,1-u):inner(u,v);return [t.a*x+t.b*y+t.c,t.d*x+t.e*y+t.f]}}const base=homography(model.quad);if(!base)return null;const sides=model.sides;if(!sides||!model.curved)return base;
 // Projective mapping plus the deviations of the four measured curves from
 // their projective chords. Blends those deviations through the page.
 const dev=(side,t)=>{const v=side<2,q=side===0?base(0,t):side===1?base(1,t):side===2?base(t,0):base(t,1);return v?val(sides[side],q[1])-q[0]:val(sides[side],q[0])-q[1]};
 let ends=Array.from({length:4},(_,i)=>[dev(i,0),dev(i,1)]);const offset=(i,t)=>dev(i,t)-(1-t)*ends[i][0]-t*ends[i][1];
 const map=(u,v)=>{let q=base(u,v);return[q[0]+(1-u)*offset(0,v)+u*offset(1,v),q[1]+(1-v)*offset(2,u)+v*offset(3,u)]};
 for(let j=0;j<=10;j++)for(let i=0;i<=10;i++){const u=i/10,v=j/10,p=map(u,v),a=map(u+.001,v),b=map(u,v+.001);if(p.some(x=>x<-.005||x>1.005)||((a[0]-p[0])*(b[1]-p[1])-(a[1]-p[1])*(b[0]-p[0]))<.00000007)return null}
 return map
}
function sampleGray(g,w,h,x,y){return g[clamp(Math.round(y),0,h-1)*w+clamp(Math.round(x),0,w-1)]}
function scoreEdges(g,w,h,model,polarity){
 const M=mapFor(model);if(!M)return null;
 let scores=[],all=[];
 for(let i=0;i<4;i++){let arr=[];for(let k=1;k<=15;k++){let t=.07+.86*k/16;let u=i===0?0:i===1?1:t,v=i===2?0:i===3?1:t,a=M(u,v),center=M(.5,.5),dx=center[0]-a[0],dy=center[1]-a[1],len=Math.hypot(dx*w,dy*h)||1,step=clamp(Math.min(w,h)*.013,3,7);
 // In/out photometric evidence, avoiding the extreme corners.
 let inside=[],outside=[];for(let f of [.9,1.4,1.9]){inside.push(sampleGray(g,w,h,(a[0]+dx/len*step*f)*w,(a[1]+dy/len*step*f)*h));outside.push(sampleGray(g,w,h,(a[0]-dx/len*step*f)*w,(a[1]-dy/len*step*f)*h))}
 arr.push(polarity*(median(inside)-median(outside)))}
 let med=median(arr),support=arr.filter(x=>x>=4).length/arr.length;if(med<7||support<.60)return null;scores.push(med);all.push(...arr)
 }
 return {contrast:median(all),weakest:Math.min(...scores)}
}
function fitModel(p,w,h,g,polarity,box){
 let sides=[fitCurve(p[0],h-1,w-1),fitCurve(p[1],h-1,w-1),fitCurve(p[2],w-1,h-1),fitCurve(p[3],w-1,h-1)];if(sides.some(x=>!x))return null;
 let [l,r,t,b]=sides, [x0,y0,x1,y1]=box.map((v,i)=>v/(i%2?h-1:w-1)),q=[intersect(l,t,x0,y0),intersect(r,t,x1,y0),intersect(r,b,x1,y1),intersect(l,b,x0,y1)];
 if(q.some(x=>!x))return null; // Reject clipped pages. Never guess boundaries outside the photo.
 if(q.some(p=>p.some(x=>x<.003||x>.997)))return null;
 let area=quadArea(q);if(area<.19||area>.985)return null;
 let model={quad:q,sides,curved:sides.some(x=>x.curved),area};let edge=scoreEdges(g,w,h,model,polarity);if(!edge)return null;model.polarity=polarity;model.contrast=edge.contrast;model.score=edge.weakest*.6+edge.contrast*.4+area*12-sides.reduce((n,x)=>n+x.error*80,0);return model
}
function componentModels(g,w,h,threshold,polarity){
 let mask=new Uint8Array(w*h);for(let i=0;i<mask.length;i++)mask[i]=polarity>0?g[i]>threshold:g[i]<=threshold;
 // One-pixel closing bridges tiny shadow/print gaps without inventing boundaries.
 let dilated=new Uint8Array(mask.length);for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){let i=y*w+x;dilated[i]=mask[i]||mask[i-1]||mask[i+1]||mask[i-w]||mask[i+w]}
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){let i=y*w+x;mask[i]=dilated[i]&&dilated[i-1]&&dilated[i+1]&&dilated[i-w]&&dilated[i+w]}
 let labels=new Int32Array(mask.length),queue=new Int32Array(mask.length),lab=0,candidates=[];
 for(let i=0;i<mask.length;i++)if(mask[i]&&!labels[i]){lab++;let tail=1,head=0,x0=w,y0=h,x1=0,y1=0;labels[i]=lab;queue[0]=i;
 while(head<tail){let a=queue[head++],x=a%w,y=(a-x)/w;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
 if(x&&mask[a-1]&&!labels[a-1]){labels[a-1]=lab;queue[tail++]=a-1}if(x+1<w&&mask[a+1]&&!labels[a+1]){labels[a+1]=lab;queue[tail++]=a+1}if(y&&mask[a-w]&&!labels[a-w]){labels[a-w]=lab;queue[tail++]=a-w}if(y+1<h&&mask[a+w]&&!labels[a+w]){labels[a+w]=lab;queue[tail++]=a+w}}
 let bw=x1-x0+1,bh=y1-y0+1,area=tail/(w*h),fill=tail/(bw*bh);
 if(area>.16&&area<.985&&bw>w*.37&&bh>h*.37&&fill>.45&&x0>1&&x1<w-2&&y0>1&&y1<h-2&&x0<w*.6&&y0<h*.6&&x1>w*.4&&y1>h*.4)candidates.push({lab,box:[x0,y0,x1,y1],area,fill})
 }
 candidates.sort((a,b)=>b.area-a.area);let out=[];
 for(let {lab,box,fill} of candidates.slice(0,2)){
 let [x0,y0,x1,y1]=box,e=extrema(labels,w,h,lab,box),points=[[],[],[],[]],dy=y1-y0,dx=x1-x0;
 for(let y=Math.ceil(y0+dy*.18);y<=y0+dy*.82;y+=Math.max(1,Math.floor(dy/70)))if(e.hiX[y]-e.loX[y]>dx*.40){points[0].push([y,e.loX[y]]);points[1].push([y,e.hiX[y]])}
 for(let x=Math.ceil(x0+dx*.18);x<=x0+dx*.82;x+=Math.max(1,Math.floor(dx/70)))if(e.hiY[x]-e.loY[x]>dy*.40){points[2].push([x,e.loY[x]]);points[3].push([x,e.hiY[x]])}
 let model=fitModel(points,w,h,g,polarity,box);if(model){model.score+=fill*8;out.push(model)}
 }
 return out
}
// A second independent detector searches coherent high-gradient edges on
// scanlines. It handles shadows/low-contrast paper that global thresholding misses.
function gradientModel(g,w,h,polarity){
 const points=[[],[],[],[]];
 for(let side=0;side<4;side++){
 const vertical=side<2,far=side===1||side===3,n=vertical?h:w,m=vertical?w:h,step=Math.max(2,Math.floor(m*.012));
 for(let j=Math.round(n*.22);j<=n*.78;j+=Math.max(1,Math.floor(n/55))){
 let best=null,at=i=>vertical?g[j*w+i]:g[i*w+j];
 for(let k=step+1;k<m*.43;k++){let i=far?m-1-k:k,dir=far?-1:1,inside=0,outside=0;
 for(let z=1;z<=step;z++){inside+=at(i+dir*z);outside+=at(i-dir*z)}
 let diff=polarity*(inside-outside)/step,score=diff*(1-.50*k/m);if(diff>7&&(!best||score>best.score))best={i,score}}
 if(best)points[side].push([j,best.i]);
 }}
 return fitModel(points,w,h,g,polarity,[w*.1,h*.1,w*.9,h*.9])
}
// Global oriented Hough voting: use the complete gradient field instead of
// selecting a single strongest edge on each scanline. Candidate lines must
// form a closed convex quadrilateral and have independent photometric
// evidence along all four sides. Ambiguous alternatives are rejected.
function houghModel(g,w,h,polarity){
 const slopes=Array.from({length:33},(_,i)=>(i-16)*.045),step=2;
 function lines(vertical){
  const n=vertical?h:w,m=vertical?w:h,stride=Math.ceil(m/step)+4,bins=slopes.map(()=>new Float32Array(stride));
  for(let y=2;y<h-2;y+=2)for(let x=2;x<w-2;x+=2){
   let i=y*w+x,gx=(g[i+1-w]+2*g[i+1]+g[i+1+w]-g[i-1-w]-2*g[i-1]-g[i-1+w])/4,gy=(g[i+w-1]+2*g[i+w]+g[i+w+1]-g[i-w-1]-2*g[i-w]-g[i-w+1])/4;
   let a=vertical?gx:gy,b=vertical?gy:gx,mag=Math.abs(a);if(mag<5||Math.abs(b)>mag*.8)continue;
   let k=Math.round(-b/a/.045)+16,z=vertical?x:y,t=(vertical?y:x)-(n-1)/2;
   for(let j=Math.max(0,k-2);j<=Math.min(32,k+2);j++){let q=Math.round((z-slopes[j]*t)/step)+1;if(q>0&&q<stride)bins[j][q]+=Math.min(38,mag)*(1-.12*Math.abs(k-j))}
  }
  let side=[[],[]];
  for(let j=0;j<slopes.length;j++)for(let k=2;k<stride-2;k++){
   let center=(k-1)*step,score=bins[j][k]+.65*(bins[j][k-1]+bins[j][k+1]);
   if(center<m*.025||center>m*.975||score<n*.8)continue;
   let p={a:slopes[j],b:center,score},group=center<m*.5?0:1;side[group].push(p);
  }
  return side.map(ps=>{ps.sort((a,b)=>b.score-a.score);let out=[];for(let p of ps){if(out.some(q=>Math.abs(q.b-p.b)<m*.035&&Math.abs(q.a-p.a)<.16))continue;
   // Verify that votes span the edge, rather than a short printed fragment.
   let hits=0,segments=new Set(),count=0;
   for(let t=Math.round(n*.12);t<n*.88;t+=Math.max(2,Math.round(n/55))){
    let z=p.b+p.a*(t-(n-1)/2);if(z<4||z>m-5)continue;count++;
    let at=k=>vertical?sampleGray(g,w,h,k,t):sampleGray(g,w,h,t,k),best=0;
    for(let shift=-3;shift<=3;shift++){let k=z+shift,d=Math.abs((at(k+2)+at(k+3)-at(k-2)-at(k-3))/2);best=Math.max(best,d)}
    if(best>=5){hits++;segments.add(Math.floor(t/n*8))}
   }
   if(hits>=count*.55&&segments.size>=4){out.push(p);if(out.length===4)break}
  }return out})
 }
 const [l,r]=lines(true),[t,b]=lines(false),models=[];
 function cross(v,h){let x0=v.b-v.a*(hDim-1)/2,y0=h.b-h.a*(w-1)/2,d=1-v.a*h.a;if(Math.abs(d)<.15)return null;let x=(v.a*y0+x0)/d;return[x/(w-1),(h.a*x+y0)/(hDim-1)]}
 const hDim=h;
 for(let a of l)for(let c of r)for(let d of t)for(let e of b){
  let q=[cross(a,d),cross(c,d),cross(c,e),cross(a,e)];if(q.some(p=>!p||p.some(x=>x<.005||x>.995)))continue;
  let area=quadArea(q);if(area<.19||area>.985)continue;
  let model={quad:q,curved:false,area,polarity,hough:true},edge=scoreEdges(g,w,h,model,polarity);if(!edge)continue;
  model.contrast=edge.contrast;model.score=edge.weakest*.6+edge.contrast*.4+area*12;models.push(model)
 }
 models.sort((a,b)=>b.score-a.score);let best=models[0];if(!best)return null;
 if(models.some(m=>m!==best&&m.score>best.score*.94&&m.quad.reduce((n,q,i)=>n+distance(q,best.quad[i]),0)/4>.065))return null;
 return best
}
function detect(g,w,h,fast=false){
 if(w<70||h<70)return null;
 const s=smooth(g,w,h),border=[],center=[];
 for(let i=0;i<40;i++){let x=Math.round(i*(w-1)/39),y=Math.round(i*(h-1)/39);border.push(s[x],s[(h-1)*w+x],s[y*w],s[y*w+w-1])}
 for(let y=Math.floor(h*.3);y<h*.7;y+=Math.max(1,Math.floor(h/15)))for(let x=Math.floor(w*.3);x<w*.7;x+=Math.max(1,Math.floor(w/15)))center.push(s[y*w+x]);
 let bg=median(border),paper=median(center),o=otsu(s),mid=(bg+paper)/2,thresholds=Array.from(new Set([o,Math.round(mid),Math.round(bg*.65+paper*.35),Math.round(bg*.35+paper*.65)].map(x=>clamp(x,2,253))));if(fast)thresholds=thresholds.slice(0,2);
 let candidates=[];for(let pol of [paper>=bg?1:-1,paper>=bg?-1:1]){for(let t of thresholds)candidates.push(...componentModels(s,w,h,t,pol));if(!fast||!candidates.length){let m=gradientModel(s,w,h,pol);if(m)candidates.push(m)}}
 if(!candidates.length)return null;candidates.sort((a,b)=>b.score-a.score);
 const best=candidates[0]; // Conflicting strong contours require a manual choice.
 if(candidates.some(m=>m!==best&&m.score>best.score*.93&&m.quad.reduce((n,q,i)=>n+distance(q,best.quad[i]),0)/4>.075))return null;
 return best
}
// Bilinear edge sampling avoids detector-grid rounding and staircase artifacts.
function sampleLinear(g,w,h,x,y){x=clamp(x,0,w-1);y=clamp(y,0,h-1);let i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j,k=Math.min(i+1,w-1),l=Math.min(j+1,h-1);return (g[j*w+i]*(1-a)+g[j*w+k]*a)*(1-b)+(g[l*w+i]*(1-a)+g[l*w+k]*a)*b}
function outline(model,steps=24){const map=mapFor(model);if(!map)return null;let path=[];for(let i=0;i<=steps;i++)path.push(map(i/steps,0));for(let i=1;i<=steps;i++)path.push(map(1,i/steps));for(let i=1;i<=steps;i++)path.push(map(1-i/steps,1));for(let i=1;i<steps;i++)path.push(map(0,1-i/steps));return path}
function refine(g,w,h,model){
 if(!model||!model.polarity||model.rotated)return model;
 const map=mapFor(model);if(!map)return model;const radius=Math.max(3,Math.min(13,Math.min(w,h)*.018)),points=[[],[],[],[]],moves=[];
 for(let side=0;side<4;side++){let offsets=[];
  for(let k=1;k<=43;k++){
   let t=.025+k*.95/44,u=side===0?0:side===1?1:t,v=side===2?0:side===3?1:t,[px,py]=map(u,v),[qx,qy]=map(side===0?.025:side===1?.975:u,side===2?.025:side===3?.975:v);
   let x=px*(w-1),y=py*(h-1),dx=(qx-px)*(w-1),dy=(qy-py)*(h-1),len=Math.hypot(dx,dy);if(len<1)continue;dx/=len;dy/=len;
   let best=null,candidates=[];
   for(let d=-radius;d<=radius;d+=.5){if(x+dx*d<2||x+dx*d>w-3||y+dy*d<2||y+dy*d>h-3)continue;
    let a=0,b=0;for(let f of [1,2.5,4]){a+=sampleLinear(g,w,h,x+dx*(d+f),y+dy*(d+f));b+=sampleLinear(g,w,h,x+dx*(d-f),y+dy*(d-f))}
    let diff=model.polarity*(a-b)/3,cost=diff-Math.abs(d)*1.2;if(diff>=7)candidates.push({d,diff,cost})
   }
   candidates.sort((a,b)=>b.cost-a.cost);best=candidates[0];if(!best||best.diff<Math.max(7,model.contrast*.16))continue;
   // A second strong transition far away means printed rule / shadow ambiguity.
   if(candidates.some(c=>Math.abs(c.d-best.d)>4&&c.cost>best.cost*.91))continue;
   // Keep an approximately one-pixel safety rim outside the detected edge.
   let d=best.d-.65,xx=x+dx*d,yy=y+dy*d;offsets.push(d);points[side].push(side<2?[yy,xx]:[xx,yy])
  }
  if(offsets.length<25)return model;
  moves.push(median(offsets.map(Math.abs)));
  points[side].sort((a,b)=>a[0]-b[0])
 }
 if(Math.max(...moves)>radius*.76)return model;
 const box=[Math.min(...model.quad.map(p=>p[0]))*(w-1),Math.min(...model.quad.map(p=>p[1]))*(h-1),Math.max(...model.quad.map(p=>p[0]))*(w-1),Math.max(...model.quad.map(p=>p[1]))*(h-1)];
 const next=fitModel(points,w,h,g,model.polarity,box);
 if(!next||Math.abs(next.area-model.area)>model.area*.12||next.quad.some((q,i)=>distance(q,model.quad[i])>.04)||next.contrast<model.contrast*.50)return model;
 next.refined=true;return next
}
// Rotated working frame for documents turned diagonally in the viewfinder.
// Source-edge validation after mapping back prevents artificial padding from
// being mistaken for a complete sheet. Only runs when normal detection fails.
function rotatedDetection(g,w,h,angle){
 const c=Math.cos(angle),s=Math.sin(angle),rw=Math.ceil(Math.abs(w*c)+Math.abs(h*s)),rh=Math.ceil(Math.abs(w*s)+Math.abs(h*c)),cx=(w-1)/2,cy=(h-1)/2,rx=(rw-1)/2,ry=(rh-1)/2,out=new Uint8Array(rw*rh);
 for(let y=0;y<rh;y++)for(let x=0;x<rw;x++){let a=x-rx,b=y-ry;out[y*rw+x]=sampleLinear(g,w,h,c*a+s*b+cx,-s*a+c*b+cy)}
 const m=detect(out,rw,rh,true);if(!m)return null;
 const t={a:c*(rw-1)/(w-1),b:s*(rh-1)/(w-1),c:(cx-c*rx-s*ry)/(w-1),d:-s*(rw-1)/(h-1),e:c*(rh-1)/(h-1),f:(cy+s*rx-c*ry)/(h-1)};
 const q=m.quad.map(([x,y])=>[t.a*x+t.b*y+t.c,t.d*x+t.e*y+t.f]),area=quadArea(q);
 if(area<.19||area>.985||q.some(p=>p.some(v=>v<.008||v>.992)))return null;
 let turn=0,bestOrientation=-Infinity;for(let i=0;i<4;i++){let a=q[i],b=q[(i+1)%4],z=q[(i+2)%4],d=q[(i+3)%4],dx=b[0]-a[0],dy=b[1]-a[1];if(dx<=0)continue;let score=dx/Math.max(1e-6,Math.hypot(dx,dy))+((z[1]+d[1])-(a[1]+b[1]))*.12;if(score>bestOrientation){bestOrientation=score;turn=i}}
 let model={quad:q.slice(turn).concat(q.slice(0,turn)),curved:m.curved,area,polarity:m.polarity,rotated:{model:m,transform:t,turn},contrast:m.contrast,score:m.score};
 const path=outline(model);if(!path||path.some(p=>p.some(v=>v<.004||v>.996)))return null;
 const edge=scoreEdges(g,w,h,model,m.polarity);if(!edge||edge.weakest<8)return null;
 model.contrast=edge.contrast;model.score=edge.weakest*.6+edge.contrast*.4+area*12;return model
}
// Fit lines to distributed evidence. A hand can interrupt an edge without
// becoming a new corner. Work in image pixels so rotation is isotropic.
function partialSheet(g,w,h){
 const W=w-1,H=h-1,cx=W/2,cy=H/2,D=Math.hypot(w,h),span=Math.min(w,h);
 if(span<80)return null;
 const at=(x,y)=>sampleGray(g,w,h,x,y);
 const pts=[],bins=Array.from({length:180},()=>new Uint16Array(Math.ceil(D/2)+2)),
 normals=bins.map((_,i)=>[Math.cos(i*Math.PI/90),Math.sin(i*Math.PI/90)]);
 // Use broad gradients to downweight thin printed strokes.
 for(let y=3;y<h-3;y+=2)for(let x=3;x<w-3;x+=2){
  const i=y*w+x,gx=g[i+2]-g[i-2],gy=g[i+2*w]-g[i-2*w],mag=Math.hypot(gx,gy);
  if(mag<22)continue;
  if(Math.abs(at(x+gx*5/mag,y+gy*5/mag)-at(x-gx*5/mag,y-gy*5/mag))<18)continue;
  let dx=x-cx,dy=y-cy,angle=Math.round(Math.atan2(dy,dx)*90/Math.PI);
  if(Math.abs(dx*gx+dy*gy)<mag*span*.095)continue;
  pts.push([dx,dy]);
  for(let j=angle-42;j<=angle+42;j++){
   const k=(j+180)%180,[a,b]=normals[k],d=dx*a+dy*b;
   if(d>span*.145)bins[k][Math.round(d/2)]++
  }
 }
 if(pts.length<span*.7)return null;
 let peaks=[];
 for(let k=0;k<180;k++)for(let r=1;r<bins[k].length-1;r++){
  let p=bins[k],v=p[r]+.6*(p[r-1]+p[r+1]);
  if(v>span*.07&&p[r]>=p[r-1]&&p[r]>=p[r+1])peaks.push({v,k,r:r*2})
 }
 peaks.sort((a,b)=>b.v-a.v);
 const edges=[],dot=(l,m)=>l.a*m.a+l.b*m.b;
 for(const peak of peaks.slice(0,160)){
  let [a,b]=normals[peak.k],r=peak.r;
  if(edges.some(l=>a*l.a+b*l.b>.98&&Math.abs(l.r-r)<span*.045))continue;
  // Robust orthogonal line fit in a shrinking band.
  for(const eps of [5,3]){
   let sx=0,sy=0,sxx=0,sxy=0,n=0;
   for(let [x,y] of pts){let u=b*x-a*y,v=a*x+b*y-r;if(Math.abs(v)>eps)continue;
    sx+=u;sy+=v;sxx+=u*u;sxy+=u*v;n++}
   if(n<12||n*sxx-sx*sx<n*n*20)break;
   let slope=clamp((n*sxy-sx*sy)/(n*sxx-sx*sx),-.06,.06),norm=Math.hypot(1,slope);
   r=(r+(sy-slope*sx)/n)/norm;[a,b]=[(a-b*slope)/norm,(b+a*slope)/norm]
  }
  if(edges.some(l=>a*l.a+b*l.b>.98&&Math.abs(l.r-r)<span*.04))continue;
  let signs=[[],[]];
  for(let t=-D/2;t<D/2;t+=3){
   let x=cx+a*r+b*t,y=cy+b*r-a*t;if(x<4||y<4||x>W-4||y>H-4)continue;
   let diff=at(x-a*3,y-b*3)-at(x+a*3,y+b*3);
   if(Math.abs(diff)<19)continue;
   let far=at(x-a*6,y-b*6)-at(x+a*6,y+b*6);
   if(diff*far>180)signs[diff>0?1:0].push(t)
  }
  let sign=signs[1].length>=signs[0].length?1:0,s=signs[sign];
  if(s.length*3<span*.23||s[s.length-1]-s[0]<span*.29)continue;
  edges.push({a,b,r,sign,score:s.length});
  if(edges.length>=14)break;
 }
 function cross(l,m){let d=l.a*m.b-l.b*m.a;return [(cx+(l.r*m.b-l.b*m.r)/d)/W,(cy+(l.a*m.r-l.r*m.a)/d)/H]}
 let best=null;
 for(const left of edges)for(const right of edges){
  if(dot(left,right)>-.75||left.sign!==right.sign)continue;
  const ends=edges.filter(e=>e.sign===left.sign&&Math.abs(dot(e,left))<.57&&Math.abs(dot(e,right))<.57);
  for(const top of ends)for(let bottom of [...ends,null]){
   if(left.a*top.b-left.b*top.a<.6)continue;
   if(bottom&&dot(top,bottom)>-.75)continue;
   if(!bottom){
    let a=-top.a,b=-top.b,r=Math.abs(a)*cx+Math.abs(b)*cy;
    bottom={a,b,r,inferred:true,score:0}
   }
   let q=[cross(left,top),cross(right,top),cross(right,bottom),cross(left,bottom)];
   if(q.some(p=>p.some(v=>!Number.isFinite(v)||v<-.23||v>1.23)))continue;
   let area=0,outside=0,score=0,valid=true;
   for(let i=0;i<4;i++){
    const p=q[i],z=q[(i+1)%4],line=[top,right,bottom,left][i];
    area+=p[0]*z[1]-p[1]*z[0];outside+=p.some(v=>v<0||v>1)?1:0;
    if(line.inferred)continue;
    let visible=0,hits=0,regions=0;
    for(let j=2;j<48;j++){
     let x=(p[0]+(z[0]-p[0])*j/50)*W,y=(p[1]+(z[1]-p[1])*j/50)*H;
     if(x<4||x>W-4||y<4||y>H-4)continue;
     visible++;
     let d=at(x-line.a*3,y-line.b*3)-at(x+line.a*3,y+line.b*3);
     if((line.sign?d:-d)>15){hits++;regions|=1<<Math.floor(j/10)}
    }
    if(visible<15||hits<visible*.56||regions.toString(2).split('1').length<4){valid=false;break}
    score+=hits/visible
   }
   area/=2;if(!valid||area<.19||area>1.35||outside>3||!homography(q))continue;
   score+=area*.3-outside*.03;
   if(best&&score<=best.score)continue;
   let turn=0,dx=-2;
   for(let i=0;i<4;i++){let p=q[i],z=q[(i+1)%4],d=(z[0]-p[0])*W/Math.hypot((z[0]-p[0])*W,(z[1]-p[1])*H);if(d>dx){dx=d;turn=i}}
   best={quad:q.slice(turn).concat(q.slice(0,turn)),score,area,curved:false,partial:!!outside||!!bottom.inferred,inferred:!!bottom.inferred,robust:true}
  }
 }
 return best
}
// Projection of local ink contrast, independent of the perimeter. No OCR.
function textAngle(g,w,h){
 const points=[],r=Math.max(3,Math.round(Math.min(w,h)*.012));
 for(let y=r;y<h-r;y+=2)for(let x=r;x<w-r;x+=2){
  let i=y*w+x,v=g[i],bg=(g[i-r]+g[i+r]+g[i-r*w]+g[i+r*w])/4;
  if(bg>118&&bg-v>35)points.push([x-w/2,y-h/2])
 }
 if(points.length<110||points.length>w*h*.047)return null;
 const n=Math.ceil(Math.hypot(w,h))+6,profile=new Float32Array(n);
 function energy(deg){
  let a=deg*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  profile.fill(0);
  for(let [x,y] of points){let t=(y*c-x*s+n)/3,k=Math.floor(t);profile[k]+=1-(t-k);profile[k+1]+=t-k}
  let e=0,peaks=0;
  for(let j=2;j<n-2;j++){let d=profile[j]-(profile[j-2]+profile[j+2])*.5;e+=Math.max(0,d)**2;if(d>4&&profile[j]>=profile[j-1]&&profile[j]>profile[j+1])peaks++}
  return {deg,e,peaks}
 }
 let scores=[];for(let d=-90;d<90;d+=2)scores.push(energy(d));
 scores.sort((a,b)=>b.e-a.e);let best=scores[0],base=best.deg;
 for(let i=-7;i<=7;i++){let m=energy(base+i*.25);if(m.e>best.e)best=m}
 if(best.peaks<4||best.e<scores[45].e*3||best.e<scores[6].e*1.22)return null;
 return best.deg
}
function textFrame(p){
 const deg=textAngle(p.g,p.w,p.h);if(deg==null||Math.abs(deg)<.65)return null;
 let a=deg*Math.PI/180,c=Math.cos(a),s=Math.sin(a),w=p.w-1,h=p.h-1;
 const W=Math.abs(c)*w+Math.abs(s)*h,H=Math.abs(c)*h+Math.abs(s)*w;
 const quad=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>[.5+(W*u*c-H*v*s)/(2*w),.5+(W*u*s+H*v*c)/(2*h)]);
 return {quad,curved:false,textOnly:true,partial:true}
}

function detectRGBA(data,w,h,fast=false){
 const p=grayscale(data,w,h,fast?300:480);let model=detect(p.g,p.w,p.h,fast);
 if(!model){
  // A low-detail frame cannot have a reliable visible document contour.
  let lo=255,hi=0;for(let v of p.g){lo=Math.min(lo,v);hi=Math.max(hi,v)}
  if(hi-lo>=25){let candidates=[];for(let angle of [-Math.PI/5,Math.PI/5]){let m=rotatedDetection(p.g,p.w,p.h,angle);if(m)candidates.push(m)}candidates.sort((a,b)=>b.score-a.score);
   if(candidates.length&&!(candidates.length>1&&candidates[1].score>candidates[0].score*.92&&Math.abs(candidates[0].area-candidates[1].area)>.07))model=candidates[0]
  }
 }
 if(!model){
  let options=[];for(let polarity of [1,-1]){let h=houghModel(smooth(p.g,p.w,p.h),p.w,p.h,polarity);if(h)options.push(h)}
  options.sort((a,b)=>b.score-a.score);
  if(options.length)model=options[0];
 }
 // Equal-luminance colored backgrounds can hide the edge in grayscale.
 // Evaluate independent chromatic-opponent projections only on failure.
 if(!model){
  const colors=[new Uint8Array(p.w*p.h),new Uint8Array(p.w*p.h)];
  let lo=[255,255],hi=[0,0];
  for(let y=0;y<p.h;y++)for(let x=0;x<p.w;x++){
   const i=(Math.min(h-1,Math.floor((y+.5)*h/p.h))*w+Math.min(w-1,Math.floor((x+.5)*w/p.w)))*4,j=y*p.w+x,r=data[i],g=data[i+1],b=data[i+2],v=[128+(r-g)*.5,128+(b-(r+g)/2)*.5];
   for(let k=0;k<2;k++){colors[k][j]=clamp(Math.round(v[k]),0,255);lo[k]=Math.min(lo[k],v[k]);hi[k]=Math.max(hi[k],v[k])}
  }
  let candidates=[];
  for(let k=0;k<2;k++)if(hi[k]-lo[k]>18){let c=detect(colors[k],p.w,p.h,fast);if(c){c.chromatic=true;candidates.push(c)}}
  candidates.sort((a,b)=>b.score-a.score);
  if(candidates.length&&!candidates.some(c=>c!==candidates[0]&&c.quad.reduce((n,q,i)=>n+distance(q,candidates[0].quad[i]),0)/4>.06))model=candidates[0]
 }
 if(model&&!fast&&!model.rotated&&!model.chromatic){const hi=grayscale(data,w,h,1050);let hough=model.hough;model=refine(hi.g,hi.w,hi.h,model);if(hough)model.hough=true}
 if(!model||model.area<.26){const alt=partialSheet(p.g,p.w,p.h);if(alt&&(!model||!alt.inferred&&alt.area>model.area*1.25))model=alt}
 if(!model){model=segmentSheet(p.g,p.w,p.h)}
 return model
}

function metricAspect(model,w,h){
 if(!model||model.curved||model.partial||model.textOnly||model.polygon||!model.quad||model.quad.some(p=>p.some(v=>v<.01||v>.99)))return null;
 const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=model.quad.map(([x,y])=>[(x-.5)*(w-1),(y-.5)*(h-1)]);
 const dx1=x1-x2,dx2=x3-x2,dx3=x0-x1+x2-x3,dy1=y1-y2,dy2=y3-y2,dy3=y0-y1+y2-y3,det=dx1*dy2-dx2*dy1;
 if(Math.abs(det)<1e-6)return null;
 const p=(dx3*dy2-dx2*dy3)/det,q=(dx1*dy3-dx3*dy1)/det;
 if(Math.abs(p*q)<.018)return null;
 const ax=x1-x0+p*x1,ay=y1-y0+p*y1,bx=x3-x0+q*x3,by=y3-y0+q*y3;
 const f2=-(ax*bx+ay*by)/(p*q),long=Math.max(w,h);
 if(!(f2>(.45*long)**2&&f2<(2.2*long)**2))return null;
 const ratio=Math.sqrt((ax*ax+ay*ay+f2*p*p)/(bx*bx+by*by+f2*q*q));
 return Number.isFinite(ratio)&&ratio>=.22&&ratio<=4.5?ratio:null
}

function sizeFor(model,w,h){const q=model.quad.map(([x,y])=>[x*w,y*h]);if(!model.curved){
 const W=Math.max(1,(distance(q[0],q[1])+distance(q[3],q[2]))/2),H=Math.max(1,(distance(q[0],q[3])+distance(q[1],q[2]))/2);
 const ratio=metricAspect(model,w,h),factor=ratio?ratio/(W/H):1;
 // Preserve pixel area and keep the correction bounded when calibration is uncertain.
 if(ratio&&factor>.55&&factor<1.85)return [Math.max(1,Math.round(Math.sqrt(W*H*ratio))),Math.max(1,Math.round(Math.sqrt(W*H/ratio)))];
 return [Math.round(W),Math.round(H)]
 }const map=mapFor(model);function length(horizontal,at){let prev=null,n=0;for(let i=0;i<=40;i++){let [x,y]=horizontal?map(i/40,at):map(at,i/40),point=[x*w,y*h];if(prev)n+=distance(prev,point);prev=point}return n}return [Math.round((length(true,0)+2*length(true,.5)+length(true,1))/4),Math.round((length(false,0)+2*length(false,.5)+length(false,1))/4)]}
function resample(src,w,h,ow,oh,map){
 let dst=new Uint8ClampedArray(ow*oh*4);
 for(let y=0;y<oh;y++)for(let x=0;x<ow;x++){
 let [u,v]=map(x/Math.max(1,ow-1),y/Math.max(1,oh-1)),sx=u*(w-1),sy=v*(h-1),o=(y*ow+x)*4;
 if(sx<-.6||sx>w-.4||sy<-.6||sy>h-.4){dst[o]=dst[o+1]=dst[o+2]=dst[o+3]=255;continue}
 sx=clamp(sx,0,w-1);sy=clamp(sy,0,h-1);let ix=Math.floor(sx),iy=Math.floor(sy),fx=sx-ix,fy=sy-iy,i=(iy*w+ix)*4,j=(iy*w+Math.min(w-1,ix+1))*4,k=(Math.min(h-1,iy+1)*w+ix)*4,l=(Math.min(h-1,iy+1)*w+Math.min(w-1,ix+1))*4;
 for(let z=0;z<3;z++)dst[o+z]=(src[i+z]*(1-fx)+src[j+z]*fx)*(1-fy)+(src[k+z]*(1-fx)+src[l+z]*fx)*fy;dst[o+3]=255
 }
 return dst
}
// Estimate text-line bending geometrically without recognizing any characters.
// Profiles of dark ink along adjacent vertical strips are compared in bands.
// Only accept a coherent, smooth, well-supported displacement field.
function estimateWarp(g,w,h,focus=false){
 if(focus===true){
  const active=[],r=Math.max(3,Math.round(h*.009));
  for(let x=0;x<w;x++){
   let count=0;
   for(let y=r;y<h-r;y+=2){
    const i=y*w+x;
    if(g[i]<175&&g[i-w*r]+g[i+w*r]-2*g[i]>65)count++
   }
   if(count>=Math.max(5,h*.012))active.push(x)
  }
  if(active.length<w*.12)return null;
  let left=active[Math.floor(active.length*.04)],right=active[Math.floor(active.length*.96)];
  if(right-left<w*.2)return null;
  const a=clamp(left/w,.05,.85),b=clamp(right/w,.15,.95);
  if(b-a<.18)return null;
  const model=estimateWarp(g,w,h,[a,b]);return model
 }
 if(w<100||h<140)return null;
 let [start,end]=focus||[.12,.88],n=9,xs=Array.from({length:n},(_,i)=>start+(end-start)*i/(n-1)),profiles=[],dy=Math.max(3,Math.round(h*.009)),half=Math.max(3,Math.round(w*.035));
 for(let x of xs){let p=new Float64Array(h),cx=Math.round(x*(w-1));for(let y=dy;y<h-dy;y++){let v=0;for(let xx=cx-half;xx<=cx+half;xx++){let a=g[y*w+xx],b=(g[(y-dy)*w+xx]+g[(y+dy)*w+xx])/2;v+=Math.max(0,b-a-7)}p[y]=v/(2*half+1)}profiles.push(p)}
 function pair(p,q,lo,hi){
 let max=Math.max(3,Math.min(24,Math.round(h*.038))),scores=[],peaks=0;for(let y=lo+2;y<hi-2;y++)if(p[y]>3&&p[y]>=p[y-1]&&p[y]>p[y+1])peaks++;if(peaks<3)return null;
 for(let d=-max;d<=max;d++){let ab=0,aa=0,bb=0,sa=0,sb=0,count=0;for(let y=lo;y<hi;y++){let x=p[y],z=q[y+d];if(z===undefined)continue;ab+=x*z;aa+=x*x;bb+=z*z;sa+=x;sb+=z;count++}let den=Math.sqrt(Math.max(0,(aa-sa*sa/count)*(bb-sb*sb/count))),corr=den>1?(ab-sa*sb/count)/den:0;scores.push({d,corr,score:corr-Math.abs(d)*.007})}
 scores.sort((a,b)=>b.score-a.score);let best=scores[0],alt=scores.find(z=>Math.abs(z.d-best.d)>2);if(best.corr<.54||Math.abs(best.d)===max||alt&&best.score-alt.score<.045)return null;return best.d
 }
 function band(lo,hi){let ds=[];for(let i=0;i<n-1;i++)ds.push(pair(profiles[i],profiles[i+1],lo,hi));if(ds.filter(d=>d!==null).length<6)return null;
 for(let i=0;i<ds.length;i++)if(ds[i]===null){let l=i-1,r=i+1;while(l>=0&&ds[l]===null)l--;while(r<ds.length&&ds[r]===null)r++;ds[i]=l<0?ds[r]:r>=ds.length?ds[l]:(ds[l]+ds[r])/2}
 let offsets=[0];for(let d of ds)offsets.push(offsets[offsets.length-1]+d);let anchor=offsets[4];offsets=offsets.map(x=>x-anchor);if(offsets.some(x=>Math.abs(x)>h*.085))return null;return offsets.map((x,i)=>(offsets[Math.max(0,i-1)]+2*x+offsets[Math.min(n-1,i+1)])/4/h)}
 let whole=band(Math.round(h*.10),Math.round(h*.90)),bands=[band(Math.round(h*.09),Math.round(h*.46)),band(Math.round(h*.32),Math.round(h*.68)),band(Math.round(h*.54),Math.round(h*.91))];
 if(!whole&&bands.filter(Boolean).length<2)return null;
 bands=bands.map(b=>b||whole||bands.find(Boolean));if(bands.some((b,i)=>i&&b.some((x,j)=>Math.abs(x-bands[i-1][j])>.042)))return null;
 // Reject jagged estimates (pictures, ruled patterns with ambiguous lines).
 if(bands.some(b=>b.slice(1,-1).some((v,i)=>Math.abs(b[i]-2*v+b[i+2])>.022)))return null;
 if(Math.max(...bands.flat().map(Math.abs))<2.5/h)return{xs,bands,flat:true};return{xs,bands,flat:false}
}
function warpOffset(m,u,v){let t=clamp((u-m.xs[0])/(m.xs[8]-m.xs[0])*8,0,8),i=Math.floor(t),f=t-i,at=b=>b[i]*(1-f)+b[Math.min(8,i+1)]*f,z=clamp((v-.275)/.225,0,2),j=Math.floor(z),g=z-j;
 return (at(m.bands[j])*(1-g)+at(m.bands[Math.min(2,j+1)])*g)*clamp(Math.min(v/.18,(1-v)/.18),0,1)
}
// Conservative photometric correction. Local high-percentile white estimate is
// interpolated; high saturation / dark ink is protected. No thresholding or
// reconstructing characters in the default color mode.
// Estimate paper from local luminance quantiles, not isolated bright pixels.
// Remove smooth color casts and paper texture; protect continuous image areas.

function printedToneMask(lum,w,h,reference){
 const k=Math.min(1,680/Math.max(w,h)),W=Math.max(1,Math.round(w*k)),H=Math.max(1,Math.round(h*k)),n=W*H;
 if(W<40||H<40||reference<100)return null;
 const g=new Uint8Array(n),stride=W+1,ii=new Float64Array(stride*(H+1));
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  let a=Math.floor(x*w/W),b=Math.max(a+1,Math.floor((x+1)*w/W)),c=Math.floor(y*h/H),d=Math.max(c+1,Math.floor((y+1)*h/H)),sum=0,count=0;
  for(let yy=c;yy<d;yy++)for(let xx=a;xx<b;xx++){sum+=lum[yy*w+xx];count++}
  g[y*W+x]=Math.round(sum/count);let j=(y+1)*stride+x+1;ii[j]=g[y*W+x]+ii[j-1]+ii[j-stride]-ii[j-stride-1]
 }
 function mean(x,y,r){const l=Math.max(0,x-r),t=Math.max(0,y-r),R=Math.min(W,x+r+1),B=Math.min(H,y+r+1);return (ii[B*stride+R]-ii[t*stride+R]-ii[B*stride+l]+ii[t*stride+l])/((R-l)*(B-t))}
 const active=new Uint8Array(n),seen=new Uint8Array(n),mask=new Uint8Array(n),queue=new Int32Array(n);
 const cutoff=reference-24;
 for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(mean(x,y,2)<cutoff)active[y*W+x]=1;
 for(let seed=0;seed<n;seed++){
  if(!active[seed]||seen[seed])continue;let count=1,head=0,left=W,right=0,top=H,bottom=0;
  queue[0]=seed;seen[seed]=1;
  while(head<count){const i=queue[head++],x=i%W,y=(i-x)/W;left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
   for(const j of [x?i-1:-1,x<W-1?i+1:-1,y?i-W:-1,y<H-1?i+W:-1])if(j>=0&&active[j]&&!seen[j]){seen[j]=1;queue[count++]=j}
  }
  const bw=right-left+1,bh=bottom-top+1,area=bw*bh;
  if(bw<Math.max(9,W*.023)||bh<Math.max(9,H*.018)||count<Math.max(70,n*.00065)||count/area<.48||area>n*.42||left<4||top<4||right>W-5||bottom>H-5)continue;
  // Require a compact component and at least two sustained transitions at its
  // boundary. Soft, sheet-wide lighting gradients should not become graphics.
  let edges=0,background=0,samples=0;
  for(const side of [0,1,2,3]){
   let hits=0,total=0,len=side<2?bh:bw;
   for(let v=3;v<len-3;v+=2){
    let x=side===0?left:side===1?right:left+v,y=side===2?top:side===3?bottom:top+v;
    let dx=side===0?1:side===1?-1:0,dy=side===2?1:side===3?-1:0;
    let inside=mean(x+dx*2,y+dy*2,1),outside=mean(x-dx*4,y-dy*4,1);
    total++;if(outside-inside>=18){hits++;background+=outside;samples++}
   }
   if(total&&hits/total>.48)edges++
  }
  if(edges<2)continue;
  // Dense lines of type can merge into a rectangle at the analysis scale.
  // Gaps matching the surrounding paper distinguish those bands from
  // the continuous gray fill of a small illustration.
  if(Math.min(bw,bh)<Math.max(22,Math.max(W,H)*.04)){
   const light=background/samples-12;
   let gaps=0;
   for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++)if(g[y*W+x]>=light)gaps++;
   if(gaps>area*.40)continue
  }
  // Bounded region protection includes light text/halftone holes inside a panel.
  for(let y=top;y<=bottom;y++)mask.fill(1,y*W+left,y*W+right+1)
 }
 return {mask,w:W,h:H}
}

function normalizePaper(data,w,h,shadow=false){
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),tile=Math.max(24,Math.min(64,Math.round(Math.min(w,h)/15))),nx=clamp(Math.round(w/tile),5,42),ny=clamp(Math.round(h/tile),5,56),n=nx*ny;
 const bg=new Float32Array(n),noise=new Float32Array(n),cr=new Float32Array(n),cb=new Float32Array(n),protect=new Float32Array(n),texture=new Float32Array(n),lum=new Uint8Array(w*h);
 for(let i=0;i<lum.length;i++)lum[i]=Math.round(.299*data[i*4]+.587*data[i*4+1]+.114*data[i*4+2]);
 const quant=(hist,count,q)=>{let s=0;for(let i=0;i<hist.length;i++){s+=hist[i];if(s>=count*q)return i}return hist.length-1};
 for(let ty=0;ty<ny;ty++)for(let tx=0;tx<nx;tx++){
  const i=ty*nx+tx,x0=Math.floor(tx*w/nx),x1=Math.floor((tx+1)*w/nx),y0=Math.floor(ty*h/ny),y1=Math.floor((ty+1)*h/ny),hist=new Uint32Array(256);let count=0;
  const step=Math.max(1,Math.floor(Math.min(x1-x0,y1-y0)/24));
  for(let y=y0;y<y1;y+=step)for(let x=x0;x<x1;x+=step){hist[lum[y*w+x]]++;count++}
  // Estimate paper from the light cluster, not the median of ink and paper.
  // A shadow darkens both paper and ink, so its absolute intensity is not
  // evidence of a picture. Keep the noise gate below faint stroke contrast.
  const mid=quant(hist,count,.67),hi=quant(hist,count,.86);
  bg[i]=mid;noise[i]=clamp(4+1.55*(hi-quant(hist,count,.50)),4,14);
  const jitter=new Uint32Array(17);
  let r=0,b=0,c=0,dark=0,solid=0,measured=0;
  for(let y=y0;y<y1;y+=step)for(let x=x0;x<x1;x+=step){
   const j=y*w+x,k=j*4,l=lum[j];
   if(l>=mid-7&&l<=hi+4){
    r+=data[k]-data[k+1];b+=data[k+2]-data[k+1];c++;
    // Second differences distinguish sensor noise from a smooth gradient.
    if(x&&x<w-1){
     jitter[Math.min(16,Math.abs(lum[j-1]+lum[j+1]-2*l))]++;
     measured++
    }
   }
   if(l<mid-35)dark++;
   if(l<65)solid++
  }
  texture[i]=clamp(quant(jitter,measured,.53)*1.15,3.5,11);
  cr[i]=r/Math.max(1,c);cb[i]=b/Math.max(1,c);if(mid<76||solid/count>.48||dark/count>.5)protect[i]=1;
 }
 const median=a=>{a.sort((x,y)=>x-y);return a[Math.floor(a.length/2)]||0};
 const valid=Array.from({length:n},(_,i)=>i).filter(i=>bg[i]>=76&&protect[i]===0);
 const pr=median(valid.map(i=>cr[i])),pb=median(valid.map(i=>cb[i]));
 const bright=valid.map(i=>bg[i]).sort((a,b)=>a-b),ref=bright[Math.floor(bright.length*.72)]||0;
 // Only remove a pronounced warm cast when it is common across the page.
 const warm=pr>1&&pr<45&&pb<0&&pb>-72&&valid.length>n*.5&&
  valid.filter(i=>Math.hypot(cr[i]-pr,cb[i]-pb)<16).length>valid.length*.58;
 const dark=new Uint8Array(n),connected=new Uint8Array(n),queue=[];
 for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){const i=y*nx+x;
  const dot=cr[i]*pr+cb[i]*pb,mag=Math.hypot(cr[i],cb[i]),pm=Math.hypot(pr,pb);
  const cast=pm>5&&mag<(warm?Math.max(78,pm*1.3):52)&&dot>0&&Math.abs(cr[i]*pb-cb[i]*pr)<pm*12;
  if(!cast&&Math.hypot(cr[i]-pr,cb[i]-pb)>14)protect[i]=1;
  if(ref>=100&&bg[i]<ref-34&&bg[i]>=76){dark[i]=1;if(x===0||y===0||x===nx-1||y===ny-1||Math.min(w,h)>1000&&(x===1||y===1||x===nx-2||y===ny-2)){connected[i]=1;queue.push(i)}}
 }
 for(let i=0;i<n;i++)if(dark[i]&&!connected[i]){
  // Preserve enclosed dark panels but allow paper under a gradual central
  // shadow. A smooth climb to a bright tile distinguishes the latter.
  for(const k of [i%nx?i-1:-1,i%nx<nx-1?i+1:-1,i-nx,i+nx])
   if(k>=0&&k<n&&!dark[k]&&!protect[k]&&Math.abs(bg[k]-bg[i])<26){
    connected[i]=1;queue.push(i);break
   }
 }
 for(let j=0;j<queue.length;j++){
  const i=queue[j],x=i%nx;
  for(const k of [x?i-1:-1,x<nx-1?i+1:-1,i-nx,i+nx])
   if(k>=0&&k<n&&dark[k]&&!connected[k]&&!protect[k]&&Math.abs(bg[k]-bg[i])<30){
    connected[k]=1;queue.push(k)
   }
 }
 for(let i=0;i<n;i++)if(dark[i]&&!connected[i])protect[i]=1;
 const base=protect.slice();for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){let i=y*nx+x;if(base[i])continue;for(const k of [x?i-1:-1,x<nx-1?i+1:-1,y?i-nx:-1,y<ny-1?i+nx:-1])if(k>=0&&base[k]&&Math.abs(bg[k]-bg[i])<22&&Math.hypot(cr[k]-cr[i],cb[k]-cb[i])<10&&bg[i]<ref-20)protect[i]=1}
 function smoothGrid(a){const b=a.slice();for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){let vals=[];for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)vals.push(a[clamp(y+dy,0,ny-1)*nx+clamp(x+dx,0,nx-1)]);b[y*nx+x]=median(vals)}return b}
 const B=smoothGrid(bg),N=smoothGrid(noise),T=smoothGrid(texture),figures=printedToneMask(lum,w,h,ref);
 // Background estimates in protected regions must not leak into adjacent paper.
 const paperWeights=Float32Array.from(protect,p=>1-p),paperValues=Float32Array.from(B,(v,i)=>v*paperWeights[i]);
 // Bilinear interpolation across a sharp shadow edge predicts a paper
 // level between light and shade. Limit correction there to levels supported
 // by nearby paper pixels, avoiding an artificial dark stripe.
 const low=B.slice(),high=B.slice(),probe=Math.max(3,Math.round(tile*.2));
 for(let i=0;i<n;i++){
  for(let y=Math.max(0,Math.floor(i/nx)-1);y<=Math.min(ny-1,Math.floor(i/nx)+1);y++)
   for(let x=Math.max(0,i%nx-1);x<=Math.min(nx-1,i%nx+1);x++)
    if(!protect[y*nx+x]){
     low[i]=Math.min(low[i],bg[y*nx+x]);high[i]=Math.max(high[i],bg[y*nx+x])
    }
 }
 const out=new Uint8Array(lum.length),weight=new Uint8Array(lum.length);
 const radius=clamp(Math.round(Math.max(w,h)/260),3,10);
 const cols=new Uint8Array(w),fractions=new Float32Array(w);
 for(let x=0;x<w;x++){
  const u=clamp((x+.5)*nx/w-.5,0,nx-1);
  cols[x]=Math.min(nx-2,Math.floor(u));fractions[x]=u-cols[x]
 }
 const mix=(q,a,b,f,g,j,k)=>q[a]*f+q[a+1]*g+q[b]*j+q[b+1]*k;
 for(let y=0;y<h;y++){let v=clamp((y+.5)*ny/h-.5,0,ny-1),j=Math.floor(v),j1=Math.min(ny-1,j+1),fy=v-j;
  for(let x=0;x<w;x++){const i=cols[x],fx=fractions[x],a=j*nx+i,b=j1*nx+i,
         A=(1-fx)*(1-fy),B0=fx*(1-fy),C=(1-fx)*fy,D=fx*fy;
   const k=y*w+x,o=k*4,l=lum[k],confidence=mix(paperWeights,a,b,A,B0,C,D);
   if(confidence<=.18)continue;
   let paper=mix(paperValues,a,b,A,B0,C,D)/confidence;
   const threshold=mix(N,a,b,A,B0,C,D),r=data[o]-data[o+1],bl=data[o+2]-data[o+1];
   const nearbyFloor=Math.min(low[a],low[a+1],low[b],low[b+1]);
   // Only widen the paper range near large illumination changes. On an
   // evenly lit sheet a broad, pale stroke could otherwise look like shade.
   const steep=Math.max(high[a],high[a+1],high[b],high[b+1])-nearbyFloor>24;
   if(l<paper-threshold&&l>=nearbyFloor-(steep?2.7*threshold:7)){
    const level=paper-threshold;
    let hits=0,near=0;
    for(let dy=-probe;dy<=probe;dy+=probe)for(let dx=-probe;dx<=probe;dx+=probe){
     if(!dx&&!dy)continue;
     const z=lum[clamp(y+dy,0,h-1)*w+clamp(x+dx,0,w-1)];
     if(z<level&&Math.abs(z-l)<(steep?Math.max(10,threshold):10)){hits++;near+=z}
    }
    if(hits>=4)paper=Math.min(paper,near/hits)
    else if(steep&&threshold>10){
     // A rounded book gutter may fall between sample points. The local
     // slopes should then balance on both axes, even across the dark end.
     const x0=Math.max(0,x-probe),x1=Math.min(w-1,x+probe),y0=Math.max(0,y-probe)*w,y1=Math.min(h-1,y+probe)*w;
     const alongX=(lum[k-x+x0]+lum[k-x+x1])*.5;
     const alongY=(lum[y0+x]+lum[y1+x])*.5;
     if(Math.abs(alongX-l)<9&&Math.abs(alongY-l)<9)paper=Math.min(paper,(alongX+alongY)*.5)
    }
   }
   let p=1-confidence;
   if(figures?.mask[Math.min(figures.h-1,Math.floor(y*figures.h/h))*figures.w+Math.min(figures.w-1,Math.floor(x*figures.w/w))])p=1;
   // Do not blend the original gray paper into the neighboring white margins.
   else if(confidence>.35&&l>=paper-6)p=0;
   const dr=r-mix(cr,a,b,A,B0,C,D),db=bl-mix(cb,a,b,A,B0,C,D);
   const neutral=Math.max(0,r,bl)-Math.min(0,r,bl);
   if(paper<76||neutral>=55&&(!warm||Math.abs(r-pr)>17||Math.abs(bl-pb)>22))p=1;
   else if(neutral>12)p=Math.max(p,clamp((Math.sqrt(dr*dr+db*db)-17)/22,0,1));
   const left=k-(x>0?1:0),right=k+(x<w-1?1:0),up=k-(y>0?w:0),down=k+(y<h-1?w:0);
   const filtered=clamp((8*l+lum[left]+lum[right]+lum[up]+lum[down])/12,l-3,l+3);
   // Compare relative reflectance so the same mark in shade and in
   // direct light retains comparable contrast. Avoid hard binarization.
   let deficit=Math.max(0,paper-filtered-threshold);
   // Recover weak, narrow ink lost to a broad illumination/noise estimate.
   // Compare both sides of the stroke and require support along its axis.
   // A shadow edge has a bright flank on only one side. Average each flank
   // vertically or horizontally so an isolated noisy sample cannot dominate.
   if(!shadow&&p<.10&&l<paper-3&&deficit<paper*.22&&x>=radius&&x<w-radius&&y>=radius&&y<h-radius){
    const Y=radius*w,X=radius;
    const acrossX=Math.min(lum[k-X]+lum[up-X]+lum[down-X],lum[k+X]+lum[up+X]+lum[down+X])
     -Math.max(l*3,l+lum[up]+lum[down]);
    const acrossY=Math.min(lum[k-Y]+lum[left-Y]+lum[right-Y],lum[k+Y]+lum[left+Y]+lum[right+Y])
     -Math.max(l*3,l+lum[left]+lum[right]);
    const grain=mix(T,a,b,A,B0,C,D);
    const signal=Math.max(acrossX,acrossY)/3-grain-Math.max(0,grain-6)*.75;
    deficit=Math.max(deficit,Math.min(signal*1.65,paper*.22))
   }
   const gain=shadow?clamp(760/paper,3.2,7):clamp(1000/paper,4.7,10);
   let value=clamp(255-deficit*gain,0,255);
   // On dark type the high gain needed by faint ink can saturate even
   // partially covered pixels. Recover the measured edge *before* clipping,
   // including the light gap between two close strokes. Use the existing
   // paper and figure masks and only adapt next to a darker ink sample.
   if(p<.10&&deficit>0&&l>paper*.22&&l<paper-4){
    const low=Math.min(lum[left],lum[right],lum[up],lum[down]);
    const depth=paper-low;
    if(depth>paper*.22&&l-low>5){
     const t=clamp((paper-l-threshold*.55)/(depth-threshold*.55),0,1);
     const edge=255*(1-t*t*(3-2*t));
     const strength=clamp((depth/paper-.22)*5,0,1)*clamp((l-low-5)/18,0,1);
     value+=Math.max(0,edge-value)*strength
    }
   }
   out[k]=value;weight[k]=Math.round(255*(1-p));
  }
 }
 // Range-limit the high-pass correction to avoid bright/dark ringing.
 // A masked-out pixel does not supply a valid luma sample for its neighbours.
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const k=y*w+x,o=k*4,alpha=weight[k];
  if(!alpha)continue;
  const l=out[k];
  // Most of the sheet is neutral paper. Skip blending and neighbour reads.
  if(alpha===255&&(l===255||l===0)){data[o]=data[o+1]=data[o+2]=l;continue}
  let value=l;
  if(l>0&&l<255&&alpha>=230&&x&&x<w-1&&y&&y<h-1&&
     Math.min(weight[k-1],weight[k+1],weight[k-w],weight[k+w])>225){
   const a=out[k-1],b=out[k+1],c=out[k-w],d=out[k+w];
   const lo=Math.min(l,a,b,c,d),hi=Math.max(l,a,b,c,d);
   const gain=(shadow?.55:1.15)*clamp((hi-lo-16)/65,0,1);
   let floor=lo,ceiling=hi;
   // Preserve contrast on narrow strokes and counters. Only allow an
   // extremum to deepen when bounded on both sides, never on an open edge.
   if(hi-lo>36&&x>1&&x<w-2&&y>1&&y<h-2&&
      Math.min(weight[k-2],weight[k+2],weight[k-2*w],weight[k+2*w])>225){
    const left=out[k-2],right=out[k+2],above=out[k-w*2],below=out[k+w*2];
    if(l===lo&&(Math.min(left,right)>l+30||Math.min(above,below)>l+30))floor=Math.max(0,lo-20);
    if(l===hi&&(Math.max(left,right)<l-30||Math.max(above,below)<l-30))ceiling=Math.min(255,hi+20)
   }
   value=clamp(l+clamp(gain*(l-(a+b+c+d)*.25),-40,40),floor,ceiling)
  }
  if(alpha===255)data[o]=data[o+1]=data[o+2]=Math.round(value);
  else{
   const f=alpha/255;
   for(let z=0;z<3;z++)data[o+z]=Math.round(data[o+z]*(1-f)+value*f)
  }
 }
 return data
}
function improve(data,w,h,kind='smart'){
 if(kind==='original')return data;
 if(kind==='smart'||kind==='shadow')return normalizePaper(data,w,h,kind==='shadow');
 if(kind==='color'){
  for(let i=0;i<data.length;i+=4)for(let j=i;j<i+3;j++)data[j]=clamp((data[j]-128)*1.06+128,0,255);
  return data
 }
 for(let i=0;i<data.length;i+=4){let g=.299*data[i]+.587*data[i+1]+.114*data[i+2],v=kind==='gray'?g:kind==='bw'?(g>155?255:0):clamp((g-128)*1.55+153,0,255);data[i]=data[i+1]=data[i+2]=v}
 return data
}
function a4Layout(w,h,max=2600,fill=false){
 const long=Math.round(max),short=Math.round(long*210/297),ow=w>h?long:short,oh=w>h?short:long;
 const k=Math.min(ow/w,oh/h),drawW=fill?ow:w*k,drawH=fill?oh:h*k;
 return {w:ow,h:oh,scale:k,drawW,drawH,x:(ow-drawW)/2,y:(oh-drawH)/2}
}
function process(data,w,h,opts={}){
 const max=opts.max||2600,custom=opts.manualBoundary?manualBoundaryModel(opts.manualBoundary):null,manual=!!custom||Array.isArray(opts.corners)&&quadArea(opts.corners)>.01,model=opts.fullFrame?null:custom||(manual?{quad:opts.corners,curved:false}:detectRGBA(data,w,h)||textFrame(grayscale(data,w,h,480))),mapping=model&&mapFor(model);
 if(opts.manualBoundary&&!custom)throw Error('Проверь ручной контур');
 if(opts.corners&&(!manual||!mapping))throw Error('Проверь ручные границы страницы');
 let width=w,height=h,pixels=data,sourceMap=(u,v)=>[u,v],status={partial:!!model?.partial,inferred:!!model?.inferred,textOnly:!!model?.textOnly,edges:!!mapping&&!model.textOnly,manual:!!manual&&!opts.fullFrame,fullFrame:!!opts.fullFrame,refined:!!model?.refined,hough:!!model?.hough,chromatic:!!model?.chromatic,rotated:!!model?.rotated,curvature:model?.curved&&!!mapping?'contour':'not-confirmed',textWarp:'not-confirmed',quad:mapping?model.quad:null,outline:mapping?outline(model):null,visible:mapping?visibleOutline(model):null,segmented:!!model?.segmented};
 if(mapping){[width,height]=sizeFor(model,w,h);let k=Math.min(1,max/Math.max(width,height));width=Math.max(1,Math.round(width*k));height=Math.max(1,Math.round(height*k));sourceMap=model.polygon?(u,v)=>{const p=mapping(u,v);return polygonContains(model.polygon,...p)?p:[-2,-2]}:mapping;pixels=resample(data,w,h,width,height,sourceMap)}
 if(!opts.fullFrame&&width>100&&height>100){
 let p=grayscale(pixels,width,height,600);
 // A sheet can be photographed sideways. Measure the baselines after
 // perspective correction; never override an explicit rotation or crop.
 const angle=manual||opts.rotation||opts.manualRotation||model?.textOnly?null:textAngle(p.g,p.w,p.h);
 if(angle!=null&&Math.abs(angle)>73){
  const turn=angle>0?((u,v)=>[1-v,u]):((u,v)=>[v,1-u]);
  const previousMap=sourceMap;sourceMap=(u,v)=>previousMap(...turn(u,v));pixels=resample(data,w,h,height,width,sourceMap);
  [width,height]=[height,width];status.rotated=true;p=grayscale(pixels,width,height,600)
 }
 let warp=estimateWarp(p.g,p.w,p.h)||estimateWarp(p.g,p.w,p.h,true);
 if(warp&&!warp.flat){
  const bend=warp.bands.map(row=>Math.max(...row.map((d,i)=>Math.abs(d-row[0]-(row[8]-row[0])*i/8))));
  status.baselineBend=median(bend);status.textCurved=status.baselineBend*p.h>2;
 }
 if(warp){status.textWarp=warp.flat?'flat':'corrected';if(!warp.flat){let valid=true;for(let x=0;x<=12;x++)for(let y=0;y<=30;y++){let u=x/12,v=y/31,a=v+warpOffset(warp,u,v),b=v+1/31+warpOffset(warp,u,v+1/31);if(a<-.0001||b>1.0001||b-a<.012)valid=false}if(valid)pixels=resample(data,w,h,width,height,(u,v)=>sourceMap(u,v+warpOffset(warp,u,v)));else status.textWarp='not-confirmed'}}}
 improve(pixels,width,height,opts.enhance||'smart');
 // Fill the sheet without trimming text. Preserve aspect for receipts, full-frame
 // overrides, incomplete contours and artwork. A close camera crop may lack edges.
 const ratio=Math.min(width,height)/Math.max(width,height);
 const page=status.edges&&!status.partial || opts.cameraPage&&!mapping&&ratio>=.63&&ratio<=.79;
 status.fillA4=!!(opts.fillA4&&page&&ratio>=.50&&ratio<=.92&&!opts.fullFrame&&opts.enhance!=='original');
 return {data:pixels,w:width,h:height,status,layout:a4Layout(width,height,max,status.fillA4)}
}
return{metricAspect,clipPolygon,visibleOutline,validPolygon,manualBoundaryModel,segmentSheet,partialSheet,textAngle,grayscale,detect,houghModel,detectRGBA,mapFor,outline,quadArea,homography,resample,estimateWarp,warpOffset,improve,a4Layout,process};
});

