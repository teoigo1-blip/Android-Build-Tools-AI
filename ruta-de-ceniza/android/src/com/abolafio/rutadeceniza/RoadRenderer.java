package com.abolafio.rutadeceniza;

import android.content.res.AssetManager;
import android.opengl.GLES30;
import android.opengl.GLSurfaceView;
import android.opengl.Matrix;
import android.util.Log;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import javax.microedition.khronos.egl.EGLConfig;
import javax.microedition.khronos.opengles.GL10;

final class RoadRenderer implements GLSurfaceView.Renderer {
    static final int PACKET = 38 + 64 * 6;
    private static final float LANE = 3.65f;
    private static final float SCALE = .63f;
    private static final float[] FOG = {.59f,.52f,.45f, .52f,.47f,.44f, .43f,.50f,.56f, .44f,.38f,.46f};
    private static final String VERT = "#version 300 es\n" +
        "layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNormal; layout(location=2) in vec3 aColor;\n" +
        "uniform mat4 uVp,uModel; out vec3 vWorld,vNormal,vColor;\n" +
        "void main(){ vec4 w=uModel*vec4(aPos,1.0); vWorld=w.xyz; vNormal=mat3(uModel)*aNormal; vColor=aColor;gl_Position=uVp*w; }";
    private static final String FRAG = "#version 300 es\nprecision highp float;\n" +
        "in vec3 vWorld,vNormal,vColor; uniform vec3 uEye,uFog,uTint; uniform float uTravel,uDust,uTexture,uGlow; out vec4 pixel;\n" +
        "float grain(vec2 x){return fract(sin(dot(x,vec2(12.9898,78.233)))*43758.5453);}\n" +
        "void main(){vec3 normal=normalize(vNormal); vec3 sun=normalize(vec3(-0.74,0.65,-0.26));\n" +
        "float lit=max(0.0,dot(normal,sun)); vec3 toward=normalize(uEye-vWorld);\n" +
        "float highlight=pow(max(0.0,dot(reflect(-sun,normal),toward)),23.0);\n" +
        "vec2 uv=vec2(vWorld.x,vWorld.z-uTravel); float material=mix(1.0,0.78+0.20*grain(floor(uv*16.0))+0.14*grain(floor(uv*1.1)),uTexture);\n" +
        "vec3 color=vColor*uTint*material*(0.52+0.55*lit)+vec3(1.0,0.73,0.49)*highlight*0.12 + vColor*uGlow;\n" +
        "float d=length(uEye-vWorld); float haze=1.0-exp(-d*(0.0039+uDust*0.005));\n" +
        "vec3 fog=mix(uFog,uFog*0.31,uDust*exp(-max(0.0,-vWorld.z)*0.024)); pixel=vec4(mix(color,fog,haze),1.0);}";
    private static final String SKY_VERT = "#version 300 es\nout vec2 uv;\n" +
        "void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));uv=p;gl_Position=vec4(p*2.0-1.0,0,1);}";
    private static final String SKY_FRAG = "#version 300 es\nprecision highp float; in vec2 uv; uniform vec3 uFog; uniform float uTravel,uDust; out vec4 pixel;\n" +
        "float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}\n" +
        "float n(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}\n" +
        "void main(){float t=smoothstep(.35,1.0,uv.y);vec3 c=mix(uFog,vec3(.11,.21,.27),t);\n" +
        "vec2 s=vec2((uv.x-.76)*1.83,uv.y-.70);float d=length(s);\n" +
        "c+=vec3(.48,.26,.11)*exp(-9.0*d)+vec3(.67,.48,.28)*(1.0-smoothstep(.032,.036,d));\n" +
        "vec2 q=vec2(uv.x*9.0+uTravel*.001,uv.y*34.0);float clouds=n(q)*.63+n(q*2.15)*.25+n(q*4.4)*.12;\n" +
        "c=mix(c,vec3(.46,.48,.46),smoothstep(.48,.74,clouds)*.31*t);pixel=vec4(mix(c,c*.55,uDust*.6),1);}";
    private static final float WHITE = 1f;
    private static final float[] IDENTITY = new float[16];
    static { Matrix.setIdentityM(IDENTITY,0); }

