package com.abolafio.asciivideo;
import android.graphics.*;
public final class AsciiRenderer {
 private final int[] light=new int[256];private boolean adjusted;
 public void lighting(float exposure,float gamma,float shadows,float highlights){adjusted=exposure!=0||gamma!=1||shadows!=0||highlights!=0;for(int i=0;i<256;i++){double x=i/255.0;x=Math.pow(Math.min(1,x*Math.pow(2,exposure)),1/Math.max(.1,gamma));x+=shadows*4*x*(1-x)*(1-x)+highlights*4*x*x*(1-x);light[i]=clamp((float)(255*x));}}
 private void adjust(int[] p){if(adjusted)for(int i=0;i<p.length;i++){int v=p[i];p[i]=Color.rgb(light[Color.red(v)],light[Color.green(v)],light[Color.blue(v)]);}}
 private static final String RAMP=" .,:;!-+~ioxcuvsazO=XSZHMWB%#@";
 private static int clamp(float v){return Math.max(0,Math.min(255,Math.round(v)));}
 private static int lum(int p){return (Color.red(p)*54+Color.green(p)*183+Color.blue(p)*19)>>8;}
 public static Bitmap frame(android.media.MediaMetadataRetriever m,long time){if(android.os.Build.VERSION.SDK_INT>=30){android.media.MediaMetadataRetriever.BitmapParams p=new android.media.MediaMetadataRetriever.BitmapParams();p.setPreferredConfig(Bitmap.Config.ARGB_8888);return m.getFrameAtTime(time,android.media.MediaMetadataRetriever.OPTION_CLOSEST,p);}return m.getFrameAtTime(time,android.media.MediaMetadataRetriever.OPTION_CLOSEST);}
 
