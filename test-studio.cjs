const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const context=vm.createContext({console,clearTimeout,Blob,URL,document:{},navigator:{deviceMemory:1}});
for(const f of ['studio.js','app.js'])vm.runInContext(fs.readFileSync(f,'utf8').split('(async function init(){')[0],context);
const run=code=>vm.runInContext(code,context);
(async()=>{
 assert.equal(await context.legacyPageCount(new Blob(['%PDF-1.4\n<< /Type /Pages /Count 86 /Kids [] >>']),'old.pdf'),86);
 assert.equal(await context.legacyPageCount(new Blob(['no pages']),'old.pdf'),null);
 for(const n of [1,60,200,300]){
  const index=run('pdfIndex(Array.from({length:'+n+'},(_,i)=>({id:String(i),pdfPage:{size:180,w:400,h:560}})))');
  assert.equal(index.parts.length,n);
  assert.equal(new Set(index.parts.map(p=>p.key)).size,n)
 }
 const rgba=new Uint8Array(300*180*4).fill(248),canvas={width:300,height:180,getContext:()=>({getImageData:()=>({data:rgba})})};
 assert(context.detectFold(canvas).uncertain);
 for(let y=0;y<180;y++)rgba.fill(32,(y*300+139)*4,(y*300+144)*4);
 const fold=context.detectFold(canvas);assert(!fold.uncertain&&Math.abs(fold.split-.47)<.02);
 run('cropCanvas=()=>({toDataURL:()=>""});db={transaction:()=>{const tx={objectStore:()=>({put(){}})};Promise.resolve().then(()=>tx.oncomplete());return tx}}');
 for(const rtl of [true,false]){
  run('shots=[]');await context.storeSpread({id:'1'},new Blob(),canvas,{rtl});
  assert.equal(run('shots.map(p=>p.spread.side).join()'),rtl?'right,left':'left,right')
 }
 run('estimateSpace=async()=>1e9;shots=[];lightMode=false');await run('checkProcessing()');assert(run('lightMode'));
 run('busy=false;renderAll=()=>{};driveDirs=new Map();driveFiles=new Map();db.transaction=()=>{let t={objectStore:()=>({put(){},delete(){}})};Promise.resolve().then(()=>t.oncomplete());return t};globalThis.document.getElementById=()=>({});appendSession={key:"previous",pages:[]};cameraStart=()=>{if(appendSession)throw Error("stale append");globalThis.opened=true};resetOptions=()=>{}');
 await run('homeCamera()');assert(run('opened&&!appendSession'));
 console.log('PASS: PDF page counts, book gutter, fallback, RTL/LTR, low memory and stale continuation')
})().catch(e=>{console.error(e);process.exitCode=1})
