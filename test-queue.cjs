const fs=require('fs'),vm=require('vm'),assert=require('assert');
const elements=new Map();function el(id){if(!elements.has(id))elements.set(id,{textContent:'',value:'',classList:{toggle(){},remove(){},add(){}},style:{},disabled:false,setAttribute(){},open:false,close(){this.open=false}});return elements.get(id)}
const ctx=vm.createContext({console,Blob,File,URL,Map,Set,Date,Math,Promise,Uint8Array,Uint32Array,document:{getElementById:el,querySelectorAll:()=>[]},navigator:{deviceMemory:8,hardwareConcurrency:8,storage:{estimate:async()=>({quota:1e9,usage:1e6})}},setTimeout:()=>0,clearTimeout(){},queueMicrotask,confirm:()=>true});
let code=fs.readFileSync('app.js','utf8').split('(async function init(){')[0];vm.runInContext(code,ctx);let run=x=>vm.runInContext(x,ctx);
(async()=>{await run(`db={};settings.language='eng';renderMeta=()=>{};renderGrid=()=>{};renderAll=()=>{};renderPreview=()=>{};renderReview=()=>{};toast=()=>{};let store=new Map();saveCheckpoint=async(k,b)=>{await dbPut("images",k,b);await persistQueue()};storePage=async(s,c,b)=>dbPut("images",processedKey(s,regions(s)[0]),b);dbPut=async(a,k,v)=>store.set(a+':'+k,structuredClone(v));dbGet=async(a,k)=>store.get(a+':'+k);dbDelete=async(a,k)=>store.delete(a+':'+k);loadImage=async()=>({});drawScaled=()=>({toDataURL:()=>'',width:1,height:1});createOCRWorker=async()=>({setParameters:async()=>{},terminate:async()=>{}});pageCanvas=async()=>({width:1,height:1});enhanceCanvas=c=>c;canvasBlob=async()=>new Blob(["x"]);let peak=0,ocrCalls=0;pageCanvas=async()=>{peak=Math.max(peak,running.size);await new Promise(resolve=>delay(resolve,10));return {width:1,height:1}};recognizeRegion=async(s,r)=>{ocrCalls++;await new Promise(resolve=>delay(resolve,10));return {id:s.id,region:r,blocks:[],number:999,dir:'ltr'}};` .replace('structuredClone(v)','v'));
ctx.delay=setTimeout;async function waitDone(n){let start=Date.now();while(Date.now()-start<20000){if(run('shots.length')===n&&run('running.size')===0&&run('shots.every(s=>s.state==="done")')) break;await new Promise(r=>setTimeout(r,20));}assert.equal(run('shots.filter(s=>s.state==="done").length'),n);assert.equal(run('ocrCalls'),0);assert.equal(run('allResults().length'),0);assert.equal(run('shots.every(s=>s.imageVersion===361)'),true);assert.equal(run('shots.every(s=>store.has("images:"+s.id))'),true);}await run(`addFiles(Array.from({length:4},(_,i)=>new File(['a'],i+'.jpg',{type:'image/jpeg'})))`);await waitDone(4);assert.deepEqual(Array.from(run('shots.map(s=>s.state)')),['done','done','done','done']);assert.equal(run('peak'),2);assert.equal(run('ocrCalls'),0);assert.equal(run('allResults().length'),0);run('paused=true');await run(`addFiles(Array.from({length:201},(_,i)=>new File(['a'],i+'.jpg',{type:'image/jpeg'})))`);assert.equal(run('shots.length'),200);assert.equal(run('shots.filter(s=>s.state==="queued").length'),196);run('navigator.storage.estimate=async()=>({quota:1000,usage:999})');assert.equal(await run('checkSpace()'),false);assert.equal(run('resourceBlocked'),true);
run('navigator.storage.estimate=async()=>({quota:4e9,usage:1e6});resourceBlocked=false;processingBlocked=false');run('paused=false');await run('pump()');await waitDone(200);assert.equal(await run('extendBatch()'),true);assert.equal(run('batchLimit'),300);await run(`addFiles(Array.from({length:101},(_,i)=>new File(['a'],i+'.jpg',{type:'image/jpeg'})))`);assert.equal(run('shots.length'),300);await waitDone(300);
run(`shots=shots.slice(0,4);updateProgress=()=>{};recognizeRegion=async(s,r)=>{ocrCalls++;if(s===shots[1])throw Error('OCR failed');return {id:s.id,region:r,blocks:[],number:999,dir:'ltr'}};paused=false;`);await run('recognizeForExport()');assert.equal(run('ocrCalls'),4);await run('recognizeForExport()');assert.equal(run('ocrCalls'),5);assert.equal(run('shots[1].state'),'error');assert.equal(run('shots[2].state'),'done');assert.equal(run('shots[1].results[0].blocks[0].type'),'image');assert.deepEqual(Array.from(run('allResults().map(p=>p.sequence)')),[1,2,3,4]);assert.equal(run('scriptInfo("مرحبا بالعالم").dir'),'rtl');assert.equal(run('numericText("١٢٣۴۵")'),'12345');assert.equal(run('preserveUncertain([{type:"text",text:"�",confidence:40,box:{x:0,y:0,w:1,h:1}}],{confidence:90})[0].type'),'image');assert.equal(await run(`(async()=>{let attempts=0,delays=[];try{await retryDrive(async()=>{attempts++;throw Error('offline')},async ms=>delays.push(ms))}catch{}return attempts===4&&delays.length===3&&delays.every(x=>x===60000)})()`),true);assert.equal(run(`(()=>{let w=200,h=240,g=new Uint8Array(w*h).fill(35);for(let y=20;y<220;y++)for(let x=25;x<175;x++)g[y*w+x]=230;let q=detectPaperQuad(g,w,h);return !!q&&q[0][0]>.08&&q[0][0]<.16&&q[2][1]>.85&&q[2][1]<.96})()`),true);assert.equal(run('detectPaperQuad(new Uint8Array(200*240).fill(230),200,240)'),null);assert.equal(run(`(()=>{let q=[[10,20],[90,10],[100,110],[0,100]],m=projectiveMap(q);return [[0,0],[1,0],[1,1],[0,1]].every(([u,v],i)=>m(u,v).every((x,j)=>Math.abs(x-q[i][j])<1e-7))})()`),true);assert.equal(run(`preserveUncertain([{type:"text",text:"Readable text",confidence:65,box:{x:0,y:0,w:1,h:.2}}],{confidence:65})[0].type`),'text');assert.equal(run(`preserveUncertain([{type:"text",text:"Readable text",confidence:65,noLayout:true,box:{x:0,y:0,w:1,h:.2}}],{confidence:65})[0].type`),'text');assert.equal(run('regions({mode:"book",split:50}).length'),1);
assert.equal(run('validQuad([[.1,.1],[.9,.2],[.8,.9],[.1,.8]])'),true);assert.equal(run('validQuad([[.1,.1],[.8,.9],[.9,.2],[.1,.8]])'),false);
await run(`(async()=>{shots=[{id:'a',mode:'single',size:10},{id:'b',mode:'single',size:20}];projectId='old-pid';projectName='Test';store.set('images:a',new Blob(['a']));store.set('images:b',new Blob(['b']));store.set('images:processed:a:whole',new Blob(['a processed']));let fail=true;db.transaction=(names,mode)=>{let draft=new Map(store),t={error:Error('quota'),objectStore:n=>({put:(v,k)=>draft.set(n+':'+k,v),delete:k=>draft.delete(n+':'+k)})};queueMicrotask(()=>{if(fail)t.onabort();else{store=draft;t.oncomplete()}});return t};let pdf=new Blob(['%PDF-1.4 scanflow test PDF'],{type:'application/pdf'});try{await commitPDF(pdf,'Test.pdf')}catch{}if(shots.length!==2||!store.has('images:a')||store.has('images:export:old-pid:Test.pdf'))throw Error('non-atomic rollback');fail=false;await commitPDF(pdf,'Test.pdf');if(shots.length||store.has('images:a')||store.has('images:b')||store.has('images:processed:a:whole')||!store.has('images:export:old-pid:Test.pdf')||store.get('meta:project').shots.length||projectId==='old-pid')throw Error('PDF release transaction failed')})()`);
assert.equal(run('normalizeShot({mode:"single",imageVersion:34,ocrGeometry:34,ocrState:"done",results:[{blocks:[{text:"manual edit"}]}]}).results[0].blocks[0].text'),"manual edit");assert.equal(run('normalizeShot({mode:"single",imageVersion:34,ocrGeometry:34,ocrState:"done",results:[]}).imageVersion'),34);
const before=run('ocrCalls');await run('exportFormat("html")');assert.equal(run('ocrCalls'),before);const html=fs.readFileSync('index.html','utf8');assert.ok(!html.includes('data-export="html"'));assert.ok(html.includes('id="fullFrameBtn"')&&html.includes('id="updateBtn"'));console.log('PASS: 3.4 migration retains OCR edits, HTML export removed, crop override and refresh controls present');
assert.ok(!html.includes('id="shotCount"')&&!html.includes('id="estimatedPages"')&&!html.includes('id="completeCount"'));assert.ok(html.includes('id="cameraDone"'));assert.ok(html.includes('id="nativeCamera"')&&html.includes('id="cameraInput"'));assert.equal(run('compareVersions("3.10","3.9")'),1);assert.equal(run('compareVersions("3.6.0","3.6")'),0);assert.equal(run('compareVersions("3.5.1","3.6")'),-1);
await run(`(async()=>{
 switchTab=()=>{};globalThis.chooseFormat=()=>exportFormat('pdf',true);let events=[],resolveCapture;cameraStop=()=>{events.push('stop');cameraStream=null};exportFormat=async(f,fromCamera)=>{if(cameraStream||capturePending||!fromCamera||f!=='pdf')throw Error('premature PDF');events.push(f)};startContourPreview=()=>{};stopContourPreview=()=>{};renderMeta=()=>{};shots=[{id:'prior'}];captureFailures=0;cameraStream={};$('cameraDialog').open=true;capturePending=1;captureTail=new Promise(r=>resolveCapture=r);
 let done=finishCameraPDF();await finishCameraPDF();if(events.length)throw Error('export before pending capture stored');shots.push({id:'last'});capturePending=0;resolveCapture();await done;if(events.join(',')!=='stop,pdf'||$('cameraDialog').open||cameraFinishing)throw Error('camera completion failed');
 events=[];shots=[];captureTail=Promise.resolve();captureFailures=0;await finishCameraPDF();if(events.length)throw Error('empty PDF');
 shots=[{id:'safe'}];captureFailures=1;cameraStream={};$('cameraDialog').open=true;confirm=()=>false;await finishCameraPDF();if(events.length||!$('cameraDialog').open||!shots.length)throw Error('failed capture silently exported');confirm=()=>true;await finishCameraPDF();if(events.join(',')!=='stop,pdf')throw Error('confirmed partial PDF not exported');
})()`);
ctx.AbortController=AbortController;ctx.location={reload:()=>ctx.reloads++};ctx.reloads=0;ctx.fetch=async()=>({ok:true,json:async()=>({version:run('APP_VERSION')})});await run('refreshApp()');assert.equal(ctx.reloads,0,'same version must not reload');ctx.fetch=async()=>({ok:true,json:async()=>({version:run('APP_VERSION.split(".").map(Number).map((n,i)=>i===0?n+1:n).join(".")')})});await run('refreshApp()');assert.equal(ctx.reloads,1,'new version reloads');run('busy=true');await run('refreshApp()');assert.equal(ctx.reloads,1,'busy project cannot reload');run('busy=false');ctx.fetch=async()=>{throw Error('offline')};await run('refreshApp()');assert.equal(ctx.reloads,1,'offline must not reload');console.log('PASS: camera Done waits for last capture, avoids duplicate/empty/failed export; in-app version check, no reload while busy/offline.');
console.log('PASS: PDF atomic success/rollback, confidence preservation, single mode, manual corners');console.log('PASS: 200/300 image-only queue, zero automatic OCR calls, deferred OCR and reuse, failure fallback, paper contour and perspective math, Arabic RTL/digits, Drive retries (mock storage/OCR/network)');})().catch(e=>{console.error(e);process.exitCode=1});


