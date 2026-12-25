import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';

const code=readFileSync(new URL('../www/bridge.js',import.meta.url),'utf8');
const calls=[], listeners={}, context={console,setTimeout,Blob,window:{
 androidBridge:{},Capacitor:{
  getPlatform:()=> 'android',
  nativePromise:(plugin,method,options)=>{calls.push({plugin,method,options});return Promise.resolve(method==='openIncoming'?{available:false}:{})},
  addListener:(plugin,event,fn)=>{listeners[event]=fn;return {remove(){}}}
 }
}};
runInContext(code,createContext(context));
const native=context.window.Native;
assert.equal(native.isNative,true,'native bridge must initialize without bundled Capacitor JS');
let paused=false;
native.MediaSession.setActionHandler({action:'pause'},()=>{paused=true});
native.dispatchMediaAction({action:'pause'});
assert.equal(paused,true,'native service can pause the player with direct dispatch');
await native.askNotif();await native.askNotif();
assert.equal(calls.filter(c=>c.method==='askNotification').length,1);
await native.MediaSession.setMetadata({title:'Test'});
await native.MediaSession.setPlaybackState({playbackState:'playing'});
await native.MediaSession.setPositionState({duration:35,position:4,playbackRate:1});
native.onBackup(()=>{});
await new Promise(resolve=>setTimeout(resolve,20));
assert.equal(typeof listeners.incomingBackup,'function','sync listener handle should work');
assert(calls.some(c=>c.method==='playback'&&c.options.playbackState==='playing'));
assert(calls.some(c=>c.method==='openIncoming'));
console.log('PASS: native bridge direct Capacitor methods, synchronous listener registration, callback play/pause dispatch, permission request once, backup listener.');
// Direct raw-audio outbound share and multi-item native incoming queue.
const chunks=[],invocations=[];
const incoming=[{name:'Fresh.mp3',type:'audio/mpeg'},{name:'Second.wav',type:'audio/wav'}];let readState=0;
const c2={console,setTimeout,Blob,atob,alert:m=>{throw Error(m)},FileReader:class{readAsDataURL(blob){blob.arrayBuffer().then(a=>{this.result='data:audio/mpeg;base64,'+Buffer.from(a).toString('base64');this.onload()})}},window:{androidBridge:{},Capacitor:{nativePromise:async(_p,m,o)=>{invocations.push([m,o]);if(m==='openIncoming'){readState=0;const i=incoming.shift();return i?{available:true,...i}:{available:false}}if(m==='readIncoming')return readState++?{done:true}:{done:false,data:'YWJj'};if(m==='listDeviceAudio')return {granted:true,files:[{id:'5'}]};if(m==='hashDeviceAudio')return {hash:'abc'};return {}},addListener(){return {remove(){}}}}}};
runInContext(code,createContext(c2));
const n2=c2.window.Native;
await n2.shareAudio('Test.mp3',new Blob(['abc'],{type:'audio/mpeg'}),'audio/mpeg');
assert(invocations.some(([m,o])=>m==='beginBackup'&&o.type==='audio/mpeg'&&o.name==='Test.mp3'));
assert(invocations.some(([m,o])=>m==='appendBackup'&&o.data==='YWJj'));
await n2.setArtwork('7',new Blob(['abc']));assert(invocations.some(([m,o])=>m==='artwork'&&o.token==='7'));
assert.equal((await n2.listDeviceAudio()).files[0].id,'5');assert.equal(await n2.hashDeviceAudio({id:'5'}),'abc');
n2.onBackup(async (blob,info)=>chunks.push([info.name,await blob.text(),blob.type]));
await new Promise(resolve=>setTimeout(resolve,30));
assert.deepEqual(chunks,[['Fresh.mp3','abc','audio/mpeg'],['Second.wav','abc','audio/wav']]);
console.log('PASS: raw audio share MIME and bytes, media-artwork token, device scan bridge, incoming audio queue.');
