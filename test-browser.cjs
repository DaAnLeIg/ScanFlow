const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
const p=await b.newPage({viewport:{width:360,height:760},serviceWorkers:'block'});
p.setDefaultTimeout(35000);
const errors=[];p.on('pageerror',e=>{console.error(e);errors.push(e)});
const ev=s=>p.evaluate(s), wait=s=>p.waitForFunction(s),click=s=>p.click('#'+s);
try{
await p.route('https://**',r=>r.abort());
await p.goto('http://localhost:8040');await wait('document.body.classList.contains("studio")');
for(const [width,height] of [[320,640],[360,760],[760,360],[768,1024],[1440,900]]){
 await p.setViewportSize({width,height});
 for(const dir of ['rtl','ltr']){
  await p.evaluate(d=>document.dir=d,dir);
  assert(await ev('document.documentElement.scrollWidth<=innerWidth'),width+' '+dir);
  assert.equal(await ev('document.querySelectorAll("#helpDialog details").length'),15);
 }
}
await p.setViewportSize({width:360,height:760});
const snap=async()=>{await wait('cameraVideo.videoWidth && !captureBtn.disabled');await click('captureBtn');await wait('shots.length===1&&!capturePending')};
await click('cameraBtn');await snap();await click('cameraDone');await p.getByRole('button',{name:'PDF',exact:true}).click();await click('documentNameSave');await wait('!busy&&!shots.length');
const key=await ev('(async()=> (await localExportKeys())[0])()');assert.ok(key);console.log(key);
const append=async()=>{await ev('beginAppend('+JSON.stringify(key)+')');await wait('cameraDialog.open && appendSession!==null')};
await append();await click('closeCamera');await wait('!busy&&!appendSession');await ev("switchTab('files')");await click('cameraBtn');await wait('cameraDialog.open');assert.equal(await ev('combinedPages().length'),0);await click('closeCamera');console.log('empty exit passed');
await append();await p.reload();await wait('document.body.classList.contains("studio") && !busy');assert.equal(await ev('appendSession'),null);console.log('reload passed');
await append();await snap();await click('closeCamera');await wait('!running.size && !busy');await p.reload();await wait('document.body.classList.contains("studio") && !busy');await click('cameraBtn');await click('batchChoice [value=cancel]');assert.equal(await ev('shots.length'),1);await click('cameraBtn');await click('batchChoice [value=resume]');await wait('cameraDialog.open');assert.equal(await ev('appendSession.key'),key);await click('closeCamera');await ev("switchTab('files')");
await click('cameraBtn');await click('batchChoice [value=save]');await wait('cameraDialog.open&&!appendSession');assert.equal(await ev('combinedPages().length'),0);console.log('append saved');
await snap();await click('closeCamera');await ev("switchTab('files')");await click('cameraBtn');await click('batchChoice [value=save]');await click('documentNameSave');await wait('cameraDialog.open&&!shots.length');
const counts=await ev('(async()=>Promise.all((await localExportKeys()).map(async k=>[k,(await dbGet("images",k)).index.parts.length])))()');console.log(counts);assert.equal(counts.length,2);assert.equal(new Map(counts).get(key),2);assert.equal(counts.find(([k])=>k!==key)[1],1);await click('closeCamera');
await ev('openSavedPDF(null,exportName('+JSON.stringify(key)+'),'+JSON.stringify(key)+')');
await wait('viewerState?.count===2');
await ev('editViewerPage(1)');assert.equal(await ev('viewerState.page'),1);
await ev('editViewerPage("rotate")');assert.equal(await ev('viewerState.rotation(1)'),90);
p.once('dialog',d=>d.accept());await ev('editViewerPage("delete")');assert.equal(await ev('viewerState.count'),1);
await ev('editViewerPage("undo")');assert.equal(await ev('viewerState.count'),2);
await ev('firstPageDialog.close()');await wait('!viewerState');
await ev('openSavedPDF(null,exportName('+JSON.stringify(key)+'),'+JSON.stringify(key)+')');
assert(await ev('!viewerState.undo && viewerState.rotation(1)===90'));
await ev('firstPageDialog.close()');await wait('!viewerState');
await click('cameraBtn');await click('book4');await wait('cameraVideo.videoWidth && !captureBtn.disabled');await click('captureBtn');
await wait('shots.length===2&&!capturePending');assert.equal(await ev('exposureCount()'),1);
await click('cameraReview');await wait('!running.size && !cameraDialog.open');
await click('fold4');await p.locator('.sheet4[open] button').last().click();
await wait('!running.size && !shots.some(p=>p.spread.uncertain)');
assert.deepEqual(errors,[]);console.log('PASS: browser lifecycle, recovery, viewer history and spread editing');
} catch(e){console.error(e,await ev('[document.body.innerText.slice(-360),shots.length,busy,!!appendSession]'));process.exitCode=1}finally{await b.close()}
})();
