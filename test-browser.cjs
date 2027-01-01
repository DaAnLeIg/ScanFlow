const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
const p=await b.newPage({viewport:{width:360,height:760},serviceWorkers:'block'});
p.setDefaultTimeout(35000);
const errors=[];p.on('pageerror',e=>{console.error(e);errors.push(e)});
const ev=s=>p.evaluate(s), wait=s=>p.waitForFunction(s),click=s=>p.click('#'+s);
try{
// Same origin, fresh profile. Leave a real 3.7.6 archive and an unfinished capture.
const old=await b.newPage({serviceWorkers:'block'});
await old.goto('http://localhost:8040/previous/');
await old.waitForFunction(()=>document.getElementById('storageDialog').open);
const legacy=await old.evaluate(async()=>{
 storageDialog.close();paused=true;
 const c=newCanvas(180,240),g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,180,240);g.fillStyle='black';g.fillText('ScanFlow 376',20,60);
 const f=new File([await canvasBlob(c)],'legacy.jpg',{type:'image/jpeg'});
 await addFiles([f]);await storePage(shots[0],c,f);await commitArchive('legacy.pdf');
 await addFiles([f]);await persistQueue();
 const key=(await localExportKeys())[0],pdf=await readSavedExport(key);
 return {id:shots[0].id,key,bytes:Array.from(new Uint8Array(await pdf.arrayBuffer()))}
});
await old.goto('http://localhost:8040/');
await old.waitForFunction(()=>document.body.classList.contains('studio'));
assert(await old.evaluate(async({id,key,bytes})=>{
 const blob=await readSavedExport(key),now=new Uint8Array(await blob.arrayBuffer());
 return shots[0]?.id===id && !!await dbGet('images',id) && now.length===bytes.length && now.every((v,i)=>bytes[i]===v)
},legacy));
await old.close();console.log('PASS: upgrade 3.7.6 preserves PDF bytes and unfinished source');

await p.route('https://**',r=>r.abort());
await p.goto('http://localhost:8040');await wait('document.body.classList.contains("studio")');
assert.deepEqual(await p.locator('#actions4 button').evaluateAll(buttons=>buttons.map(b=>b.getAttribute('aria-label'))),
 ['Файлы','Документы','Новая папка']);
