import {mkdirSync,writeFileSync} from 'node:fs';
const colors={lime:['#AFF25E','#132019'],midnight:['#83F0D4','#16243A'],amoled:['#E5F6EF','#101010'],purple:['#DFB8FF','#291C3D'],ocean:['#61DFFF','#10384C'],forest:['#A7E681','#163428'],sunset:['#FFBA79','#40221E'],rose:['#FFB5DA','#3B2337'],light:['#DCE9FF','#245ECC']};
const base='native/android/res/drawable',assets='www/assets';
mkdirSync(base,{recursive:true});mkdirSync(assets,{recursive:true});
const bg='M20,0 H80 Q100,0 100,20 V80 Q100,100 80,100 H20 Q0,100 0,80 V20 Q0,0 20,0 Z';
const arc='M25,50 V43 A25,25 0 0 1 75,43 V50';
const left='M20,48 Q20,43 25,43 H27 Q32,43 32,48 V64 Q32,70 26,70 Q19,70 19,64 Z';
const right='M68,48 Q68,43 73,43 H75 Q81,43 81,48 V64 Q81,70 74,70 Q68,70 68,64 Z';
const smile='M41,57 Q50,68 59,57';
for(const [id,[back,ink]] of Object.entries(colors)){
 const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="'+back+'" d="'+bg+'"/><path fill="none" stroke="'+ink+'" stroke-width="5.8" stroke-linecap="round" d="'+arc+'"/><path fill="'+ink+'" d="'+left+' '+right+'"/><circle cx="41" cy="48" r="3.3" fill="'+ink+'"/><circle cx="59" cy="48" r="3.3" fill="'+ink+'"/><path fill="none" stroke="'+ink+'" stroke-width="3.8" stroke-linecap="round" d="'+smile+'"/></svg>';
 writeFileSync(assets+'/listener-'+id+'.svg',svg);
 const vec='<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="100" android:viewportHeight="100">\n'+
 '<path android:fillColor="'+back+'" android:pathData="'+bg+'"/>\n'+
 '<path android:strokeColor="'+ink+'" android:strokeWidth="5.8" android:strokeLineCap="round" android:pathData="'+arc+'"/>\n'+
 '<path android:fillColor="'+ink+'" android:pathData="'+left+' '+right+' M37.7,48 A3.3,3.3 0 1,0 44.3,48 A3.3,3.3 0 1,0 37.7,48 M55.7,48 A3.3,3.3 0 1,0 62.3,48 A3.3,3.3 0 1,0 55.7,48"/>\n'+
 '<path android:strokeColor="'+ink+'" android:strokeWidth="3.8" android:strokeLineCap="round" android:pathData="'+smile+'"/>\n</vector>';
 writeFileSync(base+'/listener_icon_'+id+'.xml',vec);
}
