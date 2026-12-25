/* Offline library helpers: exact duplicates, metadata groups, shuffle cycles, and resume guard. */
window.HamzaLibrary=(()=>{
 const clean=v=>String(v||'').replace(/\s+/g,' ').trim();
 const category=(t,key)=>clean(t[key])||('Unknown '+(key==='artist'?'artist':'album'));
 const categoryKey=(t,key)=>{const v=clean(t[key]);return v?'tag:'+v.toLocaleLowerCase():'unknown'};
 function groups(tracks,key){const m=new Map();for(const t of tracks){const k=categoryKey(t,key);if(!m.has(k))m.set(k,{key:k,name:category(t,key),tracks:[]});m.get(k).tracks.push(t)}return [...m.values()].sort((a,b)=>a.name.localeCompare(b.name))}
 async function equalFiles(a,b,chunk=512*1024){if(!a||!b||a.size!==b.size)return false;for(let p=0;p<a.size;p+=chunk){const [aa,bb]=await Promise.all([a.slice(p,p+chunk).arrayBuffer(),b.slice(p,p+chunk).arrayBuffer()]);const x=new Uint8Array(aa),y=new Uint8Array(bb);for(let i=0;i<x.length;i++)if(x[i]!==y[i])return false}return true}
 async function duplicates(tracks,onProgress=()=>{},cancel=()=>false){
  const bySize=new Map();for(const t of tracks){if(!t.blob?.size)continue;const n=t.blob.size;if(!bySize.has(n))bySize.set(n,[]);bySize.get(n).push(t)}
  const candidates=[...bySize.values()].filter(x=>x.length>1),groups=[];let done=0,total=candidates.reduce((s,g)=>s+g.length,0);
  for(const bucket of candidates){const distinct=[];for(const t of bucket){if(cancel())return null;let match=null;for(const d of distinct){if(cancel())return null;if(await equalFiles(t.blob,d[0].blob)){match=d;break}}if(match)match.push(t);else distinct.push([t]);onProgress(++done,total)}for(const g of distinct)if(g.length>1)groups.push(g.map(t=>t.id))}
  return groups;
 }
 function extras(groups,tracks,current){const m=new Map(tracks.map(t=>[t.id,t]));return groups.flatMap(ids=>{const present=ids.filter(id=>m.has(id));const keep=present.includes(current)?current:present.find(id=>m.get(id).favorite)||present[0];return present.filter(id=>id!==keep)})}
 function shuffle(ids,first=null,avoid=null,random=Math.random){const a=[...new Set(ids)];for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}if(first!=null&&a.includes(first)){a.splice(a.indexOf(first),1);a.unshift(first)}else if(a.length>1&&a[0]===avoid){const j=1+Math.floor(random()*(a.length-1));[a[0],a[j]]=[a[j],a[0]]}return a}
 function nextCycle(queue,current,delta,random=Math.random){const p=queue.indexOf(current);if(delta>0&&p===queue.length-1)return {queue:shuffle(queue,null,current,random),pos:0};return {queue,pos:(p+delta+queue.length)%queue.length}}
 function resumeGuard(){let busy=false,resumeId=null;return {interrupt(id,wasPlaying){if(busy)return false;busy=true;resumeId=wasPlaying&&id!=null?id:null;return resumeId!=null},idle(id,paused){const resume=busy&&resumeId!=null&&resumeId===id&&paused;busy=false;resumeId=null;return resume},cancel(){resumeId=null},reset(){busy=false;resumeId=null},get busy(){return busy}}}
 return {category,categoryKey,groups,equalFiles,duplicates,extras,shuffle,nextCycle,resumeGuard};
})();
