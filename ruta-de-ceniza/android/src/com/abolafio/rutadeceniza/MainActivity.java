package com.abolafio.rutadeceniza;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Canvas;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.media.AudioManager;
import android.media.ToneGenerator;
import android.os.Bundle;
import android.opengl.GLSurfaceView;
import android.widget.FrameLayout;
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
    private GLSurfaceView surface;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        SharedPreferences prefs = getSharedPreferences("ruta-ceniza-v1", MODE_PRIVATE);
        initialize(System.nanoTime(), prefs.getString("checkpoint", ""));
        surface = new GLSurfaceView(this);
        surface.setEGLContextClientVersion(3);
        surface.setEGLConfigChooser(true);
        surface.setPreserveEGLContextOnPause(true);
        RoadRenderer renderer = new RoadRenderer(getAssets(), new RoadRenderer.Status() {
            @Override public void failed(final String reason) {
                runOnUiThread(new Runnable() {
                    @Override public void run() { if (road != null) road.graphicsFailed(reason); }
                });
            }
        });
        surface.setRenderer(renderer);
        surface.setRenderMode(GLSurfaceView.RENDERMODE_WHEN_DIRTY);
        road = new RoadView(this, prefs, surface, renderer);
        FrameLayout root = new FrameLayout(this);
        root.addView(surface, new FrameLayout.LayoutParams(-1,-1));
        root.addView(road, new FrameLayout.LayoutParams(-1,-1));
        setContentView(root);
        road.requestFocus();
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
        if (surface != null) surface.onPause();
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        if (surface != null) surface.onResume();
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
        private static final float W=1100,H=600,LEG=1250;
        private static final int READY=0, DRIVE=1, MARKET=2, LOST=3, WON=4, PAUSE=5;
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
        private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG), t=new Paint(Paint.ANTI_ALIAS_FLAG);
        private final float[] s=new float[RoadRenderer.PACKET];
        private final GLSurfaceView surface;
        private final RoadRenderer renderer;
        private final Bitmap spriteAtlas;
        private final Paint spritePaint=new Paint(Paint.FILTER_BITMAP_FLAG);
        private final Rect spriteRect=new Rect();
        private final RectF spriteTarget=new RectF();
        private String graphicsError;
        private final SharedPreferences preferences;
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

        RoadView(Context ctx, SharedPreferences prefs, GLSurfaceView surface, RoadRenderer renderer) {
            super(ctx);
            this.surface=surface;
            this.renderer=renderer;
            preferences=prefs;
            Bitmap atlas=null;
            try(java.io.InputStream asset=ctx.getAssets().open("sprites.png")) {
                atlas=BitmapFactory.decodeStream(asset);
            } catch(java.io.IOException ignored) {}
            spriteAtlas=atlas;
            recorded=prefs.getString("checkpoint","");
            sound=prefs.getBoolean("sound",false);
            setFocusable(true);
            setFocusableInTouchMode(true);
            requestFocus();
            advance(0,s);
        }

        void graphicsFailed(String reason){
            graphicsError=reason;
            if(playing())press(25);
            invalidate();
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
            renderer.publish(s);
            surface.requestRender();
            scale=Math.min(getWidth()/W,getHeight()/H);
            if(scale<=0)return;
            originX=(getWidth()-scale*W)/2;originY=(getHeight()-scale*H)/2;
            c.save();
            c.translate(originX,originY);c.scale(scale,scale);
            c.clipRect(0,0,W,H);
            hits=0;
            if(graphicsError!=null) {
                box(0,0,W,H,0xff101719);
                center(graphicsError,W/2,H/2,27,LIGHT,true);
            }
            else if(mode()==DRIVE) headsUp();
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
        private void text(String value,float x,float y,float size,int color,boolean bold){
            t.setTypeface(bold?heavy:sans);t.setTextSize(size);t.setColor(color);
            canvas.drawText(value,x,y,t);
        }
        private void center(String value,float x,float y,float size,int color,boolean bold){
            t.setTypeface(bold?heavy:sans);t.setTextSize(size);t.setColor(color);
            canvas.drawText(value,x-t.measureText(value)/2,y,t);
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

        private void inventorySprite(int cell,float x,float y,float size){
            if(spriteAtlas==null)return;
            int left=cell%4*160,top=cell/4*160;
            spriteRect.set(left,top,left+160,top+160);
            spriteTarget.set(x,y,x+size,y+size);
            canvas.drawBitmap(spriteAtlas,spriteRect,spriteTarget,spritePaint);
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
            inventorySprite(value(13),10,438,65);
            text(VEHICLES[value(13)],71,493,23,LIGHT,true);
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
            inventorySprite(value(13),49,461,68);
            text(VEHICLES[value(13)]+"  ·  "+AREAS[area()],115,499,23,LIGHT,true);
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
                text("Versión 0.3.0 · OpenGL ES 3D",60,528,16,DIM,false);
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
            if(graphicsError!=null)return true;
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
                int lane=x<440?0:x>660?2:1;
                press(10+lane);
            }
            return true;
        }

        @Override public boolean onKeyDown(int code,KeyEvent e){
            if(graphicsError!=null)return super.onKeyDown(code,e);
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
