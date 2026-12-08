package com.abolafio.rutadeceniza;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.media.AudioManager;
import android.media.ToneGenerator;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;

public final class MainActivity extends Activity {
    static { System.loadLibrary("ruta_ceniza"); }
    static native void initialize(long seed, String saved);
    static native void advance(float dt, float[] packet);
    static native void action(int command);
    static native String checkpoint();

    private RoadView road;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        SharedPreferences prefs = getSharedPreferences("ruta-ceniza-v1", MODE_PRIVATE);
        initialize(System.nanoTime(), prefs.getString("checkpoint", ""));
        road = new RoadView(this, prefs);
        setContentView(road);
        hideBars();
    }

    private void hideBars() {
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                c.hide(WindowInsets.Type.systemBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(5894);
        }
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) { hideBars(); if (road != null) road.wake(); }
        else if (road != null) road.suspend();
    }
    @Override protected void onPause() {
        if (road != null) road.suspend();
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        if (road != null) road.wake();
    }
    @Override protected void onDestroy() {
        if (road != null) road.releaseAudio();
        super.onDestroy();
    }
    @Override public void onBackPressed() {
        if (road != null && road.playing()) road.press(25);
        else super.onBackPressed();
    }

    private static final class RoadView extends View {
        private static final float W=1100,H=600,HORIZON=196,LEG=1250,VIEW=260;
        private static final int READY=0, DRIVE=1, MARKET=2, LOST=3, WON=4, PAUSE=5, HEADER=38, OBJECT=6;
        private static final int LIGHT=0xffeef3eb, DIM=0xffaebfba, GOLD=0xfff6bd73, MINT=0xff9adcc3,
            PANEL=0xf0202e31, DARK=0xff142022, BORDER=0xff4b6264, CORAL=0xffff8977;
        
        private static final String[] VEHICLES={"Bicicleta de reparto","Triciclo de carga","Atacante eléctrico","Furgón de asalto",
            "Transporte blindado","Fortaleza de acero"};
        private static final String[] AREAS={"Salinas quebradas","Barrio de las grúas","La cantera hundida","Puerta de la tormenta"};
        private static final String[] POSTS={"","El Taller del Humo","Mercado de la Cantera","Puesto del Viaducto"};
        private static final String[] CHAPTERS={
            "La niebla se tragó la primera estación. Encuentra chatarra y conserva la batería.",
            "La chatarrera Ema cambia piezas por créditos. Sus encargos se pagan en el siguiente puesto.",
            "Los exploradores del viaducto ofrecen motores y torretas. Los drones cubren la salida.",
            "El Carcelero patrulla la entrada al refugio. Aprovecha los carriles libres y suelta el impulso para recargar.",
        };
        private static final String[] NOTICES={"","Vehículo sintetizado","Recursos recuperados","Enemigo abatido",
            "Impacto","Faltan materiales","", "", "Vehículo inutilizado","La niebla te alcanzó","","",
            "Intercambio realizado","Recursos insuficientes o máximo alcanzado","Encargo aceptado","Entrega recompensada","El Carcelero está cerca",
            "Bandido: chatarra, aleación, créditos y sello",
            "Dron: células, circuito y créditos",
            "Carcelero: aleación, núcleo y créditos"};
        private static final int[] SKY={0xff254753,0xff3a424f,0xff304454,0xff323752};
        private static final int[] SUN={0xffe6a976,0xffe0b07e,0xffdabd91,0xffd39378};
        private static final int[] LAND={0xff5d675b,0xff695951,0xff555d56,0xff574c58};

        private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG), t=new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Path shape=new Path();
        private final float[] s=new float[HEADER+64*OBJECT];
        private final int[] order=new int[64];
        private final SharedPreferences preferences;
        private final VehicleArt art;
        private final Typeface sans=Typeface.create("sans-serif",Typeface.NORMAL);
        private final Typeface heavy=Typeface.create("sans-serif-condensed",Typeface.BOLD);
        private float scale=1,originX,originY,hadMuzzle,hadHit;
        private long last;
        private int boostPointer=-1, firePointer=-1;
        private String recorded;
        private boolean awake=true, sound=false;
        private ToneGenerator tones;
        private Canvas canvas;
        private final float[][] hitRects=new float[16][5];
        private int hits;

        RoadView(Context ctx, SharedPreferences prefs) {
            super(ctx);
            preferences=prefs;
            try { art=new VehicleArt(ctx.getAssets()); }
            catch(java.io.IOException error){ throw new IllegalStateException("Arte local dañado",error); }
            recorded=prefs.getString("checkpoint","");
            sound=prefs.getBoolean("sound",false);
            setFocusable(true);
            setFocusableInTouchMode(true);
            requestFocus();
            advance(0,s);
        }

        boolean playing(){return mode()==DRIVE;}
        int mode(){return (int)s[0];}
        int area(){return Math.min(3,(int)s[1]);}

        void press(int command) {
            action(command);
            advance(0,s);
            syncSave();
            invalidate();
        }
        void syncSave(){
            String current=checkpoint();
            if(current!=null&&!current.equals(recorded)){
                recorded=current; preferences.edit().putString("checkpoint",current).apply();
            }
        }
        void suspend(){
            clearTouches();
            if(playing())press(25);
            awake=false;
            last=0;
            syncSave();
        }
        void wake(){awake=true;last=0;invalidate();}
        void releaseAudio(){if(tones!=null){tones.release();tones=null;}}
        void beep(int id,int duration){
            if(!sound)return;
            try{
                if(tones==null)tones=new ToneGenerator(AudioManager.STREAM_MUSIC,29);
                tones.startTone(id,duration);
            }catch(RuntimeException ignored){}
        }

        @Override protected void onDraw(Canvas c) {
            long now=System.nanoTime();
            float dt=last==0?0:Math.min(.10f,(now-last)*1e-9f);
            last=now;
            canvas=c;
            if(awake && playing()){
                int old=mode();
                advance(dt,s);
                if(mode()!=old){clearTouches();syncSave();}
                if(s[18]>hadMuzzle+.05f)beep(ToneGenerator.TONE_PROP_BEEP,42);
                if(s[17]>hadHit+.05f)beep(ToneGenerator.TONE_PROP_NACK,94);
            }
            hadMuzzle=s[18]; hadHit=s[17];
            c.drawColor(0xff101719);
            scale=Math.min(getWidth()/W,getHeight()/H);
            if(scale<=0)return;
            originX=(getWidth()-scale*W)/2;originY=(getHeight()-scale*H)/2;
            c.save();
            c.translate(originX,originY);c.scale(scale,scale);
            c.clipRect(0,0,W,H);
            hits=0;
            world();
            if(mode()==DRIVE) headsUp();
            else if(mode()==MARKET) market();
            else screen();
            c.restore();
            if(awake&&playing())postInvalidateOnAnimation();
        }

        private void box(float x,float y,float w,float h,int color){
            p.setColor(color);canvas.drawRect(x,y,x+w,y+h,p);
        }
        private void round(float x,float y,float w,float h,float radius,int color){
            p.setColor(color);canvas.drawRoundRect(x,y,x+w,y+h,radius,radius,p);
        }
        private void circle(float x,float y,float radius,int color){
            p.setColor(color);canvas.drawCircle(x,y,radius,p);
        }
        private void oval(float x,float y,float w,float h,int color){
            p.setColor(color);canvas.drawOval(x,y,x+w,y+h,p);
        }
        private void poly(int color,float... xy){
            shape.rewind();shape.moveTo(xy[0],xy[1]);
            for(int i=2;i<xy.length;i+=2)shape.lineTo(xy[i],xy[i+1]);
            shape.close();p.setColor(color);canvas.drawPath(shape,p);
        }
        private void line(float ax,float ay,float bx,float by,float width,int color){
            p.setColor(color);p.setStrokeWidth(width);canvas.drawLine(ax,ay,bx,by,p);
        }
        private void text(String value,float x,float y,float size,int color,boolean bold){
            t.setTypeface(bold?heavy:sans);t.setTextSize(size);t.setColor(color);
            canvas.drawText(value,x,y,t);
        }
        private void center(String value,float x,float y,float size,int color,boolean bold){
            t.setTypeface(bold?heavy:sans);t.setTextSize(size);t.setColor(color);
            canvas.drawText(value,x-t.measureText(value)/2,y,t);
        }
        private void gradient(float y,float height,int top,int bottom){
            p.setColor(Color.WHITE);
            p.setShader(new LinearGradient(0,y,0,y+height,top,bottom,Shader.TileMode.CLAMP));
            canvas.drawRect(0,y,W,y+height,p);
            p.setShader(null);
        }
        private void panel(float x,float y,float w,float h,int fill){
            round(x,y,w,h,12,BORDER);
            round(x+1,y+1,w-2,h-2,11,fill);
        }
        private void hit(float x,float y,float w,float h,int command){
            float[] rect=hitRects[hits++];
            rect[0]=x;rect[1]=y;rect[2]=x+w;rect[3]=y+h;rect[4]=command;
        }
        private void button(String name,String hint,float x,float y,float w,float h,int command,boolean primary,boolean available){
            panel(x,y,w,h,!available?0xe8253032:primary?GOLD:0xe8314448);
            int color=!available?DIM:primary?DARK:LIGHT;
            if(hint.isEmpty())center(name,x+w/2,y+h*.63f,21,color,true);
            else{
                center(name,x+w/2,y+h*.44f,19,color,true);
                center(hint,x+w/2,y+h*.77f,hint.length()>30?11:13,color,false);
            }
            if(available)hit(x,y,w,h,command);
        }

        private float factor(float z){return 29f/(29f+Math.max(0,z));}
        private float y(float z){return HORIZON+(H-HORIZON)*factor(z);}
        private float half(float z){return 18+447*factor(z);}
        private float base(float z){
            float road=s[2]+s[1]*LEG;
            double offset=Math.sin((road+z)/176)-Math.sin(road/176);
            return W/2-s[8]*27+(float)(offset*Math.min(1,z/62)*321*(1-factor(z)));
        }
        private float mx(float z,float lane){return base(z)+lane*half(z)*.61f;}

        private void world(){
            int area=area(),land=LAND[area];
            gradient(0,265,SKY[area],SUN[area]);
            int tone=area==0?0:area==1?0x24af7e54:area==2?0x355d808f:0x527a4141;
            art.sky(canvas,W,258,(float)Math.sin((s[2]+s[1]*LEG)/175)*23,tone);
            for(int layer=0;layer<2;layer++){
                shape.rewind();shape.moveTo(0,245);
                for(int x=0;x<=W+22;x+=22){
                    float scroll=x+(s[2]+s[1]*LEG)*(.06f+layer*.05f);
                    double rise=Math.sin(scroll/123+layer*3)*11+Math.sin(scroll/36+layer)*7;
                    shape.lineTo(x,210+layer*9+(float)rise);
                }
                shape.lineTo(W,261);shape.lineTo(0,261);shape.close();
                p.setColor(layer==0?0xff535f58:land);
                canvas.drawPath(shape,p);
            }
            for(int k=41;k>0;k--){
                float a=VIEW*(float)Math.pow((k-1)/41f,1.9),b=VIEW*(float)Math.pow(k/41f,1.9);
                float y0=y(a),y1=y(b),x0=base(a),x1=base(b),h0=half(a),h1=half(b);
                boolean alternate=(int)((s[2]+a)/17)%2==0;
                box(0,y1,W,y0-y1+1,alternate?land:0xff666a5e);
                poly(0xff93846c,x0-h0-12*factor(a),y0,x0+h0+12*factor(a),y0,x1+h1+12*factor(b),y1,x1-h1-12*factor(b),y1);
                poly(alternate?0xff343e42:0xff374146,x0-h0,y0,x0+h0,y0,x1+h1,y1,x1-h1,y1);
                if((int)((s[2]+(a+b)/2)/13)%2==0){
                    for(int sign=-1;sign<=1;sign+=2){
                        float lo=x0+sign*h0*.31f,hi=x1+sign*h1*.31f;
                        poly(0xffd1ba98,lo-3*factor(a),y0,lo+3*factor(a),y0,hi+3*factor(b),y1,hi-3*factor(b),y1);
                    }
                }
            }
            // Static defects are anchored to world-distance, so they move with the road.
            int first=(int)((s[2]+VIEW)/11)*11;
            for(int mark=first;mark>s[2]+3;mark-=11){
                int hash=mark*1103515245+12345;
                float z=mark-s[2],f=factor(z),xx=mx(z,((hash>>>16)%230-115)/100f),yy=y(z);
                float span=5+(hash>>>9&27);
                line(xx,yy,xx+span*f,yy+4*f,Math.max(0.5f,1.5f*f),0x6521282b);
                if((hash&31)>22)line(xx+8*f,yy+2*f,xx-3*f,yy+7*f,Math.max(.5f,f),0x5b9a886a);
            }
            float gate=LEG-s[2];
            if(gate<237 && mode()!=MARKET)drawGate(gate);
            for(int meter=(int)((s[2]+VIEW)/32)*32;meter>s[2]+10;meter-=32){
                landmark(meter-s[2],-1,meter/32);
                landmark(meter-s[2]+3,1,meter/32+1);
            }
            int n=(int)s[26];
            for(int i=0;i<n;i++){
                int at=HEADER+i*OBJECT,o=i;
                while(o>0&&s[order[o-1]+1]<s[at+1]){order[o]=order[o-1];o--;}
                order[o]=at;
            }
            for(int i=0;i<n;i++) object(order[i]);
            car(9,s[8],(int)s[13],false,1.24f);
            if(s[18]>0 && mode()==DRIVE){
                float x=mx(9,s[27]),y=y(9)-31;
                line(x,y,x*.32f+base(125)*.68f,y(135)-4,2.4f,0xb0ffd980);
                circle(x,y,6,0xffffbd65);
            }
            float fog=Math.min(1,Math.max(0,(145-s[4])/145));
            gradient(H-170-120*fog,170+120*fog,0x00151e24,(int)(60+184*fog)<<24|0x00121b1f);
            if(s[17]>.32f)box(0,0,W,H,0x16782d2a);
        }

        private void landmark(float z,int side,int n){
            if(z<0 || z>VIEW)return;
            float f=factor(z);canvas.save();
            canvas.translate(mx(z,side*(2.03f+(n%3)*.14f)),y(z));canvas.scale(f,f);
            oval(-23,-2,46,8,0x62191f20);
            if(n%7==0){
                box(-22,-36,43,35,0xff605d57);
                poly(0xffaba184,-28,-36,-12,-56,23,-45,27,-36);
                box(-9,-25,19,15,0xff2e3e3a);
            }else if(n%4==0){
                box(-2,-68,5,69,0xff767d6a);
                box(-17,-62,36,5,0xff8e9580);
                circle(14,-60,3,0xffffcc83);
            }else{
                poly(0xff988d73,-13,0,-13,-10,-6,-19,10,-16,16,0);
                poly(0xff625d50,-13,0,-3,-9,10,-16,16,0);
            }
            canvas.restore();
        }

        private void drawGate(float z){
            float f=factor(z);canvas.save();canvas.translate(base(z),y(z));canvas.scale(f,f);
            box(-285,-132,54,132,0xff546b62);box(230,-132,54,132,0xff546b62);
            box(-293,-152,584,58,0xff213b3d);
            box(-290,-151,580,4,MINT);
            center("REFUGIO",0,-115,40,LIGHT,true);
            circle(-254,-80,9,MINT);circle(252,-80,9,MINT);
            canvas.restore();
        }

        private void car(float z,float lane,int tier,boolean enemy,float magnify){
            float f=factor(z)*magnify,x=mx(z,lane),py=y(z),size=(49+tier*2)*f;
            oval(x-size*1.1f,py-4*f,size*2.2f,15*f,0x7f12191b);
            if(enemy && z>76){
                art.sprite(canvas,tier,x,py,size*5.7f,.69f);
                return;
            }
            float yaw=enemy?-0.13f:0.23f + s[29]*0.065f - s[8]*.11f;
            float roll=enemy?0:-s[29]*.040f+(float)Math.sin(s[16]*27)*(1-s[30])*.055f;
            float pitch=.39f+(s[17]>.31f?.04f:0)+(float)Math.sin(s[16]*22)*(1-s[30])*.014f;
            art.vehicle(canvas,tier,x,py,size,yaw,roll,pitch,enemy);
            if(!enemy && s[28]>0 && mode()==DRIVE){
                poly(0xffa1f4d8,x-15*f,py+5*f,x-5*f,py+5*f,x-10*f,py+(34+(float)Math.sin(s[16]*53)*7)*f);
                poly(0xffa1f4d8,x+6*f,py+5*f,x+15*f,py+5*f,x+12*f,py+(34+(float)Math.sin(s[16]*59)*7)*f);
            }
        }

        private void object(int index){
            int kind=(int)s[index],hp=(int)s[index+3];
            float z=s[index+1],lane=s[index+2];
            if(z<0 || z>VIEW)return;
            float f=factor(z),x=mx(z,lane),y0=y(z);
            if(kind==3||kind==8){
                car(z,lane,kind==8?5:3,true,kind==8?1.19f:.96f);
                box(x-19*f,y0-102*f,38*f,4*f,0xff402f34);
                box(x-19*f,y0-102*f,38*f*Math.min(1,hp/(kind==8?12f:3f)),4*f,CORAL);
                return;
            }
            canvas.save();canvas.translate(x,y0);canvas.scale(f,f);
            if(kind==2){
                oval(-43,-3,86,17,0x881e2628);
                poly(0xffb19379,-37,-3,-30,-24,-18,-25,-4,-41,18,-31,26,-18,42,-10,31,2);
                poly(0xff68584b,-38,-3,-29,-24,-12,-15,2,-20,22,-11,31,2);
            }else if(kind==6){
                oval(-36,-2,72,10,0x70172023);
                art.sprite(canvas,10,0,-12+(float)Math.sin(s[16]*6+lane)*4,119,.75f);
                box(-13,-66,26,4,0xff462930);
                box(-13,-66,26*Math.min(1,hp/3f),4,CORAL);
            }else if(kind==7){
                circle(0,-22,13,0x66ff6e4a);
                oval(-5,-28,10,18,0xffffa26e);
            }else{
                float bob=(float)Math.sin(s[16]*6+s[index+4]) * 3;
                int icon=kind==1?6:kind==4?8:kind==9?9:7;
                oval(-24,-2,48,8,0x88222b28);
                art.sprite(canvas,icon,0,bob-5,82,.70f);
            }
            canvas.restore();
        }

        private int value(int i){return (int)s[i];}
        private void bar(float x,float y,float width,float value,int color){
            round(x,y,width,6,3,0xff152426);
            if(value>0)round(x,y,width*Math.min(1,value),6,3,color);
        }
        private void stat(float x,float width,String label,String val,int color,float progress){
            panel(x,11,width,61,PANEL);
            text(label,x+10,31,13,DIM,false);
            text(val,x+10,53,21,color,true);
            if(progress>=0)bar(x+10,61,width-20,progress,color);
        }
        private String recipe(){
            if (value(13)>=5) return "Evolución máxima";
            if(s[35]>0 && s[31]<s[35]) return "Faltan "+value(35)+" circuitos";
            if(s[36]>0 && s[33]<s[36]) return "Falta un núcleo";
            return value(23)+" chatarra · "+value(24)+" aleación · "+value(25)+" células";
        }
        private boolean canBuild(){
            return value(13)<5 && s[9]>=s[23] && s[10]>=s[24] && s[11]>=s[25] && s[31]>=s[35] && s[33]>=s[36];
        }
        private String notice(){
            int id=value(19);
            return id>=0&&id<NOTICES.length?NOTICES[id]:"";
        }
        private void headsUp(){
            stat(12,172,AREAS[area()],Math.max(0,(int)(LEG-s[2]))+" m",LIGHT,s[2]/LEG);
            stat(193,129,"Niebla",value(4)+" m",s[4]<75?CORAL:MINT,s[4]/265);
            stat(331,141,"Integridad",value(5)+" / "+value(6),s[5]<40?CORAL:MINT,s[5]/s[6]);
            stat(481,149,"Impulso",value(7)+" %",GOLD,s[7]/100);
            stat(639,311,"Chatarra   /   Aleación   /   Células   /   Créditos",
                value(9)+"           "+value(10)+"          "+value(11)+"           "+value(12),LIGHT,-1);
            button("Pausa","",960,12,128,60,25,false,true);
            button("Izquierda","",12,514,155,72,13,false,true);
            button("Derecha","",175,514,155,72,14,false,true);
            button("Síntesis",recipe(),358,514,242,72,24,canBuild(),canBuild());
            button("Impulso","Mantén pulsado",758,514,150,72,20,false,true);
            button("Disparar","Mantén pulsado",916,514,172,72,22,true,true);
            text(VEHICLES[value(13)],14,493,23,LIGHT,true);
            text(value(37)+" km/h",392,493,21,GOLD,true);
            text("Circuitos "+value(31)+"   Sellos "+value(32)+"   Núcleos "+value(33),775,493,16,MINT,true);
            if(s[30]<.91f)text("Firme irregular",522,493,16,CORAL,true);
            String currentNotice=notice();
            if(!currentNotice.isEmpty()){
                panel(379,83,342,36,0xd031393c);
                center(currentNotice,550,107,17,MINT,true);
            }
        }

        private void market(){
            box(0,0,W,H,0x91101719);
            panel(24,22,1052,556,0xf21d2b2e);
            text("PUESTO "+value(1)+" / 3",49,51,17,GOLD,true);
            text(POSTS[area()],47,91,39,LIGHT,true);
            text(CHAPTERS[area()],50,121,16,DIM,false);
            text("Chatarra "+value(9)+"     Aleación "+value(10)+"     Células "+value(11)+"     Créditos "+value(12),
                50,150,21,MINT,true);
            text("Circuitos "+value(31)+"     Sellos "+value(32)+"     Núcleos "+value(33),707,150,16,GOLD,true);
            int price=7+value(1);
            button("Comprar 2 células",price+" créditos",50,173,318,64,31,false,s[12]>=price);
            button("Comprar 6 de chatarra","8 créditos",391,173,318,64,32,false,s[12]>=8);
            button("Cambiar 6 de chatarra","Recibes 2 de aleación",732,173,318,64,33,false,s[9]>=6);
            button("Vender 2 de aleación","Recibes 9 créditos",50,247,318,64,34,false,s[10]>=2);
            button("Mejorar torreta · "+value(14)+"/2","13 créditos y 2 de aleación",391,247,318,64,35,false,
                s[14]<2 && s[12]>=13 && s[10]>=2);
            button("Afinar motor · "+value(15)+"/2","14 créditos y 2 células",732,247,318,64,36,false,
                s[15]<2 && s[12]>=14 && s[11]>=2);
            button(s[22]>0?"Encargo en curso":"Aceptar encargo","Entrega 1 célula por 20 créditos y 1 aleación",
                50,321,477,64,37,false,s[22]==0);
            button("Evolucionar vehículo",recipe(),550,321,500,64,24,canBuild(),canBuild());
            int stop=area();
            String buyer=stop==1?"Ema: 1 sello por 1 circuito":stop==2?"Nilo: 1 sello por 3 aleaciones":"Iria: 1 sello por 13 créditos";
            button("Intercambiar sello",buyer,50,395,477,64,38,false,s[32]>=1);
            String deal=stop==1?"1 circuito por 11 créditos":stop==2?"2 circuitos por 10 créditos":"1 núcleo por 22 créditos y 2 circuitos";
            boolean canTrade=stop==1?s[12]>=11:stop==2?s[12]>=10:s[12]>=22&&s[31]>=2;
            button("Oferta del puesto",deal,550,395,500,64,39,false,canTrade);
            text(VEHICLES[value(13)]+"  ·  "+AREAS[area()],50,499,23,LIGHT,true);
            text(notice(),50,530,16,MINT,true);
            button("Salir a la carretera","Punto de control guardado",685,475,365,75,30,true,true);
        }

        private void screen(){
            box(0,0,W,H,0x85111619);
            panel(24,23,1052,553,0xd91b2528);
            int mode=mode();
            if(mode==READY){
                text("SUPERVIVENCIA EN LA CARRETERA",58,87,20,GOLD,true);
                text("Ruta de Ceniza",53,172,76,LIGHT,true);
                text("La niebla avanza por detrás. Salva las piezas que otros dejan en la cuneta.",60,231,23,LIGHT,false);
                text("Construye tu vehículo, negocia en los puestos y alcanza el refugio costero.",60,264,22,DIM,false);
                text("Toca un carril para cambiar de dirección. Mantén Disparar para combatir.",60,312,18,DIM,false);
                text("Las piezas se recogen al pasar sobre ellas. Síntesis gasta materiales y evoluciona el vehículo.",60,341,17,DIM,false);
                text("Versión jugable 0.2.0",60,528,16,DIM,false);
                button("Comenzar la ruta","4 sectores · 5 km",60,393,515,86,1,true,true);
                button(sound?"Sonido activado":"Sonido desactivado","",600,393,360,86,40,false,true);
            }else if(mode==PAUSE){
                text("En pausa",54,154,65,LIGHT,true);
                text(VEHICLES[value(13)]+"  ·  "+AREAS[area()],58,211,24,MINT,false);
                text("← / → carril   ·   Espacio dispara   ·   Shift impulso   ·   E síntesis",58,280,19,DIM,false);
                button("Continuar","",58,370,350,83,25,true,true);
                button(sound?"Sonido activado":"Sonido desactivado","",426,370,275,83,40,false,true);
                button("Reiniciar campaña","Comenzar desde las salinas",719,370,319,83,3,false,true);
            }else{
                boolean won=mode==WON;
                text(won?"Refugio a salvo":notice(),54,151,64,won?MINT:CORAL,true);
                text(won?"La compuerta del refugio se cierra. La niebla queda al otro lado.":
                    "Recupera el vehículo y el inventario del último puesto.",58,211,22,LIGHT,false);
                text("Vehículo  ·  "+VEHICLES[value(13)],58,271,20,DIM,false);
                text("Enemigos abatidos  "+value(20)+"    Encargos entregados  "+value(21),58,306,20,DIM,false);
                if(!won)button("Cargar punto de control","",58,367,480,88,2,true,true);
                button("Nueva campaña","",won?58:553,367,won?480:485,88,3,won,true);
            }
        }

        private void use(int command){
            if(command==40){
                sound=!sound;preferences.edit().putBoolean("sound",sound).apply();
                beep(ToneGenerator.TONE_PROP_ACK,80);invalidate();
            }else{
                press(command);
                if(command==24||command>=31&&command<=39)beep(ToneGenerator.TONE_PROP_ACK,85);
            }
        }
        private void clearTouches(){
            boostPointer=-1;firePointer=-1;
            action(21);action(23);
        }
        @Override public boolean onTouchEvent(MotionEvent event){
            int kind=event.getActionMasked(), idx=event.getActionIndex(), id=event.getPointerId(idx);
            if(kind==MotionEvent.ACTION_CANCEL){clearTouches();return true;}
            if(kind==MotionEvent.ACTION_UP||kind==MotionEvent.ACTION_POINTER_UP){
                if(id==boostPointer){boostPointer=-1;press(21);}
                if(id==firePointer){firePointer=-1;press(23);}
                return true;
            }
            if(kind!=MotionEvent.ACTION_DOWN&&kind!=MotionEvent.ACTION_POINTER_DOWN)return true;
            float x=(event.getX(idx)-originX)/scale,y=(event.getY(idx)-originY)/scale;
            for(int i=0;i<hits;i++){
                float[] target=hitRects[i];
                if(x<target[0]||y<target[1]||x>target[2]||y>target[3])continue;
                int command=(int)target[4];
                if(command==20)boostPointer=id;
                if(command==22)firePointer=id;
                use(command);
                return true;
            }
            if(playing()&& x>=0&&x<=W&&y>95&&y<505){
                int lane=x<base(9)-half(9)*.3f?0:x>base(9)+half(9)*.3f?2:1;
                press(10+lane);
            }
            return true;
        }

        @Override public boolean onKeyDown(int code,KeyEvent e){
            if(code==KeyEvent.KEYCODE_ESCAPE&&(mode()==DRIVE||mode()==PAUSE)){
                if(e.getRepeatCount()==0)press(25);
                return true;
            }
            if(!playing()){
                if(code==KeyEvent.KEYCODE_ENTER && e.getRepeatCount()==0){
                    if(mode()==READY)press(1);
                    else if(mode()==MARKET)press(30);
                    else if(mode()==PAUSE)press(25);
                    else if(mode()==LOST)press(2);
                    else if(mode()==WON)press(3);
                    return true;
                }
                return super.onKeyDown(code,e);
            }
            if(e.getRepeatCount()==0){
                switch(code){
                    case KeyEvent.KEYCODE_DPAD_LEFT: case KeyEvent.KEYCODE_A: press(13);return true;
                    case KeyEvent.KEYCODE_DPAD_RIGHT: case KeyEvent.KEYCODE_D: press(14);return true;
                    case KeyEvent.KEYCODE_SPACE: press(22);return true;
                    case KeyEvent.KEYCODE_SHIFT_LEFT: case KeyEvent.KEYCODE_DPAD_UP: press(20);return true;
                    case KeyEvent.KEYCODE_E: press(24);return true;
                    default: break;
                }
            }
            return super.onKeyDown(code,e);
        }
        @Override public boolean onKeyUp(int code,KeyEvent e){
            if(code==KeyEvent.KEYCODE_SPACE){press(23);return true;}
            if(code==KeyEvent.KEYCODE_SHIFT_LEFT||code==KeyEvent.KEYCODE_DPAD_UP){press(21);return true;}
            return super.onKeyUp(code,e);
        }
    }
}
