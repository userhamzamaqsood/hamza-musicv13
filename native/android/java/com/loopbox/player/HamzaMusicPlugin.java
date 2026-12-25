package com.loopbox.player;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.ContentUris;
import android.database.Cursor;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import java.security.MessageDigest;
import java.util.ArrayDeque;
import java.util.ArrayList;
import com.getcapacitor.JSArray;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.util.Base64;
import android.telephony.TelephonyManager;
import android.telephony.TelephonyCallback;
import android.telephony.PhoneStateListener;
import android.annotation.TargetApi;
import com.getcapacitor.PermissionState;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;

@CapacitorPlugin(name = "HamzaMusic", permissions = {@Permission(alias = "callState", strings = {Manifest.permission.READ_PHONE_STATE}), @Permission(alias="audio33", strings={Manifest.permission.READ_MEDIA_AUDIO}), @Permission(alias="audioLegacy", strings={Manifest.permission.READ_EXTERNAL_STORAGE})})
public class HamzaMusicPlugin extends Plugin {
    static volatile HamzaMusicPlugin active;
    private final ArrayDeque<Uri> pending = new ArrayDeque<>();
    private InputStream deviceInput;
    private String exportType="application/x-hamza-music";
    private final Object deviceLock=new Object();
    private InputStream incoming;
    private File export;
    private OutputStream outgoing;
    private final Object ioLock = new Object();
    private TelephonyManager telephony;
    private PhoneStateListener oldCallListener;
    private Object modernCallListener;
    private boolean callMonitoring = false;

