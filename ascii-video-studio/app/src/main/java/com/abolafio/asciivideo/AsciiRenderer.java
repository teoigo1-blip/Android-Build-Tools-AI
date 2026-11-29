package com.abolafio.asciivideo;
import android.graphics.*;
public final class AsciiRenderer {
 private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
 private static final String RAMP=" .,:;irsXA253hMHGS#9B&@";
 public Bitmap render(Bitmap source,int width,int height,int cell,float contrast,float brightness,int mode,float saturation){
 cell=Math.max(4,cell);
 int rows=Math.max(1,height/cell),cols=Math.max(1,width/Math.max(2,cell*3/5));
 Bitmap rgb=source.copy(Bitmap.Config.ARGB_8888,false);
 Bitmap small=Bitmap.createScaledBitmap(rgb,cols,rows,true);
 int[] pixels=new int[cols*rows];small.getPixels(pixels,0,cols,0,0,cols,rows);
 if(small!=rgb)small.recycle();rgb.recycle();
 Bitmap out=Bitmap.createBitmap(width,height,Bitmap.Config.ARGB_8888);
 Canvas canvas=new Canvas(out);canvas.drawColor(Color.BLACK);
 paint.setTypeface(Typeface.MONOSPACE);paint.setTextSize(cell);
 float dx=(float)width/cols,dy=(float)height/rows;
 for(int y=0;y<rows;y++)for(int x=0;x<cols;x++){
 int p=pixels[y*cols+x];float l=lum(p);
 float edge=0;if(x>0&&x<cols-1&&y>0&&y<rows-1)edge=(Math.abs(lum(pixels[y*cols+x+1])-lum(pixels[y*cols+x-1]))+Math.abs(lum(pixels[(y+1)*cols+x])-lum(pixels[(y-1)*cols+x])))*0.15f;
 float v=Math.max(0,Math.min(255,(l-128)*contrast+128+brightness+edge*0.25f));
 if(mode==0){float peak=Math.max(Color.red(p),Math.max(Color.green(p),Color.blue(p)));v=Math.max(v,peak*0.65f);int color=boost(p,saturation);paint.setColor(Color.rgb(Color.red(color)/5,Color.green(color)/5,Color.blue(color)/5));canvas.drawRect(x*dx,y*dy,(x+1)*dx,(y+1)*dy,paint);}
 char c=RAMP.charAt(Math.round(v*(RAMP.length()-1)/255));
 if(mode==3&&v>20)c=((x+y)&1)==0?'0':'1';
 paint.setColor(mode==1?Color.rgb(0,255,90):mode==2?Color.WHITE:boost(p,saturation));
 canvas.drawText(String.valueOf(c),x*dx,(y+0.85f)*dy,paint);
 }return out;
 }
 public static Bitmap frame(android.media.MediaMetadataRetriever m,long time){if(android.os.Build.VERSION.SDK_INT>=30){android.media.MediaMetadataRetriever.BitmapParams p=new android.media.MediaMetadataRetriever.BitmapParams();p.setPreferredConfig(Bitmap.Config.ARGB_8888);return m.getFrameAtTime(time,android.media.MediaMetadataRetriever.OPTION_CLOSEST,p);}return m.getFrameAtTime(time,android.media.MediaMetadataRetriever.OPTION_CLOSEST);}
 private static int boost(int p,float saturation){float[] hsv=new float[3];Color.colorToHSV(p,hsv);hsv[1]=Math.min(1,hsv[1]*saturation);hsv[2]=(float)Math.pow(hsv[2],0.8);return Color.HSVToColor(hsv);}
 private static float lum(int p){return .2126f*Color.red(p)+.7152f*Color.green(p)+.0722f*Color.blue(p);}
}
