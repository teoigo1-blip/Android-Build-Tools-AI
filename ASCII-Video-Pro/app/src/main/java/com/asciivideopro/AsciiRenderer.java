package com.asciivideopro;
import android.graphics.*;
public final class AsciiRenderer {
 private static final String RAMP=" .:-=+*#%@";
 private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
 public Bitmap render(Bitmap source,int cell,float brightness,float contrast,float saturation){
 cell=Math.max(4,cell); int w=source.getWidth(),h=source.getHeight();
 Bitmap out=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);
 Canvas canvas=new Canvas(out);canvas.drawColor(Color.BLACK);
 paint.setTypeface(Typeface.MONOSPACE);paint.setTextSize(cell);
 int cols=Math.max(1,w/cell),rows=Math.max(1,h/cell);
 Bitmap small=Bitmap.createScaledBitmap(source,cols,rows,true);
 int[] pixels=new int[cols*rows];small.getPixels(pixels,0,cols,0,0,cols,rows);
 for(int y=0;y<rows;y++)for(int x=0;x<cols;x++){
 int c=pixels[y*cols+x];float r=Color.red(c),g=Color.green(c),b=Color.blue(c);
 float l=.2126f*r+.7152f*g+.0722f*b;
 int rr=adjust(l+(r-l)*saturation,brightness,contrast),gg=adjust(l+(g-l)*saturation,brightness,contrast),bb=adjust(l+(b-l)*saturation,brightness,contrast);
 float lum=.2126f*rr+.7152f*gg+.0722f*bb;
 int idx=Math.min(RAMP.length()-1,Math.round(lum*(RAMP.length()-1)/255f));
 paint.setColor(Color.rgb(rr,gg,bb));canvas.drawText(RAMP.substring(idx,idx+1),x*cell,(y+1)*cell-paint.descent(),paint);
 }
 if(small!=source)small.recycle();return out;
 }
 private static int adjust(float v,float brightness,float contrast){return Math.max(0,Math.min(255,Math.round((v-128)*contrast+128+brightness)));}
}
