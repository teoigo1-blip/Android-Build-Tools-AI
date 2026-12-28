package es.javier.viaje;

import android.opengl.GLES30;
import android.opengl.GLSurfaceView;
import android.opengl.Matrix;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import javax.microedition.khronos.egl.EGLConfig;
import javax.microedition.khronos.opengles.GL10;

/** OpenGL ES 3: sombras suaves, niebla, cielo, ventanas y texturas por shader, tono ACES. */
final class Dibujo implements GLSurfaceView.Renderer {
    private final Juego juego;
    volatile int coche = 0;
    volatile boolean sombras = true;
    volatile int fps = 0;
    private int progMundo, progSombra, progCielo, texSombra, fboSombra, vboCoche, verticesCoche, cocheCargado = -1;
    private static final int SOMBRA = 2048;
    private int ancho = 1, alto = 1, cuadros;
    private long antes, desdeFps;
    private final long inicio = System.nanoTime();
    private final float[] proj = new float[16], vista = new float[16], vp = new float[16], modelo = new float[16],
            luzP = new float[16], luzV = new float[16], luzVP = new float[16], identidad = new float[16];
    private float cx, cy, cz;
    private boolean camaraPuesta;

    Dibujo(Juego j) { juego = j; }

    private static final String VS = "#version 300 es\n"
            + "layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC;"
            + "layout(location=3) in vec2 aU; layout(location=4) in float aM;"
            + "uniform mat4 uVP,uM,uLuz; out vec3 vP,vN,vC; out vec2 vU; out vec4 vS; flat out int vMat;"
            + "void main(){vec4 w=uM*vec4(aP,1.); vP=w.xyz; vN=mat3(uM)*aN; vC=aC; vU=aU; vMat=int(aM+.5);"
            + "vS=uLuz*vec4(w.xyz+vN*.12,1.); gl_Position=uVP*w;}";