    interface Status { void failed(String reason); }
    private final AssetManager assets;
    private final Status status;
    private final float[] latest = new float[PACKET];
    private final float[] s = new float[PACKET];
    private final float[] view = new float[16], projection = new float[16], vp = new float[16], model = new float[16];
    private final float[] eye = new float[3];
    private final Mesh[] vehicles = new Mesh[6];
    private final Geometry terrain = new Geometry(140_000);
    private Mesh road, cube, rock, drone;
    private int program, skyProgram, skyFog, skyTravel, skyDust, vao;
    private int uVp,uModel,uEye,uFog,uTint,uTravel,uDust,uTexture,uGlow;
    private int width, height, area;
    private float offset, dust;
    private boolean ready, rendered, drivingRendered;

    RoadRenderer(AssetManager assets, Status status) { this.assets=assets; this.status=status; }

    void publish(float[] state) {
        synchronized(latest) { System.arraycopy(state,0,latest,0,PACKET); }
    }

    @Override public void onSurfaceCreated(GL10 unused,EGLConfig config) {
        ready=false;
        rendered=false;
        drivingRendered=false;
        try {
            program=program(VERT,FRAG);
            skyProgram=program(SKY_VERT,SKY_FRAG);
            uVp=uniform(program,"uVp");uModel=uniform(program,"uModel");uEye=uniform(program,"uEye");
            uFog=uniform(program,"uFog");uTint=uniform(program,"uTint");uTravel=uniform(program,"uTravel");
            uDust=uniform(program,"uDust");uTexture=uniform(program,"uTexture");uGlow=uniform(program,"uGlow");
            skyFog=uniform(skyProgram,"uFog");skyTravel=uniform(skyProgram,"uTravel");skyDust=uniform(skyProgram,"uDust");
            int[] names=new int[1];
            GLES30.glGenVertexArrays(1,names,0);vao=names[0];
            GLES30.glBindVertexArray(vao);
            loadVehicles();
            road=new Mesh();
            Geometry g=new Geometry(1600);
            g.box(0,0,0,2,2,2,0xffffff);cube=new Mesh();cube.upload(g,GLES30.GL_STATIC_DRAW);
            g.clear();g.rock(0,0,0,1,1,1,0xffffff,47);rock=new Mesh();rock.upload(g,GLES30.GL_STATIC_DRAW);
            g.clear();g.box(0,0,0,1.9f,.38f,.77f,0x7d9690);
            g.box(0,0,0,.62f,.65f,.82f,0x708781);g.box(0,-.12f,.46f,.34f,.18f,.12f,0xff7d58);
            g.box(-.72f,.24f,0,.62f,.07f,.45f,0x3e5554);g.box(.72f,.24f,0,.62f,.07f,.45f,0x3e5554);
            drone=new Mesh();drone.upload(g,GLES30.GL_STATIC_DRAW);
            GLES30.glClearDepthf(1);
            GLES30.glDepthFunc(GLES30.GL_LEQUAL);
            ready=true;
        }catch(IOException|IllegalStateException error) {
            Log.e("Ruta3D","No se pudo iniciar OpenGL ES",error);
            status.failed("No se pudo iniciar OpenGL ES 3.0");
        }
    }

    @Override public void onSurfaceChanged(GL10 unused,int w,int h) { width=w;height=h; }

