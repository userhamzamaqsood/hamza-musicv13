/* Capacitor Android bridge; the browser uses its own Media Session API. */
(()=>{
 const cap=window.Capacitor;
 const android=!!(window.androidBridge||cap?.getPlatform?.()==='android');
 if(!android)return;
 // Native standalone Capacitor injects a synchronous listener handle. Never assume a Promise.
 const exposed=cap?.Plugins?.HamzaMusic;
 const plugin=typeof cap?.nativePromise==='function'?new Proxy({},{
   get(_,method){if(method==='addListener')return (event,fn)=>typeof cap.addListener==='function'?cap.addListener('HamzaMusic',event,fn):exposed?.addListener(event,fn);
    return (options={})=>cap.nativePromise('HamzaMusic',method,options)}
 }):exposed||cap?.registerPlugin?.('HamzaMusic');
 if(!plugin){console.error('Music Listener native plugin unavailable');return}
 const listen=(event,fn)=>Promise.resolve().then(()=>plugin.addListener(event,fn));
 let bridgeWarned=false;
 function mediaError(e){console.error('Native media controls:',e);if(bridgeWarned)return;bridgeWarned=true;const toast=document.createElement('div');toast.className='native-toast';toast.textContent='Android media controls unavailable. Check app notifications or reinstall the latest signed build.';document.body.append(toast);setTimeout(()=>toast.remove(),5000)}
 const mediaCall=(method,data)=>Promise.resolve().then(()=>plugin[method](data)).catch(mediaError);
 let permissionAsked=false;
 const handlers={};let backupListener=null,reading=false;
 const dispatchMediaAction=d=>{if(d&&handlers[d.action])handlers[d.action](d)};
 // Native service dispatches directly into WebView, independent of listener callback conventions.
 const b64=async blob=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=reject;r.readAsDataURL(blob)});
 async function readBlob(method,type){const chunks=[];let total=0;const limit=type?.startsWith('audio/')?200*1024*1024:512*1024*1024;while(true){const part=await plugin[method]();if(part.data){const raw=atob(part.data),arr=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)arr[i]=raw.charCodeAt(i);total+=arr.length;if(total>limit)throw Error('Shared file too large. Use the in-app file picker for large backups.');chunks.push(new Blob([arr]))}if(part.done)break}return new Blob(chunks,{type:type||'application/octet-stream'})}
 async function incoming(){if(reading||!backupListener)return;reading=true;try{while(true){const info=await plugin.openIncoming();if(!info.available)break;try{const blob=await readBlob('readIncoming',info.type);await backupListener(blob,info)}finally{await plugin.closeIncoming().catch(()=>{})}}}catch(e){alert('Unable to open shared file: '+e.message)}finally{await plugin.closeIncoming().catch(()=>{});reading=false}}
 let sharing=false;
 async function shareFile(name,blob,type){if(sharing)throw Error('Another share is in progress');sharing=true;try{await plugin.beginBackup({name,type});for(let p=0;p<blob.size;p+=512*1024){await plugin.appendBackup({data:await b64(blob.slice(p,p+512*1024))})}await plugin.shareBackup()}catch(e){await plugin.abortBackup().catch(()=>{});throw e}finally{sharing=false}}
 window.Native={isNative:true,dispatchMediaAction,setCallResume:options=>plugin.setCallResume(options),askNotif:()=>{if(permissionAsked)return;permissionAsked=true;return mediaCall('askNotification',{})},MediaSession:{
 setMetadata:x=>mediaCall('metadata',x),setPlaybackState:x=>mediaCall('playback',x),setPositionState:x=>mediaCall('position',x),setActionHandler:({action},fn)=>{handlers[action]=fn}
 }, async setArtwork(token,blob){return mediaCall('artwork',{token,data:await b64(blob)})},
 listDeviceAudio:()=>plugin.listDeviceAudio(),hashDeviceAudio:f=>plugin.hashDeviceAudio({id:f.id}).then(r=>r.hash),
 async readDeviceAudio(f){await plugin.openDeviceAudio({id:f.id});try{return await readBlob('readDeviceAudio',f.type)}finally{await plugin.closeDeviceAudio().catch(()=>{})}},
 shareBackup:(name,blob)=>shareFile(name,blob,'application/x-hamza-music'),shareAudio:(name,blob,type)=>shareFile(name,blob,type),
 onBackup(fn){backupListener=fn;listen('incomingBackup',incoming).then(incoming).catch(console.error)}};
})();