    private static final String FS = "#version 300 es\n"
            + "precision highp float; precision highp sampler2DShadow;\n"
            + "in vec3 vP,vN,vC; in vec2 vU; in vec4 vS; flat in int vMat; out vec4 o;"
            + "uniform sampler2DShadow uSombra; uniform vec3 uOjo,uSol; uniform float uConSombra; uniform ivec2 uFase;"
            + "float azar(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}"
            + "float ruido(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);"
            + " return mix(mix(azar(i),azar(i+vec2(1,0)),f.x),mix(azar(i+vec2(0,1)),azar(i+vec2(1,1)),f.x),f.y);}"
            + "float caja(vec2 p,vec2 a,vec2 b){vec2 s=step(a,p)*step(p,b); return s.x*s.y;}"
            + "void main(){ vec3 n=normalize(vN); vec3 v=normalize(uOjo-vP); if(dot(n,v)<0.) n=-n;"
            + " vec3 c=vC; float brillo=0.; float emite=0.;"
            + " if(vMat==1){ vec2 f=fract(vU); vec2 id=floor(vU);"
            + "  float marco=caja(f,vec2(.24,.14),vec2(.76,.86)); float vidrio=caja(f,vec2(.29,.18),vec2(.71,.81));"
            + "  float persiana=(caja(f,vec2(.14,.18),vec2(.24,.81))+caja(f,vec2(.76,.18),vec2(.86,.81)));"
            + "  c*=.94+.08*ruido(vU*14.); c=mix(c,vec3(.93,.9,.83),marco);"
            + "  vec3 cr=mix(vec3(.12,.17,.24),vec3(.5,.66,.82),clamp(f.y*.8+azar(id)*.35-.2,0.,1.));"
            + "  c=mix(c,cr,vidrio); c=mix(c,vec3(.93,.9,.83),vidrio*step(abs(f.x-.5),.015));"
            + "  c=mix(c,vec3(.23,.32,.25)*(.8+.4*step(.5,fract(f.y*14.))),persiana*step(.5,azar(vC.rg*7.)));"
            + "  float balcon=step(f.y,.42)*step(.1,f.x)*step(f.x,.9)*step(.3,azar(vC.gb*3.));"
            + "  float reja=max(step(.8,fract(f.x*16.)),step(.38,f.y))*balcon*step(.13,f.y);"
            + "  c=mix(c,vec3(.08),reja); c=mix(c,vec3(.82,.79,.73),balcon*step(f.y,.13)*step(.04,f.y));"
            + "  c*=1.-.25*step(f.y,.04)*balcon; brillo=vidrio*.6;}"
            + " else if(vMat==2){ vec2 f=fract(vU); vec2 b=vU*vec2(5.,14.); b.x+=mod(floor(b.y),2.)*.5;"
            + "  c*=.9+.16*ruido(vU*vec2(30.,70.)); c*=1.-.18*(step(fract(b.y),.08)+step(fract(b.x),.04));"
            + "  float r=length((f-vec2(.5,.62))*vec2(1.,1.4));"
            + "  float arco=max(caja(f,vec2(.3,.12),vec2(.7,.62)),step(r,.2)*step(.62,f.y));"
            + "  float borde=max(caja(f,vec2(.24,.08),vec2(.76,.62)),step(r,.28)*step(.62,f.y));"
            + "  c=mix(c,c*1.18,borde); c=mix(c,vec3(.13,.17,.22),arco); brillo=arco*.4;}"
            + " else if(vMat==3){ c*=.82+.3*ruido(vP.xz*9.)+.1*ruido(vP.xz*.7); brillo=.08;}"
            + " else if(vMat==4){ vec2 g=vP.xz*1.6; c*=.9+.16*azar(floor(g)); c*=1.-.2*max(step(fract(g.x),.04),step(fract(g.y),.04));}"
            + " else if(vMat==5){ c*=.78+.32*ruido(vP.xz*1.7)+.14*ruido(vP.xz*.13+vP.y);}"
            + " else if(vMat==6){ brillo=1.;}"
            + " else if(vMat==7){ brillo=1.4;}"
            + " else if(vMat==8){ emite=1.;}"
            + " else if(vMat==9){ int g=int(vU.x+.5); int k=int(vU.y+.5); int f=g==0?uFase.x:uFase.y;"
            + "  if(f==k) emite=1.5; else c*=.14;}"
            + " else if(vMat==10){ vec2 f=fract(vU); vec3 toldo=vC; c=vec3(.56,.52,.47)*(.9+.15*ruido(vU*20.));"
            + "  float esc=caja(f,vec2(.1,0.),vec2(.9,.68)); c=mix(c,mix(vec3(.3,.22,.17),vec3(.95,.82,.55),f.y),esc);"
            + "  c=mix(c,vec3(.1,.11,.13),esc*step(abs(fract(f.x*3.)-.5),.04));"
            + "  float t=caja(f,vec2(.04,.66),vec2(.96,.86)); c=mix(c,toldo*(1.+.6*step(.5,fract(f.x*7.))),t); brillo=esc*.3;}"
            + " float s=1.; if(uConSombra>.5){ vec3 q=vS.xyz/vS.w*.5+.5;"
            + "  if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.&&q.z<1.){ s=0.; float t=1./2048.;"
            + "   for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) s+=texture(uSombra,vec3(q.xy+vec2(i,j)*t*1.3,q.z-.0012)); s/=9.; }}"
            + " float dif=max(dot(n,uSol),0.)*s;"
            + " vec3 amb=mix(vec3(.42,.36,.31),vec3(.56,.66,.82),n.y*.5+.5);"
            + " vec3 col=c*(amb*.85+vec3(1.15,.98,.76)*dif);"
            + " if(brillo>0.){ vec3 r=reflect(-v,n); float fr=pow(1.-max(dot(n,v),0.),4.);"
            + "  vec3 cielo=mix(vec3(.45,.4,.35),vec3(.4,.62,.92),clamp(r.y*2.+.3,0.,1.));"
            + "  col=mix(col,cielo,clamp(brillo*(.12+fr*.6),0.,.75)); col+=vec3(1.,.93,.8)*pow(max(dot(r,uSol),0.),60.)*brillo*s;}"
            + " if(emite>0.) col=c*(.8+emite*.6);"
            + " float d=length(uOjo-vP); col=mix(col,vec3(.82,.83,.85),smoothstep(150.,560.,d));"
            + " col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14);"
            + " o=vec4(clamp(col*1.06,0.,1.),1.); }";