assert.equal(await p.locator('#sort4').count(),0);
assert(await p.locator('#pdf4').evaluate(input=>{
 const accept=input.accept.split(',').map(s=>s.trim());
 return input.multiple&&accept.includes('application/pdf')&&accept.includes('image/*')
}));
for(const [width,height] of [[320,640],[360,760],[760,360],[768,1024],[1440,900]]){
 await p.setViewportSize({width,height});
 for(const dir of ['rtl','ltr']){
  await p.evaluate(d=>document.dir=d,dir);
  assert(await ev('document.documentElement.scrollWidth<=innerWidth'),width+' '+dir);
  assert(await ev(`(()=>{
   const brand=document.querySelector('.brand>span').getBoundingClientRect(),btn=document.getElementById('shareApp4').getBoundingClientRect();
   return btn.width>=36&&(brand.right<=btn.left||brand.left>=btn.right)
  })()`),width+' '+dir+' share overlap');
  assert.equal(await ev('document.querySelectorAll("#helpDialog details").length'),15);
 }
}
await p.setViewportSize({width:360,height:760});
const appLink='https://daanleig.github.io/ScanFlow/';
await ev(`Object.defineProperty(navigator,'share',{configurable:true,value:async data=>{window.shareData=data}});true`);
await click('shareApp4');assert.deepEqual(await ev('window.shareData'),{title:'ScanFlow',url:appLink});
await ev(`Object.defineProperty(navigator,'share',{value:async()=>{throw new DOMException('cancel','AbortError')}});true`);
await click('shareApp4');assert.equal(await p.locator('dialog.sheet4[open]').count(),0);
await ev(`Object.defineProperty(navigator,'share',{value:undefined});Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async v=>window.copied=v}});true`);
await click('shareApp4');assert.equal(await p.getByLabel('Ссылка на ScanFlow').inputValue(),appLink);
await p.getByRole('button',{name:'Скопировать ссылку'}).click();assert.equal(await ev('window.copied'),appLink);
await ev('delete navigator.share;delete navigator.clipboard');
console.log('PASS: share app link only, cancellation and clipboard');
// Importing photos as a document must not make separate library entries.
const inputImage=Buffer.from(await ev(`(()=>{const c=newCanvas(180,250),g=c.getContext('2d');g.fillStyle='#eee';g.fillRect(0,0,180,250);g.fillStyle='#333';g.fillText('ScanFlow',10,70);return c.toDataURL().split(',')[1]})()`),'base64');
await p.setInputFiles('#pdf4',['A.png','B.png'].map(name=>({name,mimeType:'image/png',buffer:inputImage})));
await p.getByRole('button',{name:'Создать документ',exact:true}).click();
await wait("!busy&&shots.length===2&&shots.every(s=>s.state==='done'&&s.pdfPage)&&!running.size");
assert.deepEqual(await ev('shots.map(s=>s.name)'),['A.png','B.png']);
assert.equal(await ev('localExportKeys().then(a=>a.length)'),0);
p.once('dialog',d=>d.accept());await ev('clearProject()');await ev('switchTab("files")');
console.log('PASS: combined picker creates one draft from two images');
const snap=async()=>{await wait('cameraVideo.videoWidth && !captureBtn.disabled');await click('captureBtn');await wait('shots.length===1&&!capturePending')};
p.once('dialog',d=>d.accept('Folder A'));
await p.getByRole('button',{name:'Новая папка'}).click();
await wait('folder==="Folder A"');
await click('documents4');
await wait('folder==="" && documents4.getAttribute("aria-pressed")==="true"');
await p.locator('#folders4').getByRole('button',{name:'Folder A',exact:true}).click();
await wait('folder==="Folder A" && documents4.getAttribute("aria-pressed")==="false"');
console.log('PASS: single multiple-file picker, Documents shortcut, folder switching, no sort dropdown');
// Observe the live preview synchronously. A transient JPEG may disappear
// between browser frames on fast devices, before a polling assertion runs.
const observePreview=()=>p.evaluate(()=>{
 const render=showScanPreview;
 window.previewBeforeCommit=false;
 showScanPreview=function(s,source){
  render(s,source);
  const frame=scanPreviews.get(s);
  if(s===shots.at(-1)&&s.state==='processing'&&!s.pdfPage&&cameraDialog.open&&
     frame?.canvas.width>1&&frame.canvas.height>1&&frame.thumb.startsWith('data:image/')&&
     thumb4.getAttribute('src')===frame.thumb)window.previewBeforeCommit=true
 };
 window.restorePreview=()=>{showScanPreview=render;delete window.restorePreview}
});
const waitForAutoScan=async n=>{
 await wait("shots.length==="+n+" && shots.every(s=>s.state==='done'||s.state==='error') && !running.size");
 const status=await ev("shots.map(s=>[s.state,s.error,!!s.pdfPage,!!s.pdfDirty,s.orientationStatus])");
 assert(status.every(([state,,ready,dirty])=>state==='done'&&ready&&!dirty),JSON.stringify(status));
 assert(await p.evaluate(()=>{window.restorePreview();return window.previewBeforeCommit}),
  'Corrected thumbnail should appear in camera before the PDF page is committed');
 assert(await p.evaluate(async()=>{
  const s=shots.at(-1),draft=await readDraft(true),index=await dbGet('meta','draft');
  return cameraDialog.open && !captureBtn.disabled && thumb4.getAttribute('src')===s.thumb &&
   (await draft.slice(0,5).text())==='%PDF-' && index.parts.length===shots.length &&
   (await Promise.all(shots.map(async (shot,i)=>{
    const key=processedKey(shot,regions(shot)[0]);
    return shot.filter==='smart' && shot.pdfOnly===true && !scanPreviews.has(shot) &&
     !await dbGet('images',shot.id) && index.parts[i].key===key &&
     (await dbGet('images',key))?.size===shot.pdfPage.size
   }))).every(Boolean)
 }));
 console.log('PASS: shutter only, live preview before commit, PDF draft with no persisted original for',n,'pages')
};
await click('cameraBtn');await observePreview();await snap();await waitForAutoScan(1);
await click('cameraDone');await click('documentNameSave');await wait('!busy&&!shots.length');
const key=await ev('(async()=> (await localExportKeys())[0])()');assert.ok(key);console.log(key);
assert.equal(await p.evaluate(async k=>(await dbGet('meta','file:'+k)).folder,key),'Folder A');
await p.fill('#search4','missing-name');await p.getByRole('button',{name:'Сбросить поиск'}).click();
await wait('savedFiles.querySelectorAll(".doc4").length===1');
const append=async()=>{await ev('beginAppend('+JSON.stringify(key)+')');await wait('cameraDialog.open && appendSession!==null')};
await append();await click('closeCamera');await wait('!busy&&!appendSession');await ev("switchTab('files')");await click('cameraBtn');await wait('cameraDialog.open');assert.equal(await ev('combinedPages().length'),0);await click('closeCamera');console.log('empty exit passed');
await append();await p.reload();await wait('document.body.classList.contains("studio") && !busy');assert.equal(await ev('appendSession'),null);console.log('reload passed');
await append();await snap();await click('closeCamera');await wait('!running.size && !busy');await p.reload();await wait('document.body.classList.contains("studio") && !busy');await click('cameraBtn');await click('batchChoice [value=cancel]');assert.equal(await ev('shots.length'),1);await click('cameraBtn');await click('batchChoice [value=resume]');await wait('cameraDialog.open');assert.equal(await ev('appendSession.key'),key);await click('closeCamera');await ev("switchTab('files')");
await click('cameraBtn');await click('batchChoice [value=save]');await wait('cameraDialog.open&&!appendSession');assert.equal(await ev('combinedPages().length'),0);assert.equal(await p.evaluate(async k=>(await dbGet('meta','file:'+k)).folder,key),'Folder A');console.log('append saved');
await snap();await click('closeCamera');await ev("switchTab('files')");await click('cameraBtn');await click('batchChoice [value=save]');await click('documentNameSave');await wait('cameraDialog.open&&!shots.length');
const counts=await ev('(async()=>Promise.all((await localExportKeys()).map(async k=>[k,(await dbGet("images",k)).index.parts.length])))()');console.log(counts);assert.equal(counts.length,2);assert.equal(new Map(counts).get(key),2);assert.equal(counts.find(([k])=>k!==key)[1],1);await click('closeCamera');
await ev('openSavedPDF(null,exportName('+JSON.stringify(key)+'),'+JSON.stringify(key)+')');
await wait('viewerState?.count===2');
assert.equal(await p.locator('#viewerPrev,#viewerNext,#viewerPage,#viewerTotal,.viewer-nav').count(),0);
assert(await p.locator('#viewerAdd').isVisible());
for(const [width,height] of [[320,640],[844,390],[360,760]]){
 await p.setViewportSize({width,height});
 for(const dir of ['rtl','ltr']){
  await p.evaluate(d=>document.dir=d,dir);
  assert(await ev(`(()=>{
   const bar=document.getElementById('viewerBar'),body=document.getElementById('firstPageBody');
   const rect=bar.getBoundingClientRect();
   return body.clientHeight>80&&bar.scrollWidth<=bar.clientWidth+1&&
    [...bar.querySelectorAll('button')].every(b=>{
     const r=b.getBoundingClientRect();
     return r.width>0&&r.height>0&&r.left>=rect.left-1&&r.right<=rect.right+1
    })
  })()`),'viewer controls overflow '+width+' '+dir);
 }
}
for(let i=0;i<3;i++)await click('viewerZoomOut');
assert.equal(await ev('viewerState.zoom'),.25);
assert(await p.locator('#viewerZoomOut').isDisabled());
assert.equal(await p.locator('#viewerZoomReset').textContent(),'25%');
await click('viewerZoomReset');
assert.equal(await ev('viewerState.zoom'),1);
for(let i=0;i<8;i++)await click('viewerZoomIn');
for(const [z,action] of [[3,null],[4,'In'],[5,'In'],[4,'Out'],[3,'Out'],[2.75,'Out']]){
 if(action)await click('viewerZoom'+action);
 assert.equal(await ev('viewerState.zoom'),z);
 assert.equal(await p.locator('#viewerZoomIn').isDisabled(),z===5);
 assert.equal(await p.locator('#viewerZoomReset').textContent(),(z*100)+'%');
}
// Zoom from fit around the middle of the visible page. Only the page
// viewport should scroll, including when scrollLeft is negative in RTL.
for(const dir of ['rtl','ltr']){
 await p.evaluate(d=>document.dir=d,dir);
 await click('viewerZoomReset');
 assert(await p.evaluate(()=>{
  const body=document.getElementById('firstPageBody'),page=body.querySelector('canvas');
  const rect=body.getBoundingClientRect(),x=rect.left+rect.width/2,y=rect.top+rect.height/2;
  body.dispatchEvent(new WheelEvent('wheel',{ctrlKey:true,deltaY:-900,clientX:x,clientY:y,cancelable:true}));
  const r=page.getBoundingClientRect();
  return viewerState.zoom===5&&Math.abs((x-r.left)/r.width-.5)<.04&&Math.abs((y-r.top)/r.height-.5)<.04&&
   document.documentElement.scrollWidth<=innerWidth&&body.scrollWidth>body.clientWidth
 }),dir+' zoom centre and viewport')
}
await click('viewerZoomReset');
await click('viewerMore');
const moreSheet=p.locator('dialog.sheet4[open]');
assert.deepEqual(await moreSheet.locator('button').evaluateAll(buttons=>buttons.map(b=>b.getAttribute('aria-label')).filter(n=>n!=='Закрыть')),
 ['Переименовать','Поделиться']);
