'use strict';
// Run from the ScanFlow root: node android/mobile/test-background.cjs [path-to-4.0.8-assets]
// Production JS, no browser. Simulate the Java WebView bridge plus atomic
// IndexedDB transactions; reuse actual page, draft and PDF archive code.
const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const begin=new Date(2027,0,1,0,5,16).getTime();
const filename='20270101_0005.pdf';
let records=new Map(),failNextCommit=false,failNextCheckpoint=false,marker=null,active='',commits=0;
const warnings=[],updates=[];
const bridge={
  setDraftId(id){active=id},
  pendingBackground(){return JSON.stringify(marker)},
  finishBackground(id,time){if(marker?.id===id&&marker.time===time)marker=null},
  checkForUpdate(){updates.push('check')},openPlayStore(){updates.push('open')}
};
const storage={
  transaction(stores,mode){
    const changes=new Map(),toRemove=new Set();
    let aborted=false,fail=false,archive=false;
    const key=(table,k)=>table+':'+k;
    const request=result=>{
      const req={result:structuredClone(result)};
      queueMicrotask(()=>req.onsuccess?.());return req
    };
    const tx={
      objectStore:table=>({
        get:k=>request(records.get(key(table,k))),
        getAllKeys:()=>request([...records.keys()].filter(k=>k.startsWith(table+':')).map(k=>k.slice(table.length+1))),
        put(value,k){
          assert.equal(mode,'readwrite');
          if(table==='meta'&&k==='draft'&&failNextCheckpoint){failNextCheckpoint=false;fail=true}
          if(table==='images'&&String(k).startsWith('export:')){
            archive=true;if(failNextCommit){failNextCommit=false;fail=true}
          }
          const full=key(table,k);changes.set(full,structuredClone(value));toRemove.delete(full)
        },
        delete(k){assert.equal(mode,'readwrite');const full=key(table,k);changes.delete(full);toRemove.add(full)}
      }),
      abort(){aborted=true}
    };
    // Nested reads in readDraft() enqueue their own success callbacks.
    queueMicrotask(()=>queueMicrotask(()=>queueMicrotask(()=>{
      if(aborted||fail){tx.error=Object.assign(Error('simulated archive abort'),{name:'QuotaExceededError'});tx.onabort?.();return}
      for(const k of toRemove)records.delete(k);
      for(const [k,v] of changes)records.set(k,v);
      if(archive)commits++;
      tx.oncomplete?.()
    })));
    return tx
  }
};
function boot(legacy=''){
  const nodes=new Map();
  function node(id){
    if(!nodes.has(id)) nodes.set(id,{
      id,style:{},value:'',textContent:'',dataset:{},classList:{toggle(){},add(){},remove(){},contains(){return true}},
      open:false,disabled:false,append(){},after(...values){for(const el of values)nodes.set(el.id,el)},remove(){},appendChild(){},setAttribute(){},getAttribute(){return ''},removeAttribute(){},
      replaceChildren(){},querySelector:sel=>node(id+sel),querySelectorAll:()=>[],addEventListener(){},closest:()=>node('parent'),parentElement:{append(){}},
      close(){this.open=false;queueMicrotask(()=>this.onclose?.())},showModal(){this.open=true},focus(){},select(){},click(){return this.onclick?.()}
    });
    return nodes.get(id)
  }
  const c=vm.createContext({console,Blob,URL,File,Date,queueMicrotask,structuredClone,clearTimeout,setTimeout,
    document:{getElementById:node,querySelectorAll:()=>[],querySelector:()=>null,body:node('body'),createElement:()=>node(Symbol().toString()+Math.random()),addEventListener(){}},
    navigator:{deviceMemory:8},ScanExport:bridge,warnings,storage,wait,addEventListener(){},
    confirm(){throw Error('background save requested user input')},alert(){throw Error('unexpected alert')}
  });
  const run=js=>vm.runInContext(js,c);
  run('globalThis.window=globalThis');
  for(const f of ['studio.js','app.js'])vm.runInContext(fs.readFileSync(legacy+f,'utf8').split('(async function init(){')[0],c,{filename:f});
  run(`
    db=storage;
    displayDraft=renderGrid=renderPreview=renderReview=studioMeta=renderFiles=stopContourPreview=pump=()=>{};
    revealSaved=async()=>{};
    switchTab=t=>{tab=t};
    toast=(message,error)=>{if(error)warnings.push(message)};
    let seq=0;
    uid=()=>projectId+'-next-'+(++seq);
    async function addPage(id){
      const s={id,mode:'single',state:'done',pdfOnly:true,cameraPage:true};
      shots.push(s);renderMeta();
      await storePage(s,{width:240,height:340},new Blob(['JPEG-'+id+';']));
      renderMeta()
    }
  `);
  const saved=structuredClone(records.get('meta:project'));c.saved=saved;
  run(`projectId=saved?.projectId||'initial';shots=saved?.shots||[];appendSession=saved?.appendSession||null;for(const page of shots)normalizeShot(page)`);
  const native=legacy?legacy+'native.js':'android/mobile/native.js';
  vm.runInContext(fs.readFileSync(native,'utf8'),c,{filename:native});
  return {c,run,node}
}
async function until(test,label){
  for(let n=0;n<300;n++){if(test())return;await wait(10)}
  throw Error(label+' timeout. Warnings: '+warnings.join('; '))
}
const keys=()=>[...records.keys()].filter(k=>k.startsWith('images:export:')).map(k=>k.slice(7));
const archive=key=>records.get('images:'+key);
function mark(id,time=begin){marker={id,time};return [id,time]}
async function legacyUpdate(legacy){
  records.clear();marker=null;
  let {run,c}=boot(legacy);
  assert.equal(run('APP_VERSION'),'4.0.8');
  await c.addPage('legacy-one');await c.addPage('legacy-two');
  const bytes=await (await c.readDraft(true)).text();
  const {key}=await c.commitArchive('Legacy.pdf');
  await c.addPage('legacy-three');
  const draft=await (await c.readDraft(true)).text();
  const before=run('projectId');
  // Simulate an update with no reset of the persisted stores.
  ({run,c}=boot());
  await run('androidReady()');
  assert.equal(run('APP_VERSION'),'4.0.10');
  assert.equal(run('projectId'),before);
  assert.equal(await (await c.readDraft(true)).text(),draft);
  assert.equal(await (await c.readSavedExport(key)).text(),bytes);
  await c.scanBackground(...mark(before));
  assert.deepEqual(keys(),[key,'export:'+before+':'+filename]);
  assert.equal(await (await c.readSavedExport(key)).text(),bytes);
  assert.equal(await (await c.readSavedExport(keys()[1])).text(),draft);
  console.log('PASS upgrade VM using extracted 4.0.8 assets and current code, old archive and draft byte-equivalent after reopening and autosave');
}
async function main(){
  let {run,c,node}=boot();
  await run('androidReady()');
  assert.equal(typeof c.scanBackground,'function');
  const id=run('projectId');
  await c.scanBackground(...mark(id));
  assert.equal(keys().length,0,'empty draft must not create a file');
  assert.equal(marker,null,'empty marker remains');
  await c.addPage('first');await c.addPage('second');
  assert.equal(active,id,'new draft must be registered on Java side');
  const firstDraft=await (await run('readDraft(true)')).text();
  const args=mark(id);
  await Promise.all([c.scanBackground(...args),c.scanBackground(...args),c.scanBackground(...args)]);
  const first='export:'+id+':'+filename;
  assert.deepEqual(keys(),[first],'one archive named using local time of the background event');
  assert.equal(active,'','stale active draft after archive');
  assert.equal(commits,1,'duplicate lifecycle events must not double-commit');
  assert.equal(await (await c.readSavedExport(first)).text(),firstDraft,'committed bytes must match original PDF');
  assert.equal(marker,null);
  assert.equal(run('shots.length'),0);assert.notEqual(run('projectId'),id);
  assert.equal(records.has('meta:draft'),false);
  console.log('PASS empty draft, repeated events, two pages, timestamp, byte equality');

  const secondId=run('projectId');
  await c.addPage('third');
  const secondArgs=mark(secondId,begin+5000);
  await c.scanBackground(...args);
  assert.deepEqual(marker,{id:secondId,time:begin+5000},'stale event must not acknowledge current marker');
  assert.equal(run('shots.length'),1,'stale event closed another project');
  await c.scanBackground(...secondArgs);
  const second='export:'+secondId+':20270101_0005 (1).pdf';
  assert.deepEqual(keys(),[first,second],'same minute collision');
  assert.equal(await (await c.readSavedExport(first)).text(),firstDraft,'other project modified');
  const secondDraft=await (await c.readSavedExport(second)).text();
  assert.equal(marker,null);
  console.log('PASS stale event and same-minute name collision across projects');

  c.target=first;
  await run(`(async()=>{appendSession={key:target,pages:pagesFromArchive(await dbGet('images',target))};await addPage('fourth')})()`);
  const expected=await (await run('readDraft(true)')).text();
  const appendArgs=mark(run('projectId'),begin+60000);
  failNextCommit=true;
  await c.scanBackground(...appendArgs).catch(()=>{});
  assert.equal(failNextCommit,false,'did not attempt archive');
  assert.equal(await (await c.readSavedExport(first)).text(),firstDraft,'failure modified original');
  assert.equal(await (await run('readDraft(true)')).text(),expected,'failed archive lost pending pages');
  assert.equal(run('shots.length'),1);assert.equal(run('busy'),false);
  assert.deepEqual(marker,{id:appendArgs[0],time:appendArgs[1]},'failure acknowledged prematurely');
  await c.scanBackground(...appendArgs);
  assert.equal(marker,null);
  assert.equal(await (await c.readSavedExport(first)).text(),expected,'retry must append in order');
  assert.equal(await (await c.readSavedExport(second)).text(),secondDraft,'unrelated archive modified on retry');
  assert.deepEqual(keys(),[first,second],'explicit continuation should keep original key');
  assert.equal(run('appendSession'),null);
  console.log('PASS simulated disk failure, retry, original append key, no unrelated file modification');

  await c.addPage('restart');const restartId=run('projectId');
  const restartDraft=await (await run('readDraft(true)')).text();
  mark(restartId,begin+120000);
  // New JS VM, same stored checkpoint and native pending marker; no in-memory frames.
  ({run,c,node}=boot());
  await run('androidReady()');
  await until(()=>marker===null,'cold restart');
  const third='export:'+restartId+':20270101_0007.pdf';
  assert.equal(await (await c.readSavedExport(third)).text(),restartDraft);
  assert.equal(run('shots.length'),0);
  assert.equal(commits,4);
  // Simulate process death after IndexedDB committed but before Java acknowledgement.
  mark(restartId,begin+120000);
  ({run,c,node}=boot());
  await run('androidReady()');
  await until(()=>marker===null,'committed restart');
  assert.equal(commits,4);assert.deepEqual(keys(),[first,second,third]);
  console.log('PASS cold restart before and after atomic archive commit');

  const finalId=run('projectId');
  run(`capturePending=1;cameraStream={getTracks:()=>[]};$('cameraDialog').open=true;renderMeta();
    captureTail=(async()=>{await wait(50);await addPage('last-shutter');capturePending--;renderMeta()})()`);
  await c.scanBackground(...mark(finalId,begin+180000));
  assert.equal(marker,null);assert.equal(run('shots.length'),0);assert.equal(run('capturePending'),0);
  assert.equal(run('cameraStream'),null);assert.equal(node('cameraDialog').open,false);
  const fourth='export:'+finalId+':20270101_0008.pdf';
  assert((await (await c.readSavedExport(fourth)).text()).includes('JPEG-last-shutter;'));
  assert.equal(commits,5);
  assert.equal(await (await c.readSavedExport(third)).text(),restartDraft);
  console.log('PASS pending shutter drained before closing camera');

  await c.addPage('dialog');
  const namingId=run('projectId');
  const manual=run("exportFormat('pdf')");
  await until(()=>node('documentNameDialog').open,'waiting for file naming sheet');
  await c.scanBackground(...mark(namingId,begin+240000));
  await manual;
  assert.equal(node('documentNameDialog').open,false);
  assert.equal(commits,6);
  assert.equal(run('shots.length'),0);
  assert.equal(marker,null);
  assert(archive('export:'+namingId+':20270101_0009.pdf'));
  console.log('PASS minimizing while file naming sheet is open');

  await c.addPage('update');
  const oldState=await (await run('readDraft(true)')).text();
  const button=node('updateBtn'),status=node('playStatus');
  const unchanged=async()=>{
    assert.equal(await (await run('readDraft(true)')).text(),oldState);
    assert.equal(await (await c.readSavedExport(first)).text(),expected);
    assert.equal(run('shots.length'),1);
    assert.equal(commits,6);
  };
  run('shots[0].pdfDirty=true');
  await button.click();assert.equal(status.dataset.state,'waiting');
  assert.deepEqual(updates,[]);
  run('shots[0].pdfDirty=false');
  failNextCheckpoint=true;
  await button.click();assert.equal(status.dataset.state,'waiting');
  assert.equal(failNextCheckpoint,false);
  assert.deepEqual(updates,[]);
  await unchanged();
  await Promise.all([button.click(),button.click()]);
  assert.equal(status.dataset.state,'checking');
  assert.equal(button.disabled,true);
  assert.deepEqual(updates,['check']);
  c.scanUpdateStatus('current','already up to date');
  assert.equal(button.disabled,false);
  assert.equal(status.dataset.state,'current');
  await button.click();c.scanUpdateStatus('launching','Play');await button.click();
  assert.equal(button.disabled,true);
  assert.deepEqual(updates,['check','check']);
  c.scanUpdateStatus('cancelled','cancelled');
  assert.equal(button.disabled,false);
  assert.equal(status.dataset.state,'cancelled');
  await unchanged();
  await button.click();c.scanUpdateStatus('failed','no Play');
  assert.equal(node('openPlay').hidden,false);
  await node('openPlay').click();
  assert.deepEqual(updates,['check','check','check','open']);
  c.scanUpdateStatus('store','store');
  assert.equal(button.disabled,false);
  assert.equal(node('openPlay').hidden,true);
  await unchanged();
  console.log('PASS update preflight blocks pending pages and disk errors, deduplicates taps, exact draft and library bytes through current, cancel and store fallback');
  if(process.argv[2])await legacyUpdate(process.argv[2].replace(/\/?$/,'/'));
}
const guard=setTimeout(()=>{console.error('FAIL test timeout',warnings);process.exit(1)},14000);
main().catch(e=>{console.error(e,warnings);process.exitCode=1}).finally(()=>clearTimeout(guard));
