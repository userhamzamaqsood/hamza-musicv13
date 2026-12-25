import {readFileSync} from 'node:fs';
import {runInThisContext} from 'node:vm';
import assert from 'node:assert/strict';
globalThis.window=globalThis;
runInThisContext(readFileSync(new URL('../www/library-tools.js',import.meta.url),'utf8'));
const H=HamzaLibrary;
const tracks=[
{id:1,artist:' Hassan ',album:'Album A',blob:new Blob(['123456']),favorite:true},
{id:2,artist:'hassan',album:'Album A',blob:new Blob(['123456'])},
{id:3,artist:'',album:'',blob:new Blob(['654321'])},
{id:4,artist:'Other',album:'Album B',blob:new Blob(['123456'])}];
assert.equal(H.groups(tracks,'artist').find(g=>g.key==='tag:hassan').tracks.length,2);
assert.equal(H.groups(tracks,'album').find(g=>g.key==='unknown').name,'Unknown album');
const groups=await H.duplicates(tracks);assert.deepEqual(groups,[[1,2,4]]);
assert.deepEqual(H.extras(groups,tracks,null),[2,4]);assert.deepEqual(H.extras(groups,tracks,4),[1,2]);
assert.equal(await H.duplicates(tracks,()=>{},()=>true),null);
assert.equal(await H.equalFiles(new Blob(['abc']),new Blob(['abd']),2),false);
const queue=H.shuffle([1,2,3,4],2);assert.equal(queue[0],2);assert.equal(new Set(queue).size,4);
for(let i=0;i<50;i++){const next=H.nextCycle(queue,queue.at(-1),1);assert.equal(next.pos,0);assert.notEqual(next.queue[0],queue.at(-1));assert.equal(new Set(next.queue).size,4)}
const call=H.resumeGuard();assert.equal(call.interrupt(1,true),true);assert.equal(call.interrupt(1,true),false);assert.equal(call.idle(1,true),true);assert.equal(call.idle(1,true),false);
call.interrupt(1,false);assert.equal(call.idle(1,true),false);call.interrupt(1,true);call.cancel();assert.equal(call.idle(1,true),false);call.interrupt(1,true);assert.equal(call.idle(2,true),false);
console.log('PASS: byte-exact duplicates, extra-copy retention, cancellation, artist/album groups, shuffle cycles and guarded call resume.');