// 3.6.1 exercise the actual PDF index, page writer and reader; simulate
// atomic commit/abort of the two IndexedDB stores.
(async()=>{
 const sandbox=vm.createContext({console,Blob,queueMicrotask,clearTimeout(){},document:{getElementById:()=>({classList:{toggle(){}},value:'',textContent:''})},structuredClone});
 vm.runInContext(code,sandbox);
 await vm.runInContext(`(async()=>{
  let records=new Map(),fail=false;
  db={transaction(){
    const staged=new Map(records),tx={objectStore:name=>({
      put:(value,key)=>staged.set(name+key,value),delete:key=>staged.delete(name+key),
      get:key=>{let req={result:staged.get(name+key)};queueMicrotask(()=>req.onsuccess());return req}
    })};
    queueMicrotask(()=>queueMicrotask(()=>queueMicrotask(()=>{
     if(fail)tx.onabort();else{records=staged;tx.oncomplete()}
    })));return tx
  }};
  projectId='test361';shots=[];uid=()=> 'next-project';
  const add=async n=>{let s={id:'id'+n,mode:'single'};shots.push(s);await storePage(s,{width:240,height:340},new Blob(['img-'+n+';']))};
  for(let i=1;i<=300;i++){
   if(i===173){
    fail=true;try{await add(i)}catch{}fail=false;
    if(shots.pop().pdfPage||!(await (await readDraft()).text()).includes('/Count 172 '))throw Error('checkpoint lost');
   }
   await add(i)
  }
  let pdf=await readDraft(true),data=await pdf.text();
  if(!data.includes('/Count 300 ')||!data.endsWith('%%EOF')||data.indexOf('img-2;')>data.indexOf('img-3;'))throw Error('wrong PDF');
  const lines=data.slice(+data.split('startxref\\n')[1].split('\\n')[0]).split('\\n');
  for(let j=1;j<=902;j++)if(!data.slice(+lines[j+2].slice(0,10)).startsWith(j+' 0 obj'))throw Error('xref '+j);
  await storePage(shots[0],{width:240,height:340},new Blob(['cropped first page']));
  data=await (await readDraft(true)).text();
  if(data.includes('img-1;')||!data.includes('cropped first page')||!data.includes('img-2;'))throw Error('manual update');
  shots[0].pdfDirty=true;
  let blocked=false;try{await commitArchive('bad.pdf')}catch{blocked=true}
  if(!blocked||!(await (await readDraft()).text()).includes('cropped first page'))throw Error('dirty page lost or exported');
  shots[0].pdfDirty=false;
  records.set('imagesid1',new Blob(['original']));
  fail=true;try{await commitArchive('book.pdf')}catch{}fail=false;
  if(shots.length!==300||!records.has('imagesid1'))throw Error('archive rollback');
  const saved=await commitArchive('book.pdf');
  const record=records.get('images'+saved.key);
  if(!archiveRecord(record)||shots.length||records.has('imagesid1')||!records.has('imagesprocessed:id1:whole'))throw Error('archive release');
  const actual=await readSavedExport(saved.key,record);
  if(await actual.text()!==data)throw Error('archive byte equivalence');
  dbGet=async(n,k)=>records.get(n+k);
  appendSession={key:saved.key,pages:pagesFromArchive(record)};
  projectId='append-pid';await add(301);
  const draft=await (await readDraft(true)).text();
  if(!draft.includes('/Count 301 ')||draft.indexOf('img-300;')>draft.indexOf('img-301;'))throw Error('append ordering');
  fail=true;try{await commitArchive('book.pdf')}catch{}fail=false;
  if(records.get('images'+saved.key).index.parts.length!==300||shots.length!==1)throw Error('append rollback');
  const result=await commitArchive('book.pdf');
  if(result.key!==saved.key||appendSession||shots.length)throw Error('append target');
  const appended=await readSavedExport(saved.key);
  if(await appended.text()!==draft)throw Error('append data mismatch');
  const prior=records.get('images'+saved.key),jpegBefore=records.get('imagesprocessed:id1:whole');
  fail=true;try{await rotateSavedPage(saved.key,0)}catch{}fail=false;
  if(pageRotation(records.get('images'+saved.key).index.parts[0])!==0)throw Error('rotation rollback');
  let rotated=await rotateSavedPage(saved.key,0);
  if(pageRotation(rotated.index.parts[0])!==90||pageRotation(rotated.index.parts[1])!==0)throw Error('rotation scope');
  if(records.get('imagesprocessed:id1:whole')!==jpegBefore)throw Error('JPEG changed');
  const pdfRotated=await readSavedExport(saved.key);
  if(!(await pdfRotated.text()).includes('/Rotate 90'))throw Error('rotation missing in exported PDF');
  if(pagesFromArchive(rotated)[0].pdfPage.rotation!==90)throw Error('rotation lost on append');
  for(let j=0;j<3;j++)rotated=await rotateSavedPage(saved.key,0);
  if(pageRotation(rotated.index.parts[0])!==0)throw Error('full rotation');
  let edited=await editSavedPage(saved.key,0,'delete'),sessionUndo=edited.undo;
  if(edited.record.index.parts.length!==300||edited.record.index.parts[0].key!=='processed:id2:whole'||!sessionUndo||edited.record.undo||records.has('imagesprocessed:id1:whole'))throw Error('session-only delete');
  fail=true;try{await editSavedPage(saved.key,0,'undo',sessionUndo)}catch{}fail=false;
  if(records.get('images'+saved.key).index.parts.length!==300||records.has('imagesprocessed:id1:whole'))throw Error('undo rollback');
  edited=await editSavedPage(saved.key,0,'undo',sessionUndo);
  if(edited.record.index.parts.length!==301||edited.record.index.parts[0].key!=='processed:id1:whole'||edited.undo||edited.record.undo||records.get('imagesprocessed:id1:whole')!==jpegBefore)throw Error('restore deleted page');
  edited=await editSavedPage(saved.key,4,'rotate');sessionUndo=edited.undo;
  edited=await editSavedPage(saved.key,4,'undo',sessionUndo);
  if(pageRotation(edited.record.index.parts[4])!==0)throw Error('undo rotation');
  // Simulate closing the viewer and opening it again, without the memory snapshot.
  edited=await editSavedPage(saved.key,0,'delete');sessionUndo=null;
  let refused=false;try{await editSavedPage(saved.key,0,'undo')}catch{refused=true}
  const reopened=await savedPageSource(records.get('images'+saved.key),saved.key);
  if(!refused||reopened.count!==300||reopened.canUndo||records.has('imagesprocessed:id1:whole'))throw Error('undo survives close');
  // 3.7.4 old stored history is removed without losing current document pages.
  const migrated=records.get('images'+saved.key);
  records.set('imagesobsolete-page',new Blob(['old history']));
  migrated.undo={index:{parts:[...migrated.index.parts,{key:'obsolete-page'}]}};
  const clean=await discardStoredUndo(saved.key,migrated);
  if(clean.undo||records.has('imagesobsolete-page')||!records.has('imagesprocessed:id2:whole'))throw Error('old history migration');
  await rotateSavedPage(saved.key,0);
  if(records.has('imagesprocessed:id1:whole'))throw Error('obsolete page not reclaimed');
  await deleteSavedExport(saved.key);
  if(records.has('images'+saved.key)||records.has('imagesprocessed:id1:whole')||records.has('imagesprocessed:id301:whole'))throw Error('archive cleanup');
 })()`,sandbox);
 console.log('PASS: 3.6.1 checkpoint rollback at 173, 300 ordered PDF pages, xref and page replacement');
})().catch(e=>{console.error(e);process.exitCode=1});

