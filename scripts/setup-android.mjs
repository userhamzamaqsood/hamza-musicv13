import {existsSync,mkdirSync,cpSync,readFileSync,writeFileSync,rmSync,readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {minify} from 'terser';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
process.chdir(root);
const npx=process.platform==='win32'?'npx.cmd':'npx';
const read=f=>readFileSync(f,'utf8'),write=(f,s)=>writeFileSync(f,s);
function cap(...args){execFileSync(npx,['cap',...args],{stdio:'inherit',shell:process.platform==='win32'})}
if(!existsSync('android/app/src/main/AndroidManifest.xml'))cap('add','android');
const base='android/app/src/main';
mkdirSync('www/vendor',{recursive:true});
cpSync('node_modules/lamejs/lame.min.js','www/vendor/lame.min.js');
cpSync('node_modules/lamejs/LICENSE','www/vendor/lame-LICENSE.txt');
cpSync('node_modules/lamejs/src/main/java/COPYING','www/vendor/lame-COPYING.txt');
cpSync('node_modules/lamejs/src/main/java/LICENSE','www/vendor/lame-FULL-LICENSE.txt');
mkdirSync(base+'/java/com/loopbox/player',{recursive:true});
cpSync('native/android/java/com/loopbox/player',base+'/java/com/loopbox/player',{recursive:true});
cpSync('native/android/res',base+'/res',{recursive:true});
const themes=['lime','midnight','amoled','purple','ocean','forest','sunset','rose','light'];
const aliases=themes.map(theme=>`<activity-alias android:name="com.loopbox.player.Launcher_${theme}" android:targetActivity=".MainActivity" android:label="@string/app_name" android:enabled="${theme==='lime'}" android:exported="true" android:icon="@drawable/listener_icon_${theme}">
        <intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter>
      </activity-alias>`).join('\n');
write(base+'/AndroidManifest.xml',`<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android" xmlns:tools="http://schemas.android.com/tools">
  <uses-permission android:name="android.permission.POST_NOTIFICATIONS"/>
  <uses-permission android:name="android.permission.FOREGROUND_SERVICE"/>
  <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK"/>
  <uses-permission android:name="android.permission.READ_MEDIA_AUDIO"/>
  <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32"/>
  <uses-permission android:name="android.permission.READ_PHONE_STATE"/>
  <!-- Capacitor runs a local WebView origin. The application has no remote download code. -->
  <uses-permission android:name="android.permission.INTERNET"/>
  <application android:allowBackup="false" android:usesCleartextTraffic="false" android:label="@string/app_name" android:icon="@drawable/listener_icon_lime" android:roundIcon="@drawable/listener_icon_lime" android:supportsRtl="true" android:theme="@style/AppTheme">
    <activity android:name=".MainActivity" android:configChanges="orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode|navigation" android:label="@string/title_activity_main" android:theme="@style/AppTheme.NoActionBarLaunch" android:launchMode="singleTask" android:exported="true">
      <intent-filter><action android:name="android.intent.action.VIEW"/><category android:name="android.intent.category.DEFAULT"/><data android:mimeType="application/x-hamza-music"/></intent-filter>
      <intent-filter><action android:name="android.intent.action.SEND"/><category android:name="android.intent.category.DEFAULT"/><data android:mimeType="application/x-hamza-music"/></intent-filter>
      <intent-filter><action android:name="android.intent.action.VIEW"/><category android:name="android.intent.category.DEFAULT"/><data android:scheme="content" android:host="*" android:pathPattern=".*\\\\.hamzamusic" android:mimeType="application/octet-stream"/></intent-filter>
      <intent-filter><action android:name="android.intent.action.SEND"/><action android:name="android.intent.action.SEND_MULTIPLE"/><action android:name="android.intent.action.VIEW"/><category android:name="android.intent.category.DEFAULT"/><data android:mimeType="audio/*"/></intent-filter>
      <intent-filter><action android:name="android.intent.action.SEND"/><category android:name="android.intent.category.DEFAULT"/><data android:mimeType="video/*"/></intent-filter>
    </activity>
    ${aliases}
    <service android:name="com.loopbox.player.MusicSessionService" android:exported="false" android:foregroundServiceType="mediaPlayback" android:stopWithTask="false"/>
    <provider android:name="com.loopbox.player.HamzaFileProvider" android:authorities="${'com.loopbox.player'}.hamzamusic.files" android:exported="false" android:grantUriPermissions="true">
      <meta-data android:name="android.support.FILE_PROVIDER_PATHS" android:resource="@xml/hamza_share_paths"/>
    </provider>
  </application>
</manifest>
`);
const strings=base+'/res/values/strings.xml';
write(strings,read(strings).replace(/(<string name="(?:app_name|title_activity_main)">)[^<]*(<\/string>)/g,'$1Music Listener$2'));
const styles=base+'/res/values/styles.xml';
write(styles,read(styles).replace(/<item name="android:background">@drawable\/splash<\/item>/,'<item name="windowSplashScreenBackground">#172316</item>\n        <item name="windowSplashScreenAnimatedIcon">@drawable/listener_icon_lime</item>\n        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>'));
const v='android/variables.gradle';write(v,read(v).replace(/compileSdkVersion\s*=\s*\d+/,'compileSdkVersion = 36').replace(/targetSdkVersion\s*=\s*\d+/,'targetSdkVersion = 36'));
for(const file of ['android/build.gradle','node_modules/@capacitor/android/capacitor/build.gradle']){
 write(file,read(file).replace(/com.android.tools.build:gradle:8\.7\.2/g,'com.android.tools.build:gradle:8.10.1'));
}
const build='android/app/build.gradle';
let g=read(build).replace(/versionCode\s+\d+/,'versionCode 13').replace(/versionName\s+"[^"]+"/,'versionName "13.0.0"')
 .replace('minifyEnabled false','minifyEnabled true\n            shrinkResources true')
 .replace("getDefaultProguardFile('proguard-android.txt')","getDefaultProguardFile('proguard-android-optimize.txt')");
if(!g.includes('LISTENER_KEYSTORE')){
 g=g.replace('    buildTypes {',`    signingConfigs {
        release {
            if (System.getenv("LISTENER_KEYSTORE")) {
                storeFile file(System.getenv("LISTENER_KEYSTORE"))
                storePassword System.getenv("LISTENER_STORE_PASSWORD")
                keyAlias System.getenv("LISTENER_KEY_ALIAS")
                keyPassword System.getenv("LISTENER_KEY_PASSWORD")
            }
        }
    }
    buildTypes {`).replace('        release {\n            minifyEnabled true','        release {\n            if (System.getenv("LISTENER_KEYSTORE")) signingConfig signingConfigs.release\n            minifyEnabled true');
}
write(build,g);
const rules='android/app/proguard-rules.pro';
write(rules,`# Capacitor calls these plugin methods and callbacks by name.
-keepattributes *Annotation*, Signature, InnerClasses, EnclosingMethod
-keep @com.getcapacitor.annotation.CapacitorPlugin class * {
    @com.getcapacitor.PluginMethod public <methods>;
    @com.getcapacitor.annotation.ActivityCallback <methods>;
    @com.getcapacitor.annotation.PermissionCallback <methods>;
}
-keepclassmembers class * extends com.getcapacitor.Plugin {
    @com.getcapacitor.PluginMethod public <methods>;
    @com.getcapacitor.annotation.ActivityCallback <methods>;
    @com.getcapacitor.annotation.PermissionCallback <methods>;
}
# Preserve native bridge members and callback signatures in release builds.
-keep class com.getcapacitor.** { *; }
-keep class com.loopbox.player.** { *; }
-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }
`);
cap('sync','android');
const cordovaGradle='android/capacitor-cordova-android-plugins/build.gradle';if(existsSync(cordovaGradle))write(cordovaGradle,read(cordovaGradle).replace(/com.android.tools.build:gradle:8\.7\.2/g,'com.android.tools.build:gradle:8.10.1'));
// Minify ONLY the generated web assets. Editable source and tests remain intact.
const output=base+'/assets/public';
const options={compress:{passes:1},mangle:{toplevel:false},format:{comments:/@license|@preserve|^!/i}};
for(const file of readdirSync(output).filter(x=>x.endsWith('.js'))){
 const dest=output+'/'+file;const raw=read(dest);if(!raw.trim())continue;const result=await minify(raw,options);if(typeof result.code!=='string')throw Error('Minification failed: '+file);write(dest,result.code);
}
const html=output+'/index.html';let source=read(html);const inline=source.match(/<script>([\s\S]*?)<\/script>/);
if(!inline)throw Error('Missing player script');
const result=await minify(inline[1],options);if(!result.code)throw Error('Minification failed');
write(output+'/listener-app.js',result.code);
source=source.replace(inline[0],'<script src="listener-app.js"></script>');
write(html,source);
console.log('Music Listener Android setup complete. Minified assets and release shrinker enabled.');
