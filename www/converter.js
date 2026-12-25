/* Share/direct-link conversion orchestration, loaded without starting work until
   the existing library database is ready. */
window.HamzaConverter=(()=>{
 const cap=window.Capacitor;
 const enabled=!!(window.Native?.isNative&&cap?.nativePromise);
 const call=(method,options={})=>cap.nativePromise('HamzaConvert',method,options);
 const listen=(event,fn)=>Promise.resolve(cap.addListener('HamzaConvert',event,fn));
 const from64=s=>Uint8Array.from(atob(s||''),c=>c.charCodeAt(0));
 const to64=blob=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=reject;r.readAsDataURL(blob)});
 let busy=false,picking=false,draining=false,rescan=false,config=null,quality=192;
 let panel,stage,bar,close;
 function state(message,percent=null,complete=false){
  panel.hidden=false;stage.textContent=message;bar.hidden=complete;
  if(percent==null)bar.removeAttribute('value');else bar.value=Math.max(0,Math.min(100,percent));
  close.hidden=!complete;
 }
 function workerClient(){
  const w=new Worker('mp3-worker.js');
  return {async send(data,transfer=[]){return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{w.terminate();reject(Error('Encoder timed out'))},45000);
   w.onerror=e=>{clearTimeout(timer);reject(Error(e.message||'MP3 encoder could not start'))};
   w.onmessage=e=>{clearTimeout(timer);e.data.ok?resolve(e.data.bytes):reject(Error(e.data.error))};
   w.postMessage(data,transfer);
  })},close(){w.terminate()}};
 }
 async function save(name,blob){
  const result=await call('beginSave',{name});if(!result.supported)return false;
  try{
   for(let i=0;i<blob.size;i+=256*1024)await call('appendSave',{data:await to64(blob.slice(i,i+256*1024))});
   await call('finishSave');return true;
  }catch(e){await call('abortSave').catch(()=>{});throw e}
 }
 async function convert(source){
  if(busy)throw Error('A conversion is already running.');
  busy=true;let worker=null;
  try{
   state('Opening video file…');
   const meta=await call('prepare',source);
   if(!meta.bytes||!meta.channels||!meta.rate)throw Error('No audio was extracted.');
   state('Encoding MP3…',0);
   worker=workerClient();await worker.send({action:'init',channels:meta.channels,rate:meta.rate,bitrate:quality});
   const parts=[HamzaMP3.tag(meta,meta.art?from64(meta.art):null)];
   let done=0,total=0;
   for(;;){
    const part=await call('readPcm'),bytes=from64(part.data);done+=bytes.length;
    if(bytes.length){const output=await worker.send({action:'encode',bytes:bytes.buffer},[bytes.buffer]);if(output?.byteLength){parts.push(output);total+=output.byteLength}}
    state('Encoding MP3… '+Math.min(100,Math.round(done/meta.bytes*100))+'%',done/meta.bytes*100);
    if(part.done)break;
   }
   const tail=await worker.send({action:'finish'});if(tail?.byteLength){parts.push(tail);total+=tail.byteLength}
   if(!total||done!==meta.bytes)throw Error('Audio encoding was incomplete.');
   worker.close();worker=null;await call('closePcm');
   const blob=new Blob(parts,{type:'audio/mpeg'}),name=HamzaMP3.filename(meta.title);
   state('Adding to your library…');
   const added=await config.add(name,blob);
   if(!added){state('Already in your library · duplicate skipped',100,true);return;}
   state('Saving to Music…');
   try{
    const publicSaved=await save(name,blob);
    state(publicSaved?'Saved to library and Music/Music Listener':'Saved to Music Listener library',100,true);
   }catch(e){state('Added to library; phone Music save failed. You can share the MP3 from the song menu.',100,true)}
  }catch(e){state('Could not convert: '+(e.message||String(e)),null,true)}
  finally{if(worker)worker.close();await call('closePcm').catch(()=>{});busy=false;if(!draining)drain();}
 }
 async function drain(){
  if(!config||busy||picking||draining){rescan=true;return}
  draining=true;
  try{
   do{
    rescan=false;
    while(!busy){
     const item=await call('nextShare');if(!item.uri&&!item.text)break;
     try{
      if(item.uri)await convert({uri:item.uri});
      else continue;
     }catch(e){state(e.message||String(e),null,true)}
    }
   }while(rescan&&!busy);
  }catch(e){state('Could not receive shared media.',null,true)}
  finally{draining=false}
 }
 function show(){
  if(!enabled){alert('MP3 conversion is available in the Android app.');return}
  if(busy||picking){alert('A conversion is already running. See the progress at the top of the library.');return}
  if(!config){alert('Library is still loading.');return}
  config.dialog('<h3>Video to MP3</h3><p class="s">Choose a local video or share one from your gallery. Original video remains unchanged.</p><label class="s" for="convertQuality">MP3 quality</label><select id="convertQuality"><option value="128">128 kbps</option><option value="192">192 kbps</option><option value="320">320 kbps</option></select><p class="s">100 MB / 15 minutes maximum. Keep app open while converting.</p><div class="device-actions"><button class="btn" id="convertStart">Choose video</button><button class="chip" id="convertClose">Close</button></div>',d=>{
   const select=d.querySelector('#convertQuality');select.value=String(quality);
   select.onchange=()=>{quality=Number(select.value);localStorage.setItem('hamza_mp3_quality',String(quality))};
   d.querySelector('#convertClose').onclick=()=>d.close();
   d.querySelector('#convertStart').onclick=async()=>{d.close();picking=true;try{const picked=await call('pickVideo');picking=false;if(picked.uri)await convert({uri:picked.uri})}catch(e){state('Could not open video: '+e.message,null,true)}finally{picking=false;drain()}};
  });
 }
 function start(options){
  if(!enabled)return;
  config=options;quality=[128,192,320].includes(Number(localStorage.getItem('hamza_mp3_quality')))?Number(localStorage.getItem('hamza_mp3_quality')):192;
  panel=document.getElementById('convertStatus');stage=document.getElementById('convertStage');bar=document.getElementById('convertProgress');close=document.getElementById('convertDismiss');
  close.onclick=()=>panel.hidden=true;
  listen('conversionProgress',e=>{if(busy)state(e.stage+'…'+(e.total>0?' '+Math.max(0,Math.min(100,Math.round(e.done/e.total*100)))+'%':''),e.total>0?e.done/e.total*100:null)}).catch(console.error);
  listen('sharedMedia',drain).then(drain).catch(console.error);
 }
 return {enabled,start,show};
})();
