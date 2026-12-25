package com.loopbox.player;

import android.content.*;
import android.app.Activity;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.annotation.ActivityCallback;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.*;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.nio.ByteBuffer;
import java.util.*;
import java.util.concurrent.*;

/** Imports local video files and extracts PCM using Android's codecs.
 * No site scraping, account cookies, playlist manifests or DRM handling. */
@CapacitorPlugin(name="HamzaConvert")
public class HamzaConvertPlugin extends Plugin {
    private static final long MAX_SOURCE=100L*1024*1024, MAX_PCM=220L*1024*1024;
    private static final long MAX_US=15L*60*1000000;
    private final ExecutorService executor=Executors.newSingleThreadExecutor();
    private final ArrayDeque<JSObject> shares=new ArrayDeque<>();
    private final LinkedHashSet<String> allowedMedia=new LinkedHashSet<>();
    private Intent lastIntent;
    private File source, pcm;
    private RandomAccessFile pcmInput;
    private Uri outputUri;
    private OutputStream output;
    private long written;
    private volatile boolean destroyed;

    @Override public void load() {
        File[] leftovers=getContext().getCacheDir().listFiles();
        if(leftovers!=null) for(File f:leftovers)
            if(f.getName().startsWith("hamza-convert-") && f.lastModified()<System.currentTimeMillis()-86400000L) f.delete();
        capture(getActivity().getIntent());
    }
    @Override protected void handleOnNewIntent(Intent intent){capture(intent);}
    private synchronized void capture(Intent intent){
        if(intent==null || intent==lastIntent || !Intent.ACTION_SEND.equals(intent.getAction()))return;
        lastIntent=intent;
        String type=intent.getType();
        if(type==null)return;
        JSObject item=new JSObject();
        if(type.startsWith("video/")){
            Uri u=Build.VERSION.SDK_INT>=33?intent.getParcelableExtra(Intent.EXTRA_STREAM,Uri.class):intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if(!allowMedia(u))return;
            item.put("uri",u.toString());
        }else return;
        synchronized(shares){if(shares.size()>=12)shares.removeFirst();shares.add(item);}
        notifyListeners("sharedMedia",new JSObject(),true);
    }
    @PluginMethod public void nextShare(PluginCall call){
        JSObject out;
        synchronized(shares){out=shares.poll();}
        if(out==null)out=new JSObject();
        call.resolve(out);
    }
    private interface Task {void run()throws Exception;}
    private void submit(PluginCall call,Task task){
        if(destroyed){call.reject("Converter closed");return;}
        try{executor.execute(()->{try{task.run();}catch(Exception e){call.reject(e.getMessage()==null?"Conversion failed":e.getMessage());}});}
        catch(RejectedExecutionException e){call.reject("Converter closed");}
    }
    private void progress(String stage,long done,long total){
        JSObject event=new JSObject();event.put("stage",stage);event.put("done",done);event.put("total",total);
        notifyListeners("conversionProgress",event);
    }

