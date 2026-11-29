package com.abolafio.megamix;
import android.net.Uri;
import androidx.media3.common.MediaItem;
import androidx.media3.common.audio.SonicAudioProcessor;
import androidx.media3.effect.SpeedChangeEffect;
import androidx.media3.transformer.EditedMediaItem;
import androidx.media3.transformer.Effects;
import java.util.*;
@androidx.media3.common.util.UnstableApi
public final class LoopItems {
 private LoopItems(){}
 public static List<EditedMediaItem> build(Uri uri,long start,long end,long sourceDuration,double speed,int repeats,double gain){
 if(uri==null||start<0||end<=start||end>sourceDuration||!Double.isFinite(speed)||speed<0.25||speed>4||repeats<1||repeats>64||!Double.isFinite(gain)||Math.abs(gain)>24)throw new IllegalArgumentException("Loop inválido");
 long duration=Math.round((end-start)/speed);
 if(duration<=0)throw new IllegalArgumentException("Loop demasiado corto");
 List<EditedMediaItem> result=new ArrayList<>();
 for(int i=0;i<repeats;i++){
 MediaItem item=new MediaItem.Builder().setUri(uri).setClippingConfiguration(new MediaItem.ClippingConfiguration.Builder().setStartPositionMs(start).setEndPositionMs(end).build()).build();
 SonicAudioProcessor sonic=new SonicAudioProcessor();sonic.setSpeed((float)speed);sonic.setPitch(1f);
 result.add(new EditedMediaItem.Builder(item).setEffects(new Effects(Arrays.asList(sonic,new MixAudioProcessor(gain,0,0,0,duration,0,0)),speed==1?Collections.emptyList():Collections.singletonList(new SpeedChangeEffect((float)speed)))).build());
 }
 return result;
 }
}