await moreSheet.getByRole('button',{name:'Закрыть',exact:true}).click();
await ev('editViewerPage(1)');assert.equal(await ev('viewerState.page'),1);
await ev('editViewerPage("rotate")');assert.equal(await ev('viewerState.rotation(1)'),90);
let promptText='';
p.once('dialog',d=>{promptText=d.message();return d.dismiss()});
await click('viewerAdd');assert.match(promptText,/Продолжить сканирование/);
assert(await ev('firstPageDialog.open && !appendSession && !cameraDialog.open && !!viewerState.undo'));
const selectThumb=async page=>{
 await click('viewerPages');
 const cards=p.locator('dialog[open] .thumbs4 button');
 assert.equal(await cards.count(),2);
 const thumb=cards.nth(page).locator('canvas');
 await thumb.waitFor({state:'visible'});
 const ratio=await thumb.evaluate(c=>c.width/c.height);
 await cards.nth(page).click();
 await wait("viewerState.page==="+page+" && firstPageBody.querySelector('canvas')");
 const shown=await p.locator('#firstPageBody canvas').evaluate(c=>c.width/c.height);
 assert(Math.abs(ratio/shown-1)<.04,'thumbnail must match displayed rotation')
};
await selectThumb(0);await selectThumb(1);
console.log('PASS: responsive viewer, 25–500% zoom, rotated thumbnails, direct append cancellation and compact More menu');
p.once('dialog',d=>d.accept());await ev('editViewerPage("delete")');assert.equal(await ev('viewerState.count'),1);
await ev('editViewerPage("undo")');assert.equal(await ev('viewerState.count'),2);
await ev('firstPageDialog.close()');await wait('!viewerState');
await ev('openSavedPDF(null,exportName('+JSON.stringify(key)+'),'+JSON.stringify(key)+')');
assert(await ev('!viewerState.undo && viewerState.rotation(1)===90'));
await ev('firstPageDialog.close()');await wait('!viewerState');
await click('cameraBtn');await click('book4');await wait('cameraVideo.videoWidth && !captureBtn.disabled');await observePreview();await click('captureBtn');
await wait('shots.length===2&&!capturePending');assert.equal(await ev('exposureCount()'),1);
await waitForAutoScan(2);
await click('cameraReview');await wait('!running.size && !cameraDialog.open');
assert.equal(await p.locator('#captureView #language,#captureView #textExportOptions,#captureView #repairOCR').count(),0);
assert.equal(await p.locator('dialog.sheet4 #textExportOptions #language').count(),1);
assert(await p.evaluate(async()=>{
 const original=[autoOrientCanvas,createOCRWorker,scriptInfo,pageCanvas];
 const s=getShot(),version=s.imageVersion;
 let analysis=0;
 try{
  autoOrientCanvas=createOCRWorker=scriptInfo=pageCanvas=()=>{analysis++;throw Error('preview started analysis')};
  await renderPreview();
  // An older draft with a committed page should be readable directly too.
  s.imageVersion=0;await renderPreview();
  return !analysis&&$('previewCanvas').dataset.shot===s.id&&$('previewCanvas').width>0
 }finally{
  [autoOrientCanvas,createOCRWorker,scriptInfo,pageCanvas]=original;
  s.imageVersion=version
 }
}));
console.log('PASS: read-only preview, language settings outside the editor, no language or orientation jobs');
await click('fold4');await p.locator('.sheet4[open] button').last().click();
await wait('!running.size && !shots.some(p=>p.spread.uncertain)');
await wait("shots.every(s=>s.state==='done')");
for(const [width,height] of [[320,650],[390,844],[844,390],[810,1080],[1280,800]]){
 await p.setViewportSize({width,height});
 assert(await ev('document.documentElement.scrollWidth<=innerWidth'),"editor "+width);
}
await click('manualCorners');await wait('cornerEdit?.source&&previewCanvas.width>0');
await click('applyCorners');await wait("!cornerEdit&&shots.every(s=>s.state==='done')");
assert(await ev('!!getShot().corners || !!getShot().manualBoundary'));
await p.getByRole('button',{name:'Настройки',exact:true}).click();
await p.locator('#textExportOptions summary').click();
await p.selectOption('#language','eng');
assert.equal(await ev('settings.language'),'eng');
await p.getByRole('button',{name:'Закрыть',exact:true}).click();
for(const format of ['jpg','png','docx']){
 const start=await ev('localExportKeys().then(a=>a.length)');
 await p.evaluate(f=>{void exportFormat(f)},format);await click('documentNameSave');await wait('!busy');
 const entries=await ev('(async()=>{const keys=await localExportKeys(),key=keys.find(k=>k.endsWith(".docx"));return [keys.length, key?[...(await unzipStored(await dbGet("images",key))).keys()]:[]]})()');
 assert.equal(entries[0],start+1,format);
 if(format==='docx')assert(entries[1].includes('word/document.xml'));
 else assert(await p.evaluate(async f=>{for(const k of await localExportKeys())if(k.endsWith('.zip')){const m=await unzipStored(await dbGet('images',k));if(m.size===2&&[...m.keys()].every(n=>n.endsWith('.'+f)))return true}return false},format));
 console.log('PASS export',format)
}
assert(await ev('!canDocs()'));await ev('chooseFormat()');p.once('dialog',d=>d.dismiss());await p.getByRole('button',{name:'Google Docs',exact:true}).click();
assert.equal(await ev('documentNameDialog.open'),false);
await ev('switchTab("files")');await p.fill('#search4','.');await wait('savedFiles.querySelectorAll(".doc4").length>=5');
await click('select4');await p.locator('#savedFiles input').first().click();await wait('checked.size===1');await click('select4');
const boxes=p.locator('#savedFiles .pick4 input');
const beforeKeys=await ev('localExportKeys()');
assert.equal(await boxes.count(),beforeKeys.length);
await boxes.first().check();
const [one]=await Promise.all([p.waitForEvent('download'),click('download4')]);
assert.equal(one.suggestedFilename(),await ev('exportName([...checked][0])'));
await boxes.nth(1).check();
const chosen=await ev('[...checked]');
assert.equal(chosen.length,2);
const [archive]=await Promise.all([p.waitForEvent('download'),click('download4')]);
const data=require('node:fs').readFileSync(await archive.path());
const entriesInZip=await p.evaluate(async raw=>{
 const zip=await unzipStored(new Blob([Uint8Array.from(atob(raw),s=>s.charCodeAt(0))]));
 for(const k of checked){
  const orig=await readSavedExport(k),entry=zip.get(exportName(k));
  if(!entry||entry.size!==orig.size||crc32(new Uint8Array(await entry.arrayBuffer()))!==crc32(new Uint8Array(await orig.arrayBuffer())))throw Error('ZIP mismatch')
 }
 return zip.size
},data.toString('base64'));
assert.equal(entriesInZip,2);
p.once('dialog',d=>d.dismiss());await click('delete4');
assert.deepEqual(await ev('localExportKeys()'),beforeKeys);
p.once('dialog',d=>d.accept());await click('delete4');await wait('!batchWorking&&!checked.size');
assert.deepEqual(await ev('localExportKeys()'),beforeKeys.filter(k=>!chosen.includes(k)));
await boxes.first().check();await p.fill('#search4','missing-file');await wait('!checked.size');await p.fill('#search4','.');await wait('savedFiles.querySelectorAll(".doc4").length>=3');
console.log('PASS: permanent checkboxes, single file, batch ZIP bytes, cancel, selected-only removal, search reset');
const draftIds=await ev('shots.map(s=>s.id)');
const filterCopy=async()=>{
 await p.locator('.sheet4[open]').getByRole('button',{name:'Оттенки серого',exact:true}).click();
 await wait('!batchWorking&&!checked.size')
};
const picture=await ev(`(()=>{const c=newCanvas(128,128);c.getContext('2d').fillStyle='red';c.getContext('2d').fillRect(0,0,128,128);return c.toDataURL().split(',')[1]})()`);
await p.setInputFiles('#pdf4',{name:'sample.png',mimeType:'image/png',buffer:Buffer.from(picture,'base64')});
await p.locator('input[value$=":sample.png"]').check();await click('enhance4');await filterCopy();
assert.deepEqual(await ev(`(async()=>Promise.all(['sample.png','sample — улучшено.png'].map(async n=>{
 const k=(await localExportKeys()).find(k=>exportName(k)===n);
 const c=await coverCanvas(await readSavedExport(k),128);
 return [...c.getContext('2d').getImageData(4,4,1,1).data].slice(0,3)
})))()`),[[255,0,0],[76,76,76]]);
const fixture=await b.newPage();await fixture.setContent('<p>External</p><p style="break-before:page">Two</p>');
await p.setInputFiles('#pdf4',{name:'outside.pdf',mimeType:'application/pdf',buffer:await fixture.pdf()});await fixture.close();
await filterCopy();
await p.locator('input[value$=":outside — улучшено.pdf"]').check();
const digest=()=>ev(`(async()=>crc32(new Uint8Array(await (await readSavedExport((await localExportKeys()).find(k=>exportName(k)==='outside — улучшено.pdf'))).arrayBuffer())))()`);
const originalCRC=await digest();
await click('enhance4');await filterCopy();assert.equal(await digest(),originalCRC);
const improved=p.locator('.doc4').filter({hasText:'outside — улучшено — улучшено.pdf'});
await improved.locator('.scan-cover').click();await wait('viewerState?.count===2');await ev('firstPageDialog.close()');
assert.deepEqual(await ev('shots.map(s=>s.id)'),draftIds);
console.log('PASS: photo pixels, two-page external PDF, saved PDF copy, original bytes and draft');
await click('helpBtn');await wait('helpDialog.open');await click('closeHelp');
await p.getByRole('button',{name:'Настройки',exact:true}).click();await p.selectOption('#theme4','dark');await p.selectOption('#dir4','rtl');
await p.getByRole('button',{name:'Закрыть',exact:true}).click();
await p.reload();await wait('document.body.classList.contains("studio")');assert(await ev('document.dir==="rtl"&&document.documentElement.dataset.theme==="dark"'));
console.log('PASS: responsive editor, manual boundaries, OCR export structure, Google Docs cancellation, settings');
// Replay a backup through the real archive reader in the disposable profile.
const bytesBefore=await ev('(async()=>crc32(new Uint8Array(await (await readDraft(true)).arrayBuffer())))()');
p.once('dialog',d=>d.accept());
assert(await p.evaluate(async()=>{
 const send=downloadBlob;let file;
 try{downloadBlob=b=>file=b;await backup()}finally{downloadBlob=send}
 if(!file)return false;
 const map=await unzipStored(file);
 if(map.size!==3||[...map.keys()].some(k=>k.startsWith('originals/')))return false;
 const before=shots.map(s=>s.id);
 await restore(file);
 return shots.length===2&&shots.every(s=>s.pdfOnly&&!hasSource(s)&&!before.includes(s.id))&&
  (await Promise.all(shots.map(async s=>!await dbGet('images',s.id)))).every(Boolean)
}));
assert.equal(await ev('(async()=>crc32(new Uint8Array(await (await readDraft(true)).arrayBuffer())))()'),bytesBefore);
console.log('PASS: restored book backup contains only finished pages; PDF bytes unchanged');
assert.deepEqual(errors,[]);console.log('PASS: browser lifecycle, recovery, viewer history and spread editing');
} catch(e){console.error(e,await ev('[document.body.innerText.slice(-360),shots.length,busy,!!appendSession]'));process.exitCode=1}finally{await b.close()}
})();