    private static final String VS_SOMBRA = "#version 300 es\nlayout(location=0) in vec3 aP; uniform mat4 uVP,uM;"
            + "void main(){gl_Position=uVP*uM*vec4(aP,1.);}";
    private static final String FS_SOMBRA = "#version 300 es\nprecision mediump float; void main(){}";

    private static final String VS_CIELO = "#version 300 es\nout vec2 vU; void main(){"
            + "vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2)); vU=p; gl_Position=vec4(p*2.-1.,.999999,1.);}";
    private static final String FS_CIELO = "#version 300 es\nprecision mediump float; in vec2 vU; out vec4 o;"
            + "void main(){ vec3 c=mix(vec3(.82,.83,.85),vec3(.55,.74,.93),smoothstep(.42,.66,vU.y));"
            + " c=mix(c,vec3(.24,.47,.78),smoothstep(.66,1.,vU.y)); o=vec4(c,1.); }";

    private static int shader(int tipo, String s) {
        int h = GLES30.glCreateShader(tipo);
        GLES30.glShaderSource(h, s);
        GLES30.glCompileShader(h);
        int[] ok = new int[1];
        GLES30.glGetShaderiv(h, GLES30.GL_COMPILE_STATUS, ok, 0);
        if (ok[0] == 0) throw new RuntimeException("Shader: " + GLES30.glGetShaderInfoLog(h));
        return h;
    }

    private static int programa(String v, String f) {
        int p = GLES30.glCreateProgram();
        GLES30.glAttachShader(p, shader(GLES30.GL_VERTEX_SHADER, v));
        GLES30.glAttachShader(p, shader(GLES30.GL_FRAGMENT_SHADER, f));
        GLES30.glLinkProgram(p);
        int[] ok = new int[1];
        GLES30.glGetProgramiv(p, GLES30.GL_LINK_STATUS, ok, 0);
        if (ok[0] == 0) throw new RuntimeException("Enlace: " + GLES30.glGetProgramInfoLog(p));
        return p;
    }

