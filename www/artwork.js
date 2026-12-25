/* Embedded artwork reader: ID3v2 (MP3), FLAC PICTURE and MP4/M4A covr. Offline. */
window.AudioArtwork=(()=>{
 const latin=new TextDecoder('iso-8859-1'),utf8=new TextDecoder('utf-8');
 const ascii=(a,p,n)=>String.fromCharCode(...a.subarray(p,p+n));
 const be=(a,p,n=4)=>{let v=0;for(let i=0;i<n;i++)v=v*256+a[p+i];return v};
 const sync=(a,p)=>((a[p]&127)<<21)|((a[p+1]&127)<<14)|((a[p+2]&127)<<7)|(a[p+3]&127);
 const end=(a,p,wide=false)=>{for(;p<a.length-(wide?1:0);p+=wide?2:1)if(a[p]===0&&(!wide||a[p+1]===0))return p+(wide?2:1);return a.length};
 const mime=a=>a[0]===255&&a[1]===216?'image/jpeg':a[0]===137&&ascii(a,1,3)==='PNG'?'image/png':ascii(a,0,3)==='GIF'?'image/gif':ascii(a,0,4)==='RIFF'&&ascii(a,8,4)==='WEBP'?'image/webp':null;
 function image(a){const type=mime(a);return type&&a.length<=12*1024*1024?new Blob([a],{type}):null}
 function txt(a){try{
 const e=a[0],b=a.subarray(1);let decoder=e===0?latin:e===3?utf8:null;
 if(e===1||e===2){
 if(b[0]===255&&b[1]===254)decoder=new TextDecoder('utf-16le');
 else if(b[0]===254&&b[1]===255)decoder=new TextDecoder('utf-16be');
 else {let even=0,odd=0;for(let i=0;i+1<b.length;i+=2){if(b[i]===0)even++;if(b[i+1]===0)odd++}decoder=new TextDecoder(odd>even?'utf-16le':even>odd?'utf-16be':e===2?'utf-16be':'utf-16le')}
 }
 return decoder?decoder.decode(b).replace(/[\0\uFEFF\uFFFD]/g,'').trim().slice(0,500):''
 }catch{return ''}}
 function id3(a){const o={},v=a[3];if(v<2||v>4)return o;let p=10;
 if(a[5]&64&&v!==2)p+=v===3?4+be(a,p):sync(a,p);
 while(p+(v===2?6:10)<=a.length){const h=v===2?6:10,id=ascii(a,p,v===2?3:4),n=v===2?be(a,p+3,3):v===4?sync(a,p+4):be(a,p+4);if(!/^[A-Z0-9]+$/.test(id)||!n||p+h+n>a.length)break;
 const flags=v===2?0:a[p+9];let b=a.subarray(p+h,p+h+n);p+=h+n;
 if((v===3&&(flags&192))||(v===4&&(flags&12)))continue;
 if((a[5]&128)||(v===4&&(flags&2))){const z=[];for(let j=0;j<b.length;j++){z.push(b[j]);if(b[j]===255&&b[j+1]===0)j++}b=Uint8Array.from(z)}
 if(id==='TPE1'||id==='TP1')o.artist=txt(b);if(id==='TALB'||id==='TAL')o.album=txt(b);
 if(id==='APIC'||id==='PIC'){const enc=b[0],m=id==='PIC'?4:end(b,1),kind=b[m],start=end(b,m+1,enc===1||enc===2),art=image(b.subarray(start));if(art&&(!o.art||kind===3))o.art=art}
 }return o}
 function flac(a){let p=4,o={};while(p+4<=a.length){const last=a[p]&128,t=a[p]&127,n=be(a,p+1,3);p+=4;if(p+n>a.length)break;
 if(t===6&&n>32){const b=a.subarray(p,p+n);let j=4;let m=be(b,j);j+=4+m;if(j+4<=b.length){let d=be(b,j);j+=4+d+16;if(j+4<=b.length){const len=be(b,j);j+=4;const art=image(b.subarray(j,j+len));if(art&&(!o.art||be(b,0)===3))o.art=art}}}
 if(t===4){try{const b=a.subarray(p,p+n),dv=new DataView(b.buffer,b.byteOffset,b.byteLength);let j=4+dv.getUint32(0,true),count=dv.getUint32(j,true);j+=4;for(let i=0;i<Math.min(count,1000)&&j+4<=b.length;i++){const len=dv.getUint32(j,true);j+=4;const val=utf8.decode(b.subarray(j,j+len));j+=len;if(/^ARTIST=/i.test(val))o.artist=val.slice(7,507);if(/^ALBUM=/i.test(val))o.album=val.slice(6,506)}}catch{}}
 p+=n;if(last)break}return o}
 function mp4(a){const o={};for(let p=4;p+16<a.length;p++){if(a[p]!==99&&a[p]!==169&&a[p]!==97)continue;const tag=ascii(a,p,4);if(!['covr','©ART','aART','©alb'].includes(tag))continue;const size=be(a,p-4),limit=p-4+size;if(size<24||limit>a.length)continue;for(let j=p+8;j+12<=limit;j++){if(ascii(a,j,4)!=='data')continue;const n=be(a,j-4),start=j+12;if(n<16||j-4+n>limit)continue;const data=a.subarray(start,j-4+n);if(tag==='covr'){const art=image(data);if(art)o.art=art}else{const value=utf8.decode(data).replace(/\0/g,'').trim().slice(0,500);if(tag==='©alb')o.album=value;else if(tag==='©ART'||!o.artist)o.artist=value}break}}return o}
 return {async read(blob){if(!blob?.size)return {};try{const head=new Uint8Array(await blob.slice(0,16).arrayBuffer());if(ascii(head,0,3)==='ID3'){const n=Math.min(blob.size,10+sync(head,6),24*1024*1024);return id3(new Uint8Array(await blob.slice(0,n).arrayBuffer()))}if(ascii(head,0,4)==='fLaC')return flac(new Uint8Array(await blob.slice(0,24*1024*1024).arrayBuffer()));if(ascii(head,4,4)==='ftyp'){let a=new Uint8Array(await blob.slice(0,Math.min(blob.size,16*1024*1024)).arrayBuffer()),o=mp4(a);if((!o.art||!o.artist||!o.album)&&blob.size>a.length)o={...mp4(new Uint8Array(await blob.slice(-16*1024*1024).arrayBuffer())),...o};return o}}catch{}return {}}};
})();
