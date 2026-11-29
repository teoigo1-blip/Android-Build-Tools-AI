package com.abolafio.megamix;
import androidx.media3.common.C;
import androidx.media3.common.audio.AudioProcessor;
import androidx.media3.common.audio.BaseAudioProcessor;
import java.nio.ByteBuffer;
@androidx.media3.common.util.UnstableApi
public final class MixAudioProcessor extends BaseAudioProcessor {
 private final double gain,lowGain,midGain,highGain; private final long durationMs,fadeInMs,fadeOutMs; private long samples,total,inFrames,outFrames;
 private double[] low,upper; private double a,b,release,limiter=1; private double[] frame;
 public MixAudioProcessor(double volume,double bass,double mid,double treble,long durationMs,long fadeInMs,long fadeOutMs){this.durationMs=durationMs;this.fadeInMs=fadeInMs;this.fadeOutMs=fadeOutMs;
 gain=Math.pow(10,volume/20);lowGain=Math.pow(10,bass/20);midGain=Math.pow(10,mid/20);highGain=Math.pow(10,treble/20);}
 @Override protected AudioFormat onConfigure(AudioFormat f)throws AudioProcessor.UnhandledAudioFormatException{
 if(f.encoding!=C.ENCODING_PCM_16BIT)throw new AudioProcessor.UnhandledAudioFormatException(f);
 total=Math.round(durationMs*f.sampleRate/1000.0);inFrames=Math.round(fadeInMs*f.sampleRate/1000.0);outFrames=Math.round(fadeOutMs*f.sampleRate/1000.0);frame=new double[f.channelCount];release=1-Math.exp(-1.0/(0.08*f.sampleRate));low=new double[f.channelCount];upper=new double[f.channelCount];a=1-Math.exp(-2*Math.PI*250/f.sampleRate);b=1-Math.exp(-2*Math.PI*4000/f.sampleRate);return f;}
 @Override protected void onFlush(){samples=0;limiter=1;if(low!=null){java.util.Arrays.fill(low,0);java.util.Arrays.fill(upper,0);}}
 @Override public void queueInput(ByteBuffer input){ByteBuffer out=replaceOutputBuffer(input.remaining());while(input.remaining()>=2*low.length){for(int c=0;c<low.length;c++){double x=input.getShort();low[c]+=a*(x-low[c]);upper[c]+=b*(x-upper[c]);double y=gain*(lowGain*low[c]+midGain*(upper[c]-low[c])+highGain*(x-upper[c]));frame[c]=y;}double peak=1;for(double y:frame)peak=Math.max(peak,Math.abs(y));double target=Math.min(1,29204.0/peak);limiter=target<limiter?target:Math.min(target,limiter+release*(1-limiter));double envelope=1;if(inFrames>0)envelope=Math.min(envelope,(double)samples/inFrames);if(outFrames>0)envelope=Math.min(envelope,Math.max(0,(double)(total-1-samples)/outFrames));samples++;for(double y:frame)out.putShort((short)Math.max(-32768,Math.min(32767,Math.round(y*limiter*envelope))));}out.flip();}
}