// Use the JPEG offsets of ScanFlow files, including drafts with long /Kids arrays.
(async()=>{
 const box=vm.createContext({console,Blob,TextDecoder,TextEncoder,document:{},URL});
 vm.runInContext(fs.readFileSync('export.js','utf8')+'\n'+code,box);
 await vm.runInContext(`(async()=>{
 const jpeg=new Blob([new Uint8Array([255,216,255,217])]);
 const list=Array.from({length:300},(_,i)=>({id:String(i),pdfPage:{w:240,h:340,size:jpeg.size}}));
 const index=pdfIndex(list),pdf=new Blob([...index.parts.flatMap(p=>[p.block,jpeg]),index.tail]);
 const legacy=await legacyArchive(pdf,'export:old:legacy.pdf');
 if(legacy.record.index.parts.length!==300)throw Error('legacy page count');
 const restored=new Blob([...legacy.record.index.parts.flatMap((p,i)=>[p.block,legacy.images[i][1]]),legacy.record.index.tail]);
 if(String(new Uint8Array(await restored.arrayBuffer()))!==String(new Uint8Array(await pdf.arrayBuffer())))throw Error('legacy byte equivalence');
 const source=await savedPageSource(pdf,'export:old:legacy.pdf');
 if(source.count!==300)throw Error('viewer count');
 for(const n of [0,149,299])if(String(new Uint8Array(await (await source.read(n)).arrayBuffer()))!=='255,216,255,217')throw Error('viewer page '+n);
 let reads=0;dbGet=async(store,key)=>{reads++;if(key!==index.parts[299].key)throw Error('viewer read wrong page');return jpeg};
 const archive=await savedPageSource({kind:'scanflow-pdf-v1',index},'archive');
 if(reads||archive.count!==300)throw Error('viewer eager load');
 await archive.read(299);if(reads!==1)throw Error('viewer multiple reads');
 const zip=await zipFiles([['page-0001.jpg',jpeg]]);
 for(const [data,name] of [[pdf,'a.pdf'],[zip,'a.zip']]){
  let image=await firstRaster(data,name);
  if(!image||String(new Uint8Array(await image.arrayBuffer()))!=='255,216,255,217')throw Error('invalid thumbnail '+name)
 }
 })()`,box);
 console.log('3.7.6: PDF and ZIP cover extraction passed');
})().catch(e=>{console.error(e);process.exitCode=1});

