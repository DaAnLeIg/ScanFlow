'use strict';
// Run only on the disposable smoke-test emulator with an empty draft.
(async()=>{
 const check=(yes,label)=>{if(!yes)throw Error(label)};
 const wait=async fn=>{
  for(let n=0;n<500;n++){if(fn())return;await new Promise(r=>setTimeout(r,120))}
  throw Error('queue timeout '+shots.map(s=>s.state).join(','))
 };
 await wait(()=>document.body.classList.contains('studio'));
 const brand=document.querySelector('header .brand');
 check(brand?.offsetWidth>0&&brand.textContent.replace(/\s/g,'').includes('ScanFlow4.0.10'),'header and version');
 const policy=document.querySelectorAll('#helpDialog .help-content details a[href="https://daanleig.github.io/ScanFlow/privacy-android.html#ru"]');
 check(policy.length===1&&policy[0].closest('details').querySelector('summary').textContent==='Конфиденциальность'&&
  policy[0].textContent==='Полная политика конфиденциальности'&&typeof ScanExport.openPrivacyPolicy==='function','privacy policy link and Android handler');
 check(!shots.length&&!appendSession,'already in use');
 // 4.0.8 generated this PDF before adb install -r, using the same origin and database.
 const previous=(await localExportKeys()).find(key=>exportName(key)==='ScanFlow.pdf');
 check(previous,'4.0.8 document missing after upgrade');
 const fingerprint=async blob=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()))).join('.');
 const older=await readSavedExport(previous),before=await fingerprint(older);
 check(older.size>1000&&(await older.slice(0,5).text())==='%PDF-','unreadable 4.0.8 PDF');
 const update=$('updateBtn'),status=$('playStatus');
 update.click();
 await wait(()=>status.dataset.state==='current');
 check(!update.disabled&&!updating,'no update');
 update.click();
 await wait(()=>status.dataset.state==='cancelled');
 check(!update.disabled&&!updating,'cancel Play update');
 check(!$('captureView').contains($('language'))&&$('textExportOptions').contains($('language')),'preview OCR controls');
 check(!orientationWorker&&!worker,'unrequested model before scanning');
 const page=newCanvas(960,1280),g=page.getContext('2d'),shade=g.createLinearGradient(0,0,960,0);
 shade.addColorStop(0,'#9c978f');shade.addColorStop(1,'#e9e6df');
 g.fillStyle=shade;g.fillRect(0,0,page.width,page.height);
 g.fillStyle='#242424';g.font='27px sans-serif';
 const lines=['Сканирование страниц книги и документов на телефоне.',
  'Образец текста для проверки положения печатного листа.',
  'Проверьте контраст и белый фон после нажатия на затвор.'];
 for(let i=0;i<22;i++)g.fillText(lines[i%3],54,115+i*46,850);
 // An asymmetric mark verifies the final pixels independently of the angle metadata.
 g.fillStyle='#1155dd';g.fillRect(40,22,55,43);
 const result=[];
 for(const angle of [0,90,180,270]){
  const card=drawScaled(page,1400,angle);
  const s={};
  const out=await autoOrientCanvas(card,s);
  check(s.orientationStatus==='confirmed'&&s.autoRotation===(360-angle)%360,'OSD '+angle+' '+s.orientationStatus+' '+s.autoRotation);
  check(out.width===960&&out.getContext('2d').getImageData(60,40,1,1).data[2]>200,'top '+angle);
  result.push(angle);out.width=out.height=1
 }
 const frame=newCanvas(1160,1480),ctx=frame.getContext('2d');
 ctx.fillStyle='#2a2a2a';ctx.fillRect(0,0,1160,1480);
 ctx.drawImage(drawScaled(page,1400,180),100,100);
 // Substitute only the camera input. Leave the camera open and never
 // touch review, Done or any enhancement controls before checking the draft.
 const video=$('cameraVideo');
 frame.id='cameraVideo';frame.videoWidth=frame.width;frame.videoHeight=frame.height;
 video.replaceWith(frame);
 cameraStream={getTracks:()=>[]};
 $('cameraDialog').showModal();renderMeta();
 const preview=showScanPreview;
 let early=false;
 showScanPreview=(s,c)=>{
  preview(s,c);
  const frame=scanPreviews.get(s);
  if(frame&&!s.pdfPage&&$('thumb4').getAttribute('src')===frame.thumb&&!meta().shots.length)early=true
 };
 $('captureBtn').click();
 check(capturePending===1,'capture did not start');
 await wait(()=>shots.length&&shots[0].state==='done'&&!running.size);
 const s=shots[0],p=s.pdfPage;
 check($('cameraDialog').open&&cameraStream&&!$('captureBtn').disabled,'camera not ready');
 check(s.filter==='smart'&&$('thumb4').getAttribute('src')===s.thumb,'camera auto preview');
 check(await dbGet('images',processedKey(s,regions(s)[0])),'processed file not saved');
 check(s.geometry.edges&&s.geometry.fillA4,'sheet '+JSON.stringify(s.geometry.quad));
 check(s.orientationStatus==='confirmed'&&s.autoRotation===180,'upside down page '+s.autoRotation);
 check(p.h>p.w&&Math.abs(p.w/p.h-210/297)<.001,'A4 ratio');
 const thumb=new Image();thumb.src=s.thumb;await thumb.decode();
 check(thumb.height===300&&thumb.width===212,'thumbnail');
 const processed=await pageCanvas(s,regions(s)[0],true,800);
 const pixels=processed.getContext('2d').getImageData(0,0,processed.width,processed.height).data;
 let white=0,black=0,blue=0;
 for(let y=0;y<800;y++)for(let x=0;x<processed.width;x++){
  const i=(y*processed.width+x)*4;
  if(pixels[i]>=246&&pixels[i+1]>=246&&pixels[i+2]>=246)white++;
  if(pixels[i]<55)black++;
  if(y<70&&x<100&&pixels[i+2]-pixels[i]>90)blue++
 }
 check(white>pixels.length*.17&&black>3000&&blue>80,'page '+[white,black,blue]);
 const draft=await readDraft(true);
 check((await draft.slice(0,512).text()).includes('/MediaBox [0 0 595.28 841.89]'),'PDF A4');
 check(early&&!scanPreviews.has(s),'live thumbnail');
 check(!await dbGet('images',s.id)&&s.pdfOnly,'persisted camera original');
 const restored=(await dbGet('meta','project')).shots[0];
 check(restored.thumb===s.thumb&&!hasSource(restored)&&restored.rotation===0,'recover processed page');
 check((await sourceForScan(restored)).size===p.size,'missing page after restart');
 check($('cameraDialog').open,'camera closed during processing');
 // The host presses HOME and brings this same activity back. No JS save call.
 const pid=projectId,time=Date.now();
 window.scanCheck='READY for Android HOME';
 await wait(()=>projectId!==pid&&!busy&&!document.hidden);
 check(!$('cameraDialog').open&&!cameraStream&&!shots.length,'background did not close scan');
 check(!JSON.parse(ScanExport.pendingBackground()),'pending bookmark left after PDF commit');
 const keys=await localExportKeys(),saved=keys.find(k=>k!==previous);
 check(keys.length===2&&saved&&keys.includes(previous),'expected old and new PDF');
 const name=exportName(saved);
 check([time,Date.now()].some(t=>timestampedName('scan.pdf',new Date(t))===name),'automatic name '+name);
 const pdf=await readSavedExport(saved);
 check(await fingerprint(pdf)===await fingerprint(draft)&&!(await dbGet('images',s.id)),'changed PDF or saved photo');
 await scanBackground(pid,time);
 check((await localExportKeys()).length===2,'duplicate on replay');
 check(await fingerprint(await readSavedExport(previous))===before,'4.0.8 PDF modified');
 frame.replaceWith(video);
 await openSavedPDF(null,name,saved);
 check(viewerState?.count===1&&!$('viewerAdd').disabled,'open viewer');
 for(let i=0;i<3;i++)$('viewerZoomOut').click();
 check(viewerState.zoom===.25&&$('viewerZoomOut').disabled,'min zoom');
 for(let i=0;i<11;i++)$('viewerZoomIn').click();
 check(viewerState.zoom===3&&!$('viewerZoomIn').disabled,'300% zoom');
 $('viewerZoomIn').click();
 check(viewerState.zoom===4&&$('viewerZoomReset').textContent==='400%','400% zoom');
 $('viewerZoomIn').click();
 check(viewerState.zoom===5&&$('viewerZoomIn').disabled&&$('viewerZoomReset').textContent==='500%','max zoom');
 $('viewerZoomOut').click();
 check(viewerState.zoom===4&&!$('viewerZoomIn').disabled,'zoom back to 400%');
 $('viewerZoomReset').click();
 check(viewerState.zoom===1,'reset zoom');
 window.scanCheck='PASS OSD '+result.join('/')+' A4 '+p.w+'x'+p.h+' 4.0.8 upgrade, Play check/cancel, HOME autosave, replay, unchanged PDF, viewer 25–500%, white/black/blue '+[white,black,blue]
})().catch(e=>{window.scanCheck='FAIL '+String(e.message||e).slice(0,240)});
