/* Local, opt-in audio processing; the direct media player is untouched until enabled. */
(function(root){
 const clamp=(value,min,max,def)=>Number.isFinite(Number(value))?Math.min(max,Math.max(min,Number(value))):def;
 const presets={Flat:[0,0,0],Bass:[5,0,-1],Vocals:[-2,4,1],Treble:[-1,0,5],Warm:[3,1,-2],Balanced:[2,0,2]};
 function normalize(v={}){v=v||{};return {enabled:v.enabled===true,volume:clamp(v.volume,0,100,100),bass:clamp(v.bass,-6,6,0),mid:clamp(v.mid,-6,6,0),treble:clamp(v.treble,-6,6,0),balance:clamp(v.balance,-100,100,0),compress:v.compress===true}}
 function create(audio,Context){
  let graph=null,settings=normalize(),fault='';
  function supported(){return typeof Context==='function'}
  function apply(){
   if(!graph){try{audio.volume=settings.volume/100}catch{}return}
   const {ctx,bass,mid,treble,pan,compressor,gain}=graph,active=settings.enabled;
   const set=(param,n)=>{if(param?.setTargetAtTime)param.setTargetAtTime(n,ctx.currentTime,.025);else if(param)param.value=n};
   set(bass.gain,active?settings.bass:0);set(mid.gain,active?settings.mid:0);set(treble.gain,active?settings.treble:0);
   if(pan)set(pan.pan,active?settings.balance/100:0);
   set(compressor.threshold,active&&settings.compress?-22:0);set(compressor.ratio,active&&settings.compress?3:1);
   // Allow headroom for positive EQ gain to reduce clipping.
   const headroom=active?Math.max(0,settings.bass)+Math.max(0,settings.mid)+Math.max(0,settings.treble):0;
   set(gain.gain,settings.volume/100*Math.pow(10,-headroom/20));
   try{audio.volume=1}catch{}
  }
  function activate(){
   if(!settings.enabled&&!graph)return false;
   if(!supported()){fault='Audio effects are unavailable on this WebView.';return false}
   try{
    if(!graph){
     const ctx=new Context(),bass=ctx.createBiquadFilter(),mid=ctx.createBiquadFilter(),treble=ctx.createBiquadFilter(),compressor=ctx.createDynamicsCompressor(),gain=ctx.createGain(),pan=typeof ctx.createStereoPanner==='function'?ctx.createStereoPanner():null;
     bass.type='lowshelf';bass.frequency.value=180;mid.type='peaking';mid.frequency.value=1200;mid.Q.value=.8;treble.type='highshelf';treble.frequency.value=4500;
     compressor.knee.value=18;compressor.attack.value=.012;compressor.release.value=.22;
     bass.connect(mid);mid.connect(treble);treble.connect(compressor);compressor.connect(pan||gain);if(pan)pan.connect(gain);gain.connect(ctx.destination);
     const source=ctx.createMediaElementSource(audio);source.connect(bass);
     graph={ctx,source,bass,mid,treble,pan,compressor,gain};
    }
    apply();if(graph.ctx.state!=='running')Promise.resolve(graph.ctx.resume()).catch(()=>{fault='Audio processing could not resume. Reopen the app and disable effects.'});fault='';return true;
   }catch(e){fault='Audio effects could not be started on this device.';return false}
  }
  return {supported,configure(v){settings=normalize(v);apply();return settings},activate,status(){return {enabled:!!graph&&settings.enabled,balance:!!graph?.pan,fault}},preset(name){return presets[name]||presets.Flat}};
 }
 root.ListenerAudio={normalize,create,presets};
})(typeof window!=='undefined'?window:globalThis);
