'use strict';
async function sendAndroid(blob,name,share){
 if(!ScanExport.begin(name))return toast('Не удалось создать временный файл',true);
 try{
  for(let i=0;i<blob.size;i+=196608){
   const url=await blobDataURL(blob.slice(i,i+196608));
   if(!ScanExport.chunk(url.slice(url.indexOf(',')+1)))throw Error();
  }
  if(!ScanExport.finish(blob.type||'application/octet-stream',share))throw Error()
 }catch{ScanExport.abort();toast('Ошибка экспорта. Проверь свободное место.',true)}
}
downloadBlob=(blob,name)=>sendAndroid(blob,name,false);
shareApp4=()=>ScanExport.shareApp();
shareSaved=async(key,name)=>sendAndroid(await readSavedExport(key),name,true);
// Only the packaged Android build uses Play. Keep status inside the settings
// dialog so that accessibility services and the user can see it over the sheet.
checkRelease=()=>{};
let androidMounted=false,trackedDraft=null,backgroundSave=null;
function trackAndroidDraft(){
 const id=shots.length||capturePending||adding||cameraStream||$('cameraDialog').open?projectId:'';
 if(id===trackedDraft)return;
 ScanExport.setDraftId(id);
 trackedDraft=id
}
function scanUpdateStatus(code,message){
 const checking=code==='checking',pending=checking||code==='launching';
 updating=pending;
 $('updateBtn').disabled=pending;
 $('updateLabel').textContent=checking?'Проверка…':pending?'Google Play…':'Обновить';
 const status=$('playStatus');
 if(status){
  status.dataset.state=code;
  status.textContent=message;
  status.hidden=!message;
  $('openPlay').hidden=code!=='failed'
 }
 if(!pending)pump()
}
async function requestPlayUpdate(store=false){
 if(updating)return;
 if(busy||adding||capturePending||running.size||cameraStream||cameraFinishing||cornerEdit||cloudPending||backgroundSave||batchWorking||
    shots.some(s=>!s.pdfPage||s.pdfDirty||s.state==='invalidating')){
  scanUpdateStatus('waiting','Заверши редактирование и дождись записи страниц в PDF. Затем нажми «Обновить» ещё раз.');
  return
 }
 scanUpdateStatus('checking','Проверяю сохранение страниц…');
 try{
  await writing;
  if(shots.length)await saveCheckpoint();
  else await persistQueue()
 }catch{
  scanUpdateStatus('waiting','Не удалось сохранить изменения. Освободи место и повтори попытку.');
  return
 }
 try{
  if(store)ScanExport.openPlayStore();
  else ScanExport.checkForUpdate()
 }catch{scanUpdateStatus('failed','Не удалось подключиться к Google Play.')}
}
refreshApp=()=>requestPlayUpdate();

// Android may stop the WebView before a callback or a worker finishes. The
// native bookmark stays until the same transaction that archives the PDF
// has replaced the draft ID. Replaying it after a restart is safe.
async function archiveBackground(id,time){
 const done=()=>ScanExport.finishBackground(id,time);
 const pause=()=>new Promise(resolve=>setTimeout(resolve,60));
 if(projectId!==id){done();return}
 if($('cameraDialog').open)$('cameraDialog').close();
 if(cameraStream)cameraStop();
 if($('batchChoice').open)$('batchChoice').close();
 await captureTail;
 while(projectId===id&&(busy||adding||capturePending||cameraFinishing||batchWorking||updating||cornerEdit?.applying)){
  // A pending Save As dialog must not block the automatic save. Dismissing
  // it first lets the foreground export release its lock without writing.
  const dialog=$('documentNameDialog');
  if(busy&&dialog.open&&dialog.dataset.saving==='true')dialog.close();
  await pause()
 }
 if(projectId!==id||!shots.length){done();return}
 if(cornerEdit){
  await $('applyCorners').onclick();
  if(cornerEdit)throw Error('Проверь границы страницы и нажми «Применить».')
 }
 const fold=$('foldEditor4');
 if(fold?.open){
  while(running.size)await pause();
  if(fold.open)await fold.applySplit(true);
  if(fold.open)throw Error('Заверши настройку сгиба книги.')
 }
 if(projectId!==id||!shots.length){done();return}
 startBusy('Автосохранение PDF',false);
 try{
  while(running.size||shots.some(s=>s.state==='invalidating'))await pause();
  await writing;
  await finishDocument();
  const name=await deliver(null,'scan.pdf',true,timestampedName('scan.pdf',new Date(time)));
  done();
  await revealSaved(name).catch(()=>{});
  renderAll();switchTab('files')
 }finally{finishBusy()}
}
function scanBackground(id,time){
 if(!androidMounted||!id||!Number.isFinite(time)||time<=0)return;
 if(backgroundSave){
  if(backgroundSave.id===id)return backgroundSave.task;
  return backgroundSave.task.then(()=>scanBackground(id,time))
 }
 const task=archiveBackground(id,time).catch(e=>{
  resourceNotice('Автосохранение PDF не завершено. Проверь черновик. '+(e.message||e))
 }).finally(()=>{backgroundSave=null;trackAndroidDraft()});
 backgroundSave={id,task};
 return task
}
function androidReady(){
 if(androidMounted)return;
 androidMounted=true;
 const status=el4('small'),store=act('Открыть Google Play',()=>requestPlayUpdate(true));
 status.id='playStatus';store.id='openPlay';status.hidden=store.hidden=true;
 status.setAttribute('role','status');
 $('updateBtn').after(status,store);
 $('updateBtn').onclick=refreshApp;
 const render=renderMeta;
 renderMeta=function(){render();trackAndroidDraft()};
 trackAndroidDraft();
 const pending=JSON.parse(ScanExport.pendingBackground());
 if(pending)scanBackground(pending.id,pending.time)
}
if(document.body.classList.contains('studio'))androidReady();

const storagePanel=document.getElementById('storageDialog');
storagePanel.querySelectorAll('[name=provider]').forEach(b=>{if(b.value!=='local')b.closest('label').hidden=true});
storagePanel.querySelector('.storage-options small').textContent='Память приложения';
storagePanel.querySelector('.help-content p').textContent='Для передачи в облако открой меню документа → «Поделиться». Выбери установленное приложение облачного хранилища.';
storagePanel.querySelector('.storage-fine').textContent='Файлы Chrome хранятся отдельно. Перед удалением приложения скачай нужные документы и резервную копию черновика.';
