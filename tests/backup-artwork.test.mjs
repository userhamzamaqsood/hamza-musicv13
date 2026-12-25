import {readFile} from 'node:fs/promises';
import {runInThisContext} from 'node:vm';
import assert from 'node:assert/strict';
globalThis.window=globalThis;
for(const name of ['artwork','backup'])runInThisContext(await readFile(new URL('../www/'+name+'.js',import.meta.url),'utf8'));
const bytes=Uint8Array.from([255,216,255,224,1,2,3,255,217]);
const enc=new TextEncoder();
const join=(...a)=>Buffer.concat(a.map(x=>Buffer.from(x)));
const frame=(id,b)=>{const h=Buffer.alloc(10);h.write(id);h.writeUInt32BE(b.length,4);return join(h,b)};
const tag=join(frame('TPE1',join([0],enc.encode('Sample Artist'))),frame('APIC',join([0],enc.encode('image/jpeg'),[0,3,0],bytes)));
const header=Buffer.alloc(10);header.write('ID3');header[3]=3;header[6]=(tag.length>>21)&127;header[7]=(tag.length>>14)&127;header[8]=(tag.length>>7)&127;header[9]=tag.length&127;
const blob=new Blob([header,tag,new Uint8Array([1,2,3])],{type:'audio/mpeg'});
const meta=await AudioArtwork.read(blob);assert.equal(meta.artist,'Sample Artist');assert.equal(meta.art.type,'image/jpeg');assert.deepEqual(new Uint8Array(await meta.art.arrayBuffer()),bytes);
assert.deepEqual(await AudioArtwork.read(new Blob(['not tagged'])),{});
const tracks=[{id:10,name:'Track A',favorite:true,artist:meta.artist,blob,art:meta.art,loops:[{n:'Verse',a:2,b:7}]},{id:20,name:'Track B',blob:new Blob(['test audio'],{type:'audio/wav'}),loops:[]}];
const pack=MusicBackup.create(tracks,[{name:'Favorites',ids:[20,10]}]);
const restored=await MusicBackup.parse(pack);assert.equal(restored.tracks.length,2);assert.equal(restored.tracks[0].name,'Track A');assert.equal(restored.tracks[0].favorite,true);assert.equal(restored.tracks[1].favorite,false);assert.deepEqual(restored.tracks[0].loops,tracks[0].loops);assert.deepEqual(restored.lists,[{name:'Favorites',ids:[20,10]}]);assert.deepEqual(new Uint8Array(await restored.tracks[0].blob.arrayBuffer()),new Uint8Array(await blob.arrayBuffer()));assert.deepEqual(new Uint8Array(await restored.tracks[0].art.arrayBuffer()),bytes);
await assert.rejects(()=>MusicBackup.parse(pack.slice(0,pack.size-1)));await assert.rejects(()=>MusicBackup.parse(new Blob(['not a backup'])));
console.log('PASS: embedded artwork and artist extraction, default metadata, audio/cover/loop/playlist backup round-trip, corrupt-file rejection.');
// ID3 text saved without a BOM, despite the declared UTF-16 encoding.
for(const [body,expected] of [[Buffer.from([1,0,65,0,114,0,116]),'Art'],[Buffer.from([1,65,0,114,0,116,0]),'Art'],[Buffer.from([1,254,255,0,65,0,114,0,116]),'Art']]){
 const frames=frame('TPE1',body);const h=Buffer.from(header);h[6]=0;h[7]=0;h[8]=(frames.length>>7)&127;h[9]=frames.length&127;
 assert.equal((await AudioArtwork.read(new Blob([h,frames]))).artist,expected);
}
const named=await MusicBackup.parse(MusicBackup.create([{...tracks[0],fileName:'Real track.mp3'}],[]));
assert.equal(named.tracks[0].fileName,'Real track.mp3');
console.log('PASS: malformed/missing UTF-16 byte-order recovery, shared backup original filename.');
