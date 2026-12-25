/* Local listening statistics. Only elapsed playback is counted, never scrubbed time. */
window.HamzaStats=(()=>{
 const dayKey=(ms=Date.now())=>{const d=new Date(ms);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
 const valid=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0?n:0;
 function create(saved){
  const data={seconds:valid(saved?.seconds),plays:valid(saved?.plays),days:{},tracks:{}};
  if(saved?.days)for(const [k,v] of Object.entries(saved.days))if(/^\d{4}-\d{2}-\d{2}$/.test(k))data.days[k]=valid(v);
  if(saved?.tracks)for(const [k,v] of Object.entries(saved.tracks))if(/^\d+$/.test(k)&&v)data.tracks[k]={seconds:valid(v.seconds),plays:valid(v.plays),last:valid(v.last)};
  let id=null,counted=false,baseline=null,dirty=false,unplayed=0;
  const ensure=()=>data.tracks[id]||(data.tracks[id]={seconds:0,plays:0,last:0});
  function select(newId){id=Number.isSafeInteger(newId)&&newId>0?newId:null;counted=false;baseline=null;unplayed=0}
  function begin(position,rate,now=Date.now()){if(id==null||!Number.isFinite(position)||!Number.isFinite(rate)||rate<=0)return;baseline={position,rate,now}}
  function sample(position,now=Date.now()){
   if(!baseline||id==null||!Number.isFinite(position))return 0;
   const {position:previous,rate,now:then}=baseline;const elapsed=(now-then)/1000;let played=(position-previous)/rate;
   baseline={position,rate,now};
   // A time jump is a seek, not listening. Pause/buffering/media-rate changes rebaseline.
   if(elapsed<=0||played<=0||played>elapsed+Math.max(.8,elapsed*.18))return 0;
   played=Math.min(elapsed,played);if(played<=0)return 0;
   const t=ensure();t.seconds+=played;t.last=now;data.seconds+=played;unplayed+=played;
   if(!counted&&unplayed>=1){counted=true;data.plays++;t.plays++}
   // Distribute playback over local calendar days, including midnight and DST transitions.
   let end=now,left=played;while(left>0){const d=new Date(end-1);d.setHours(0,0,0,0);const part=Math.min(left,(end-d.getTime())/1000);if(part<=0)break;const key=dayKey(end-1);data.days[key]=(data.days[key]||0)+part;left-=part;end-=part*1000}
   dirty=true;return played;
  }
  function suspend(){baseline=null}
  function stop(position,now=Date.now()){sample(position,now);suspend()}
  function rateChange(position,rate,now=Date.now()){if(baseline){sample(position,now);begin(position,rate,now)}}
  function week(now=Date.now()){const result=[];const d=new Date(now);d.setHours(12,0,0,0);for(let i=6;i>=0;i--){const x=new Date(d);x.setDate(d.getDate()-i);const key=dayKey(x.getTime());result.push({key,label:x.toLocaleDateString(undefined,{weekday:'short'}),seconds:data.days[key]||0})}return result}
  function ranked(library,key='plays'){return library.map(t=>({track:t,stats:data.tracks[t.id]})).filter(x=>x.stats&&(key==='last'?x.stats.last>0:x.stats.plays>0)).sort((a,b)=>b.stats[key]-a.stats[key]||b.stats.seconds-a.stats.seconds)}
  function flush(write){if(dirty){write(data);dirty=false}}
  return {data,select,begin,sample,suspend,stop,rateChange,week,ranked,flush,get active(){return baseline!==null}};
 }
 function format(seconds){seconds=Math.max(0,Math.floor(valid(seconds)));const h=Math.floor(seconds/3600),m=Math.floor(seconds%3600/60);return h?h+'h '+m+'m':m?m+'m':seconds+'s'}
 return {create,format,dayKey};
})();
