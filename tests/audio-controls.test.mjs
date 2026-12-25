import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
const nodes=[];
const param=()=>({value:0,setTargetAtTime(n){this.value=n}});
const node=()=>({gain:param(),frequency:param(),Q:param(),threshold:param(),ratio:param(),knee:param(),attack:param(),release:param(),pan:param(),connect(n){this.connected=n}});
let sources=0;
class MockAudioContext{
 constructor(){this.currentTime=0;this.state='running';this.destination=node()}
 createBiquadFilter(){const n=node();nodes.push(n);return n}
 createDynamicsCompressor(){const n=node();nodes.push(n);return n}
 createGain(){const n=node();nodes.push(n);return n}
 createStereoPanner(){const n=node();nodes.push(n);return n}
 createMediaElementSource(){sources++;return node()}
 resume(){this.state='running';return Promise.resolve()}
}
const c=createContext({window:{}});runInContext(readFileSync(new URL('../www/audio-controls.js',import.meta.url),'utf8'),c);
const lib=c.window.ListenerAudio,audio={volume:1},engine=lib.create(audio,MockAudioContext);
engine.configure({volume:70});assert.equal(audio.volume,.7);assert.equal(engine.activate(),false);assert.equal(sources,0);
engine.configure({enabled:true,volume:80,bass:5,mid:3,treble:-6,balance:50,compress:true});
assert.equal(engine.activate(),true);assert.equal(sources,1);assert.equal(nodes[0].gain.value,5);assert.equal(nodes[1].gain.value,3);assert.equal(nodes[2].gain.value,-6);assert.equal(nodes[3].ratio.value,3);assert.equal(nodes[5].pan.value,.5);assert(nodes[4].gain.value<.8);
engine.configure({enabled:false,volume:50});assert.equal(nodes[0].gain.value,0);assert.equal(nodes[3].ratio.value,1);assert.equal(nodes[4].gain.value,.5);assert.equal(engine.activate(),true);assert.equal(sources,1);
const unsupported=lib.create({volume:1},undefined);unsupported.configure({enabled:true});assert.equal(unsupported.activate(),false);
assert.equal(lib.normalize({bass:70,volume:999}).bass,6);assert.equal(lib.normalize({bass:70,volume:999}).volume,100);
console.log('PASS: lazy DSP activation, equalizer, compressor, headroom, volume, pan, reset and unsupported WebView fallback.');