    @Override public void onDrawFrame(GL10 unused) {
        if(!ready||width<1||height<1)return;
        synchronized(latest){System.arraycopy(latest,0,s,0,PACKET);}
        GLES30.glBindVertexArray(vao);
        GLES30.glClearColor(.055f,.077f,.082f,1);
        GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT|GLES30.GL_DEPTH_BUFFER_BIT);
        float fit=Math.min(width/1100f,height/600f);
        int vw=Math.round(1100*fit),vh=Math.round(600*fit);
        GLES30.glViewport((width-vw)/2,(height-vh)/2,vw,vh);
        area=Math.max(0,Math.min(3,(int)s[1]));
        offset=(area*1250f+s[2])*SCALE;
        dust=Math.max(0,Math.min(1,(127-s[4])/127f));
        final int f=area*3;
        GLES30.glDisable(GLES30.GL_DEPTH_TEST);
        GLES30.glUseProgram(skyProgram);
        GLES30.glUniform3f(skyFog,FOG[f],FOG[f+1],FOG[f+2]);
        GLES30.glUniform1f(skyTravel,offset);
        GLES30.glUniform1f(skyDust,dust);
        GLES30.glDrawArrays(GLES30.GL_TRIANGLES,0,3);

        float px=curve(0)+s[8]*LANE;
        eye[0]=px*.68f; eye[1]=3.65f; eye[2]=8.0f;
        Matrix.setLookAtM(view,0,eye[0],eye[1],eye[2],curve(-19)+s[8]*LANE*.31f,.68f,-19,0,1,0);
        Matrix.perspectiveM(projection,0,55,vw/(float)vh,.12f,475);
        Matrix.multiplyMM(vp,0,projection,0,view,0);
        GLES30.glEnable(GLES30.GL_DEPTH_TEST);
        GLES30.glUseProgram(program);
        GLES30.glUniformMatrix4fv(uVp,1,false,vp,0);
        GLES30.glUniform3fv(uEye,1,eye,0);
        GLES30.glUniform3f(uFog,FOG[f],FOG[f+1],FOG[f+2]);
        GLES30.glUniform1f(uTravel,offset);
        GLES30.glUniform1f(uDust,dust);
        buildTerrain();
        road.upload(terrain,GLES30.GL_STREAM_DRAW);
        draw(road,IDENTITY,WHITE,WHITE,WHITE,1,0);
        int n=Math.min(64,(int)s[26]);
        for(int i=0;i<n;i++)object(38+6*i);
        float deck=s[13]>=3?.03f:.06f;
        vehicle((int)s[13],px,deck,0,s[29]*6.5f,-s[29]*3.2f,false);
        if(s[18]>.015f) glowing(px,.95f,-2.45f,.13f,.12f,1.7f,1,.61f,.22f);
        if(s[28]>0) glowing(px,.24f,2.1f,.12f,.12f,.85f,.25f,.85f,1);
        boolean driving=(int)s[0]==1;
        if(!rendered || driving&&!drivingRendered){
            int error=GLES30.glGetError();
            if(error==GLES30.GL_NO_ERROR){
                Log.i("Ruta3D",(driving?"DRIVING_3D_OK ":"FRAME_3D_OK ")+GLES30.glGetString(GLES30.GL_VERSION));
            } else {
                Log.e("Ruta3D","FRAME_3D_ERROR "+error);status.failed("Error al dibujar la carretera 3D");
            }
            rendered=true;
            drivingRendered|=driving;
        }
    }

    private float curve(float z) {
        return ((float)Math.sin((offset-z)/81f)-(float)Math.sin(offset/81f))*9.4f;
    }

    private void buildTerrain(){
        terrain.clear();
        final int ground=area==0?0x9b8a69:area==1?0x887968:area==2?0x827875:0x807078;
        for(int row=0;row<76;row++){
            float z=13-row*4.4f,z2=z-4.4f,a=curve(z),b=curve(z2);
            terrain.strip(a,b,z,z2,-190,190,-.16f,ground);
            terrain.strip(a,b,z,z2,-6.8f,6.8f,-.052f,0x87785f);
            terrain.strip(a,b,z,z2,-5.7f,5.7f,0,0x343e45);
            terrain.strip(a,b,z,z2,-5.54f,-5.40f,.012f,0xc0ad89);
            terrain.strip(a,b,z,z2,5.40f,5.54f,.012f,0xc0ad89);
            for(float stripe=-LANE/2;stripe<=LANE/2;stripe+=LANE){
                float start=(float)Math.floor((offset-z)/9)*9;
                for(int marker=0;marker<2;marker++){
                    float from=offset-(start+marker*9);
                    float high=Math.min(from,z),low=Math.max(from-3.8f,z2);
                    if(high>low)terrain.strip(curve(high),curve(low),high,low,stripe-.045f,stripe+.045f,.017f,0xc8bda2);
                }
            }
        }
        int first=(int)Math.floor((offset-11)/13);
        for(int i=first;i<first+22;i++){
            int h=mix(i+area*581);
            float z=offset-i*13f;
            for(int side=-1;side<=1;side+=2){
                int q=mix(h+side*811);
                float x=curve(z)+side*(9+(q&15)*1.10f);
                if((q&7)==0){
                    terrain.box(x,.65f,z,3.8f,1.55f,2.5f,0x6f7770);
                    terrain.box(x,1.49f,z,3.95f,.19f,2.62f,0x545754);
                    terrain.box(x,.64f,z+1.31f,.71f,.81f,.08f,0x26373b);
                }else if((q&5)==4){
                    terrain.box(x,2.2f,z,.15f,4.4f,.19f,0x726f61);
                    terrain.box(x,4.18f,z,1.1f,.11f,.17f,0x574e44);
                }else{
                    terrain.rock(x,0,z,1.2f+(q&3)*.65f,.45f+(q>>>8&3)*.3f,1.0f+(q>>>4&3)*.5f,0x756b59,q);
                }
                if(i%3==0){
                    float far=side*(40+(q>>>7&31));
                    terrain.rock(x+far,-.13f,z-12,9+(q>>>3&15),5+(q>>>6&15),14+(q>>>5&15),0x6b6d64,q+6);
                }
            }
        }
        float goal=(1250-s[2])*SCALE;
        if(goal<210){
            float z=-goal, x=curve(z);
            terrain.box(x-5.3f,2.4f,z,1.5f,4.8f,1.8f,0x59665b);
            terrain.box(x+5.3f,2.4f,z,1.5f,4.8f,1.8f,0x59665b);
            terrain.box(x,4.8f,z,12,1.25f,1.6f,0x405554);
            terrain.box(x,5.02f,z+.82f,5.8f,.14f,.055f,0xa0e0b0);
        }
    }

    private void object(int i) {
        int kind=(int)s[i];float along=s[i+1];
        if(along<-2 || along>232)return;
        float z=-(along-9)*SCALE,x=curve(z)+s[i+2]*LANE;
        switch(kind){
            case 2:
                pose(x,-.03f,z,(s[i+4]*17)%360,0,1.35f,.78f,1.1f);
                draw(rock,model,.52f,.46f,.41f,.68f,0);break;
            case 3: case 8:
                vehicle(kind==8?5:3,x,.05f,z,0,0,true);break;
            case 6:
                pose(x,1.73f+(float)Math.sin(s[16]*4+s[i+4])*.17f,z,0,0,1,1,1);
                draw(drone,model,1,1,1,0,.12f);break;
            case 7:
                glowing(x,.67f,z,.11f,.085f,.48f,1,.32f,.14f);break;
            default:
                float bob=.56f+(float)Math.sin(s[16]*4+s[i+4])*.16f;
                pose(x,bob,z,(s[16]*49+s[i+4]*31)%360,0,.57f,.44f,.49f);
                float[] c=kind==1?SALVAGE:kind==4?CELL:kind==5?ALLOY:CREDIT;
                draw(cube,model,c[0],c[1],c[2],.23f,.22f);
                glowing(x,bob+.25f,z,.12f,.035f,.09f,c[0],c[1],c[2]);
        }
    }
    private static final float[] SALVAGE={.84f,.52f,.24f},CELL={.27f,.76f,.58f},ALLOY={.36f,.61f,.76f},CREDIT={.96f,.75f,.30f};

    private void vehicle(int tier,float x,float y,float z,float yaw,float tilt,boolean enemy){
        float heading=(curve(z-2)-curve(z+2))*13.5f;
        pose(x,y,z,-heading+yaw,tilt,1,1,1);
        draw(vehicles[Math.max(0,Math.min(5,tier))],model,enemy?1.12f:1,enemy?.79f:1,enemy?.70f:1,0,.05f);
    }

    private void glowing(float x,float y,float z,float w,float h,float d,float r,float g,float b) {
        pose(x,y,z,0,0,w,h,d);draw(cube,model,r,g,b,0,.78f);
    }
    private void pose(float x,float y,float z,float yaw,float tilt,float sx,float sy,float sz) {
        Matrix.setIdentityM(model,0);
        Matrix.translateM(model,0,x,y,z);
        Matrix.rotateM(model,0,yaw,0,1,0);
        Matrix.rotateM(model,0,tilt,0,0,1);
        Matrix.scaleM(model,0,sx,sy,sz);
    }
    private void draw(Mesh mesh,float[] matrix,float r,float g,float b,float texture,float glow) {
        GLES30.glUniformMatrix4fv(uModel,1,false,matrix,0);
        GLES30.glUniform3f(uTint,r,g,b);
        GLES30.glUniform1f(uTexture,texture);
        GLES30.glUniform1f(uGlow,glow);
        mesh.draw();
    }

    private void loadVehicles() throws IOException {
        byte[] bytes;
        try(InputStream input=assets.open("vehiculos.rdm");ByteArrayOutputStream buffer=new ByteArrayOutputStream()){
            byte[] batch=new byte[8192];int count;
            while((count=input.read(batch))!=-1)buffer.write(batch,0,count);
            bytes=buffer.toByteArray();
        }
        ByteBuffer data=ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN);
        if(data.remaining()<8||data.getInt()!=0x44334352||data.getInt()!=6)throw new IOException("Cabecera de malla");
        Geometry g=new Geometry(900*27);
        for(int m=0;m<vehicles.length;m++){
            if(data.remaining()<4)throw new IOException("Malla incompleta");
            int n=data.getInt();
            if(n<1||n>1700||data.remaining()<n*40)throw new IOException("Número de caras inválido");
            g.clear();
            for(int i=0;i<n;i++){
                int color=data.getInt();
                float ax=data.getFloat(),az=-data.getFloat(),ay=data.getFloat();
                float bx=data.getFloat(),bz=-data.getFloat(),by=data.getFloat();
                float cx=data.getFloat(),cz=-data.getFloat(),cy=data.getFloat();
                g.tri(ax,ay,az,bx,by,bz,cx,cy,cz,color);
            }
            vehicles[m]=new Mesh();vehicles[m].upload(g,GLES30.GL_STATIC_DRAW);
        }
        if(data.hasRemaining())throw new IOException("Malla con bytes extra");
    }

    private static int mix(int h){h^=h>>>16;h*=0x7feb352d;h^=h>>>15;h*=0x846ca68b;return h^(h>>>16);}
    private static int uniform(int p,String name){return GLES30.glGetUniformLocation(p,name);}
    private static int program(String vertex,String fragment){
        int vs=shader(GLES30.GL_VERTEX_SHADER,vertex),fs=shader(GLES30.GL_FRAGMENT_SHADER,fragment);
        int p=GLES30.glCreateProgram();GLES30.glAttachShader(p,vs);GLES30.glAttachShader(p,fs);
        GLES30.glLinkProgram(p);int[] good={0};GLES30.glGetProgramiv(p,GLES30.GL_LINK_STATUS,good,0);
        GLES30.glDeleteShader(vs);GLES30.glDeleteShader(fs);
        if(good[0]==0){String log=GLES30.glGetProgramInfoLog(p);GLES30.glDeleteProgram(p);throw new IllegalStateException(log);}
        return p;
    }
    private static int shader(int kind,String text){
        int s=GLES30.glCreateShader(kind);GLES30.glShaderSource(s,text);GLES30.glCompileShader(s);
        int[] good={0};GLES30.glGetShaderiv(s,GLES30.GL_COMPILE_STATUS,good,0);
        if(good[0]==0){String log=GLES30.glGetShaderInfoLog(s);GLES30.glDeleteShader(s);throw new IllegalStateException(log);}
        return s;
    }

    private static final class Mesh {
        final int name;
        int vertices;
        Mesh(){int[] n=new int[1];GLES30.glGenBuffers(1,n,0);name=n[0];}
        void upload(Geometry g,int usage){
            vertices=g.data.position()/9;
            g.data.flip();
            GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER,name);
            GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER,g.data.remaining()*4,g.data,usage);
        }
        void draw(){
            GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER,name);
            for(int i=0;i<3;i++){GLES30.glEnableVertexAttribArray(i);GLES30.glVertexAttribPointer(i,3,GLES30.GL_FLOAT,false,36,i*12);}
            GLES30.glDrawArrays(GLES30.GL_TRIANGLES,0,vertices);
        }
    }

    private static final class Geometry {
        FloatBuffer data;
        Geometry(int size){data=buffer(size);}
        private static FloatBuffer buffer(int size){
            return ByteBuffer.allocateDirect(size*4).order(ByteOrder.nativeOrder()).asFloatBuffer();
        }
        void clear(){data.clear();}
        private void reserveTriangle(){
            if(data.remaining()>=27)return;
            FloatBuffer bigger=buffer(Math.max(data.capacity()*2,data.position()+27));
            data.flip();
            bigger.put(data);
            data=bigger;
        }
        void tri(float ax,float ay,float az,float bx,float by,float bz,float cx,float cy,float cz,int color){
            float ux=bx-ax,uy=by-ay,uz=bz-az,vx=cx-ax,vy=cy-ay,vz=cz-az;
            float nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
            float n=(float)Math.sqrt(nx*nx+ny*ny+nz*nz);
            if(n<.000001f)return;
            nx/=n;ny/=n;nz/=n;
            reserveTriangle();
            float r=(color>>16&255)/255f,g=(color>>8&255)/255f,b=(color&255)/255f;
            vertex(ax,ay,az,nx,ny,nz,r,g,b);vertex(bx,by,bz,nx,ny,nz,r,g,b);vertex(cx,cy,cz,nx,ny,nz,r,g,b);
        }
        private void vertex(float x,float y,float z,float nx,float ny,float nz,float r,float g,float b){
            data.put(x).put(y).put(z).put(nx).put(ny).put(nz).put(r).put(g).put(b);
        }
        void quad(float ax,float ay,float az,float bx,float by,float bz,float cx,float cy,float cz,float dx,float dy,float dz,int color){
            tri(ax,ay,az,bx,by,bz,cx,cy,cz,color);tri(ax,ay,az,cx,cy,cz,dx,dy,dz,color);
        }
        void strip(float a,float b,float z,float z2,float left,float right,float y,int color){
            quad(a+left,y,z,a+right,y,z,b+right,y,z2,b+left,y,z2,color);
        }
        void box(float x,float y,float z,float w,float h,float d,int color) {
            float a=x-w/2,b=x+w/2,l=y-h/2,t=y+h/2,c=z-d/2,e=z+d/2;
            quad(a,l,e,b,l,e,b,t,e,a,t,e,color);quad(b,l,c,a,l,c,a,t,c,b,t,c,color);
            quad(b,l,e,b,l,c,b,t,c,b,t,e,color);quad(a,l,c,a,l,e,a,t,e,a,t,c,color);
            quad(a,t,e,b,t,e,b,t,c,a,t,c,color);quad(a,l,c,b,l,c,b,l,e,a,l,e,color);
        }
        void rock(float x,float y,float z,float w,float h,float d,int color,int seed){
            float topX=x+((seed&7)-3)*w*.12f,topZ=z+((seed>>>6&7)-3)*d*.1f;
            for(int j=0;j<7;j++){
                double a=j*Math.PI*2/7,b=(j+1)*Math.PI*2/7;
                float px=x+(float)Math.cos(a)*w,pz=z+(float)Math.sin(a)*d;
                float qx=x+(float)Math.cos(b)*w,qz=z+(float)Math.sin(b)*d;
                tri(qx,y,qz,px,y,pz,topX,y+h,topZ,color);
            }
        }
    }
}
