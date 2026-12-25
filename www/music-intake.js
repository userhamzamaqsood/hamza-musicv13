/* Original-file identity, playable formats, metadata recovery and live smart playlists. */
window.HamzaIntake=(()=>{
 const types={mp3:'audio/mpeg',m4a:'audio/mp4',mp4:'audio/mp4',aac:'audio/aac',flac:'audio/flac',wav:'audio/wav',ogg:'audio/ogg',opus:'audio/ogg',oga:'audio/ogg',amr:'audio/amr',aiff:'audio/aiff',aif:'audio/aiff','3gp':'audio/3gpp',wma:'audio/x-ms-wma'};
 const ext=name=>String(name||'').match(/\.([a-z0-9]+)$/i)?.[1].toLowerCase();
 function audioType(name,type){return /^audio\//i.test(type||'')?type:types[ext(name)]||''}
 function originalName(t){let name=t.fileName||t.name||'Audio';const type=audioType(name,t.blob?.type||t.type);if(!types[ext(name)]){const e=Object.keys(types).find(k=>types[k]===type)||({'audio/x-wav':'wav','audio/x-flac':'flac','audio/mp3':'mp3','audio/x-m4a':'m4a','audio/opus':'opus','audio/mpeg3':'mp3'}[type]);name+='.'+(e||'audio')}return name}
 const cleanTag=v=>String(v||'').replace(/[\u0000-\u001f\u007f-\u009f\uFEFF\uFFFD]/g,'').trim().slice(0,500);
 const hashes=new WeakMap();
 async function hash(blob){if(hashes.has(blob))return hashes.get(blob);if(!globalThis.crypto?.subtle||blob.size>128*1024*1024)return null;const promise=crypto.subtle.digest('SHA-256',await blob.arrayBuffer()).then(a=>Array.from(new Uint8Array(a),n=>n.toString(16).padStart(2,'0')).join(''));hashes.set(blob,promise);try{return await promise}catch{hashes.delete(blob);return null}}
 function indexSizes(tracks){const index=new Map();for(const t of tracks){if(!t.blob?.size)continue;const size=t.blob.size;if(!index.has(size))index.set(size,[]);index.get(size).push(t)}return index}
 async function newDeviceFiles(files,tracks,hashDevice,progress=()=>{},cancel=()=>false){
  const bySize=indexSizes(tracks),visible=[];let hidden=0,done=0;
  for(const f of [...files].sort((a,b)=>b.date-a.date)){
   if(cancel())return null;
   const candidates=bySize.get(f.size)||[];let match=false;
   if(candidates.length){try{const target=await hashDevice(f);if(target)for(const t of candidates){if(await hash(t.blob)===target){match=true;break}}}catch{}}
   if(match)hidden++;else visible.push(f);progress(++done,files.length);
  }return {visible,hidden}
 }
 async function exactExisting(blob,tracks){for(const t of tracks)if(t.blob?.size===blob.size&&await window.HamzaLibrary.equalFiles(blob,t.blob))return t;return null}
 const smartNames={most:'Most played',recent:'Recently played',unplayed:'Not played yet',new:'Recently added',favorites:'Favorites'};
 function smart(tracks,stats,key){const a=[...tracks],data=stats?.tracks||{},d=t=>data[t.id]||{},recent=(x,y)=>(d(y).last||0)-(d(x).last||0)||y.id-x.id;
  if(key==='most')return a.filter(t=>d(t).plays>0).sort((x,y)=>d(y).plays-d(x).plays||(d(y).seconds||0)-(d(x).seconds||0)||recent(x,y)).slice(0,50);
  if(key==='recent')return a.filter(t=>d(t).last>0).sort(recent).slice(0,50);
  if(key==='unplayed')return a.filter(t=>!(d(t).plays>0)).sort((x,y)=>y.id-x.id);
  if(key==='new')return a.sort((x,y)=>y.id-x.id).slice(0,30);
  if(key==='favorites')return a.filter(t=>t.favorite).sort((x,y)=>y.id-x.id);
  return [];
 }
 return {audioType,originalName,cleanTag,hash,indexSizes,newDeviceFiles,exactExisting,smartNames,smart};
})();
