package es.javier.viaje;

import android.opengl.GLES30;
import android.opengl.GLSurfaceView;
import android.opengl.Matrix;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import javax.microedition.khronos.egl.EGLConfig;
import javax.microedition.khronos.opengles.GL10;

/** OpenGL ES 3: sombras, reflejos en la calzada, resplandor, niebla y composición final. */
final class Dibujo implements GLSurfaceView.Renderer {
    private final Juego juego;
    volatile int coche = 0;
    volatile boolean sombras = true;
    volatile int fps = 0, calidad = 2;
    volatile boolean tarde = true, mojado = true, automatica = true;
    private int progBrillo, progFinal;
    private float escala = 1;
    private int rw, rh;
    private Lienzo escenaL, reflejoL, brilloA, brilloB;
    private final float[] inv = new float[16];

    /** Textura de color con profundidad opcional. */
    private static final class Lienzo {
        int fbo, tex, prof, w, h;

        Lienzo(int w, int h, boolean conProfundidad) {
            this.w = w;
            this.h = h;
            int[] t = new int[1];
            GLES30.glGenTextures(1, t, 0);
            tex = t[0];
            GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, tex);
            GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_RGBA8, w, h, 0, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, null);
            GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR);
            GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR);
            GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE);
            GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE);
            GLES30.glGenFramebuffers(1, t, 0);
            fbo = t[0];
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbo);
            GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT0, GLES30.GL_TEXTURE_2D, tex, 0);
            if (conProfundidad) {
                GLES30.glGenRenderbuffers(1, t, 0);
                prof = t[0];
                GLES30.glBindRenderbuffer(GLES30.GL_RENDERBUFFER, prof);
                GLES30.glRenderbufferStorage(GLES30.GL_RENDERBUFFER, GLES30.GL_DEPTH_COMPONENT24, w, h);
                GLES30.glFramebufferRenderbuffer(GLES30.GL_FRAMEBUFFER, GLES30.GL_DEPTH_ATTACHMENT, GLES30.GL_RENDERBUFFER, prof);
            }
        }

        void usar() {
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbo);
            GLES30.glViewport(0, 0, w, h);
        }

        void soltar() {
            GLES30.glDeleteFramebuffers(1, new int[]{fbo}, 0);
            GLES30.glDeleteTextures(1, new int[]{tex}, 0);
            if (prof != 0) GLES30.glDeleteRenderbuffers(1, new int[]{prof}, 0);
        }
    }

    private void lienzos() {
        float e = calidad == 0 ? Math.min(.6f, escala) : calidad == 1 ? Math.min(.8f, escala) : escala;
        int w = Math.max(64, (int) (ancho * e)), h = Math.max(64, (int) (alto * e));
        if (escenaL != null && w == rw && h == rh) return;
        for (Lienzo l : new Lienzo[]{escenaL, reflejoL, brilloA, brilloB}) if (l != null) l.soltar();
        rw = w;
        rh = h;
        escenaL = new Lienzo(w, h, true);
        reflejoL = new Lienzo(w / 2, h / 2, true);
        brilloA = new Lienzo(w / 5, h / 5, false);
        brilloB = new Lienzo(w / 5, h / 5, false);
    }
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
        progMundo = programa(Sombreadores.VS, Sombreadores.FS);
        progSombra = programa(Sombreadores.VS_SOMBRA, Sombreadores.FS_SOMBRA);
        progCielo = programa(Sombreadores.VS_PANTALLA, Sombreadores.FS_CIELO);
        progBrillo = programa(Sombreadores.VS_PANTALLA, Sombreadores.FS_BRILLO);
        progFinal = programa(Sombreadores.VS_PANTALLA, Sombreadores.FS_FINAL);
        escenaL = reflejoL = brilloA = brilloB = null;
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
        if (ahora - desdeFps > 1_000_000_000L) {
            fps = cuadros;
            cuadros = 0;
            desdeFps = ahora;
            // resolución dinámica para mantener la fluidez
            if (!automatica) escala = 1;
            else if (fps < 45) escala = Math.max(.5f, escala - .1f);
            else if (fps > 57) escala = Math.min(1, escala + .05f);
        }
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

        lienzos();
        float x = juego.x, z = juego.z, y = juego.suelo;
        boolean t2 = tarde;
        float[] sol = t2 ? new float[]{.55f, .24f, .62f} : new float[]{.45f, .72f, .32f};
        float l = (float) Math.sqrt(sol[0] * sol[0] + sol[1] * sol[1] + sol[2] * sol[2]);
        for (int i = 0; i < 3; i++) sol[i] /= l;
        Matrix.orthoM(luzP, 0, -70, 70, -70, 70, 1, 340);
        Matrix.setLookAtM(luzV, 0, x + sol[0] * 160, y + sol[1] * 160, z + sol[2] * 160, x, y, z, 0, 1, 0);
        Matrix.multiplyMM(luzVP, 0, luzP, 0, luzV, 0);

        boolean conSombra = sombras && calidad > 0;
        if (conSombra) {
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fboSombra);
            GLES30.glViewport(0, 0, SOMBRA, SOMBRA);
            GLES30.glEnable(GLES30.GL_DEPTH_TEST);
            GLES30.glClear(GLES30.GL_DEPTH_BUFFER_BIT);
            GLES30.glUseProgram(progSombra);
            GLES30.glUniformMatrix4fv(GLES30.glGetUniformLocation(progSombra, "uVP"), 1, false, luzVP, 0);
            escena(progSombra, true);
        }

        // cámara de persecución, baja, que no se mete en los edificios
        float a = juego.ang + juego.mira, fx = (float) Math.sin(a), fz = (float) Math.cos(a);
        float wx = x, wy = y + 2.9f, wz = z;
        for (float k = 1; k > .2f; k -= .1f) {
            wx = x - fx * 7.6f * k;
            wz = z - fz * 7.6f * k;
            wy = y + 2.9f + (1 - k) * 6;
            if (!juego.choca(wx, wz)) break;
        }
        wy += Math.max(0, juego.mundo.alt(wx, wz) - y);
        float s = camaraPuesta && Math.hypot(cx - wx, cz - wz) < 60 ? (float) (1 - Math.exp(-8 * dt)) : 1;
        cx += (wx - cx) * s;
        cy += (wy - cy) * s;
        cz += (wz - cz) * s;
        camaraPuesta = juego.listo;
        // el campo de visión se abre con la velocidad
        Matrix.perspectiveM(proj, 0, 60 + Math.min(14, Math.abs(juego.vel) * .4f), ancho / (float) alto, .6f, 900);
        Matrix.setLookAtM(vista, 0, cx, cy, cz, x + fx * 8, y + 1.5f, z + fz * 8, 0, 1, 0);
        Matrix.multiplyMM(vp, 0, proj, 0, vista, 0);

        boolean hayRef = calidad == 2 || (calidad == 1 && mojado);
        if (hayRef) {
            reflejoL.usar();
            mundo(sol, t2, conSombra, t, true, false);
        }
        escenaL.usar();
        mundo(sol, t2, conSombra, t, false, hayRef);

        GLES30.glDisable(GLES30.GL_DEPTH_TEST);
        for (int i = 0; i < 5; i++) GLES30.glDisableVertexAttribArray(i);
        float bloom = calidad == 0 ? 0 : t2 ? .85f : .45f;
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0);
        if (bloom > 0) {
            GLES30.glUseProgram(progBrillo);
            GLES30.glUniform1i(u(progBrillo, "uT"), 0);
            pasada(brilloA, escenaL.tex, 1, 0, 0);
            for (int i = 1; i <= 2; i++) {
                pasada(brilloB, brilloA.tex, 0, i / (float) brilloA.w, 0);
                pasada(brilloA, brilloB.tex, 0, 0, i / (float) brilloA.h);
            }
        }
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0);
        GLES30.glViewport(0, 0, ancho, alto);
        GLES30.glUseProgram(progFinal);
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, escenaL.tex);
        GLES30.glUniform1i(u(progFinal, "uT"), 0);
        GLES30.glActiveTexture(GLES30.GL_TEXTURE1);
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, brilloA.tex);
        GLES30.glUniform1i(u(progFinal, "uB"), 1);
        GLES30.glUniform2f(u(progFinal, "uPx"), .75f / rw, .75f / rh);
        GLES30.glUniform1f(u(progFinal, "uBloom"), bloom);
        GLES30.glUniform1f(u(progFinal, "uTarde"), t2 ? 1 : 0);
        GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 3);
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0);
    }

    private static int u(int p, String n) { return GLES30.glGetUniformLocation(p, n); }

    private void pasada(Lienzo destino, int textura, float extraer, float dx, float dy) {
        destino.usar();
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, textura);
        GLES30.glUniform1f(u(progBrillo, "uExtraer"), extraer);
        GLES30.glUniform2f(u(progBrillo, "uD"), dx, dy);
        GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 3);
    }

    /** Cielo y mundo; con espejo se dibuja reflejado respecto a la calzada. */
    private void mundo(float[] sol, boolean t2, boolean conSombra, double t, boolean espejo, boolean hayRef) {
        float plano = juego.suelo + .15f;
        GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT | GLES30.GL_DEPTH_BUFFER_BIT);
        GLES30.glDisable(GLES30.GL_DEPTH_TEST);
        for (int i = 0; i < 5; i++) GLES30.glDisableVertexAttribArray(i);
        GLES30.glUseProgram(progCielo);
        float[] m = vp.clone();
        if (espejo) {
            Matrix.translateM(m, 0, 0, 2 * plano, 0);
            Matrix.scaleM(m, 0, 1, -1, 1);
        }
        Matrix.invertM(inv, 0, m, 0);
        float ojoY = espejo ? 2 * plano - cy : cy;
        GLES30.glUniformMatrix4fv(u(progCielo, "uInv"), 1, false, inv, 0);
        GLES30.glUniform3f(u(progCielo, "uOjo"), cx, ojoY, cz);
        GLES30.glUniform3f(u(progCielo, "uSol"), sol[0], sol[1], sol[2]);
        GLES30.glUniform1f(u(progCielo, "uTarde"), t2 ? 1 : 0);
        GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 3);

        GLES30.glEnable(GLES30.GL_DEPTH_TEST);
        int p = progMundo;
        GLES30.glUseProgram(p);
        GLES30.glUniformMatrix4fv(u(p, "uVP"), 1, false, vp, 0);
        GLES30.glUniformMatrix4fv(u(p, "uLuz"), 1, false, luzVP, 0);
        GLES30.glUniform3f(u(p, "uOjo"), cx, ojoY, cz);
        GLES30.glUniform3f(u(p, "uSol"), sol[0], sol[1], sol[2]);
        GLES30.glUniform3f(u(p, "uCoche"), juego.x, juego.suelo + .1f, juego.z);
        GLES30.glUniform2f(u(p, "uDir"), (float) Math.sin(juego.ang), (float) Math.cos(juego.ang));
        GLES30.glUniform2f(u(p, "uTam"), rw, rh);
        GLES30.glUniform1f(u(p, "uTarde"), t2 ? 1 : 0);
        GLES30.glUniform1f(u(p, "uMojado"), mojado ? 1 : 0);
        GLES30.glUniform1f(u(p, "uEspejo"), espejo ? 1 : 0);
        GLES30.glUniform1f(u(p, "uPlano"), plano);
        GLES30.glUniform1f(u(p, "uTiempo"), (float) (t % 1000));
        GLES30.glUniform1f(u(p, "uHayRef"), hayRef ? 1 : 0);
        GLES30.glUniform1f(u(p, "uConSombra"), conSombra ? 1 : 0);
        GLES30.glUniform2i(u(p, "uFase"), Juego.fase(0, t), Juego.fase(1, t));
        GLES30.glActiveTexture(GLES30.GL_TEXTURE1);
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, hayRef ? reflejoL.tex : 0);
        GLES30.glUniform1i(u(p, "uRef"), 1);
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0);
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texSombra);
        GLES30.glUniform1i(u(p, "uSombra"), 0);
        escena(p, false);
    }
}
