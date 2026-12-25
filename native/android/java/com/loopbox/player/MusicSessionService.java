package com.loopbox.player;

import android.app.*;
import android.graphics.Bitmap;
import android.content.Intent;
import android.media.MediaMetadata;
import android.media.AudioAttributes;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.*;
import android.content.Context;

/** Android media notification: native callbacks are forwarded to the single WebView audio player. */
public class MusicSessionService extends Service {
    static volatile MusicSessionService instance;
    static volatile boolean playing;
    static volatile boolean taskClosed;
    static volatile String title="Music Listener",artist="Music Listener",album="My library";
    static volatile long duration,pos;
    static volatile Bitmap artwork;
    static volatile String artworkToken="",trackId="";
    static volatile float rate=1;
    private static final String CHANNEL="hamza_playback";
    private static final int ID=724;
    private MediaSession session;
    private boolean foreground;
    private long publishedDuration=-1;
    private Bitmap publishedArtwork;
    private String publishedTitle="", publishedArtist="", publishedAlbum="";

    /** Called when the user dismisses the app task, not when they press Home. */
    static void closeTask(Context context){
        taskClosed=true;playing=false;artwork=null;artworkToken="";trackId="";duration=0;pos=0;
        MusicSessionService s=instance;
        if(s!=null){
            if(s.session!=null){s.session.setPlaybackState(new PlaybackState.Builder().setState(PlaybackState.STATE_STOPPED,0,0).build());s.session.setMetadata(null);s.session.setActive(false);}
            s.stopForeground(true);
        }
        context.stopService(new Intent(context,MusicSessionService.class));
        NotificationManager manager=(NotificationManager)context.getSystemService(Context.NOTIFICATION_SERVICE);
        if(manager!=null)manager.cancel(ID);
    }
    @Override public void onTaskRemoved(Intent rootIntent){
        HamzaMusicPlugin.action("taskremoved",-1);
        closeTask(this);
        super.onTaskRemoved(rootIntent);
    }
    static void refresh(){ MusicSessionService s=instance;if(s!=null)new Handler(Looper.getMainLooper()).post(s::update); }
    static void refreshPosition(){MusicSessionService s=instance;if(s!=null)new Handler(Looper.getMainLooper()).post(s::publishState);}

    @Override public void onCreate(){
        super.onCreate();instance=this;
        if(Build.VERSION.SDK_INT>=26){
            NotificationChannel c=new NotificationChannel(CHANNEL,"Music playback",NotificationManager.IMPORTANCE_LOW);
            c.setDescription("Playback and lock-screen controls");
            getSystemService(NotificationManager.class).createNotificationChannel(c);
        }
        session=new MediaSession(this,"HamzaMusic");
        session.setFlags(MediaSession.FLAG_HANDLES_MEDIA_BUTTONS|MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS);
        session.setCallback(new MediaSession.Callback(){
            @Override public void onPlay(){send("play");}
            @Override public void onPause(){send("pause");}
            @Override public void onStop(){send("stop");}
            @Override public void onSkipToNext(){send("nexttrack");}
            @Override public void onSkipToPrevious(){send("previoustrack");}
            @Override public void onFastForward(){send("seekforward");}
            @Override public void onRewind(){send("seekbackward");}
            @Override public void onSeekTo(long position){HamzaMusicPlugin.action("seekto",position/1000d);}
        });
        session.setPlaybackToLocal(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
        session.setActive(true);
    }

    private void send(String a){HamzaMusicPlugin.action(a,-1);}

    @Override public int onStartCommand(Intent intent,int flags,int id){
        if(taskClosed){stopSelf();return START_NOT_STICKY;}
        if(intent!=null&&intent.getAction()!=null){String action=intent.getAction();if(action.startsWith("hamza."))send(action.substring(6));}
        update();
        return START_NOT_STICKY;
    }

    private PendingIntent control(String action,int code){
        Intent i=new Intent(this,MusicSessionService.class).setAction("hamza."+action);
        return PendingIntent.getService(this,code,i,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
    }
    private void publishState(){
        if(session==null||taskClosed)return;
        if(duration!=publishedDuration||!title.equals(publishedTitle)||!artist.equals(publishedArtist)||!album.equals(publishedAlbum)||artwork!=publishedArtwork){
            MediaMetadata.Builder metadata=new MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE,title)
                .putString(MediaMetadata.METADATA_KEY_ARTIST,artist).putString(MediaMetadata.METADATA_KEY_ALBUM,album)
                .putLong(MediaMetadata.METADATA_KEY_DURATION,duration);
            Bitmap cover=artwork;
            if(cover!=null)metadata.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART,cover).putBitmap(MediaMetadata.METADATA_KEY_ART,cover).putBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON,cover);
            session.setMetadata(metadata.build());publishedArtwork=cover;
            publishedDuration=duration;publishedTitle=title;publishedArtist=artist;publishedAlbum=album;
        }
        session.setPlaybackState(new PlaybackState.Builder().setActions(PlaybackState.ACTION_PLAY|PlaybackState.ACTION_PAUSE|
            PlaybackState.ACTION_PLAY_PAUSE|PlaybackState.ACTION_SKIP_TO_NEXT|PlaybackState.ACTION_SKIP_TO_PREVIOUS|
            PlaybackState.ACTION_SEEK_TO|PlaybackState.ACTION_FAST_FORWARD|PlaybackState.ACTION_REWIND|PlaybackState.ACTION_STOP)
            .setState(playing?PlaybackState.STATE_PLAYING:PlaybackState.STATE_PAUSED,Math.max(0,pos),playing?rate:0f,SystemClock.elapsedRealtime()).build());
    }

    private void update(){
        if(session==null||taskClosed)return;
        publishState();
        Intent launch=new Intent(this,MainActivity.class);
        if(launch!=null)launch.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent open=launch==null?null:PendingIntent.getActivity(this,0,launch,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        if(open!=null)session.setSessionActivity(open);
        Notification.Builder b=Build.VERSION.SDK_INT>=26?new Notification.Builder(this,CHANNEL):new Notification.Builder(this);
        b.setSmallIcon(R.drawable.hamza_notification).setContentTitle(title).setContentText(artist)
            .setContentIntent(open).setVisibility(Notification.VISIBILITY_PUBLIC).setOnlyAlertOnce(true)
            .setOngoing(playing).setShowWhen(false).setCategory(Notification.CATEGORY_TRANSPORT)
            .addAction(new Notification.Action.Builder(android.R.drawable.ic_media_previous,"Previous",control("previoustrack",1)).build())
            .addAction(new Notification.Action.Builder(playing?android.R.drawable.ic_media_pause:android.R.drawable.ic_media_play,playing?"Pause":"Play",control(playing?"pause":"play",2)).build())
            .addAction(new Notification.Action.Builder(android.R.drawable.ic_media_next,"Next",control("nexttrack",3)).build())
            .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0,1,2));
        if(artwork!=null)b.setLargeIcon(artwork);
        Notification n=b.build();
        if(!foreground){
            startForeground(ID,n);foreground=true;
        }else getSystemService(NotificationManager.class).notify(ID,n);
    }
    @Override public void onDestroy(){
        if(instance==this)instance=null;
        if(session!=null){session.setActive(false);session.release();session=null;}
        stopForeground(true);NotificationManager manager=(NotificationManager)getSystemService(Context.NOTIFICATION_SERVICE);if(manager!=null)manager.cancel(ID);super.onDestroy();
    }
    @Override public IBinder onBind(Intent intent){return null;}
}
