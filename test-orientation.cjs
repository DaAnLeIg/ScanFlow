'use strict';
// After staging Android assets: node test-orientation.cjs [assets-directory]
// Requires Node 22+, @napi-rs/canvas and DejaVu Sans. No external fetches.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
const root=path.resolve(process.argv[2]||'android/mobile/src/main/assets');
const location=new URL('https://appassets.androidplatform.net/assets/index.html');
const read=url=>{
 const u=new URL(url);
 assert.equal(u.origin,location.origin);
 assert.ok(u.pathname.startsWith('/assets/'));
 return fs.readFileSync(path.join(root,u.pathname.slice('/assets/'.length)))
};
// Run the shipped Tesseract.js worker, WASM binary and OSD data in a
// browser-like VM. Stub the message transport and Android asset origin only.
class Worker {
 constructor(url){
  const ctx=vm.createContext({
   setTimeout,clearTimeout,console,URL,Blob,TextEncoder,TextDecoder,
   WorkerGlobalScope:class{},location:new URL(url),performance,WebAssembly,Uint8Array,ArrayBuffer,
   addEventListener:(name,f)=>this.send=f,
   fetch:async url=>new Response(read(url),{headers:{'Content-Type':url.endsWith('.wasm')?'application/wasm':'application/octet-stream'}}),
   postMessage:data=>queueMicrotask(()=>this.onmessage({data})),
   importScripts:url=>vm.runInContext(read(url).toString(),ctx)
  });
  ctx.self=ctx;
  vm.runInContext(read(url).toString(),ctx)
 }
 postMessage(data){queueMicrotask(()=>this.send({data}))}
 terminate(){}
}
const newCanvas=(w,h)=>createCanvas(Math.round(w),Math.round(h));
const api=vm.createContext({console,setTimeout,clearTimeout,Worker,URL,Blob,File,location,document:{},newCanvas,Uint8Array,ArrayBuffer});
api.window=api;api.self=api;
vm.runInContext(fs.readFileSync(path.join(root,'ocr/tesseract.min.js'),'utf8'),api);
const app=fs.readFileSync(path.join(root,'app.js'),'utf8');
vm.runInContext(app.split('\n').find(l=>l.startsWith('function drawScaled'))+'\n'+
 app.slice(app.indexOf('let orientationWorker'),app.indexOf('async function pageCanvas'))+
 '\nfunction loadTesseract(){return Tesseract}',api);