// 3.7.6: local calendar date and 24-hour time; cross-project collisions.
(async()=>{
 const box=vm.createContext({console,Date,document:{},Blob,URL});
 vm.runInContext(code,box);
 await vm.runInContext(`(async()=>{
  const d=new Date(2026,11,27,0,5);
  if(timestampedName('Новый документ.pdf',d)!=='20261227_0005.pdf')throw Error('timestamp midnight');
  if(fileTimestamp(new Date(2026,0,2,23,59))!=='20260102_2359')throw Error('timestamp padding');
  localExportKeys=async()=>['export:old:Book_20261227_1800.pdf','export:other:book_20261227_1800 (1).pdf'];
  dbGet=async()=>null;
  if(await uniqueName('new','Book_20261227_1800.pdf')!=='Book_20261227_1800 (2).pdf')throw Error('duplicate name across projects')
 })()`,box);
 console.log('PASS: local timestamp and filename uniqueness across projects')
})().catch(e=>{console.error(e);process.exitCode=1});

{
 const box=vm.createContext({console,Date,document:{},Blob,URL});
 vm.runInContext(code,box);
 const cases=[[0,16,0],[90,10,90],[180,9,180],[270,12,270],[180,2,null],[null,0,null]];
 for(const [angle,confidence,expected] of cases){
  const actual=vm.runInContext('orientationCorrection('+JSON.stringify({orientation_degrees:angle,orientation_confidence:confidence})+')',box);
  assert.equal(actual,expected,'OSD angle/confidence')
 }
 console.log('PASS: orientation confidence, clockwise quarter turns')
}

