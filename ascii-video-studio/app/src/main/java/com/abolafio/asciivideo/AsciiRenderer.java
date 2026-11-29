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
 int layout=mode/5;mode%=5;if(mode==4)return emoji(source,width,height,cell,contrast,brightness,saturation,layout);if(layout!=0)return mixed(source,width,height,cell,contrast,brightness,mode,saturation,layout);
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
 int stride=cols*2;Bitmap small=Bitmap.createScaledBitmap(source,stride,rows*2,true);int[] pix=new int[stride*rows*2];small.getPixels(pix,0,stride,0,0,stride,rows*2);if(small!=source)small.recycle();adjust(pix);
 int[] colors=new int[cols*rows];for(int y=0;y<rows;y++)for(int x=0;x<cols;x++){int k=y*2*stride+x*2;int a=pix[k],b=pix[k+1],c=pix[k+stride],d=pix[k+stride+1];colors[y*cols+x]=Color.rgb((Color.red(a)+Color.red(b)+Color.red(c)+Color.red(d))/4,(Color.green(a)+Color.green(b)+Color.green(c)+Color.green(d))/4,(Color.blue(a)+Color.blue(b)+Color.blue(c)+Color.blue(d))/4);}
 if(mixedMasks==null||mixedW!=cw||mixedH!=ch){mixedMasks=new AsciiRenderer[3];for(int i=0;i<3;i++){mixedMasks[i]=new AsciiRenderer();mixedMasks[i].buildMasks(cw*(i+1),ch*(i+1));}mixedW=cw;mixedH=ch;}
 int[] out=new int[width*height];boolean[] used=new boolean[colors.length];
 for(int y=0;y<rows;y++)for(int x=0;x<cols;x++){if(used[y*cols+x])continue;int size=1;
 for(int s=3;s>=2;s--){if(x+s>cols||y+s>rows||x%s!=0||y%s!=0)continue;int min=255,max=0,rl=255,rh=0,gl=255,gh=0,bl=255,bh=0;boolean free=true;for(int j=0;j<s;j++)for(int i=0;i<s;i++){int k=(y+j)*cols+x+i,v=colors[k];free&=!used[k];int l=lum(v);min=Math.min(min,l);max=Math.max(max,l);rl=Math.min(rl,Color.red(v));rh=Math.max(rh,Color.red(v));gl=Math.min(gl,Color.green(v));gh=Math.max(gh,Color.green(v));bl=Math.min(bl,Color.blue(v));bh=Math.max(bh,Color.blue(v));}if(free&&max-min<(layout==1?22:65)&&Math.max(rh-rl,Math.max(gh-gl,bh-bl))<(layout==1?32:85)){size=s;break;}}
 int sum=0;for(int j=0;j<size;j++)for(int i=0;i<size;i++){int k=(y+j)*cols+x+i;used[k]=true;sum+=lum(colors[k]);}int l=sum/(size*size),level=Math.round(clamp((l-128)*contrast+128+brightness)*(RAMP.length()-1)/255f);if(l>9&&level==0)level=1;
 AsciiRenderer atlas=mixedMasks[size-1];int mw=cw*size,mh=ch*size;int[] mask=atlas.masks[mode==3?RAMP.indexOf(((x+y)&1)==0?'o':'i'):atlas.order[level]];
 for(int j=0;j<mh&&y*ch+j<height;j++)for(int i=0;i<mw&&x*cw+i<width;i++){int v=colors[(y+j/ch)*cols+x+i/cw],r=Color.red(v),g=Color.green(v),b=Color.blue(v),local=lum(v);if(mode==0){r=clamp(local+(r-local)*saturation);g=clamp(local+(g-local)*saturation);b=clamp(local+(b-local)*saturation);}else if(mode==1){r=local/5;g=local;b=local/2;}else if(mode==2){r=g=b=local;}int m=mask[j*mw+i],rb=r*12/255,gb=g*12/255,bb=b*12/255;out[(y*ch+j)*width+x*cw+i]=Color.rgb(rb+(clamp(r*1.125f)-rb)*m/255,gb+(clamp(g*1.125f)-gb)*m/255,bb+(clamp(b*1.125f)-bb)*m/255);}
 }return Bitmap.createBitmap(out,width,height,Bitmap.Config.ARGB_8888);
 }
 private AsciiRenderer[] mixedMasks;private int mixedW,mixedH;
 private static class Emoji {String text;int r,g,b,coverage;Emoji(String t,int rr,int gg,int bb,int cov){text=t;r=rr;g=gg;b=bb;coverage=cov;}}
 private static java.util.ArrayList<Emoji> emojis;private static final Emoji[][] emojiCache=new Emoji[32768][];
 private synchronized void initEmoji(){if(emojis!=null)return;emojis=new java.util.ArrayList<>();Paint p=new Paint(3);p.setTextSize(32);p.setTextAlign(Paint.Align.CENTER);Bitmap bitmap=Bitmap.createBitmap(48,48,Bitmap.Config.ARGB_8888);Canvas canvas=new Canvas(bitmap);int[] pixels=new int[2304];int[][] ranges={{0x1F300,0x1FAFF},{0x2600,0x27BF},{0x2300,0x23FF}};for(int[] range:ranges)for(int cp=range[0];cp<=range[1];cp++){String t=new String(Character.toChars(cp))+"\uFE0F";if(!p.hasGlyph(t))continue;bitmap.eraseColor(0);canvas.drawText(t,24,35,p);bitmap.getPixels(pixels,0,48,0,0,48,48);long r=0,g=0,b=0,n=0;for(int v:pixels){int a=Color.alpha(v);if(a<64)continue;r+=Color.red(v)*a;g+=Color.green(v)*a;b+=Color.blue(v)*a;n+=a;}if(n>0)emojis.add(new Emoji(t,(int)(r/n),(int)(g/n),(int)(b/n),(int)(n/2304)));}bitmap.recycle();if(emojis.isEmpty())emojis.add(new Emoji("●",255,255,255,180));}
 private Emoji nearest(int r,int g,int b,int x,int y){int key=(r>>3)*1024+(g>>3)*32+(b>>3);Emoji[] choices=emojiCache[key];if(choices==null){choices=new Emoji[5];int[] scores={Integer.MAX_VALUE,Integer.MAX_VALUE,Integer.MAX_VALUE,Integer.MAX_VALUE,Integer.MAX_VALUE};int rr=(r&248)+4,gg=(g&248)+4,bb=(b&248)+4;for(Emoji q:emojis){int dr=rr-q.r,dg=gg-q.g,db=bb-q.b;int d=2*dr*dr+3*dg*dg+2*db*db+Math.max(0,150-q.coverage)*35;for(int i=0;i<5;i++)if(d<scores[i]){for(int j=4;j>i;j--){scores[j]=scores[j-1];choices[j]=choices[j-1];}scores[i]=d;choices[i]=q;break;}}emojiCache[key]=choices;}int index=((x*73856093^y*19349663)&0x7fffffff)%5;Emoji q=choices[index],best=choices[0];if(q==null)return best;int dr=r-q.r,dg=g-q.g,db=b-q.b;return dr*dr+dg*dg+db*db<1600?q:best;}
 private Bitmap emoji(Bitmap source,int width,int height,int cell,float contrast,float brightness,float saturation,int layout){initEmoji();int step=Math.max(7,cell),cols=(width+step-1)/step,rows=(height+step-1)/step;Bitmap small=Bitmap.createScaledBitmap(source,cols,rows,true);int[] pix=new int[cols*rows];small.getPixels(pix,0,cols,0,0,cols,rows);if(small!=source)small.recycle();adjust(pix);Bitmap out=Bitmap.createBitmap(width,height,Bitmap.Config.ARGB_8888);Canvas canvas=new Canvas(out);canvas.drawColor(Color.BLACK);Paint p=new Paint(3);p.setTextAlign(Paint.Align.CENTER);boolean[] used=new boolean[pix.length];for(int y=0;y<rows;y++)for(int x=0;x<cols;x++){if(used[y*cols+x])continue;int size=1,v=pix[y*cols+x];for(int s=3;s>=2;s--){if(x+s>cols||y+s>rows||x%s!=0||y%s!=0)continue;boolean ok=true;for(int j=0;j<s;j++)for(int i=0;i<s;i++){int k=(y+j)*cols+x+i,q=pix[k];if(used[k]||Math.max(Math.abs(Color.red(q)-Color.red(v)),Math.max(Math.abs(Color.green(q)-Color.green(v)),Math.abs(Color.blue(q)-Color.blue(v))))>(layout==2?28:14))ok=false;}if(ok){size=s;break;}}int r=0,g=0,b=0;for(int j=0;j<size;j++)for(int i=0;i<size;i++){int k=(y+j)*cols+x+i;used[k]=true;r+=Color.red(pix[k]);g+=Color.green(pix[k]);b+=Color.blue(pix[k]);}int n=size*size;r/=n;g/=n;b/=n;int l=(r*54+g*183+b*19)>>8;r=clamp((l+(r-l)*saturation-128)*contrast+128+brightness);g=clamp((l+(g-l)*saturation-128)*contrast+128+brightness);b=clamp((l+(b-l)*saturation-128)*contrast+128+brightness);Emoji e=nearest(r,g,b,x,y);p.setColor(Color.rgb(r/3,g/3,b/3));canvas.drawRect(x*step,y*step,(x+size)*step,(y+size)*step,p);p.setColor(Color.WHITE);p.setTextSize(step*size*1.06f);Paint.FontMetrics fm=p.getFontMetrics();canvas.drawText(e.text,(x+size*.5f)*step,(y+size*.5f)*step-(fm.ascent+fm.descent)/2,p);}return out;}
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