/* LAME encoder is loaded only during a conversion, in a separate worker. */
importScripts('vendor/lame.min.js');
self.window=self;
importScripts('mp3-format.js');
let encoder,channels;
self.onmessage=e=>{
 try{
  const m=e.data;let result;
  if(m.action==='init'){
   channels=m.channels;encoder=new lamejs.Mp3Encoder(channels,m.rate,HamzaMP3.bitrate(m.rate,m.bitrate));
   self.postMessage({ok:true});return;
  }
  if(!encoder)throw Error('Encoder not initialized');
  if(m.action==='encode'){
   const {left,right}=HamzaMP3.pcmChannels(new Uint8Array(m.bytes),channels);
   result=right?encoder.encodeBuffer(left,right):encoder.encodeBuffer(left);
  }else if(m.action==='finish'){result=encoder.flush();encoder=null;}
  else throw Error('Unknown encoding operation');
  const exact=new Uint8Array(result);self.postMessage({ok:true,bytes:exact.buffer},[exact.buffer]);
 }catch(e){self.postMessage({ok:false,error:e.message||'MP3 encoding failed'});}
};
