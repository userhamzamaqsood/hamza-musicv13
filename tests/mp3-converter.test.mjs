import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
const root=new URL('../',import.meta.url);
const read=p=>readFileSync(new URL(p,root),'utf8');
const context=createContext({Blob,TextEncoder,TextDecoder,URL,console});
context.window=context;context.self=context;
const messages=[];
context.postMessage=m=>messages.push(m);
context.importScripts=(...files)=>files.forEach(f=>runInContext(read(f==='vendor/lame.min.js'?'node_modules/lamejs/lame.min.js':'www/'+f),context));
runInContext(read('www/mp3-worker.js'),context);
runInContext(read('www/artwork.js'),context);
const MP3=context.HamzaMP3;
assert.equal(MP3.link,undefined,'no network link parsing');
assert.equal(MP3.filename('a/b: c.mp3'),'a_b_ c.mp3');
const pcm=new Uint8Array([1,0,255,255,0,128,255,127]);
const {left,right}=MP3.pcmChannels(pcm,2);
assert.deepEqual(Array.from(left),[1,-32768]);assert.deepEqual(Array.from(right),[-1,32767]);
assert.throws(()=>MP3.pcmChannels(new Uint8Array(3),2));
const art=Uint8Array.of(255,216,255,217);
const blob=MP3.tag({title:'My media',artist:'Artist',album:'Album'},art);
const parsed=await context.AudioArtwork.read(blob);
assert.equal(parsed.artist,'Artist');assert.equal(parsed.album,'Album');assert.equal(parsed.art.type,'image/jpeg');
assert.deepEqual(Array.from(new Uint8Array(await parsed.art.arrayBuffer())),Array.from(art));
// Exercise the real worker and LAME package using silence only.
function send(m){context.onmessage({data:m});const response=messages.shift();assert.equal(response.ok,true,response.error);return response.bytes;}
send({action:'init',channels:2,rate:44100,bitrate:192});
const a=send({action:'encode',bytes:new Uint8Array(44100*4).buffer});
const b=send({action:'finish'});
const encoded=new Uint8Array(await new Blob([a,b]).arrayBuffer());
assert(encoded.length>15000&&encoded.length<30000);
assert.equal(encoded[0],255);assert.equal(encoded[1]&0xe0,0xe0);
const final=new Blob([blob,encoded],{type:'audio/mpeg'});
assert.equal((await context.AudioArtwork.read(final)).artist,'Artist');
const setup=read('scripts/setup-android.mjs'),java=read('native/android/java/com/loopbox/player/HamzaConvertPlugin.java'),main=read('native/android/java/com/loopbox/player/MainActivity.java'),ui=read('www/index.html');
assert(!setup.includes('android:mimeType="text/plain"')&&setup.includes('android:mimeType="video/*"'));
assert(main.includes('registerPlugin(HamzaConvertPlugin.class)'));
assert(java.includes('MediaCodec.createDecoderByType')&&java.includes('MediaStore.Audio.Media.IS_PENDING'));
assert(java.includes('SAMPLE_FLAG_ENCRYPTED')&&java.includes('pickVideo')&&!java.includes('HttpsURLConnection'));
assert(ui.includes('HamzaConverter.start({dialog:dlg,add:addConvertedMP3})'));
console.log('PASS: local-only conversion, stereo PCM split, ID3 artwork round-trip, real LAME MP3 worker, Android manifest/decoder/library hooks.');
// End-to-end orchestration with simulated Android storage and a worker response.
const steps=[],shares=[{uri:'content://gallery/video/1'},{uri:'content://gallery/video/2'}],nodes={};
let imports=0;
const mock=createContext({Blob,TextEncoder,TextDecoder,URL,atob,btoa,console,setTimeout,clearTimeout,
 localStorage:{getItem:k=>k==='hamza_direct_link_consent'?'yes':null,setItem(){}},
 document:{getElementById:id=>nodes[id]??={hidden:true,textContent:'',removeAttribute(){}}},
 FileReader:class{readAsDataURL(b){b.arrayBuffer().then(x=>{this.result='data:audio/mpeg;base64,'+Buffer.from(x).toString('base64');this.onload()})}},
 Worker:class{postMessage(m){queueMicrotask(()=>this.onmessage({data:{ok:true,bytes:m.action==='encode'?encoded.buffer:new ArrayBuffer(0)}}))}terminate(){}},
 confirm:()=>true
});
mock.window=mock;mock.Native={isNative:true};mock.Capacitor={
 addListener(){return {remove(){}}},
 async nativePromise(_p,m,args){steps.push([m,args]);
  if(m==='nextShare')return shares.shift()||{};
  if(m==='prepare')return {title:'Private sample',channels:1,rate:44100,bytes:4};
  if(m==='readPcm')return {data:'AAAAAA==',done:true};
  if(m==='beginSave')return {supported:true};
  return {};
 }
};
runInContext(read('www/mp3-format.js'),mock);runInContext(read('www/converter.js'),mock);
mock.HamzaConverter.start({dialog(){},async add(name,blob){assert.equal(name,'Private sample.mp3');assert.equal(blob.type,'audio/mpeg');return ++imports===1;}});
for(let i=0;i<100&&imports<2;i++)await new Promise(r=>setTimeout(r,10));
await new Promise(r=>setTimeout(r,20));
assert.equal(imports,2);assert.equal(steps.filter(([m])=>m==='beginSave').length,1);
assert.equal(steps.filter(([m])=>m==='finishSave').length,1);
assert(!steps.some(([m,a])=>m==='prepare'&&a.url));
assert(steps.some(([m,a])=>m==='prepare'&&a.uri==='content://gallery/video/1'));
assert(nodes.convertStage.textContent.includes('duplicate skipped'));
console.log('PASS: local video queue, automatic library import, one public save, duplicate skip.');