    private static int subir(float[] d) {
        int[] b = new int[1];
        GLES30.glGenBuffers(1, b, 0);
        GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, b[0]);
        FloatBuffer f = ByteBuffer.allocateDirect(d.length * 4).order(ByteOrder.nativeOrder()).asFloatBuffer();
        f.put(d).position(0);
        GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, d.length * 4, f, GLES30.GL_STATIC_DRAW);
        return b[0];
    }

    @Override
    public void onSurfaceCreated(GL10 gl, EGLConfig c) {
        progMundo = programa(VS, FS);
        progSombra = programa(VS_SOMBRA, FS_SOMBRA);
        progCielo = programa(VS_CIELO, FS_CIELO);
        int[] t = new int[1];
        GLES30.glGenTextures(1, t, 0);
        texSombra = t[0];
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texSombra);
        GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_DEPTH_COMPONENT24, SOMBRA, SOMBRA, 0,
                GLES30.GL_DEPTH_COMPONENT, GLES30.GL_UNSIGNED_INT, null);
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR);
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR);
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_COMPARE_MODE, GLES30.GL_COMPARE_REF_TO_TEXTURE);
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE);
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE);
        GLES30.glGenFramebuffers(1, t, 0);
        fboSombra = t[0];
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fboSombra);
        GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, GLES30.GL_DEPTH_ATTACHMENT, GLES30.GL_TEXTURE_2D, texSombra, 0);
        GLES30.glDrawBuffers(1, new int[]{GLES30.GL_NONE}, 0);
        GLES30.glReadBuffer(GLES30.GL_NONE);
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0);
        Matrix.setIdentityM(identidad, 0);
        cocheCargado = -1;
        // si se recrea el contexto hay que reconstruir las zonas
        boolean habia = false;
        for (Mundo.Zona z : juego.mundo.zonas.values()) if (z.vbo != 0) habia = true;
        if (habia) juego.mundo.zonas.clear();
        juego.mundo.borrar.clear();
    }

    @Override
    public void onSurfaceChanged(GL10 gl, int w, int h) {
        ancho = w;
        alto = h;
        Matrix.perspectiveM(proj, 0, 65, w / (float) h, .6f, 900);
    }

    private static void atributos(int vbo) {
        GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, vbo);
        int[] n = {3, 3, 3, 2, 1};
        int off = 0;
        for (int i = 0; i < 5; i++) {
            GLES30.glEnableVertexAttribArray(i);
            GLES30.glVertexAttribPointer(i, n[i], GLES30.GL_FLOAT, false, Malla.PASO * 4, off * 4);
            off += n[i];
        }
    }

    private void escena(int prog, boolean sombra) {
        int um = GLES30.glGetUniformLocation(prog, "uM");
        GLES30.glUniformMatrix4fv(um, 1, false, identidad, 0);
        float fx = (float) Math.sin(juego.ang + juego.mira), fz = (float) Math.cos(juego.ang + juego.mira);
        for (Mundo.Zona z : juego.mundo.zonas.values()) {
            if (z.vbo == 0) continue;
            float dx = z.i * Mundo.TAM - juego.x, dz = z.j * Mundo.TAM - juego.z;
            // no se dibuja lo que queda claramente a la espalda ni, para sombras, lo lejano
            if (sombra && (Math.abs(dx) > 290 || Math.abs(dz) > 290)) continue;
            if (!sombra && dx * fx + dz * fz < -300) continue;
            atributos(z.vbo);
            GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, z.vertices);
        }
        Matrix.setIdentityM(modelo, 0);
        Matrix.translateM(modelo, 0, juego.x, juego.suelo + .1f, juego.z);
        Matrix.rotateM(modelo, 0, (float) Math.toDegrees(juego.ang), 0, 1, 0);
        Matrix.rotateM(modelo, 0, (float) -Math.toDegrees(Math.atan(juego.pendiente)), 1, 0, 0);
        GLES30.glUniformMatrix4fv(um, 1, false, modelo, 0);
        atributos(vboCoche);
        GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, verticesCoche);
    }

    @Override
    public void onDrawFrame(GL10 gl) {
        long ahora = System.nanoTime();
        float dt = antes == 0 ? 0 : Math.min(.05f, (ahora - antes) / 1e9f);
        antes = ahora;
        double t = (ahora - inicio) / 1e9;
        cuadros++;
        if (ahora - desdeFps > 1_000_000_000L) { fps = cuadros; cuadros = 0; desdeFps = ahora; }
        juego.actualizar(dt, t);

        for (Integer b; (b = juego.mundo.borrar.poll()) != null; ) GLES30.glDeleteBuffers(1, new int[]{b}, 0);
        for (Mundo.Zona z : juego.mundo.zonas.values())
            if (z.vbo == 0 && z.datos != null) {
                z.vbo = subir(z.datos);
                z.datos = null;
                break;  // una por cuadro para no dar tirones
            }
        if (cocheCargado != coche) {
            if (vboCoche != 0) GLES30.glDeleteBuffers(1, new int[]{vboCoche}, 0);
            float[] d = Coches.crear(coche);
            vboCoche = subir(d);
            verticesCoche = d.length / Malla.PASO;
            cocheCargado = coche;
        }

        float x = juego.x, z = juego.z, y = juego.suelo;
        float[] sol = {.45f, .72f, .32f};
        float l = (float) Math.sqrt(sol[0] * sol[0] + sol[1] * sol[1] + sol[2] * sol[2]);
        for (int i = 0; i < 3; i++) sol[i] /= l;
        Matrix.orthoM(luzP, 0, -75, 75, -75, 75, 1, 320);
        Matrix.setLookAtM(luzV, 0, x + sol[0] * 150, y + sol[1] * 150, z + sol[2] * 150, x, y, z, 0, 1, 0);
        Matrix.multiplyMM(luzVP, 0, luzP, 0, luzV, 0);

        boolean conSombra = sombras;
        if (conSombra) {
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fboSombra);
            GLES30.glViewport(0, 0, SOMBRA, SOMBRA);
            GLES30.glEnable(GLES30.GL_DEPTH_TEST);
            GLES30.glClear(GLES30.GL_DEPTH_BUFFER_BIT);
            GLES30.glUseProgram(progSombra);
            GLES30.glUniformMatrix4fv(GLES30.glGetUniformLocation(progSombra, "uVP"), 1, false, luzVP, 0);
            escena(progSombra, true);
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0);
        }

        // cámara de persecución que no se mete en los edificios
        float a = juego.ang + juego.mira, fx = (float) Math.sin(a), fz = (float) Math.cos(a);
        float wx = x, wy = y + 4.2f, wz = z;
        for (float k = 1; k > .2f; k -= .1f) {
            wx = x - fx * 9 * k;
            wz = z - fz * 9 * k;
            wy = y + 4.2f + (1 - k) * 6;
            if (!juego.choca(wx, wz)) break;
        }
        wy += Math.max(0, juego.mundo.alt(wx, wz) - y);
        float s = camaraPuesta && Math.hypot(cx - wx, cz - wz) < 60 ? (float) (1 - Math.exp(-8 * dt)) : 1;
        cx += (wx - cx) * s;
        cy += (wy - cy) * s;
        cz += (wz - cz) * s;
        camaraPuesta = juego.listo;
        Matrix.setLookAtM(vista, 0, cx, cy, cz, x + fx * 7, y + 1.8f, z + fz * 7, 0, 1, 0);
        Matrix.multiplyMM(vp, 0, proj, 0, vista, 0);

        GLES30.glViewport(0, 0, ancho, alto);
        GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT | GLES30.GL_DEPTH_BUFFER_BIT);
        GLES30.glDisable(GLES30.GL_DEPTH_TEST);
        for (int i = 0; i < 5; i++) GLES30.glDisableVertexAttribArray(i);
        GLES30.glUseProgram(progCielo);
        GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 3);

        GLES30.glEnable(GLES30.GL_DEPTH_TEST);
        GLES30.glUseProgram(progMundo);
        GLES30.glUniformMatrix4fv(GLES30.glGetUniformLocation(progMundo, "uVP"), 1, false, vp, 0);
        GLES30.glUniformMatrix4fv(GLES30.glGetUniformLocation(progMundo, "uLuz"), 1, false, luzVP, 0);
        GLES30.glUniform3f(GLES30.glGetUniformLocation(progMundo, "uOjo"), cx, cy, cz);
        GLES30.glUniform3f(GLES30.glGetUniformLocation(progMundo, "uSol"), sol[0], sol[1], sol[2]);
        GLES30.glUniform1f(GLES30.glGetUniformLocation(progMundo, "uConSombra"), conSombra ? 1 : 0);
        GLES30.glUniform2i(GLES30.glGetUniformLocation(progMundo, "uFase"), Juego.fase(0, t), Juego.fase(1, t));
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0);
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texSombra);
        GLES30.glUniform1i(GLES30.glGetUniformLocation(progMundo, "uSombra"), 0);
        escena(progMundo, false);
    }
}