    @PluginMethod public void pickVideo(PluginCall call){
        Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("video/*").addCategory(Intent.CATEGORY_OPENABLE);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        startActivityForResult(call,intent,"videoPicked");
    }
    @ActivityCallback private void videoPicked(PluginCall call,ActivityResult result){
        if(call==null)return;
        JSObject reply=new JSObject();
        Intent data=result.getData();
        if(result.getResultCode()==Activity.RESULT_OK && data!=null && data.getData()!=null)
            {if(allowMedia(data.getData()))reply.put("uri",data.getData().toString());}
        call.resolve(reply);
    }
    private boolean allowMedia(Uri uri){
        if(uri==null||!"content".equals(uri.getScheme())||uri.getAuthority()==null||
           uri.getAuthority().startsWith(getContext().getPackageName()+"."))return false;
        synchronized(allowedMedia){if(allowedMedia.size()>=24)allowedMedia.remove(allowedMedia.iterator().next());allowedMedia.add(uri.toString());}
        return true;
    }
    private void copySource(InputStream in,long total)throws IOException{
        if(total>MAX_SOURCE)throw new IOException("File is larger than 100 MB.");
        try(OutputStream out=new BufferedOutputStream(new FileOutputStream(source))){
            byte[] buf=new byte[64*1024];long count=0,last=0,start=System.currentTimeMillis();int n;
            while((n=in.read(buf))!=-1){
                if(destroyed||Thread.currentThread().isInterrupted())throw new IOException("Conversion interrupted");
                count+=n;if(count>MAX_SOURCE)throw new IOException("File is larger than 100 MB.");
                if(System.currentTimeMillis()-start>300000)throw new IOException("Reading video timed out.");
                out.write(buf,0,n);
                if(System.currentTimeMillis()-last>400){last=System.currentTimeMillis();progress("Reading video",count,total);}
            }
            if(count==0)throw new IOException("Empty media file");
            if(total>=0&&count!=total)throw new IOException("Incomplete file");
        }
    }
    private String transferLocal(String value)throws Exception{
        Uri uri=Uri.parse(value);
        if(!"content".equals(uri.getScheme()))throw new IOException("Choose a video from your gallery.");
        synchronized(allowedMedia){if(!allowedMedia.remove(value))throw new IOException("Choose or share the video first.");}
        String mime=getContext().getContentResolver().getType(uri);
        if(mime!=null&&!mime.startsWith("video/")&&!mime.equals("application/octet-stream"))throw new IOException("Choose a video file.");
        String name="Shared video";
        try(Cursor c=getContext().getContentResolver().query(uri,new String[]{OpenableColumns.DISPLAY_NAME},null,null,null)){
            if(c!=null&&c.moveToFirst())name=c.getString(0);
        }catch(Exception ignored){}
        try(InputStream in=getContext().getContentResolver().openInputStream(uri)){
            if(in==null)throw new IOException("Shared file is unavailable");copySource(in,-1);
        }
        return name==null?"Shared video":name;
    }
    private static String title(String file){
        String value=file.replaceFirst("\\.[a-zA-Z0-9]{1,8}$","").replaceAll("[\\p{Cntrl}/\\\\]"," ").trim();
        return value.isEmpty()?"Converted audio":value.substring(0,Math.min(value.length(),120));
    }
    private void metadata(JSObject info){
        MediaMetadataRetriever r=new MediaMetadataRetriever();
        Bitmap b=null;
        try{
            r.setDataSource(source.getAbsolutePath());
            String t=r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_TITLE);
            if(t!=null&&!t.trim().isEmpty())info.put("title",t);
            info.put("artist",r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ARTIST));
            info.put("album",r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ALBUM));
            byte[] pic=r.getEmbeddedPicture();
            if(pic!=null&&pic.length<12*1024*1024){
                BitmapFactory.Options opts=new BitmapFactory.Options();opts.inJustDecodeBounds=true;
                BitmapFactory.decodeByteArray(pic,0,pic.length,opts);
                opts.inSampleSize=1;while(Math.max(opts.outWidth,opts.outHeight)/opts.inSampleSize>1024)opts.inSampleSize*=2;
                opts.inJustDecodeBounds=false;b=BitmapFactory.decodeByteArray(pic,0,pic.length,opts);
            }
            if(b==null&&"yes".equals(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_HAS_VIDEO))){
                long time=0;try{long ms=Long.parseLong(r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION));time=Math.max(0,Math.min(1000000L,ms*500L));}catch(Exception ignored){}
                if(Build.VERSION.SDK_INT>=27)b=r.getScaledFrameAtTime(time,MediaMetadataRetriever.OPTION_CLOSEST_SYNC,512,512);
                else b=r.getFrameAtTime(time,MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
            }
            if(b!=null){
                float scale=Math.min(1f,512f/Math.max(b.getWidth(),b.getHeight()));
                Bitmap scaled=Bitmap.createScaledBitmap(b,Math.max(1,Math.round(b.getWidth()*scale)),Math.max(1,Math.round(b.getHeight()*scale)),true);
                ByteArrayOutputStream bytes=new ByteArrayOutputStream();scaled.compress(Bitmap.CompressFormat.JPEG,85,bytes);
                info.put("art",Base64.encodeToString(bytes.toByteArray(),Base64.NO_WRAP));
                if(scaled!=b)scaled.recycle();
            }
        }catch(Exception ignored){}finally{if(b!=null)b.recycle();try{r.release();}catch(Exception ignored){}}
    }
    @PluginMethod public void prepare(PluginCall call){
        submit(call,()->{
            cleanupSource();abortOutput();
            try{
                source=File.createTempFile("hamza-convert-",".media",getContext().getCacheDir());
                pcm=File.createTempFile("hamza-convert-",".pcm",getContext().getCacheDir());
                String uri=call.getString("uri");
                if(uri==null)throw new IOException("Choose a local video file.");
                String name=transferLocal(uri);
                JSObject result=new JSObject();result.put("title",title(name));
                decode(result);metadata(result);
                pcmInput=new RandomAccessFile(pcm,"r");result.put("bytes",pcm.length());
                source.delete();source=null;call.resolve(result);
            }catch(Exception e){cleanupSource();throw e;}
        });
    }
    private void decode(JSObject result)throws Exception{
        MediaExtractor extractor=new MediaExtractor();MediaCodec codec=null;boolean started=false;
        try{
            extractor.setDataSource(source.getAbsolutePath());MediaFormat format=null;
            for(int i=0;i<extractor.getTrackCount();i++){
                MediaFormat f=extractor.getTrackFormat(i);String m=f.getString(MediaFormat.KEY_MIME);
                if(m!=null&&m.startsWith("audio/")){format=f;extractor.selectTrack(i);break;}
            }
            if(format==null)throw new IOException("No supported audio track found.");
            long duration=format.containsKey(MediaFormat.KEY_DURATION)?format.getLong(MediaFormat.KEY_DURATION):0;
            if(duration>MAX_US)throw new IOException("Media exceeds the 15 minute limit.");
            int channels=format.getInteger(MediaFormat.KEY_CHANNEL_COUNT),rate=format.getInteger(MediaFormat.KEY_SAMPLE_RATE);
            if(channels<1||channels>2)throw new IOException("Only mono and stereo audio is supported.");
            format.setInteger(MediaFormat.KEY_PCM_ENCODING,AudioFormat.ENCODING_PCM_16BIT);
            codec=MediaCodec.createDecoderByType(format.getString(MediaFormat.KEY_MIME));codec.configure(format,null,null,0);codec.start();started=true;
            MediaCodec.BufferInfo info=new MediaCodec.BufferInfo();boolean inputDone=false,done=false;
            long count=0,last=0,lastActivity=System.currentTimeMillis(),start=lastActivity;
            try(OutputStream out=new BufferedOutputStream(new FileOutputStream(pcm))){
                while(!done){
                    if(destroyed||Thread.currentThread().isInterrupted())throw new IOException("Conversion interrupted");
                    long now=System.currentTimeMillis();
                    if(now-lastActivity>20000||now-start>300000)throw new IOException("Audio decoding timed out.");
                    if(!inputDone){
                        int i=codec.dequeueInputBuffer(10000);
                        if(i>=0){
                            ByteBuffer buf=codec.getInputBuffer(i);buf.clear();int size=extractor.readSampleData(buf,0);
                            if(size<0){codec.queueInputBuffer(i,0,0,0,MediaCodec.BUFFER_FLAG_END_OF_STREAM);inputDone=true;}
                            else {
                                if((extractor.getSampleFlags()&MediaExtractor.SAMPLE_FLAG_ENCRYPTED)!=0)throw new IOException("Protected media is not supported.");
                                long time=extractor.getSampleTime();if(time>MAX_US)throw new IOException("Media exceeds the 15 minute limit.");
                                codec.queueInputBuffer(i,0,size,time,0);extractor.advance();
                            }lastActivity=now;
                        }
                    }
                    int index=codec.dequeueOutputBuffer(info,10000);
                    if(index==MediaCodec.INFO_OUTPUT_FORMAT_CHANGED){
                        MediaFormat f=codec.getOutputFormat();
                        int newChannels=f.getInteger(MediaFormat.KEY_CHANNEL_COUNT),newRate=f.getInteger(MediaFormat.KEY_SAMPLE_RATE);
                        if(f.containsKey(MediaFormat.KEY_PCM_ENCODING)&&f.getInteger(MediaFormat.KEY_PCM_ENCODING)!=AudioFormat.ENCODING_PCM_16BIT)
                            throw new IOException("Unsupported decoded PCM format.");
                        if(count>0&&(channels!=newChannels||rate!=newRate))throw new IOException("Audio format changes mid-file.");
                        channels=newChannels;rate=newRate;if(channels<1||channels>2)throw new IOException("Only mono and stereo audio is supported.");
                        lastActivity=now;
                    }else if(index>=0){
                        if(info.size>0&&(info.flags&MediaCodec.BUFFER_FLAG_CODEC_CONFIG)==0){
                            count+=info.size;if(count>MAX_PCM||count>rate*(long)channels*2*15*60)throw new IOException("Decoded audio exceeds the size or duration limit.");
                            ByteBuffer buf=codec.getOutputBuffer(index);buf.position(info.offset);buf.limit(info.offset+info.size);
                            byte[] chunk=new byte[Math.min(65536,info.size)];while(buf.hasRemaining()){int n=Math.min(buf.remaining(),chunk.length);buf.get(chunk,0,n);out.write(chunk,0,n);}
                            if(now-last>400){last=now;progress("Extracting audio",info.presentationTimeUs,duration);}
                        }
                        done=(info.flags&MediaCodec.BUFFER_FLAG_END_OF_STREAM)!=0;codec.releaseOutputBuffer(index,false);lastActivity=now;
                    }
                }
            }
            if(count==0||count%(channels*2)!=0)throw new IOException("No complete audio samples found.");
            if(!Arrays.asList(8000,11025,12000,16000,22050,24000,32000,44100,48000).contains(rate))
                throw new IOException("Unsupported audio sample rate: "+rate);
            result.put("channels",channels);result.put("rate",rate);
        }finally{if(codec!=null){try{if(started)codec.stop();}catch(Exception ignored){}codec.release();}extractor.release();}
    }
    @PluginMethod public void readPcm(PluginCall call){
        submit(call,()->{
            if(pcmInput==null)throw new IOException("Audio not prepared");
            int n=(int)Math.min(256*1024,pcmInput.length()-pcmInput.getFilePointer());byte[] bytes=new byte[n];pcmInput.readFully(bytes);
            JSObject r=new JSObject();r.put("data",Base64.encodeToString(bytes,Base64.NO_WRAP));r.put("done",pcmInput.getFilePointer()==pcmInput.length());call.resolve(r);
        });
    }
    private void cleanupSource(){
        try{if(pcmInput!=null)pcmInput.close();}catch(IOException ignored){}
        pcmInput=null;if(pcm!=null)pcm.delete();if(source!=null)source.delete();pcm=null;source=null;
    }
    @PluginMethod public void closePcm(PluginCall call){submit(call,()->{cleanupSource();call.resolve();});}
    private void abortOutput(){
        try{if(output!=null)output.close();}catch(IOException ignored){}output=null;
        if(outputUri!=null){try{getContext().getContentResolver().delete(outputUri,null,null);}catch(Exception ignored){}outputUri=null;}
    }
    @PluginMethod public void beginSave(PluginCall call){
        submit(call,()->{
            abortOutput();JSObject res=new JSObject();
            if(Build.VERSION.SDK_INT<29){res.put("supported",false);call.resolve(res);return;}
            try{
                String name=title(call.getString("name","Converted audio.mp3"))+".mp3";
                ContentValues v=new ContentValues();v.put(MediaStore.Audio.Media.DISPLAY_NAME,name);v.put(MediaStore.Audio.Media.MIME_TYPE,"audio/mpeg");v.put(MediaStore.Audio.Media.IS_MUSIC,1);
                v.put(MediaStore.Audio.Media.RELATIVE_PATH,Environment.DIRECTORY_MUSIC+"/Music Listener");v.put(MediaStore.Audio.Media.IS_PENDING,1);
                outputUri=getContext().getContentResolver().insert(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,v);
                if(outputUri==null)throw new IOException("Cannot create Music file");
                output=getContext().getContentResolver().openOutputStream(outputUri);if(output==null)throw new IOException("Cannot open Music file");written=0;
                res.put("supported",true);call.resolve(res);
            }catch(Exception e){abortOutput();throw e;}
        });
    }
    @PluginMethod public void appendSave(PluginCall call){
        submit(call,()->{
            if(output==null)throw new IOException("Music file not started");
            String data=call.getString("data","");if(data.length()>800000)throw new IOException("Chunk too large");
            byte[] bytes=Base64.decode(data,Base64.DEFAULT);written+=bytes.length;
            if(written>50L*1024*1024)throw new IOException("MP3 exceeds size limit");output.write(bytes);call.resolve();
        });
    }
    @PluginMethod public void finishSave(PluginCall call){
        submit(call,()->{
            if(output==null||written==0)throw new IOException("No MP3 saved");
            output.close();output=null;ContentValues v=new ContentValues();v.put(MediaStore.Audio.Media.IS_PENDING,0);
            if(getContext().getContentResolver().update(outputUri,v,null,null)!=1)throw new IOException("Cannot publish Music file");
            outputUri=null;call.resolve();
        });
    }
    @PluginMethod public void abortSave(PluginCall call){submit(call,()->{abortOutput();call.resolve();});}
    @Override protected void handleOnDestroy(){
        destroyed=true;
        try{executor.execute(()->{cleanupSource();abortOutput();});}catch(Exception ignored){}
        executor.shutdown();super.handleOnDestroy();
    }
}
