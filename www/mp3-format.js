/* ID3v2.4 tags and PCM helpers. Local media only. */
window.HamzaMP3=(()=>{
 const utf8=new TextEncoder();
 const sync=n=>Uint8Array.of((n>>>21)&127,(n>>>14)&127,(n>>>7)&127,n&127);
 function frame(id,parts){
  const size=parts.reduce((n,p)=>n+p.length,0);
  return [utf8.encode(id),sync(size),Uint8Array.of(0,0),...parts];
 }
 function clean(v){return String(v||'').replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,300)}
 function tag(meta={},art=null){
  const frames=[];
  for(const [id,key] of [['TIT2','title'],['TPE1','artist'],['TALB','album']]){
   const v=clean(meta[key]);if(v)frames.push(...frame(id,[Uint8Array.of(3),utf8.encode(v)]));
  }
  if(art?.length&&art.length<2*1024*1024)frames.push(...frame('APIC',[Uint8Array.of(0),utf8.encode('image/jpeg'),Uint8Array.of(0,3,0),art]));
  const length=frames.reduce((sum,f)=>sum+f.length,0);
  return new Blob([utf8.encode('ID3'),Uint8Array.of(4,0,0),sync(length),...frames]);
 }
 function filename(name){return (clean(name).replace(/[\\/:*?"<>|]/g,'_').replace(/\.mp3$/i,'').slice(0,100)||'Converted audio')+'.mp3'}
 function pcmChannels(bytes,channels){
  if((channels!==1&&channels!==2)||bytes.byteLength%(channels*2))throw Error('Incomplete PCM frame');
  const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),n=bytes.byteLength/(2*channels);
  const left=new Int16Array(n),right=channels===2?new Int16Array(n):null;
  for(let i=0;i<n;i++){left[i]=data.getInt16(i*channels*2,true);if(right)right[i]=data.getInt16(i*4+2,true)}
  return {left,right};
 }
 function bitrate(rate,requested){return rate<32000?Math.min(128,requested):requested}
 return {tag,filename,pcmChannels,bitrate};
})();