const scripts={
 ru:['В учебной книге по математике рассказано об алгебре и геометрии.', 'Этот образец показывает расположение сделанной фотографии.', 'Чтобы проверить верх страницы, воспользуемся обычным текстом.', 'Как определить ориентацию бумаги при повороте на любой угол?'],
 en:['The quick brown fox jumps over the lazy dog under a bright sky.', 'Publication of a scanned document should preserve the actual text.', 'In the workshop, examples of images and portraits are provided.', 'How can a computer determine the orientation of a printed document?'],
 he:['כאשר נבדוק את כיוון הדף נוכל לראות כיצד הטקסט העברי מודפס בכתיבה','המבחן הוא חלק מתהליך המאפשר לזהות מילים בעברית בעמוד שבספר','בדרך כלל מדובר במסמכים ובחוברות שמגיעים מספקים שונים ברחבי הארץ','בספר שלנו מופיעים פרקים רבים שעוסקים בנושאים מעניינים ומגוונים'],
 ar:['سوف نبدأ اليوم في وصف الأشياء التي تظهر في الصور بطريقة دقيقة وواضحة','تحتوي الوثيقة على صفحات متعددة يتم ترتيبها وفق الشكل المطلوب للقراءة','تتضمن هذه الصفحة مثالاً على الخط العربي واتجاه الكتابة من اليمين إلى اليسار','تستخدم الكاميرا لالتقاط صور الكتب والصفحات بحيث يمكن قراءتها بسهولة']
};
function page(lines){
 const c=newCanvas(1200,1697),g=c.getContext('2d');
 g.fillStyle='white';g.fillRect(0,0,c.width,c.height);
 g.fillStyle='#232323';g.font='30px DejaVu Sans';
 if(lines)for(let i=0;i<8;i++)g.fillText(lines[i%lines.length],65,100+i*45,1060);
 return c
}
// Wide margins and fine print previously fell below the default OSD
// character count, especially when the text was turned sideways.
function compactPage(lines,count,px,limit){
 const c=newCanvas(1300,1838),g=c.getContext('2d');
 g.fillStyle='#fefdfc';g.fillRect(0,0,c.width,c.height);
 g.fillStyle='#333';g.font=px+'px DejaVu Sans';
 for(let i=0;i<count;i++)g.fillText(lines[i%lines.length].slice(0,limit),72,108+i*px*1.52,1164);
 return c
}
(async()=>{
 api.warmOrientationWorker();
 await vm.runInContext('orientationTail',api);
 const warmed=vm.runInContext('orientationWorker',api);
 assert(warmed,'preload the bundled OSD model');
 const w=await api.getOrientationWorker(),detect=w.detect.bind(w);
 assert.equal(w,warmed,'reuse the warm model at the shutter');
 w.detect=canvas=>detect(canvas.toBuffer('image/png'));
 for(const [count,px,limit] of [[1,28,90],[4,15,60]]){
  for(const [script,lines] of Object.entries(scripts)){
   const original=compactPage(lines,count,px,limit);
   for(const angle of [0,90,180,270]){
    const input=api.drawScaled(original,1900,angle),s={rotation:0};
    const result=await api.autoOrientCanvas(input,s);
    assert.equal(s.orientationStatus,'confirmed',[script,count,angle].join(' '));
    assert.equal(s.autoRotation,(360-angle)%360,[script,count,angle].join(' '));
    assert.equal(result.width,original.width);
    assert.equal(result.height,original.height);
    assert(result.getContext('2d').getImageData(0,0,1300,150).data.some((v,i)=>i%4===0&&v<100),'upright text');
    result.width=result.height=1
   }
   original.width=original.height=1
  }
  console.log('PASS',count,count===1?'line at':'lines at',px,'px, all 4 scripts and 4 angles')
 }
 for(const [script,lines] of Object.entries(scripts)){
  const original=page(lines);
  for(const angle of [0,90,180,270]){
   const input=api.drawScaled(original,1800,angle),s={rotation:0};
   const result=await api.autoOrientCanvas(input,s);
   assert.equal(s.autoRotation,(360-angle)%360,script+' '+angle);
   assert.equal(result.width,original.width);
   assert.equal(result.height,original.height);
   const data=result.getContext('2d').getImageData(0,0,1200,400).data;
   assert.ok(data.some((v,i)=>i%4===0&&v<100),'ink should be at the top');
   result.width=result.height=1
  }
  console.log('PASS',script,'0°, 90°, 180°, 270°')
 }
 const blank=page(null),manual=api.drawScaled(page(scripts.ru),1800,180);
 assert.equal(vm.runInContext('orientationMinChars',api),50,'restore dense text settings');
 assert.equal(await api.autoOrientCanvas(blank,{}),blank);
 assert.equal(await api.autoOrientCanvas(manual,{manualRotation:true}),manual);
 assert.equal(await api.autoOrientCanvas(manual,{rotation:90}),manual);
 const weak=turn=>({data:{orientation_degrees:turn,orientation_confidence:5}});
 for(const [second,expected] of [[90,180],[0,null]]){
  const readings=[weak(180),weak(second)];
  assert.equal(await api.detectOrientation({detect:async()=>readings.shift()},manual),expected)
 }
 // A tilted sparse proxy must not become a 90° correction without a
 // successful second measurement. Ignore script labels entirely.
 for(const [second,confidence,expected] of [[180,2.5,0],[0,2.5,null],[180,1.7,null]]){
  const reading=angle=>({data:{orientation_degrees:angle,orientation_confidence:confidence,get script(){throw Error('unexpected script lookup')}}});
  const reads=[reading(0),reading(second)];
  assert.equal(await api.detectOrientation({detect:async()=>reads.shift()},manual,{sparse:true,offset:90}),expected)
 }
 console.log('PASS blank page, manual priority and weak orientation confirmation')
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>api.closeOrientationWorker())