 public Bitmap render(Bitmap source,int width,int height,int cell,float contrast,float brightness,int mode,float saturation){
 int layout=mode/4;mode%=4;if(layout!=0)return mixed(source,width,height,cell,contrast,brightness,mode,saturation,layout);
 int ch=Math.max(4,cell),cw=Math.max(3,Math.round(ch*.65f)),cols=(width+cw-1)/cw,rows=(height+ch-1)/ch;
 Bitmap small=Bitmap.createScaledBitmap(source,cols*2,rows*2,true);
 if(sampleBuffer==null||sampleBuffer.length!=cols*rows*4)sampleBuffer=new int[cols*rows*4];int[] pixels=sampleBuffer;small.getPixels(pixels,0,cols*2,0,0,cols*2,rows*2);if(small!=source)small.recycle();adjust(pixels);
 if(cachedWidth!=cw||cachedHeight!=ch||masks==null){buildMasks(cw,ch);cachedWidth=cw;cachedHeight=ch;}
 if(outputBuffer==null||outputBuffer.length!=width*height)outputBuffer=new int[width*height];int[] out=outputBuffer;int stride=cols*2;
 for(int y=0;y<rows;y++)for(int x=0;x<cols;x++){
 int k=y*2*stride+x*2,a=pixels[k],b=pixels[k+1],c=pixels[k+stride],d=pixels[k+stride+1];
 int r=(Color.red(a)+Color.red(b)+Color.red(c)+Color.red(d))/4,g=(Color.green(a)+Color.green(b)+Color.green(c)+Color.green(d))/4,bl=(Color.blue(a)+Color.blue(b)+Color.blue(c)+Color.blue(d))/4;
 int l=(r*54+g*183+bl*19)>>8,edge=(Math.abs(lum(a)-lum(d))+Math.abs(lum(b)-lum(c)))/2;
 int level=Math.round(clamp((l-128)*contrast+128+brightness+(edge>16?Math.min(22,edge/3):0))*(RAMP.length()-1)/255f);if(l>9&&level==0)level=1;
 if(mode==0){r=clamp(l+(r-l)*saturation);g=clamp(l+(g-l)*saturation);bl=clamp(l+(bl-l)*saturation);}else if(mode==1){r=l/5;g=l;bl=l/2;}else if(mode==2){r=g=bl=l;}
 int rr=clamp(r*1.125f),gg=clamp(g*1.125f),bb=clamp(bl*1.125f);int rb=r*12/255,gb=g*12/255,bbb=bl*12/255;
 int[] mask=masks[mode==3?RAMP.indexOf(((x+y)&1)==0?'o':'i'):order[level]];
 for(int j=0;j<ch&&y*ch+j<height;j++)for(int i=0;i<cw&&x*cw+i<width;i++){int m=mask[j*cw+i];out[(y*ch+j)*width+x*cw+i]=Color.rgb(rb+(rr-rb)*m/255,gb+(gg-gb)*m/255,bbb+(bb-bbb)*m/255);}
 }
 return Bitmap.createBitmap(out,width,height,Bitmap.Config.ARGB_8888);
 }
 private Bitmap mixed(Bitmap source,int width,int height,int cell,float contrast,float brightness,int mode,float saturation,int layout){
 int ch=Math.max(4,cell),cw=Math.max(3,Math.round(ch*.65f)),cols=(width+cw-1)/cw,rows=(height+ch-1)/ch;
 Bitmap small=Bitmap.createScaledBitmap(source,cols,rows,true);int[] pix=new int[cols*rows];small.getPixels(pix,0,cols,0,0,cols,rows);if(small!=source)small.recycle();adjust(pix);
 Bitmap out=Bitmap.createBitmap(width,height,Bitmap.Config.ARGB_8888);Canvas canvas=new Canvas(out);canvas.drawColor(Color.BLACK);
 Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);paint.setTypeface(Typeface.MONOSPACE);paint.setTextAlign(Paint.Align.CENTER);boolean[] used=new boolean[pix.length];
 for(int y=0;y<rows;y++)for(int x=0;x<cols;x++){if(used[y*cols+x])continue;int size=1;
 for(int s=3;s>=2;s--){if(x+s>cols||y+s>rows||((x%s)!=0)||((y%s)!=0))continue;int min=255,max=0;boolean free=true;for(int j=0;j<s;j++)for(int i=0;i<s;i++){int k=(y+j)*cols+x+i;free&=!used[k];int l=lum(pix[k]);min=Math.min(min,l);max=Math.max(max,l);}if(free&&(max-min<(layout==1?22:65))){size=s;break;}}
 int r=0,g=0,b=0;for(int j=0;j<size;j++)for(int i=0;i<size;i++){int k=(y+j)*cols+x+i;used[k]=true;r+=Color.red(pix[k]);g+=Color.green(pix[k]);b+=Color.blue(pix[k]);}int n=size*size;r/=n;g/=n;b/=n;int l=(r*54+g*183+b*19)>>8;int level=Math.round(clamp((l-128)*contrast+128+brightness)*(RAMP.length()-1)/255f);if(l>9&&level==0)level=1;
 if(mode==0){r=clamp(l+(r-l)*saturation);g=clamp(l+(g-l)*saturation);b=clamp(l+(b-l)*saturation);}else if(mode==1){r=l/5;g=l;b=l/2;}else if(mode==2){r=g=b=l;}
 paint.setColor(Color.rgb(r/20,g/20,b/20));canvas.drawRect(x*cw,y*ch,(x+size)*cw,(y+size)*ch,paint);paint.setColor(Color.rgb(clamp(r*1.125f),clamp(g*1.125f),clamp(b*1.125f)));paint.setTextSize(Math.min(ch*.91f,cw*1.55f)*size);Paint.FontMetrics fm=paint.getFontMetrics();canvas.drawText(mode==3?(((x+y)&1)==0?"0":"1"):RAMP.substring(level,level+1),(x+size*.5f)*cw,(y+size*.5f)*ch-(fm.ascent+fm.descent)/2,paint);
 }return out;
 }

 private int[] sampleBuffer,outputBuffer;
 private int cachedWidth=-1,cachedHeight=-1;private int[][] masks;private Integer[] order;
 private void buildMasks(int cw,int ch){
 Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);paint.setTypeface(Typeface.MONOSPACE);paint.setTextAlign(Paint.Align.CENTER);paint.setTextSize(Math.min(.91f*ch,cw*1.55f));
 int area=cw*ch;masks=new int[RAMP.length()][area];order=new Integer[RAMP.length()];int[] sums=new int[RAMP.length()];
 Bitmap glyph=Bitmap.createBitmap(cw,ch,Bitmap.Config.ARGB_8888);Canvas gc=new Canvas(glyph);paint.setColor(Color.WHITE);Paint.FontMetrics fm=paint.getFontMetrics();
 for(int i=0;i<RAMP.length();i++){gc.drawColor(Color.BLACK);gc.drawText(RAMP.substring(i,i+1),cw/2f,(ch-fm.ascent-fm.descent)/2f,paint);glyph.getPixels(masks[i],0,cw,0,0,cw,ch);order[i]=i;for(int j=0;j<area;j++){masks[i][j]=Color.red(masks[i][j]);sums[i]+=masks[i][j];}}
 glyph.recycle();java.util.Arrays.sort(order,(a,b)->Integer.compare(sums[a],sums[b]));

 }
}