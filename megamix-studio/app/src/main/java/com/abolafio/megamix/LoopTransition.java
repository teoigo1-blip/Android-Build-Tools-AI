package com.abolafio.megamix;
import android.net.Uri;
import org.json.*;
import java.util.*;
import androidx.media3.transformer.EditedMediaItem;
@androidx.media3.common.util.UnstableApi
public final class LoopTransition {
 public final List<EditedMediaItem> items=new ArrayList<>();
 public long durationMs;
 public static LoopTransition parse(JSONArray loops,Map<String,Uri> files,Map<String,Long> durations,long boundary)throws JSONException{
 LoopTransition result=new LoopTransition();
 if(loops==null)return result;
 for(int i=0;i<loops.length();i++){
 JSONObject l=loops.getJSONObject(i);String file=l.getString("archivo");Long duration=durations.get(file);
 if(duration==null||!l.getBoolean("verificado")||!l.getBoolean("instrumental")||!l.getBoolean("conservar_tono"))throw new IllegalArgumentException("Loop no verificado");
 if(l.getLong("insercion_ms")!=Math.addExact(boundary,result.durationMs))throw new IllegalArgumentException("Posición de loop incompatible");
 long start=l.getLong("entrada_ms"),end=l.getLong("salida_ms");double speed=l.getDouble("velocidad");int repeats=l.getInt("repeticiones");
 result.items.addAll(LoopItems.build(files.get(file),start,end,duration,speed,repeats,l.getDouble("volumen_db")));
 result.durationMs=Math.addExact(result.durationMs,Math.multiplyExact(Math.round((end-start)/speed),(long)repeats));
 }
 return result;
 }
}
