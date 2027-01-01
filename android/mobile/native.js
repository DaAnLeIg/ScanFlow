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
refreshApp=()=>toast('Обновления Android устанавливаются через Google Play.');
const storagePanel=document.getElementById('storageDialog');
storagePanel.querySelectorAll('[name=provider]').forEach(b=>{if(b.value!=='local')b.closest('label').hidden=true});
storagePanel.querySelector('.storage-options small').textContent='Память приложения';
storagePanel.querySelector('.help-content p').textContent='Для передачи в облако открой меню документа → «Поделиться». Выбери установленное приложение облачного хранилища.';
storagePanel.querySelector('.storage-fine').textContent='Файлы Chrome хранятся отдельно. Перед удалением приложения скачай нужные документы и резервную копию черновика.';