// A browser can report a failed worker script without an error message.
// OSD is optional: do not discard the corrected page in this case.
(async()=>{
 const box=vm.createContext({console:{warn(){}},URL,Worker:class{},location:new URL('https://localhost/'),
  setTimeout:()=>0,clearTimeout(){}});
 vm.runInContext(code,box);
 await vm.runInContext(`(async()=>{
  orientationSample=()=>({sample:{width:100,height:120},offset:0});
  loadTesseract=async()=>({createWorker:()=>Promise.reject(undefined)});
  const c={},s={};
  if(await autoOrientCanvas(c,s)!==c||s.autoRotation!==0||s.orientationStatus!=='unconfirmed')
   throw Error('missing OSD blocked automatic scan')
 })()`,box);
 console.log('PASS: automatic scan survives a missing orientation worker with no error message')
})().catch(e=>{console.error(e);process.exitCode=1});

// A shutter immediately followed by review or Done used to leave the last
// captured page raw forever: both captureTail and cameraStop saw cameraFinishing.
(async()=>{
 const dom=new Map();
 const get=id=>{
  if(!dom.has(id))dom.set(id,{classList:{remove(){}},open:false,close(){this.open=false},scrollIntoView(){}});
  return dom.get(id)
 };
 const box=vm.createContext({console,setTimeout,clearTimeout,queueMicrotask,Blob,File,URL,document:{getElementById:get},navigator:{deviceMemory:4,hardwareConcurrency:4}});
 const run=s=>vm.runInContext(s,box);run(code);
 run(`
 db={};checkSpace=checkProcessing=async()=>true;
 renderMeta=renderGrid=renderAll=renderPreview=switchTab=chooseFormat=stopContourPreview=()=>{};
 dbGet=async()=>null;saveCheckpoint=persistQueue=async()=>{};
 globalThis.captureOptions=()=>({filter:'smart',quality:.94});
 newCanvas=()=>({getContext:()=>({drawImage(){}})});
 loadImage=async()=>({});drawScaled=()=>({toDataURL:()=>'raw'});
 globalThis.canvasBlob=async()=>new Blob(['page'],{type:'image/jpeg'});
 pageCanvas=async()=>({width:212,height:300});
 storePage=async s=>{s.thumb='processed'};
 `+code.split('\n').find(line=>line.trim().startsWith("$('cameraReview').onclick=")));
 Object.assign(get('cameraVideo'),{videoWidth:640,videoHeight:480});
 for(const cmd of ["$('cameraReview').onclick()","finishCameraPDF()"]){
  run("shots=[];cameraStream={getTracks:()=>[]};$('cameraDialog').open=true;takePhoto()");
  assert.equal(run('capturePending'),1);
  await run(cmd);
  for(let i=0;i<100&&run("shots[0]?.state!=='done'");i++)await new Promise(r=>setTimeout(r,5));
  assert.equal(run("shots[0]?.state"),'done',cmd);
  assert.equal(run("shots[0]?.thumb"),'processed');
 }
 console.log('PASS: capture followed immediately by review or Done resumes automatic processing')

 // No Done, review, pump(), or processAll(). Hold the first render open so
 // the next shutter must enqueue another frame without saving either one.
 run(`
  let originals=[],started=[],finished=[],releaseFirst,firstRender;
  saveCheckpoint=async id=>{if(id)originals.push(id)};
  pageCanvas=async s=>{
   started.push(s.id);
   if(!s.pdfOnly||!cameraFrames.has(s)||originals.length)throw Error('camera source must be RAM-only');
   if(started.length===1)await firstRender;
   return {width:212,height:300}
  };
  storePage=async s=>{finished.push(s.id);s.thumb='processed';s.pdfPage={size:4,w:212,h:300}};
 `);
 async function until(condition,message){
  for(let i=0;i<200&&!run(condition);i++)await new Promise(resolve=>setTimeout(resolve,5));
  assert.ok(run(condition),message)
 }
 for(const [worker,wasPaused] of [[false,false],[true,true]]){
  box.Worker=worker?class Worker{}:undefined;
  box.wasPaused=wasPaused;
  run(`
   shots=[];originals=[];started=[];finished=[];paused=wasPaused;
   firstRender=new Promise(resolve=>releaseFirst=resolve);
   cameraStream={getTracks:()=>[]};$('cameraDialog').open=true;takePhoto()
  `);
  await run('captureTail');
  await until('started.length===1 && shots[0].state==="processing"',
   'Shutter must start processing with the camera open (Worker='+worker+', paused='+wasPaused+')');
  run('takePhoto()');
  assert.equal(run('capturePending'),1,'shutter blocked while processing');
  await run('captureTail');
  assert.equal(run('originals.length'),0,'never save a camera original');
  assert.equal(run('meta().shots.length'),0,'pending raw thumbnail in project');
  assert.ok(run('shots.length===2&&shots.every(s=>cameraFrames.has(s))'));
  assert.equal(run('finished.length'),0,'camera processing must stay serial');
  run('releaseFirst()');
  await until('running.size===0 && shots.length===2 && shots.every(s=>s.state==="done" && s.thumb==="processed")',
   'Both captured pages should finish automatically');
  assert.deepStrictEqual(Array.from(run('started')),Array.from(run('shots.map(s=>s.id)')));
  assert.deepStrictEqual(Array.from(run('finished')),Array.from(run('shots.map(s=>s.id)')));
  assert.ok(run("$('cameraDialog').open && cameraStream && !cameraFinishing && !captureFailures"));
 }
 console.log('PASS: automatic processing with the camera open, no Worker or previously paused queue, concurrent capture, ordered results')
 assert.ok(run('meta().shots.length===2&&meta().shots.every(s=>s.thumb==="processed"&&s.pdfPage)'));
 // A burst must not wait for the last JPEG. Delay encoding and verify
 // that only the first page runs, even after that page finishes.
 run(`
  shots=[];originals=[];started=[];finished=[];
  let allowWrite,writingSecond=false;
  const writeBarrier=new Promise(resolve=>allowWrite=resolve);
  const encode=canvasBlob;
  canvasBlob=async (c,mime,quality)=>{
   if(quality===.94&&shots.length===1){writingSecond=true;await writeBarrier}
   return encode(c,mime,quality)
  };
  takePhoto();takePhoto()
 `);
 await until('writingSecond && finished.length===1 && !running.size','first page should finish during burst');
 assert.equal(run('started.length'),1);
 assert.equal(run('capturePending'),1);
 run('allowWrite()');
 await run('captureTail');
 await until('finished.length===2 && !running.size','second page should start after commit');
 assert.deepStrictEqual(Array.from(run('started')),Array.from(run('shots.map(s=>s.id)')));
 assert.equal(run('originals.length'),0);
 run(`
  shots=Array.from({length:300},(_,i)=>({id:String(i),pdfOnly:true,pdfPage:{w:212,h:300,size:10},rotation:90,corners:[[0,0]],thumb:'processed'}));
  for(const s of shots)cameraFrames.set(s,{size:2*MB});
  trimCameraFrames()
 `);
 assert.equal(run('shots.filter(hasSource).length'),4);
 assert.ok(run('meta().shots.every(s=>s.rotation===0&&!s.corners&&s.pdfPage)'));
 run('shots[0].pdfPage=null;cameraFrames.set(shots[0],{size:65*MB});trimCameraFrames()');
 assert.ok(run('cameraBacklogFull()&&hasSource(shots[0])&&meta().shots.length===299'));
 console.log('PASS: RAM-only burst, bounded cache, 300 pages, recovery without repeating rotation or cropping')
})().catch(e=>{console.error(e);process.exitCode=1});

