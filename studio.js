'use strict';
// Studio is loaded before the asynchronous database bootstrap in app.js.
const paths={
 camera:'M3 7h4l2-3h6l2 3h4v13H3Z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 cloud:'M6 18a5 5 0 0 1 0-10 7 7 0 0 1 13 2 4 4 0 0 1 0 8Z',
 settings:'M3 6h7m4 0h7M3 18h12m4 0h2M3 12h2m4 0h12M14 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M9 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M19 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 share:'M8 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0M7.7 10.65l8.6-4.3M7.7 13.35l8.6 4.3',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3q-1 0-1 2m0 3v.2',
 file:'M5 3h9l5 5v13H5ZM14 3v6h5M9 15h6m-3-3v6',
 documents:'M8 3h12v15H8ZM4 7v14h12M11 8h6m-6 4h6',
 image:'M3 4h18v16H3ZM3 16l6-6 5 6 3-3 4 4M17 8h.1',
 folder:'M2 6V4h8l2 3h10v13H2ZM9 14h6m-3-3v6',
 more:'M5 12h.4m6.4 0h.4m6.4 0h.4', grid:'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z',
 list:'M4 6h16M4 12h16M4 18h16',close:'M5 5l14 14M19 5 5 19',undo:'M4 10l5-5M4 10l5 5M4 10h10a6 6 0 0 1 0 12',
 flash:'M13 2 4 14h7l-1 8 10-13h-8Z',filter:'M19 9a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15a6 6 0 1 1 0 .1M9 15a6 6 0 1 1 0-.1'
};
function icon(k){return '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[k]+'"/></svg>'}
function el4(tag,txt,cls){const e=document.createElement(tag);if(txt)e.textContent=txt;if(cls)e.className=cls;return e}
function act(label,fn,k){
 const b=el4('button',label,'action');b.type='button';b.title=label;b.setAttribute('aria-label',label);
 if(k)b.innerHTML=icon(k);
 b.onclick=async()=>{try{await fn()}catch(e){toast(e.message,true)}};return b
}
function sheet(title){
 const d=el4('dialog',null,'sheet4'),h=el4('div',null,'line4');
 h.append(el4('strong',title),act('Закрыть',()=>d.close(),'close'));d.append(h);document.body.append(d);
 d.onclose=()=>d.remove();d.showModal();return d
}
async function shareApp4(){
 const url=document.querySelector('link[rel="canonical"]').href;
 if(navigator.share){
  try{return await navigator.share({title:'ScanFlow',url})}
  catch(e){if(e.name==='AbortError')return}
 }
 const d=sheet('Поделиться приложением'),link=el4('input');
 link.readOnly=true;link.value=url;link.setAttribute('aria-label','Ссылка на ScanFlow');
 link.onclick=()=>link.select();
 d.append(link,act('Скопировать ссылку',async()=>{
  try{await navigator.clipboard.writeText(url);d.close();toast('Ссылка скопирована')}
  catch{link.focus();link.select();if(!d.querySelector('p'))d.append(el4('p','Скопируй выделенную ссылку вручную.'))}
 }));
 link.focus();link.select()
}
function menu(title,options){
 const d=sheet(title);
 for(const [name,fn] of options)if(fn)d.append(act(name,()=>{d.close();return fn()}));
 return d
}
let libraryMeta=new Map(),folders=[],folder='',checked=new Set(),selecting=false,grid=false,docsRequested=false;
function openFolder(name){
 resetSelection();folder=name;$('search4').value='';folderBar()
}
async function revealSaved(name){
 const key=(await localExportKeys()).find(k=>exportName(k)===name);
 if(!key)return;
 const data=await dbGet('meta','file:'+key);
 openFolder(data?.folder||'');
 checked.clear();selecting=false;selectionBar()
}
function emptyLibrary(root){
 const search=$('search4').value.trim();
 const box=el4('div',null,'empty4');
 box.append(el4('strong',search?'Ничего не найдено':folder?'Папка пока пуста':'Здесь появятся документы'));
 if(search)box.append(act('Сбросить поиск',()=>{openFolder(folder);renderFiles()}));
 else box.append(el4('span','Нажми кнопку камеры или импортируй снимки.'));
 root.replaceChildren(box)
}
async function libraryKeys(keys,generation){
 const q=$('search4').value.trim().toLowerCase();
 const entries=await Promise.all(keys.map(async k=>[k,await dbGet('meta','file:'+k)||{}]));
 if(generation!==fileRenderId)return [];
 libraryMeta=new Map(entries);
 return keys.filter(k=>!k.endsWith('.scanflow')&&exportName(k).toLowerCase().includes(q)&&(q||(libraryMeta.get(k).folder||'')===folder))
 .sort((a,b)=>(libraryMeta.get(b).saved||0)-(libraryMeta.get(a).saved||0))
}
async function continuePDF(key,onConfirmed){
 if(!confirm('Продолжить сканирование в «'+exportName(key)+'»?'))return;
 if(shots.length)return toast('Сначала заверши текущий черновик.',true);
 onConfirmed?.();
 await releaseEmptyAppend();resetOptions();await beginAppend(key)
}
function libraryRow({key,name,blob,row,cover,label,title,info,root,open}){
 const meta=libraryMeta.get(key)||{},n=blob.index?.parts?.length||meta.pages;
 row.className='doc4';title.textContent=name;title.dir='auto';
 const describe=count=>[meta.saved?new Date(meta.saved).toLocaleDateString('ru'):'Дата неизвестна',count?count+' стр.':null,name.split('.').pop().toUpperCase()].filter(Boolean).join(' · ');
 info.textContent=describe(n);
 if(!n)legacyPageCount(blob,name).then(count=>{if(count&&info.isConnected)info.textContent=describe(count)}).catch(()=>{});
 const toggle=()=>{
  clearTimeout(tap);tap=null;
  if(checked.has(key))checked.delete(key);else checked.add(key);
  selecting=checked.size>0;selectionBar()
 };
 const view=()=>selecting?toggle():open?open():cover.click();
 let hold,tap,held=false;
 title.oncontextmenu=e=>e.preventDefault();
 title.onpointerdown=()=>{held=false;if(!selecting)hold=setTimeout(()=>{held=true;renameSavedExport(key)},2000)};
 title.onpointerup=title.onpointercancel=title.onpointerleave=()=>clearTimeout(hold);
 title.onclick=()=>{if(held)return;if(!open||selecting)return view();if(tap){clearTimeout(tap);tap=null;continuePDF(key)}else tap=setTimeout(()=>{tap=null;view()},340)};
 title.tabIndex=0;title.onkeydown=e=>{if(e.key==='Enter')view()};info.onclick=view;label.append(title,info);
 const pick=el4('label',null,'pick4'),box=el4('input');
 box.type='checkbox';box.value=key;box.checked=checked.has(key);box.onchange=toggle;
 box.setAttribute('aria-label','Выбрать '+name);pick.append(box);
 cover.addEventListener('click',e=>{if(selecting){e.stopImmediatePropagation();toggle()}},true);
 const rail=el4('section',null,'rail4');
 rail.append(pick,act('Действия',()=>fileMenu(key,blob),'more'));
 row.classList.toggle('picked4',box.checked);
 row.append(cover,label,rail);
 row.onclick=e=>{if(e.target===row||e.target===label)view()};
 root.append(row)
}
function fileMenu(key,blob){
 const name=exportName(key),pdf=/\.pdf$/i.test(name);
 menu(name,[
 ['Продолжить сканирование',pdf&&(()=>continuePDF(key))],
 ['Переименовать',()=>renameSavedExport(key)],['Переместить',()=>moveFiles([key])],
 ['Экспорт',pdf&&(()=>savedExport(key,blob))],
 ['Сохранить на устройство',async()=>downloadBlob(await readSavedExport(key),name)],
 ['Поделиться',()=>shareSaved(key,name)],[cloudFolder||canDocs()?'В облако':'Настроить облако',()=>cloudFolder||canDocs()?sendSavedCloud(key,name):$('storageBtn').click()],
 ['Свойства',()=>sheet(name).append(el4('p',fileBytes(blob.size)+' · '+(libraryMeta.get(key)?.folder||'Документы')))],
 ['Удалить',async()=>{if(busy||cloudPending||appendSession?.key===key)return toast('Заверши текущую операцию');if(confirm('Удалить «'+name+'» с устройства?')){await deleteSavedExport(key);checked.delete(key);selectionBar();renderFiles()}}]])
}
function moveFiles(keys){
 menu('Переместить в', ['',...folders].map(f=>[f||'Документы',async()=>{
  if(busy)return;
  for(const k of keys){const m=await dbGet('meta','file:'+k)||{};await dbPut('meta','file:'+k,{...m,folder:f})}
  selecting=false;checked.clear();selectionBar();renderFiles()
 }]))
}
function selectionBar(){
 const count=checked.size;
 $('select4').textContent=selecting?'Отмена':'Выбрать';
 $('batchTools4').hidden=!selecting;
 const improve=$('enhance4');
 improve.hidden=count!==1||! /\.(pdf|jpe?g|png|webp|bmp|gif|avif|heic|heif|tiff?)$/i.test([...checked][0]);
 improve.disabled=batchWorking||improve.hidden;
 $('batchCount4').textContent='Выбрано '+count;
 for(const id of ['move4','download4','delete4'])$(id).disabled=!count||batchWorking;
 for(const box of qa('#savedFiles .pick4 input')){
  box.checked=checked.has(box.value);
  box.closest('.doc4').classList.toggle('picked4',box.checked)
 }
 $('savedFiles').classList.toggle('selecting4',selecting)
}
let batchWorking=false;
function resetSelection(){
 selecting=false;checked.clear();selectionBar()
}
async function downloadSelection(keys){
 const used=new Set(),files=[];
 for(const key of keys){
  const blob=await readSavedExport(key);
  if(!blob)throw Error('Файл недоступен. Обнови список.');
  const original=exportName(key).replace(/[\\/]/g,'_');
  if(keys.length===1)return downloadBlob(blob,original);
  const split=original.lastIndexOf('.'),stem=split>0?original.slice(0,split):original,ext=original.slice(stem.length);
  let name=original,i=1;
  while(used.has(name.toLowerCase()))name=stem+' ('+(i++)+')'+ext;
  used.add(name.toLowerCase());files.push([name,blob])
 }
 downloadBlob(await zipFiles(files),'ScanFlow_'+fileTimestamp()+'.zip')
}
// Commit the entire deletion or leave every selected document intact.
function removeSelection(keys){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(['images','meta'],'readwrite'),images=tx.objectStore('images'),metadata=tx.objectStore('meta');
  tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Удаление отменено. Обнови список.'));
  const project=metadata.get('project');
  project.onsuccess=()=>{if(keys.includes(project.result?.appendSession?.key))tx.abort()};
  for(const key of keys){
   const req=images.get(key);
   req.onsuccess=()=>{
    const item=req.result;
    if(!item){tx.abort();return}
    if(archiveRecord(item))for(const part of [...item.index.parts,...(item.undo?.index?.parts||[])])images.delete(part.key);
    images.delete(key);metadata.delete('file:'+key)
   }
  }
 })
}
async function runSelection(remove){
 const keys=[...checked];
 if(!keys.length||batchWorking)return;
 if(busy||adding||capturePending||updating||remove&&(cloudPending||keys.includes(appendSession?.key)))return toast('Сначала заверши текущую операцию.',true);
 if(remove&&!confirm('Удалить с устройства выбранные файлы ('+keys.length+')?\n'+keys.slice(0,5).map(exportName).join('\n')+(keys.length>5?'\n…':'')+'\nОтменить удаление нельзя.'))return;
 batchWorking=true;selectionBar();
 const progress=sheet(remove?'Удаление файлов':'Подготовка скачивания');
 progress.querySelector('button').hidden=true;progress.oncancel=e=>e.preventDefault();
 try{
  if(remove){await removeSelection(keys);resetSelection();await renderFiles();renderMeta()}
  else await downloadSelection(keys)
 }finally{progress.close();batchWorking=false;selectionBar()}
}
function folderBar(){
 const root=$('documents4'),bar=$('folders4');
 root.setAttribute('aria-pressed',String(!folder));
 bar.hidden=!folders.length;
 bar.replaceChildren(...folders.map(f=>{
  const b=act(f,()=>{openFolder(f);renderFiles()});
  b.classList.toggle('active4',f===folder);b.setAttribute('aria-pressed',String(f===folder));return b
 }))
}
const filters4={smart:'Авто',original:'Оригинал',color:'Цветной документ',shadow:'Без теней',bw:'Чёрно-белый',gray:'Оттенки серого'};
let options4={};
function resetOptions(){options4={book:false,rtl:document.dir==='rtl',filter:'smart',quality:.97};studioMeta()}
function captureOptions(){return {...options4}}
function studioMeta(){
 if(!$('resume4'))return;
 $('resume4').hidden=!shots.length;$('resume4').textContent='Открыть черновик · '+shots.length+' стр.'+(appendSession?' · '+exportName(appendSession.key):'');
 $('cameraDone').textContent=cameraFinishing?'…':'Готово';
 $('cameraCount').textContent=shots.length;
 const last=shots.at(-1);$('cameraReview').hidden=!last;$('undo4').disabled=!last||!!capturePending||busy||last.state==='processing'||!!(last.spread&&shots.some(s=>s.spread?.group===last.spread.group&&running.has(s.id)));
 if(!last)$('thumb4').removeAttribute('src');
 if(last&&$('thumb4').getAttribute('src')!==scanThumb(last))$('thumb4').src=scanThumb(last);
 $('book4').classList.toggle('active4',!!options4.book);$('page4').classList.toggle('active4',!options4.book);
 $('fold4').hidden=!getShot()?.spread||!hasSource(getShot());$('pageFilter4').hidden=!shots.length;
 $('cameraBtn').disabled=busy||!!capturePending||adding;
 $('cameraTitle').hidden=!appendSession;
}
function configureFlash(){
 const track=cameraStream?.getVideoTracks()[0],caps=track?.getCapabilities?.()||{},b=$('flash4');
 b.hidden=!caps.torch;b.classList.remove('active4');
 let timer;
 const apply=async value=>{
  if(!track||track.readyState==='ended')return;
  try{await track.applyConstraints({advanced:[{torch:value}]});b.classList.toggle('active4',value)}
  catch{clearInterval(timer);b.hidden=true}
 };
 const stop=()=>clearInterval(timer);
 $('cameraDialog').addEventListener('close',stop,{once:true});
 b.onclick=()=>menu('Вспышка',[
  ['Авто',async()=>{
   stop();await apply(false);
   const v=$('cameraVideo'),c=newCanvas(24,24),g=c.getContext('2d',{willReadFrequently:true});
   // Sample once after the lamp has turned off, avoiding a feedback loop.
   timer=setTimeout(()=>{
    if(!v.videoWidth||track.readyState==='ended')return;
    g.drawImage(v,0,0,24,24);const data=g.getImageData(0,0,24,24).data;
    let sum=0;for(let i=0;i<data.length;i+=4)sum+=data[i+1];
    apply(sum/576<85)
   },450)
  }],['Включить',()=>{stop();return apply(true)}],['Выключить',()=>{stop();return apply(false)}]
 ])
}
function detectFold(c){
 const w=c.width,h=c.height,d=c.getContext('2d').getImageData(0,0,w,h).data;
 let scores=[],best=0,pos=.5;
 const lum=(x,y)=>{const i=4*(y*w+x);return (d[i]+2*d[i+1]+d[i+2])/4};
 const r=Math.max(2,Math.floor(w*.038));
 for(let x=Math.floor(w*.32);x<w*.68;x++){
  let s=0;
  for(let y=Math.floor(.1*h);y<h*.9;y++)s+=Math.max(-15,Math.min(80,Math.min(lum(x-r,y),lum(x+r,y))-lum(x,y)));
  s=s/(h*.8)-Math.abs(x/w-.5)*12;scores.push(s);
  if(s>best){best=s;pos=x/w}
 }
 return {split:pos,uncertain:best<10||w<h}
}
async function storeSpread(shot,f,c,opt){
 if(exposureCount()>=batchLimit)throw Error('Для разворота нужны две свободные страницы');
 const group=uid(),fold=detectFold(c);
 const pair=(opt.rtl?['right','left']:['left','right']).map((side,i)=>{
  const part=side==='left'?{x:0,w:fold.split}:{x:fold.split,w:1-fold.split};
  return {...shot,id:i?uid():shot.id,spread:{group,side,...fold},thumb:cropCanvas(c,{...part,y:0,h:1}).toDataURL('image/jpeg',.75)}
 });
 shots.push(...pair);
 if(shot.pdfOnly)return pair;
 try{
  await new Promise((resolve,reject)=>{
   const tx=db.transaction(['images','meta'],'readwrite');
   tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Разворот не записан'));
   for(const p of pair)tx.objectStore('images').put(f,p.id);
   tx.objectStore('meta').put(meta(),'project')
  })
 }catch(e){shots.splice(-2);throw e}
 return pair
}
async function spreadCanvas(s,max){
 const im=await loadImage(await sourceForScan(s)),{side,split}=s.spread;
 const mid=Math.round(im.width*split),x=side==='left'?0:mid,w=side==='left'?mid:im.width-mid,k=Math.min(1,max/Math.max(w,im.height));
 const c=newCanvas(w*k,im.height*k);c.getContext('2d').drawImage(im,x,0,w,im.height,0,0,c.width,c.height);im.close?.();
 return s.rotation?drawScaled(c,max,s.rotation):c
}
async function reviewFold(s=shots.find(p=>p.spread?.uncertain)||getShot()){
 if(!s?.spread||cornerEdit||!hasSource(s))return;
 const pair=shots.filter(p=>p.spread?.group===s.spread.group),c=drawScaled(await loadImage(await sourceForScan(s)),1000);
 const d=sheet('Сгиб книги'),range=el4('input'),preview=newCanvas(c.width,c.height);
 d.id='foldEditor4';
 range.type='range';range.min=10;range.max=90;range.step=.1;range.value=s.spread.split*100;range.setAttribute('aria-label','Положение сгиба');
 range.oninput=()=>{const g=preview.getContext('2d');g.drawImage(c,0,0);g.fillStyle='white';g.fillRect(c.width*range.value/100-2,0,4,c.height);g.fillStyle='#333';g.fillRect(c.width*range.value/100,0,1,c.height)};
 d.applySplit=async(automatic=false)=>{
  if(busy||pair.some(p=>running.has(p.id)))return automatic?false:alert('Дождись обработки страниц');
  if(s.spread.split!==range.value/100&&pair.some(p=>p.corners||p.manualBoundary)&&(automatic||!confirm('Сбросить ручные границы этих страниц при изменении сгиба?')))return;
  const next=range.value/100;
  const thumbs=s.pdfOnly?null:await Promise.all(pair.map(async p=>(await spreadCanvas({...p,spread:{...p.spread,split:next}},300)).toDataURL('image/jpeg',.75)));
  if(busy||pair.some(p=>running.has(p.id)||!shots.includes(p)))return automatic?false:alert('Дождись обработки страниц');
  for(const [i,p] of pair.entries()){
   const changed=p.spread.split!==next;p.spread.split=next;p.spread.uncertain=false;
   if(!changed)continue;
   delete p.manualBoundary;delete p.corners;delete p.savedCorners;delete p.savedBoundary;
   if(thumbs)p.thumb=thumbs[i];invalidate(p)
  }
  await saveCheckpoint();renderAll();d.close()
 };
 range.oninput();d.append(preview,range,act('Применить',()=>d.applySplit()))
}
const formats4={pdf:'PDF',docx:'Microsoft Word',docs:'Google Docs',jpg:'JPG',png:'PNG'};
function chooseFormat(fromCamera=false){
 if(fromCamera===true)return exportFormat('pdf',true);
 if(shots.some(s=>s.spread?.uncertain))return reviewFold();
 menu('Сохранить',Object.entries(formats4).filter(([k])=>!appendSession||k==='pdf').map(([k,n])=>[n,async()=>{
  docsRequested=k==='docs';
  try{if(docsRequested&&!canDocs()&&!confirm('Google Drive не подключён. Сохранить DOCX для открытия в Google Docs?'))return;
   await exportFormat(docsRequested?'docx':k)
  }finally{docsRequested=false}
 }]))
}
function canDocs(){return driveToken&&Date.now()<driveExpiry&&cloudProvider==='gdrive'}
async function convertDoc(blob,name){
 if(!canDocs())return;
 try{
  const parent=await driveDirectory('exports',projectId),mimeType='application/vnd.google-apps.document';
  const res=await driveFetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,mimeType,webViewLink',{method:'POST',headers:{'Content-Type':'application/json','X-Upload-Content-Type':'application/vnd.openxmlformats-officedocument.wordprocessingml.document'},body:JSON.stringify({name:name.replace(/\.docx$/i,''),mimeType,parents:[parent]})});
  const url=res.headers.get('Location');if(!url?.startsWith('https://www.googleapis.com/'))throw Error('Нет адреса загрузки');
  const doc=await (await driveFetch(url,{method:'PUT',headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.wordprocessingml.document'},body:blob})).json();
  if(!doc.id||doc.mimeType!==mimeType)throw Error('Drive не подтвердил преобразование');
  const a=el4('a','Открыть в Google Docs');a.href='https://docs.google.com/document/d/'+encodeURIComponent(doc.id)+'/edit';a.target='_blank';a.rel='noopener';sheet('Google Docs').append(a)
 }catch(e){alert('Google Docs — '+e.message+'. Копия DOCX осталась на устройстве.')}
}
function savedExport(key,blob){
 const name=exportName(key);
 menu('Экспорт',Object.entries(formats4).map(([k,n])=>[n,async()=>{
  if(busy)return;
  if(k==='pdf')return downloadBlob(await readSavedExport(key),name);
  if(k==='docs'&&!canDocs()&&!confirm('Подключение Drive отсутствует. Скачать DOCX для Google Docs?'))return;
  startBusy('Экспорт');
  let w;
  try{
   const src=await savedPageSource(blob,key),files=[],pages=[],word=k==='docx'||k==='docs';
   const canvas=async i=>drawScaled(await loadImage(await src.read(i)),4000,src.rotation(i));
   if(word)w=await createOCRWorker();
   for(let i=0;i<src.count;i++){
    checkCancel();updateProgress(i,src.count,'Страница '+(i+1));
    if(k==='jpg'&&!src.rotation(i)){files.push([i+1+'.jpg',await src.read(i)]);continue}
    const c=await canvas(i);
    if(word){
     const {data}=await w.recognize(c,{}, {blocks:true,text:true}),blocks=textBlocks(data,c);
     if(settings.detectFigures)blocks.push(...findFigures(c,blocks));
     if(!blocks.length)blocks.push({type:'image',box:{x:0,y:0,w:1,h:1}});
     pages.push({i,blocks,dir:settings.direction==='auto'?scriptInfo(data.text||'').dir:settings.direction})
    }else files.push([i+1+'.'+k,await canvasBlob(c,k==='png'?'image/png':'image/jpeg')]);
    c.width=c.height=1
   }
   const out=word?await makeDOCX(pages,async(p,b)=>cropCanvas(await canvas(p.i),b.box)):files.length===1?files[0][1]:await zipFiles(files);
   const filename=name.replace(/\.pdf$/i,'.'+(word?'docx':files.length===1?k:'zip'));
   downloadBlob(out,filename);if(k==='docs')await convertDoc(out,filename)
  }finally{await w?.terminate();finishBusy()}
 }]))
}
function importChoice(title,items){
 return new Promise(resolve=>{
  const d=menu(title,items.map(([value,label])=>[label,()=>resolve(value)]));
  d.addEventListener('close',()=>resolve(null),{once:true})
 })
}
async function enhanceMenu(key,file){
 const title=file?'Создать копию «'+file.name+'» из изображений страниц? Текстовый слой и ссылки не сохранятся.':'Улучшить копию';
 const filter=await importChoice(title,Object.entries(filters4).filter(([id])=>id!=='original'));
 if(filter)await enhanceCopy(key,file,filter)
}
async function externalPages(file,max){
 const root=new URL('./pdfjs/',document.baseURI).href;
 const pdf=await import('./pdfjs/build/pdf.mjs');
 pdf.GlobalWorkerOptions.workerSrc=root+'build/pdf.worker.mjs';
 const task=pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,
  cMapUrl:root+'cmaps/',cMapPacked:true,standardFontDataUrl:root+'standard_fonts/',wasmUrl:root+'wasm/'});
 try{
  const doc=await task.promise;
  return {count:doc.numPages,dispose:()=>task.destroy(),async canvas(i){
   const page=await doc.getPage(i+1);
   try{
    const base=page.getViewport({scale:1}),viewport=page.getViewport({scale:max/Math.max(base.width,base.height)});
    const c=newCanvas(Math.ceil(viewport.width),Math.ceil(viewport.height));
    await page.render({canvas:c,canvasContext:c.getContext('2d'),viewport}).promise;
    return c
   }finally{page.cleanup()}
  }}
 }catch(e){await task.destroy();throw Error(e.name==='PasswordException'?'PDF защищён паролем':'Не удалось прочитать PDF')}
}
async function addLibraryCopy(name,value,pages,target){
 const pid=uid();name=await uniqueName(pid,name);
 const key=exportKey(pid,name),saved=Date.now();
 await new Promise((resolve,reject)=>{
  const tx=db.transaction(['images','meta'],'readwrite');
  tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Не удалось сохранить копию'));
  tx.objectStore('images').add(value,key);
  tx.objectStore('meta').put({name,size:value.size,pages,folder:target,saved,created:saved},'file:'+key)
 });
 return name
}
async function enhanceCopy(key,file,filter){
 if(busy||adding||capturePending||cameraFinishing||running.size||batchWorking)throw Error('Дождись завершения текущей обработки');
 const name=file?file.name:exportName(key),pdf=!!file||/\.pdf$/i.test(name);
 const max=pagePixelLimit(),parts=[],pid=uid(),progress=sheet('Обработка копии'),status=el4('p');
 progress.append(status);
 const guard=()=>{if(!progress.open)throw Error('Обработка отменена')};
 let src,result,committed=false;
 batchWorking=true;selectionBar();
 try{
  const target=file?folder:(await dbGet('meta','file:'+key))?.folder||'';
  const original=file||await dbGet('images',key);
  if(!original)throw Error('Файл недоступен');
  src=file?await externalPages(file,max):pdf?await savedPageSource(original,key):{count:1,read:()=>original};
  if(!src.count)throw Error('Нет страниц');
  for(let i=0;i<src.count;i++){
   guard();status.textContent=(i+1)+' / '+src.count;
   const c=src.canvas?await src.canvas(i):drawScaled(await loadImage(await src.read(i)),max);
   try{
    guard();
    const {data,w,h}=await geometryPixels(c,{fullFrame:true,max,enhance:filter});
    guard();c.getContext('2d').putImageData(new ImageData(data,w,h),0,0);
    result=await canvasBlob(c,pdf?'image/jpeg':'image/png',pdfQuality());
    if(pdf){
     const archivePageKey='enhanced:'+pid+':'+i;
     await dbPut('images',archivePageKey,result);
     parts.push({archivePageKey,pdfPage:{w,h,size:result.size,rotation:src.rotation?.(i)||0}})
    }
   }finally{c.width=c.height=1}
  }
  guard();
  if(pdf){
   const index=pdfIndex(parts);index.pid=pid;
   result={kind:'scanflow-pdf-v1',index,size:index.size}
  }
  progress.oncancel=e=>e.preventDefault();progress.querySelector('button').disabled=true;
  const copy=await addLibraryCopy(safeName(name.replace(/\.[^.]+$/,'' )).slice(0,76)+' — улучшено'+(pdf?'.pdf':'.png'),result,src.count,target);
  committed=true;
  await revealSaved(copy);await renderFiles();toast('Сохранено: '+copy)
 }catch(e){
  if(e.name==='QuotaExceededError')throw Error('Недостаточно места для копии');
  throw e
 }finally{
  if(!committed)for(const p of parts)await dbDelete('images',p.archivePageKey).catch(()=>{});
  progress.close();batchWorking=false;selectionBar();await src?.dispose?.()
 }
}
const imageFile4=f=>f.type.startsWith('image/')||/\.(jpe?g|png|webp|gif|bmp|avif|heic|heif|tiff?)$/i.test(f.name);
async function importFiles4(files){
 if(!files.length)return;
 if(busy||batchWorking||adding||capturePending||cameraFinishing||updating)throw Error('Дождись завершения текущей операции');
 if(files.some(f=>/\.scanflow$/i.test(f.name))){
  if(files.length!==1)throw Error('Выбери одну резервную копию отдельно от документов');
  return restore(files[0])
 }
 if(files.some(f=>!imageFile4(f)&&f.type!=='application/pdf'&&!/\.pdf$/i.test(f.name)))throw Error('Выбери PDF или изображения');
 // A file import must never append to a saved PDF or an unfinished draft.
 if(files.every(imageFile4)&&!shots.length&&!appendSession){
  const choice=await importChoice('Импорт фото · '+files.length,[
   ['document','Создать документ'],['library',files.length>1?'Сохранить отдельными файлами':'Сохранить в библиотеку']
  ]);
  if(!choice)return;
  if(choice==='document'){
   if(shots.length||appendSession)throw Error('Сначала заверши текущий черновик');
   resetOptions();return addFiles(files,false,captureOptions())
  }
 }
 const target=folder;
 let saved=null;
 try{
  for(const f of files){
   const name=await importPDF(f,target);
   if(name)saved=name
  }
 }finally{if(saved){await revealSaved(saved);await renderFiles()}}
}
async function importPDF(f,target=folder){
 if(!f||busy||batchWorking)return;
 const image=imageFile4(f);
 let n=1,name=safeName(f.name);
 if(image){
  const im=await loadImage(f);im.close?.();
  const ext=(f.type.startsWith('image/')?f.type.slice(6):f.name.split('.').pop()).replace('jpeg','jpg').replace(/[^a-z0-9]/gi,'');
  name=safeName(f.name.replace(/\.[^.]+$/,'')).slice(0,88)+'.'+ext
 }else{
  if(!/\.pdf$/i.test(name))name=name.slice(0,94)+'.pdf';
  try{n=(await legacyArchive(f,exportKey(uid(),name))).images.length}catch{return enhanceMenu(null,f)}
 }
 return addLibraryCopy(name,f,n,target)
}
function viewerTools(){
 const bar=el4('div',null,'line4 viewerTools4');
 $('viewerBar').append(bar);
 const pages=act('Страницы',()=>{
  const s=viewerState;if(!s||s.saving)return;
  const d=sheet('Страницы'),items=el4('div',null,'thumbs4');d.append(items);
  // Every page is selectable immediately. Decode only nearby thumbnails,
  // one at a time to bound the peak memory needed for large scans.
  let tail=Promise.resolve();
  function preview(b){
   tail=tail.then(async()=>{
    if(!d.open||s!==viewerState)return;
    const i=Number(b.dataset.page);
    const c=await coverCanvas(await s.read(i),160,s.rotation(i));
    if(!d.open||s!==viewerState){c.width=c.height=1;return}
    b.prepend(c)
   }).catch(()=>{b.title='Миниатюра недоступна'})
  }
  const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
   for(const e of entries)if(e.isIntersecting){observer.unobserve(e.target);preview(e.target)}
  },{root:d,rootMargin:'160px 0px'}):null;
  d.addEventListener('close',()=>{
   observer?.disconnect();
   for(const c of items.querySelectorAll('canvas'))c.width=c.height=1
  },{once:true});
  for(let i=0;i<s.count;i++){
   const b=act(String(i+1),()=>{d.close();if(s===viewerState)viewerPage(i)});
   b.dataset.page=String(i);items.append(b);
   if(i===s.page)b.setAttribute('aria-current','page');
   if(observer)observer.observe(b);else preview(b)
  }
  const current=items.children[s.page];
  current?.scrollIntoView({block:'nearest'});current?.focus({preventScroll:true})
 });
 const move=act('Переместить',()=>{
  const s=viewerState;if(!s||s.saving)return;const n=Number(prompt('Новая позиция (1–'+s.count+')',s.page+1));
  if(Number.isInteger(n)&&n>0&&n<=s.count&&n!==s.page+1)return editViewerPage(n-1)
 });
 const add=act('Добавить/продолжить',()=>{
  const s=viewerState;if(!s||s.saving)return;
  if(shots.length){$('viewerMessage').textContent='Сначала заверши текущий черновик.';return}
  return continuePDF(s.key,()=>$('firstPageDialog').close())
 });
 const more=act('Ещё',()=>{
  const s=viewerState;if(!s||s.saving)return;
  const name=exportName(s.key);
  menu(name,[['Переименовать',()=>{$('firstPageDialog').close();return renameSavedExport(s.key)}],['Поделиться',()=>shareSaved(s.key,name)]])
 });
 pages.id='viewerPages';move.id='viewerMove';add.id='viewerAdd';more.id='viewerMore';
 bar.append(pages,add,move,more)
}
const help4=[
 ['Быстрый старт','Нажми камеру, сделай снимки и нажми «Готово». Проверь имя PDF и сохрани. «Документы» возвращает в корень библиотеки. «Файлы» принимает PDF и изображения.'],
 ['Сканирование документов','Камера автоматически улучшает каждый кадр и добавляет страницу в PDF. Отдельные фотографии не сохраняются. Снимай дальше, пока обновляется миниатюра. Нажми на миниатюру для проверки. Найденный лист заполняет A4. Для неполного контура или узкого чека сохраняются пропорции. Если текста мало, проверь поворот вручную.'],
 ['Сканирование книг','Выбери «Книга». Помести сгиб вертикально ближе к центру. Обе страницы обрабатываются автоматически. Выбери порядок чтения в настройках камеры. Проверяй сгиб сразу. Для последних кадров текущего сеанса можно изменить разделение в редакторе.'],
 ['Коррекция изображений','Отметь один PDF или фото и нажми «Улучшить». Выбери фильтр для всех страниц. Копия появится рядом с оригиналом. Для внешнего фото выбери «Файлы». Камера применяет «Авто» по умолчанию. Выбранный фильтр действует на следующие снимки. Для отдельной страницы открой миниатюру и выбери «Фильтр». Для фотографий попробуй «Оригинал».'],
 ['Ручное редактирование границ','Открой страницу черновика, нажми «Границы». Перемести углы и точки вдоль краёв, затем нажми «Применить». У края кадра ставь точки на видимую границу. «Весь кадр» отключает обрезку. После перезапуска редактируется уже обработанная страница.'],
 ['Просмотр и редактирование PDF','Открой PDF. Листай свайпом при масштабе до 100% или нажми «Страницы» и выбери миниатюру. Масштаб от 25 до 500%. После 300% кнопка «+» включает 400% и 500%. Нажми на процент для сброса. «Переместить» меняет позицию. Поворот, перемещение и удаление сохраняются сразу. Отменить последнее изменение можно до закрытия.'],
 ['Продолжение документа','В просмотрщике нажми «Добавить/продолжить» или дважды нажми имя PDF в списке. Подтверди продолжение. После сохранения следующая съёмка начнётся отдельно. Удерживай имя две секунды для переименования.'],
 ['Экспорт','Чтобы скачать, отметь файлы в «Документах» и нажми «Скачать». Чтобы сменить формат при съёмке, открой редактор через миниатюру и нажми «Готово». JPG и PNG можно получить архивом. Распознавание текста запускается при экспорте в Word или Google Docs. Язык можно выбрать в настройках в разделе «Word и Google Docs». При отсутствии авторизации Google открой экспортированный DOCX вручную в Google Docs. Проверь текст.'],
 ['Облако','Облако вверху открывает выбор хранилища. Для прямого доступа к Drive нужен OAuth. OneDrive и Dropbox работают через синхронизированную папку или системную отправку. При сбое проверь локальную копию.'],
 ['Резервное копирование','Дождись обработки и скачай резервную копию пакета в настройках. Для кадров камеры копия содержит только обработанные страницы. Готовые документы скачивай отдельно через меню. Не очищай данные сайта.'],
 ['Восстановление','После перезапуска открой черновик. В нём остаются записанные страницы PDF. Незавершённые кадры могут потеряться. Для восстановления из копии сначала сохрани текущую работу, затем выбери восстановление в настройках.'],
 ['Решение проблем','Разреши доступ к камере, проверь свободное место. При ошибке обработки попробуй облегчённый режим в диагностике. Для обновления закрой камеру и открой настройки.'],
 ['Конфиденциальность','Обработка локальна. Отдельные фотографии со встроенной камеры не сохраняются. В облако могут передаваться импортированные файлы и экспорт. Не включай его для конфиденциальных материалов без разрешения. Системная отправка передаёт файл выбранному приложению.'],
 ['Ограничения','Не закрывай браузер во время записи. Предел пакета — 200 снимков, до 300 при доступных ресурсах. Разворот даёт две страницы. Для стороннего PDF выбери «Файлы» и фильтр. Получится растровая копия без текстового слоя. PDF с паролем не поддерживаются. OCR, сгиб, границы и ориентация могут определяться ошибочно.'],
 ['История версий','4.0.9 Beta для Android — обновление через Google Play и автосохранение PDF при сворачивании. 4.0.8 Beta — более чёткий текст в новых PDF, предпросмотр без языковых настроек и масштаб до 500%. 4.0.7 Beta — запись страниц сразу в PDF, улучшение контраста и ориентации, единый импорт и масштаб 25–300%. 4.0.6 Beta — автоматическая обработка после каждого снимка при открытой камере. 4.0.5 Beta — коррекция фона, контраст текста, ориентация, заполнение A4 и обновление миниатюр. 4.0.4 Beta — кнопка «Поделиться приложением» рядом с облаком. 4.0.3 Beta — улучшение сохранённых документов и фото. 4.0.2 Beta — отметь файлы справа и нажми «Скачать» или «Удалить». Несколько файлов скачиваются одним ZIP. Удаление требует подтверждения. 4.0.1 Beta — сохранение в выбранной папке и восстановление её после перезапуска. 4.0 Beta — библиотека, папки, съёмка разворотов, перестановка страниц. 3.7.6 — значок и обновление PWA. 3.6 — ручная коррекция границ.']
];
function mountStudio(){
 document.body.classList.remove('boot4');document.body.classList.add('studio');
 const header=document.querySelector('header'),library=$('filesView'),camera=$('cameraDialog'),capture=$('captureView');
 const settings=el4('dialog',null,'sheet4');
 settings.innerHTML='<div class="line4"><strong>Настройки</strong><form method="dialog"><button class="action">Закрыть</button></form></div><label>Тема <select id="theme4"><option value="auto">Системная</option><option value="light">Светлая</option><option value="dark">Тёмная</option></select></label><label>Интерфейс <select id="dir4"><option value="ltr">LTR</option><option value="rtl">RTL</option></select></label><details id="diag4"><summary>Диагностика</summary></details>';
 document.body.append(settings);
 for(const id of ['backupBtn','restoreBtn','updateBtn','draftPDF','draftShare']){
  const b=$(id);b.className='action';settings.append(b);if(id!=='updateBtn')b.addEventListener('click',()=>settings.close())
 }
 settings.insertBefore($('textExportOptions'),$('diag4'));
 $('diag4').append(document.querySelector('.resource-panel'));
 document.querySelector('.main').prepend($('resourceWarning'));
 for(const id of ['theme4','dir4']){
  const b=$(id);b.value=localStorage.getItem(id)||b.value;
  b.onchange=()=>{localStorage.setItem(id,b.value);if(id==='dir4')document.dir=b.value;else document.documentElement.dataset.theme=b.value};b.onchange()
 }
 const cloud=$('storageBtn'),help=$('helpBtn');
 for(const [b,k,n] of [[cloud,'cloud','Хранилище'],[help,'help','Справка'],[$('cameraBtn'),'camera','Камера'],[$('closeCamera'),'close','Закрыть']]){
  b.className='action';b.innerHTML=icon(k);b.setAttribute('aria-label',n);b.title=n
 }
 const share=act('Поделиться приложением',shareApp4,'share');share.id='shareApp4';
 header.append(share,cloud,act('Настройки',()=>settings.showModal(),'settings'),help);
 $('diag4').append($('queueInfo'),$('batchInfo'),$('sizeInfo'));
 const content=$('helpDialog').querySelector('.help-content');
 for(const [name,txt] of help4){
  const part=el4('details');part.append(el4('summary',name),el4('p',txt));
  if(name==='Конфиденциальность'&&typeof ScanExport!=='undefined'){
   const policy=el4('a','Полная политика конфиденциальности');
   policy.href='https://daanleig.github.io/ScanFlow/privacy-android.html#ru';
   policy.onclick=e=>{e.preventDefault();ScanExport.openPrivacyPolicy()};
   const row=el4('p');row.append(policy);part.append(row)
  }
  content.append(part)
 }
 const storage=$('storageDialog'),sync=()=>storage.querySelector('.drive-config').hidden=!storage.querySelector('[value=gdrive]').checked;
 storage.onchange=sync;cloud.addEventListener('click',sync);
 const top=el4('div',null,'dashboard');
 top.innerHTML='<input type="search" id="search4" placeholder="Поиск документов" aria-label="Поиск документов"><div id="actions4"></div><div id="folders4" hidden></div><div class="line4"><button class="action" id="select4">Выбрать</button><button class="action" id="move4" hidden></button></div><button id="resume4" class="action" hidden></button><input hidden id="pdf4" type="file" multiple accept="application/pdf,image/*,.scanflow">';
 const batch=el4('div',null,'line4');batch.id='batchTools4';batch.hidden=true;
 const count=el4('strong');count.id='batchCount4';count.setAttribute('aria-live','polite');
 const download=act('Скачать',()=>runSelection(false)),del=act('Удалить',()=>runSelection(true));
 download.id='download4';del.id='delete4';top.querySelector('#move4').hidden=false;top.querySelector('#move4').textContent='Переместить';
 const enhance=act('Улучшить',()=>enhanceMenu([...checked][0]));enhance.id='enhance4';enhance.hidden=true;
 batch.append(count,act('Все',()=>{for(const box of qa('#savedFiles .pick4 input'))checked.add(box.value);selectionBar()}),act('Снять выбор',resetSelection),enhance,download,top.querySelector('#move4'),del);
 library.append(top,batch,$('savedFiles'),$('cameraBtn'));
 const layout=act('Сетка',()=>{grid=!grid;$('savedFiles').classList.toggle('grid4',grid);layout.innerHTML=icon(grid?'list':'grid');layout.setAttribute('aria-label',grid?'Список':'Сетка')},'grid');
 $('select4').parentElement.append(layout);
 $('search4').oninput=()=>{resetSelection();renderFiles()};
 $('select4').onclick=()=>{selecting=!selecting;checked.clear();selectionBar()};
 $('move4').onclick=()=>moveFiles([...checked]);
 $('resume4').onclick=()=>{switchTab('capture');renderAll()};
 function quick(label,k,fn){const b=act(label,fn,k);b.append(el4('span',label));$('actions4').append(b);return b}
 quick('Файлы','file',()=>$('pdf4').click()).title='Импорт PDF и фотографий';
 $('pdf4').onchange=async e=>{const files=Array.from(e.target.files);e.target.value='';try{await importFiles4(files)}catch(err){toast(err.message,true)}};
 quick('Документы','documents',()=>{openFolder('');return renderFiles()}).id='documents4';
 quick('Новая папка','folder',async()=>{const name=prompt('Имя папки')?.trim();if(!name||folders.includes(name)||name==='Документы')return;const next=[...folders,name];await dbPut('meta','folders4',next);folders=next;openFolder(name);await renderFiles()});
 dbGet('meta','folders4').then(f=>{folders=f||[];if(!folder&&folders.includes(shots[0]?.libraryFolder))folder=shots[0].libraryFolder;folderBar();renderFiles()});
 const tools=el4('div',null,'line4 editor4');
 const fold=act('Сгиб',()=>reviewFold(getShot()));fold.id='fold4';
 const filter=act('Фильтр',()=>filterMenu(true));filter.id='pageFilter4';
 tools.append(act('Документы',()=>{if(cornerEdit)return toast('Примени изменения границ или нажми «Отмена».');switchTab('files')}),act('Камера',()=>shots.length?cameraStart():homeCamera(),'camera'),filter,fold,act('Готово',chooseFormat));
 capture.prepend(tools);
 $('processBtn').onclick=$('quickProcess').onclick=chooseFormat;
 $('processBtn').hidden=true;
 const head=camera.querySelector('.dialog-head'),flash=act('Вспышка',()=>{},'flash');flash.id='flash4';flash.hidden=true;
 head.prepend($('closeCamera'));head.append(flash,act('Обработка',()=>filterMenu(false),'filter'),act('Качество',()=>menu('Качество',[['Высокое',()=>options4.quality=.98],['Обычное',()=>options4.quality=.86],['Экономное',()=>options4.quality=.72]]),'image'),act('Настройки камеры',()=>menu('Камера',[['Слева направо',()=>options4.rtl=false],['Справа налево',()=>options4.rtl=true],['Камера устройства',()=>$('nativeCamera').click()],['Добавить изображения',()=>$('fileInput').click()],['Расширить до 300 снимков',exposureCount()>=BASE_LIMIT&&batchLimit===BASE_LIMIT&&(()=>extendBatch())]]),'settings'));
 const strip=el4('div',null,'line4 modes4');strip.innerHTML='<button class="action" id="page4">Страница</button><button class="action" id="book4">Книга</button>';
 const controls=camera.querySelector('.camera-controls');controls.before(strip);
 $('page4').onclick=()=>{options4.book=false;studioMeta()};$('book4').onclick=()=>{options4.book=true;studioMeta()};
 const right=el4('div',null,'done4'),undo=act('Отменить снимок',undoShot,'undo');undo.id='undo4';
 $('cameraReview').replaceChildren(el4('img'),$('cameraCount'));$('cameraReview').firstChild.id='thumb4';
 right.append($('cameraReview'),$('cameraDone'));controls.prepend(undo);controls.append(right);
 viewerTools();resetOptions();switchTab('files');if(shots.length)toast('Черновик восстановлен');
 $('cameraDialog').addEventListener('close',()=>{if(!shots.length&&!nativePending&&!cameraFinishing)switchTab('files')});

 $('clearBtn').onclick=async()=>{await clearProject();if(!shots.length)switchTab('files')};
 $('deleteBtn').onclick=async()=>{await deleteShot();if(!shots.length){await releaseEmptyAppend();switchTab('files')}};
 $('saveExisting').onclick=()=>{settings.close();switchTab('capture');chooseFormat()};
 $('cameraDialog').addEventListener('cancel',()=>{if(!cameraFinishing)renderAll()})
}
function filterMenu(page){
 menu('Обработка',Object.entries(filters4).map(([k,n])=>[n,()=>{
  if(!page){options4.filter=k;return}
  const s=getShot();if(!s||busy||running.has(s.id)||cornerEdit)return toast('Заверши редактирование или обработку');
  s.filter=k;invalidate(s)
 }]))
}
async function undoShot(){
 if(busy||capturePending||!shots.length)return;
 const last=shots.at(-1),group=last.spread?.group,remove=group?shots.filter(s=>s.spread?.group===group):[last];
 if(remove.some(s=>running.has(s.id)))return;
 if(!confirm('Удалить последний снимок?'))return;
 const old=shots;shots=shots.filter(s=>!remove.includes(s));
 try{await saveCheckpoint(null,null,remove.flatMap(s=>[s.id,processedKey(s,regions(s)[0])]))}catch(e){shots=old;throw e}
 selected=shots.at(-1)?.id||null;renderAll()
}

// Legacy exports may predate file metadata. Read bounded sections without
// migrating or rewriting the stored original.
async function legacyPageCount(blob,name){
 if(!(blob instanceof Blob))return null;
 if(/\.pdf$/i.test(name)){
  const head=await blob.slice(0,65536).text();
  const count=Number(/\/Type\s*\/Pages\b[^>]{0,4096}?\/Count\s+(\d+)/.exec(head)?.[1]);
  return Number.isSafeInteger(count)&&count>0?count:null
 }
 if(/\.zip$/i.test(name)&&blob.size>=22){
  const tail=new DataView(await blob.slice(-22).arrayBuffer());
  if(tail.getUint32(0,true)===0x06054b50)return tail.getUint16(10,true)||null
 }
 return null
}
