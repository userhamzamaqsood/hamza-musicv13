import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const conf=JSON.parse(read('capacitor.config.json')),setup=read('scripts/setup-android.mjs'),ui=read('www/index.html'),css=read('www/listener.css'),native=read('native/android/java/com/loopbox/player/MainActivity.java'),theme=read('native/android/java/com/loopbox/player/ListenerThemePlugin.java'),workflow=read('.github/workflows/build-apk.yml');
assert.equal(conf.appName,'Music Listener');assert.equal(conf.appId,'com.loopbox.player');assert.equal(conf.android.webContentsDebuggingEnabled,false);assert.equal(conf.server.cleartext,false);
assert(ui.includes('id="convertTop"')&&ui.includes('id="aboutTop"')&&ui.includes('Muhammad Hamza Maqsood'));
for(const k of ['lime','midnight','amoled','purple','ocean','forest','sunset','rose','light']){
 assert(existsSync(new URL('../www/assets/listener-'+k+'.svg',import.meta.url)));assert(existsSync(new URL('../native/android/res/drawable/listener_icon_'+k+'.xml',import.meta.url)));assert(theme.includes('"'+k+'"'));
}
assert(css.includes('prefers-reduced-motion')&&css.includes('animation-play-state:running')&&css.includes('@keyframes listener-spin'));
assert(native.includes('setWebContentsDebuggingEnabled(false)')&&native.includes('setAllowFileAccess(false)')&&native.includes('MIXED_CONTENT_NEVER_ALLOW'));
assert(setup.includes('android:allowBackup="false"')&&setup.includes('android:usesCleartextTraffic="false"')&&setup.includes('minifyEnabled true')&&setup.includes('shrinkResources true'));
assert(setup.includes('targetSdkVersion = 36')&&setup.includes('minify(inline[1]')&&workflow.includes('bundleRelease')&&workflow.includes('apksigner" verify'));
assert(!ui.includes('app-icon.png')&&!ui.includes('direct HTTPS'));
console.log('PASS: release hardening, theme assets, app identity, reduced motion, target SDK and signing configuration.');

assert.equal(conf.android.adjustMarginsForEdgeToEdge,'auto');
assert(css.includes('grid-template-columns:repeat(3,minmax(0,1fr))')&&css.includes('max-height:calc(100dvh - 32px)'));
assert(setup.includes('-keep class com.getcapacitor.**')&&setup.includes('-keep class com.loopbox.player.**'));
assert(ui.includes("$('addTop').onclick=openSongFiles;"));
assert(!ui.split('function applyAppearance(){')[1].split('function showAppearance')[0].includes('syncLauncherTheme'));
for(const k of ['lime','midnight','amoled','purple','ocean','forest','sunset','rose','light'])assert(read('native/android/res/drawable-v26/listener_icon_'+k+'.xml').includes('<adaptive-icon'));
console.log('PASS: V12 insets, compact header, direct picker, deferred icon updates and adaptive icon resources.');

const service=read('native/android/java/com/loopbox/player/MusicSessionService.java'),plugin=read('native/android/java/com/loopbox/player/HamzaMusicPlugin.java');
assert(service.includes('onTaskRemoved(Intent rootIntent)')&&service.includes('closeTask(this)')&&service.includes('STATE_STOPPED')&&service.includes('manager.cancel(ID)'));assert(plugin.includes('if(MusicSessionService.taskClosed)'));assert(native.includes('MusicSessionService.taskClosed=false'));
assert(ui.includes('<section id="player" hidden>')&&css.includes('#player[hidden]{display:none!important}')&&ui.includes('lb_profile_v1'));
assert(!ui.includes('play(l.id,false,l.t||0)'));
console.log('PASS: task removal notification cleanup, cold-start visibility and local profile persistence.');
