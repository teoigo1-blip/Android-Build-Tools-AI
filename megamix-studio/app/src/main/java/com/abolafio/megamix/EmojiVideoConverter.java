package com.abolafio.megamix;
import android.content.Context;
import android.net.Uri;
import android.graphics.*;
import android.media.*;
import android.view.Surface;
import java.io.File;
import java.nio.ByteBuffer;
public final class EmojiVideoConverter {
 private static Bitmap applyCrop(Bitmap source,RectF crop){
 if(crop==null)return source;
 int w=source.getWidth(),h=source.getHeight();
 int x=Math.max(0,Math.min(w-1,Math.round(crop.left*w))),y=Math.max(0,Math.min(h-1,Math.round(crop.top*h)));
 int right=Math.max(x+1,Math.min(w,Math.round(crop.right*w))),bottom=Math.max(y+1,Math.min(h,Math.round(crop.bottom*h)));
 Bitmap result=Bitmap.createBitmap(source,x,y,right-x,bottom-y);if(result!=source)source.recycle();return result;
 }
 public interface Progress {void update(int percent);}
 public void convert(Context ctx,Uri uri,File output,int resolution,int cell,int mode,float contrast,float brightness,float saturation,float exposure,float gamma,float shadows,float highlights,RectF crop,long startMs,long endMs,Bitmap logo,float wx,float wy,float ws,float wa,float wr,Progress progress) throws Exception {
 MediaMetadataRetriever retriever=new MediaMetadataRetriever();
 MediaExtractor audio=new MediaExtractor();
 MediaCodec codec=null; MediaMuxer mux=null; Surface surface=null;
 boolean started=false, completed=false;
 try {
 retriever.setDataSource(ctx,uri);audio.setDataSource(ctx,uri,null);
 long duration=Long.parseLong(retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION))*1000;
 long startUs=Math.max(0,startMs)*1000;long endUs=endMs==Long.MAX_VALUE?duration:Math.min(duration,endMs*1000);duration=endUs-startUs;if(duration<=0)throw new IllegalArgumentException("Recorte temporal vacío");Bitmap first=AsciiRenderer.frame(retriever,startUs);
 if(first==null)throw new IllegalArgumentException("Video no compatible");
 first=applyCrop(first,crop);float ratio=(float)first.getWidth()/first.getHeight();first.recycle();
 int w=Math.max(16,Math.round((ratio>=1?resolution*ratio:resolution)/16f)*16);
 int h=Math.max(16,Math.round((ratio>=1?resolution:resolution/ratio)/16f)*16);
 int fps=30;
 MediaFormat format=MediaFormat.createVideoFormat("video/avc",w,h);
 format.setInteger(MediaFormat.KEY_COLOR_FORMAT,MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface);
 format.setInteger(MediaFormat.KEY_BIT_RATE,(int)Math.min(50000000L,(long)w*h*8L));
 format.setInteger(MediaFormat.KEY_FRAME_RATE,fps);
 if(android.os.Build.VERSION.SDK_INT>=29)format.setInteger(MediaFormat.KEY_MAX_B_FRAMES,0);format.setInteger(MediaFormat.KEY_I_FRAME_INTERVAL,1);
 codec=MediaCodec.createEncoderByType("video/avc");codec.configure(format,null,null,MediaCodec.CONFIGURE_FLAG_ENCODE);
 surface=codec.createInputSurface();codec.start();
 mux=new MediaMuxer(output.getAbsolutePath(),MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
 int at=-1,vt=-1;
 for(int i=0;i<audio.getTrackCount();i++){MediaFormat f=audio.getTrackFormat(i);String mime=f.getString(MediaFormat.KEY_MIME);if("audio/mp4a-latm".equals(mime)){audio.selectTrack(i);at=mux.addTrack(f);break;}}
 if(at<0)throw new IllegalStateException("No se encontró audio AAC en la mezcla");AsciiRenderer renderer=new AsciiRenderer();renderer.lighting(exposure,gamma,shadows,highlights);MediaCodec.BufferInfo info=new MediaCodec.BufferInfo();
 long frames=(duration*fps+999999)/1000000, written=0;
 int lastProgress=-1;
 for(long n=0;n<=frames;n++){if(Thread.currentThread().isInterrupted())throw new InterruptedException();
 if(n<frames){long frameTime=startUs+n*1000000/fps;
 Bitmap src;
 if(android.os.Build.VERSION.SDK_INT>=27 && (crop==null||(crop.left==0f&&crop.top==0f&&crop.right==1f&&crop.bottom==1f))){
 int step=mode%5==4?Math.max(7,cell):Math.max(1,cell); int sampleW=Math.max(16,Math.min(w,2*((w+step-1)/step))),sampleH=Math.max(16,Math.min(h,2*((h+step-1)/step)));
 src=retriever.getScaledFrameAtTime(frameTime,MediaMetadataRetriever.OPTION_CLOSEST,sampleW,sampleH);
 }else src=AsciiRenderer.frame(retriever,frameTime);
 if(src==null)throw new IllegalStateException("Fotograma no disponible");
 src=applyCrop(src,crop);Bitmap b;try{b=renderer.render(src,w,h,cell,contrast,brightness,mode,saturation);}finally{src.recycle();}
 try{Canvas c=surface.lockCanvas(null);try{c.drawBitmap(b,0,0,null);if(logo!=null){float x=w*wx,y=h*wy,lw=logo.getWidth()*ws,lh=logo.getHeight()*ws;Paint paint=new Paint(3);paint.setAlpha(Math.round(255*wa));c.save();c.rotate(-wr,x,y);c.drawBitmap(logo,null,new RectF(x-lw/2,y-lh/2,x+lw/2,y+lh/2),paint);c.restore();}}finally{surface.unlockCanvasAndPost(c);}}finally{b.recycle();}
 }else codec.signalEndOfInputStream();
 long deadline=android.os.SystemClock.elapsedRealtime()+30000;while(true){if(Thread.currentThread().isInterrupted())throw new InterruptedException();int index=codec.dequeueOutputBuffer(info,n==frames?100000:(n-written>=4?10000:0));if(n==frames&&android.os.SystemClock.elapsedRealtime()>deadline)throw new IllegalStateException("Tiempo de espera del codificador agotado");
 if(index==MediaCodec.INFO_OUTPUT_FORMAT_CHANGED){vt=mux.addTrack(codec.getOutputFormat());mux.start();started=true;}
 else if(index>=0){ByteBuffer buf=codec.getOutputBuffer(index);
 boolean eos=(info.flags&MediaCodec.BUFFER_FLAG_END_OF_STREAM)!=0;
 try{if(info.size>0&&(info.flags&MediaCodec.BUFFER_FLAG_CODEC_CONFIG)==0){buf.position(info.offset);buf.limit(info.offset+info.size);info.presentationTimeUs=written++*1000000/fps;mux.writeSampleData(vt,buf,info);}
 }finally{codec.releaseOutputBuffer(index,false);}if(eos){if(n<frames)throw new IllegalStateException("Fin prematuro del codificador");break;}
 }else if(n<frames){if(n-written<4)break;if(android.os.SystemClock.elapsedRealtime()>deadline)throw new IllegalStateException("Codificador bloqueado con fotogramas pendientes");}
 }
 int percent=(int)(n*95/Math.max(1,frames));if(percent!=lastProgress){lastProgress=percent;progress.update(percent);}
 }
 if(written!=frames)throw new IllegalStateException("Fotogramas codificados: "+written+" de "+frames);
 if(!started)throw new IllegalStateException("El multiplexor no recibió formato de vídeo");
 if(at>=0){audio.seekTo(startUs,MediaExtractor.SEEK_TO_PREVIOUS_SYNC);ByteBuffer buf=ByteBuffer.allocateDirect(2*1024*1024);long lastAudioPts=-1;long audioSamples=0;while(true){if(Thread.currentThread().isInterrupted())throw new InterruptedException();buf.clear();long sampleTime=audio.getSampleTime();if(sampleTime<0||sampleTime>=endUs)break;if(sampleTime<startUs){audio.advance();continue;}if(sampleTime-startUs<=lastAudioPts){audio.advance();continue;}long sampleSize=audio.getSampleSize();if(sampleSize<0)break;if(sampleSize>Integer.MAX_VALUE)throw new IllegalStateException("Muestra AAC demasiado grande");if(sampleSize>buf.capacity())buf=ByteBuffer.allocateDirect((int)sampleSize);int size=audio.readSampleData(buf,0);if(size<0)break;info.set(0,size,sampleTime-startUs,(audio.getSampleFlags()&MediaExtractor.SAMPLE_FLAG_SYNC)!=0?MediaCodec.BUFFER_FLAG_KEY_FRAME:0);mux.writeSampleData(at,buf,info);lastAudioPts=sampleTime-startUs;audioSamples++;audio.advance();}if(audioSamples==0)throw new IllegalStateException("El recorte no contiene muestras AAC");}
 if(started){started=false;mux.stop();}
 completed=true;
 progress.update(100);
 }finally{
 try { if(codec!=null){try{codec.stop();}finally{codec.release();}} }
 finally { try { if(surface!=null)surface.release(); }
 finally { try { if(mux!=null){try{if(started)mux.stop();}finally{mux.release();}} }
 finally { try {audio.release();} finally {try {retriever.release();} finally {if(!completed)output.delete();}} } } }
 }
 }
}
