import {readFileSync} from 'node:fs';
import {runInThisContext} from 'node:vm';
import assert from 'node:assert/strict';
globalThis.window=globalThis;
for(const n of ['library-tools','music-intake'])runInThisContext(readFileSync(new URL('../www/'+n+'.js',import.meta.url),'utf8'));
const H=HamzaIntake;
const tracks=[
{id:1,name:'Old audio',blob:new Blob(['old bytes'],{type:'audio/mpeg'}),favorite:true},
{id:2,name:'Other',blob:new Blob(['new bytes'],{type:'audio/mpeg'})},
{id:3,name:'New one',blob:new Blob(['unique'],{type:'audio/flac'})}];
const files=[{id:'old',name:'renamed.mp3',size:9,date:100,blob:tracks[0].blob},{id:'different',name:'Old audio.mp3',size:9,date:300,blob:new Blob(['dif bytes'])},{id:'fresh',name:'Fresh.mp3',size:5,date:200,blob:new Blob(['fresh'])}];
const result=await H.newDeviceFiles(files,tracks,async f=>H.hash(f.blob));
assert.equal(result.hidden,1);assert.deepEqual(result.visible.map(f=>f.id),['different','fresh']);
assert.equal(await H.exactExisting(new Blob(['old bytes']),tracks),tracks[0]);assert.equal(await H.exactExisting(new Blob(['dif bytes']),tracks),null);
assert.equal(H.audioType('track.MP3','application/octet-stream'),'audio/mpeg');assert.equal(H.audioType('text.txt','text/plain'),'');
assert.equal(H.originalName(tracks[0]),'Old audio.mp3');assert.equal(H.originalName({...tracks[0],fileName:'Original.mp3'}),'Original.mp3');
const stats={tracks:{1:{plays:3,seconds:60,last:150},2:{plays:1,seconds:30,last:200},999:{plays:100,last:999}}};
assert.deepEqual(H.smart(tracks,stats,'most').map(t=>t.id),[1,2]);
assert.deepEqual(H.smart(tracks,stats,'recent').map(t=>t.id),[2,1]);
assert.deepEqual(H.smart(tracks,stats,'unplayed').map(t=>t.id),[3]);
assert.deepEqual(H.smart(tracks,stats,'new').map(t=>t.id),[3,2,1]);
assert.deepEqual(H.smart(tracks,stats,'favorites').map(t=>t.id),[1]);
assert.equal(await H.newDeviceFiles(files,tracks,async f=>H.hash(f.blob),()=>{},()=>true),null);
console.log('PASS: newest-first picker, SHA-256 duplicate filter, same-size different file retained, exact import detection, audio types and five live smart playlists.');