    @PluginMethod public void setCallResume(PluginCall call) {
        boolean enable = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        if (!enable) { getActivity().runOnUiThread(() -> { stopCallMonitor(); resolveCallMonitor(call, false); }); return; }
        if (getPermissionState("callState") != PermissionState.GRANTED) {
            if (Boolean.TRUE.equals(call.getBoolean("request", false))) requestPermissionForAlias("callState", call, "callPermissionResult");
            else resolveCallMonitor(call, false);
            return;
        }
        startCallMonitor(call);
    }
    @PermissionCallback private void callPermissionResult(PluginCall call) {
        if (getPermissionState("callState") == PermissionState.GRANTED) startCallMonitor(call);
        else resolveCallMonitor(call, false);
    }
    private void resolveCallMonitor(PluginCall call, boolean enabled) {
        JSObject result = new JSObject(); result.put("enabled", enabled); call.resolve(result);
    }
    private void startCallMonitor(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try {
                if (callMonitoring) { resolveCallMonitor(call, true); return; }
                telephony = (TelephonyManager)getContext().getSystemService(android.content.Context.TELEPHONY_SERVICE);
                if (telephony == null || !getContext().getPackageManager().hasSystemFeature(PackageManager.FEATURE_TELEPHONY)) {
                    resolveCallMonitor(call, false); return;
                }
                callMonitoring = true;
                if (Build.VERSION.SDK_INT >= 31) registerModernCallListener();
                else {
                    oldCallListener = new PhoneStateListener() {
                        @Override public void onCallStateChanged(int state, String ignoredNumber) { forwardCallState(state); }
                    };
                    telephony.listen(oldCallListener, PhoneStateListener.LISTEN_CALL_STATE);
                }
                resolveCallMonitor(call, true);
            } catch (Exception e) { stopCallMonitor(); call.reject("Unable to monitor call state", e); }
        });
    }
    @TargetApi(31) private void registerModernCallListener() {
        class Calls extends TelephonyCallback implements TelephonyCallback.CallStateListener {
            @Override public void onCallStateChanged(int state) { forwardCallState(state); }
        }
        Calls callback = new Calls();
        modernCallListener = callback;
        telephony.registerTelephonyCallback(getActivity().getMainExecutor(), callback);
    }
    @TargetApi(31) private void unregisterModernCallListener() {
        if (modernCallListener != null && telephony != null)
            telephony.unregisterTelephonyCallback((TelephonyCallback)modernCallListener);
    }
    private void stopCallMonitor() {
        callMonitoring = false;
        try {
            if (Build.VERSION.SDK_INT >= 31) unregisterModernCallListener();
            else if (oldCallListener != null && telephony != null) telephony.listen(oldCallListener, PhoneStateListener.LISTEN_NONE);
        } catch (Exception ignored) {}
        oldCallListener = null; modernCallListener = null; telephony = null;
    }
    private void forwardCallState(int state) {
        if (!callMonitoring) return;
        if (state == TelephonyManager.CALL_STATE_IDLE) action("callidle", -1);
        else if (state == TelephonyManager.CALL_STATE_RINGING || state == TelephonyManager.CALL_STATE_OFFHOOK) action("callbusy", -1);
    }
    @Override protected void handleOnDestroy() {
        stopCallMonitor();
        synchronized(deviceLock){closeDevice();}
        synchronized(ioLock){closeInput();cleanupExport();}
        if (active == this) active = null;
        super.handleOnDestroy();
    }

    @Override public void load() {
        active = this;
        capture(getActivity().getIntent());
    }

    @Override protected void handleOnNewIntent(Intent intent) { capture(intent); }

    private void capture(Intent intent) {
        if (intent == null) return;
        if (intent.getType()!=null && (intent.getType().startsWith("video/") || intent.getType().equals("text/plain") || intent.getType().equals("text/uri-list"))) return;
        ArrayList<Uri> uris = new ArrayList<>();
        if (Intent.ACTION_VIEW.equals(intent.getAction()) && intent.getData()!=null) uris.add(intent.getData());
        else if (Intent.ACTION_SEND.equals(intent.getAction())) {
            Uri uri=Build.VERSION.SDK_INT>=33?intent.getParcelableExtra(Intent.EXTRA_STREAM,Uri.class):intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if(uri!=null)uris.add(uri);
        } else if(Intent.ACTION_SEND_MULTIPLE.equals(intent.getAction())){
            ArrayList<Uri> items=Build.VERSION.SDK_INT>=33?intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM,Uri.class):intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if(items!=null)uris.addAll(items);
        }
        if (!uris.isEmpty()) {
            synchronized (ioLock) { for(Uri uri:uris)if(uri!=null&&"content".equals(uri.getScheme())&&uri.getAuthority()!=null&&!uri.getAuthority().startsWith(getContext().getPackageName()+".")){if(pending.size()>=64)break;pending.add(uri);} }
            notifyListeners("incomingBackup", new JSObject(), true);
        }
    }

    private String devicePermission(){return Build.VERSION.SDK_INT>=33?"audio33":"audioLegacy";}
    @PluginMethod public void listDeviceAudio(PluginCall call){
        if(getPermissionState(devicePermission())!=PermissionState.GRANTED){
            getActivity().runOnUiThread(() -> {try{requestPermissionForAlias(devicePermission(),call,"devicePermissionResult");}catch(Exception e){call.reject("Audio permission unavailable",e);}});return;
        }
        queryDeviceAudio(call);
    }
    @PermissionCallback private void devicePermissionResult(PluginCall call){
        if(getPermissionState(devicePermission())==PermissionState.GRANTED)queryDeviceAudio(call);
        else {JSObject r=new JSObject();r.put("granted",false);call.resolve(r);}
    }
    private void queryDeviceAudio(PluginCall call){
        new Thread(() -> {try {
            JSArray files=new JSArray();
            Uri collection=MediaStore.Audio.Media.EXTERNAL_CONTENT_URI;
            String[] cols={MediaStore.Audio.Media._ID,MediaStore.Audio.Media.DISPLAY_NAME,MediaStore.Audio.Media.SIZE,MediaStore.Audio.Media.MIME_TYPE,MediaStore.Audio.Media.DATE_ADDED,MediaStore.Audio.Media.DATE_MODIFIED};
            try(Cursor c=getContext().getContentResolver().query(collection,cols,null,null,MediaStore.Audio.Media.DATE_ADDED+" DESC, "+MediaStore.Audio.Media._ID+" DESC")){
                if(c!=null)while(c.moveToNext() && files.length()<1000){
                    long size=c.getLong(2); if(size<=0)continue;
                    JSObject row=new JSObject();row.put("id",String.valueOf(c.getLong(0)));row.put("name",c.getString(1));row.put("size",size);row.put("type",c.getString(3));row.put("date",Math.max(c.getLong(4),c.getLong(5))*1000L);files.put(row);
                }
            }
            JSObject result=new JSObject();result.put("granted",true);result.put("files",files);call.resolve(result);
        }catch(Exception e){call.reject("Cannot scan device audio",e);}}, "listener-audio-scan").start();
    }
    private Uri audioUri(PluginCall call){return ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,Long.parseLong(call.getString("id","-1")));}
    @PluginMethod public void hashDeviceAudio(PluginCall call){
        new Thread(() -> {try(InputStream in=getContext().getContentResolver().openInputStream(audioUri(call))){
            if(in==null)throw new IOException("File unavailable");
            MessageDigest hash=MessageDigest.getInstance("SHA-256");byte[] bytes=new byte[128*1024];int n;
            while((n=in.read(bytes))!=-1)if(n>0)hash.update(bytes,0,n);
            StringBuilder hex=new StringBuilder();for(byte x:hash.digest())hex.append(String.format(java.util.Locale.ROOT,"%02x",x&255));
            JSObject result=new JSObject();result.put("hash",hex.toString());call.resolve(result);
        }catch(Exception e){call.reject("Cannot compare audio",e);}}, "hamza-audio-hash").start();
    }
    @PluginMethod public void openDeviceAudio(PluginCall call){synchronized(deviceLock){try{closeDevice();deviceInput=getContext().getContentResolver().openInputStream(audioUri(call));if(deviceInput==null)throw new IOException("File unavailable");call.resolve();}catch(Exception e){call.reject("Cannot open audio",e);}}}
    @PluginMethod public void readDeviceAudio(PluginCall call){synchronized(deviceLock){try{if(deviceInput==null)throw new IOException("File not open");byte[] bytes=new byte[128*1024];int n=deviceInput.read(bytes);JSObject r=new JSObject();r.put("done",n<0);if(n>0)r.put("data",Base64.encodeToString(bytes,0,n,Base64.NO_WRAP));call.resolve(r);}catch(Exception e){call.reject("Cannot read audio",e);}}}
    private void closeDevice(){try{if(deviceInput!=null)deviceInput.close();}catch(IOException ignored){}deviceInput=null;}
    @PluginMethod public void closeDeviceAudio(PluginCall call){synchronized(deviceLock){closeDevice();call.resolve();}}
    private String displayName(Uri uri){try(Cursor c=getContext().getContentResolver().query(uri,new String[]{OpenableColumns.DISPLAY_NAME},null,null,null)){if(c!=null&&c.moveToFirst())return c.getString(0);}catch(Exception ignored){}return "Shared audio";}
    static void action(String action, double position) {
        HamzaMusicPlugin p = active;
        if (p == null) return;
        JSObject data = new JSObject();
        data.put("action", action);
        if (position >= 0) data.put("seekTime", position);
        p.getActivity().runOnUiThread(() -> {
            if (p.getBridge() != null && p.getBridge().getWebView() != null) {
                p.getBridge().getWebView().evaluateJavascript(
                    "window.Native && window.Native.dispatchMediaAction(" + data.toString() + ")", null);
            }
        });
    }

    @PluginMethod public void askNotification(PluginCall call) {
        Activity a = getActivity();
        if (Build.VERSION.SDK_INT >= 33 && a.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            a.runOnUiThread(() -> a.requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 9401));
        }
        call.resolve();
    }

    @PluginMethod public void metadata(PluginCall call) {
        if(MusicSessionService.taskClosed){call.resolve();return;}
        MusicSessionService.title = call.getString("title", "Music Listener");
        MusicSessionService.artist = call.getString("artist", "Music Listener");
        MusicSessionService.album = call.getString("album", "My library");
        MusicSessionService.artworkToken=call.getString("artworkToken","");
        MusicSessionService.artwork=null;
        String id=call.getString("trackId","");
        if(!id.equals(MusicSessionService.trackId)){MusicSessionService.duration=0;MusicSessionService.pos=0;MusicSessionService.trackId=id;}
        MusicSessionService.refresh();
        call.resolve();
    }

    @PluginMethod public void artwork(PluginCall call){
        try{
            String token=call.getString("token","");String data=call.getString("data","");
            if(!token.equals(MusicSessionService.artworkToken)||data.length()>700000){call.resolve();return;}
            byte[] bytes=Base64.decode(data,Base64.DEFAULT);
            BitmapFactory.Options opts=new BitmapFactory.Options();opts.inJustDecodeBounds=true;BitmapFactory.decodeByteArray(bytes,0,bytes.length,opts);
            if(opts.outWidth<=0||opts.outHeight<=0){call.resolve();return;}
            opts.inSampleSize=1;while(Math.max(opts.outWidth,opts.outHeight)/opts.inSampleSize>512)opts.inSampleSize*=2;
            opts.inJustDecodeBounds=false;Bitmap cover=BitmapFactory.decodeByteArray(bytes,0,bytes.length,opts);
            if(token.equals(MusicSessionService.artworkToken)){MusicSessionService.artwork=cover;MusicSessionService.refresh();}call.resolve();
        }catch(Exception e){call.reject("Cannot decode artwork",e);}
    }

    @PluginMethod public void playback(PluginCall call) {
        String state = call.getString("playbackState", "none");
        if(MusicSessionService.taskClosed){call.resolve();return;}
        MusicSessionService.playing = "playing".equals(state);
        if ("none".equals(state)) {
            MusicSessionService.artworkToken="";MusicSessionService.artwork=null;MusicSessionService.trackId="";
            getContext().stopService(new Intent(getContext(), MusicSessionService.class));
        } else if (MusicSessionService.playing && MusicSessionService.instance == null) {
            try {
                Intent i = new Intent(getContext(), MusicSessionService.class);
                if (Build.VERSION.SDK_INT >= 26) getContext().startForegroundService(i);
                else getContext().startService(i);
            } catch (Exception e) { call.reject("Cannot start media notification", e); return; }
        } else MusicSessionService.refresh();
        call.resolve();
    }

    @PluginMethod public void position(PluginCall call) {
        MusicSessionService.duration = Math.max(0, (long)(call.getDouble("duration", 0d)*1000));
        MusicSessionService.pos = Math.max(0, (long)(call.getDouble("position", 0d)*1000));
        MusicSessionService.rate = call.getDouble("playbackRate", 1d).floatValue();
        MusicSessionService.refreshPosition();
        call.resolve();
    }

    @PluginMethod public void beginBackup(PluginCall call) {
        synchronized(ioLock) {
            try {
                cleanupExport();
                File dir = new File(getContext().getCacheDir(), "music-shares");
                if (!dir.exists() && !dir.mkdirs()) throw new IOException("Cannot create share folder");
                File[] old = dir.listFiles();
                if (old != null) for (File f : old) if (System.currentTimeMillis()-f.lastModified()>86400000L) {if(f.isDirectory()){File[] children=f.listFiles();if(children!=null)for(File child:children)child.delete();}f.delete();}
                exportType=call.getString("type","application/x-hamza-music");
                String name=call.getString("name","Music-Listener.hamzamusic").replaceAll("[^\\p{L}\\p{N} ._()-]", "_").trim();
                if(name.isEmpty()||name.equals(".")||name.equals(".."))name="Music-Listener";
                if(name.getBytes(java.nio.charset.StandardCharsets.UTF_8).length>220 && name.length()>65)name=name.substring(0,Math.min(45,name.length()-20))+name.substring(name.length()-20);
                File unique=new File(dir,java.util.UUID.randomUUID().toString());if(!unique.mkdirs())throw new IOException("Cannot create export directory");
                export=new File(unique,name);
                outgoing = new BufferedOutputStream(new FileOutputStream(export));
                call.resolve();
            } catch (Exception e) { call.reject("Cannot create backup", e); }
        }
    }
    @PluginMethod public void appendBackup(PluginCall call) {
        synchronized(ioLock) {
            try {
                if (outgoing == null) throw new IOException("Backup not started");
                outgoing.write(Base64.decode(call.getString("data",""), Base64.DEFAULT));
                call.resolve();
            } catch (Exception e) { call.reject("Cannot write backup",e); }
        }
    }
    @PluginMethod public void shareBackup(PluginCall call) {
        synchronized(ioLock) {
            try {
                if (outgoing == null || export == null) throw new IOException("Backup not started");
                outgoing.close(); outgoing = null;
                Uri uri = FileProvider.getUriForFile(getContext(),getContext().getPackageName()+".hamzamusic.files",export);
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType(exportType);
                send.putExtra(Intent.EXTRA_STREAM,uri);
                send.setClipData(android.content.ClipData.newRawUri("Music Listener backup",uri));
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                getActivity().runOnUiThread(() -> getActivity().startActivity(Intent.createChooser(send,"Share music")));
                export = null; // keep cached file available to receiving app
                call.resolve();
            } catch (Exception e) { call.reject("Cannot share backup",e); }
        }
    }
    private void cleanupExport() { try { if(outgoing!=null)outgoing.close(); }catch(IOException ignored){} outgoing=null;if(export!=null)export.delete();export=null; }
    @PluginMethod public void abortBackup(PluginCall call) { synchronized(ioLock){cleanupExport();call.resolve();} }
    @PluginMethod public void openIncoming(PluginCall call) {
        synchronized(ioLock) {
            try {
                closeInput();
                JSObject result = new JSObject();
                Uri uri=pending.poll();result.put("available",uri!=null);
                if(uri!=null){result.put("name",displayName(uri));String type=getContext().getContentResolver().getType(uri);result.put("type",type==null?"application/octet-stream":type);incoming=getContext().getContentResolver().openInputStream(uri);if(incoming==null)throw new IOException("File unavailable");}
                call.resolve(result);
            } catch(Exception e){call.reject("Cannot open backup",e);}
        }
    }
    @PluginMethod public void readIncoming(PluginCall call) {
        synchronized(ioLock) {
            try {
                if(incoming==null)throw new IOException("File not open");
                byte[] data=new byte[512*1024];int n=incoming.read(data);
                JSObject result=new JSObject();result.put("done",n<0);
                if(n>0)result.put("data",Base64.encodeToString(data,0,n,Base64.NO_WRAP));
                call.resolve(result);
            } catch(Exception e){call.reject("Cannot read backup",e);}
        }
    }
    private void closeInput(){try{if(incoming!=null)incoming.close();}catch(IOException ignored){}incoming=null;}
    @PluginMethod public void closeIncoming(PluginCall call){synchronized(ioLock){closeInput();call.resolve();}}
}