// Quality adapts to the actual input. High resolution jobs cannot overlap.
{
 const box=vm.createContext({console,Blob,URL,navigator:{deviceMemory:8,hardwareConcurrency:8},document:{}});
 const run=s=>vm.runInContext(s,box);run(code);
 run("shots=[{id:'hi',sourceLongSide:4000,state:'queued'}]");
 assert.equal(run('pagePixelLimit(shots[0])'),3508);
 assert.equal(run('concurrency()'),1);
 assert.equal(run('pdfQuality(shots[0])'),.96);
 assert.equal(run('pagePixelLimit({sourceLongSide:3104})'),3104);
 assert.equal(run('pagePixelLimit({sourceLongSide:1200})'),2600);
 run('shots[0].economy=true');
 assert.equal(run('pagePixelLimit(shots[0])'),2600);
 assert.equal(run('pdfQuality(shots[0])'),.92);
 run('navigator.deviceMemory=2;shots[0].economy=false');
 assert.equal(run('pagePixelLimit(shots[0])'),2600);
 run('lightMode=true');
 assert.equal(run('pagePixelLimit(shots[0])'),1600);
 assert.equal(run('pdfQuality(shots[0])'),.92);
 console.log('PASS: PDF source resolution, encoding quality, bounded high-resolution queue and low memory')
}
