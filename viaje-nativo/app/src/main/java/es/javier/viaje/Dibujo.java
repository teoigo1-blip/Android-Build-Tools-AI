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
    volatile boolean mojado = true, automatica = true, lluvia = false;
    volatile int hora = 1, giroModelo = 0;
    volatile float[] importado;
    private float[] subido;
    /** Personalización del coche del jugador, en el formato de Tuning. */
    volatile String tuning = "";
    private String tuningCargado = "";
    private final java.util.Map<String, int[]> rivales = new java.util.HashMap<>();
    private int vboPista, nPista, vboHuellas, nHuellasG, versionHuellas = -1, vboFuego, nFuego, fuegoCargado = -1;
    private Carrera pistaDe;
    private int pistaGen = -1;
    private final int[] vboOtros = new int[9], nOtros = new int[9];
    private final float[] tun = new float[64], tunY = new float[48], faroles = new float[48];
    private int nTun, nFarol;
    private int progBrillo, progFinal, progOpaco, texCubo, horaCubo = -1;
    private final java.util.List<Object[]> visibles = new java.util.ArrayList<>();
    private float escala = 1;
    private int rw, rh;
    private Lienzo escenaL, brilloA, brilloB;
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
                GLES30.glGenTextures(1, t, 0);
                prof = t[0];
                GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, prof);
                GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_DEPTH_COMPONENT24, w, h, 0, GLES30.GL_DEPTH_COMPONENT, GLES30.GL_UNSIGNED_INT, null);
                GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_NEAREST);
                GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_NEAREST);
                GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE);
                GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE);
                GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, GLES30.GL_DEPTH_ATTACHMENT, GLES30.GL_TEXTURE_2D, prof, 0);
            }
        }

        void usar() {
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbo);
            GLES30.glViewport(0, 0, w, h);
        }

        void soltar() {
            GLES30.glDeleteFramebuffers(1, new int[]{fbo}, 0);
            GLES30.glDeleteTextures(1, new int[]{tex}, 0);
            if (prof != 0) GLES30.glDeleteTextures(1, new int[]{prof}, 0);
        }
    }

    private void lienzos() {
        float e = calidad == 0 ? Math.min(.6f, escala) : calidad == 1 ? Math.min(.8f, escala) : escala;
        // nunca se pintan más de 1280 líneas: en una pantalla densa no se nota y cuesta la mitad
        e *= Math.min(1f, 1280f / Math.max(ancho, alto));
        int w = Math.max(64, (int) (ancho * e)), h = Math.max(64, (int) (alto * e));
        if (escenaL != null && w == rw && h == rh) return;
        for (Lienzo l : new Lienzo[]{escenaL, brilloA, brilloB}) if (l != null) l.soltar();
        rw = w;
        rh = h;
        escenaL = new Lienzo(w, h, true);
        brilloA = new Lienzo(w / 5, h / 5, false);
        brilloB = new Lienzo(w / 5, h / 5, false);
    }
    private int texRuido;
    private int progCoche, progEnt, progCalco, vboCalco, texCoche, progMundo, progSombra, progCielo, texSombra, fboSombra, vboCoche, verticesCoche, cocheCargado = -1;
    private static final int SOMBRA = 1024, CUBO = 128;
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
        progOpaco = programa(Sombreadores.VS, Sombreadores.FS_OPACO);
        horaCubo = -1;
        texCubo = 0;
        progSombra = programa(Sombreadores.VS_SOMBRA, Sombreadores.FS_SOMBRA);
        progCoche = programa(SombreadoresCoche.VS, SombreadoresCoche.FS);
        progEnt = programa(Sombreadores.VS_PANTALLA, SombreadoresCoche.FS_ENTORNO);
        progCalco = programa(SombreadoresCoche.VS_CALCO, SombreadoresCoche.FS_CALCO);
        texCoche = 0;
        vboCalco = 0;
        for (int i = 0; i < 9; i++) siluetaOtros[i] = null;
        progCielo = programa(Sombreadores.VS_PANTALLA, Sombreadores.FS_CIELO);
        progBrillo = programa(Sombreadores.VS_PANTALLA, Sombreadores.FS_BRILLO);
        progFinal = programa(Sombreadores.VS_PANTALLA, Sombreadores.FS_FINAL);
        escenaL = brilloA = brilloB = null;
        int[] t = new int[1];
        // texturas procedurales: se calculan una vez y se quedan en la memoria gráfica
        GLES30.glGenTextures(1, t, 0);
        texRuido = t[0];
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texRuido);
        ByteBuffer rb = ByteBuffer.allocateDirect(Texturas.LADO * Texturas.LADO * 4);
        rb.put(Texturas.ruido()).position(0);
        GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_RGBA8, Texturas.LADO, Texturas.LADO, 0, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, rb);
        GLES30.glGenerateMipmap(GLES30.GL_TEXTURE_2D);
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR_MIPMAP_LINEAR);
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR);
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_REPEAT);
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_2D, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_REPEAT);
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
        subido = null;
        rivales.clear();
        vboPista = vboHuellas = vboFuego = vboFx = 0;
        pistaDe = null;
        versionHuellas = fuegoCargado = -1;
        for (int i = 0; i < 9; i++) vboOtros[i] = 0;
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

    /** Dibuja los bloques del mapa que se ven, de cerca a lejos. */
    private void mapa(boolean sombra) {
        float fx = (float) Math.sin(juego.camAng + juego.mira), fz = (float) Math.cos(juego.camAng + juego.mira);
        float x = juego.x, z = juego.z, lejos = calidad == 2 ? 620 : 460;
        visibles.clear();
        for (Mundo.Zona zn : juego.mundo.zonas.values()) {
            if (zn.vbo == 0 || zn.bloques == null) continue;
            for (Malla.Bloque b : zn.bloques) {
                float dx = Math.max(Math.max(b.x0 - x, x - b.x1), 0), dz = Math.max(Math.max(b.z0 - z, z - b.z1), 0);
                float d = dx * dx + dz * dz;
                float tope = sombra ? (b.clase == Malla.DETALLE ? 30 : 60) : b.clase == Malla.DETALLE ? 130 : b.clase == Malla.HOJARASCA ? 180 : lejos;
                if (d > tope * tope) continue;
                // los bloques que quedan enteros a la espalda de la cámara no se envían
                if (!sombra && (fx > 0 ? b.x1 - x : b.x0 - x) * fx + (fz > 0 ? b.z1 - z : b.z0 - z) * fz < -18) continue;
                visibles.add(new Object[]{d, zn, b});
            }
        }
        visibles.sort((a, b) -> Float.compare((Float) a[0], (Float) b[0]));
    }

    private void bloques(boolean hojas, boolean todos) {
        Mundo.Zona puesta = null;
        for (Object[] v : visibles) {
            Malla.Bloque b = (Malla.Bloque) v[2];
            if (!todos && (b.clase == Malla.HOJARASCA) != hojas) continue;
            Mundo.Zona zn = (Mundo.Zona) v[1];
            if (zn != puesta) { atributos(zn.vbo); puesta = zn; }
            GLES30.glDrawArrays(GLES30.GL_TRIANGLES, b.ini, b.num);
        }
    }

    private void escena(int prog, boolean sombra) {
        int um = GLES30.glGetUniformLocation(prog, "uM");
        GLES30.glUniformMatrix4fv(um, 1, false, identidad, 0);
        int recorta = GLES30.glGetUniformLocation(prog, "uRecorta");
        if (recorta >= 0) GLES30.glUniform1f(recorta, 1);
        mapa(sombra);
        boolean tunel = juego.verTunel;
        if (sombra || tunel) bloques(false, true);
        else bloques(false, false);
        if (tunel)
            for (Mundo.Zona z : juego.mundo.zonas.values())
                if (z.vboTunel != 0) {
                    atributos(z.vboTunel);
                    GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, z.verticesTunel);
                }
        int rec = GLES30.glGetUniformLocation(prog, "uRecorta");
        if (rec >= 0) GLES30.glUniform1f(rec, 0);
        coches(sombra, prog, um);
        Carrera ca = juego.carrera;
        Matrix.setIdentityM(modelo, 0);
        GLES30.glUniformMatrix4fv(um, 1, false, identidad, 0);
        if (ca != null && nPista > 0) {
            atributos(vboPista);
            GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, nPista);
        }
        if (!sombra && nHuellasG > 0) {
            atributos(vboHuellas);
            GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, nHuellasG);
        }
        GLES30.glUniformMatrix4fv(um, 1, false, identidad, 0);
        if (!sombra && !tunel) {
            GLES30.glUseProgram(progMundo);
            GLES30.glUniformMatrix4fv(u(progMundo, "uM"), 1, false, identidad, 0);
            GLES30.glUniform1f(u(progMundo, "uRecorta"), 1);
            bloques(true, false);
        }
    }

    private double t0;

    /** Un coche a dibujar: su malla, su matriz y el estado de sus luces. */
    private static final class Auto {
        int vbo, n, neon;
        boolean freno, nitro, propio;
        int id;
        Silueta s;
        final float[] m = new float[16], suelo = new float[16];
    }

    private final java.util.List<Auto> autos = new java.util.ArrayList<>();
    private final Silueta[] siluetaOtros = new Silueta[9];
    private final java.util.Map<String, Silueta> siluetas = new java.util.HashMap<>();
    private Silueta silueta;
    private float[] datosCoche;
    private int giroSilueta = -1;

    private Auto auto(float x, float y, float z, float ang, int vbo, int n, Silueta s) {
        Auto a = new Auto();
        a.vbo = vbo; a.n = n; a.s = s;
        Matrix.setIdentityM(a.m, 0);
        Matrix.translateM(a.m, 0, x, y, z);
        Matrix.rotateM(a.m, 0, (float) Math.toDegrees(ang), 0, 1, 0);
        System.arraycopy(a.m, 0, a.suelo, 0, 16);
        autos.add(a);
        return a;
    }

    /** Lista de coches de este cuadro. La malla apoya en +0,05 para que las ruedas toquen el asfalto. */
    private void reunir() {
        autos.clear();
        int giro = cocheCargado < 0 ? giroModelo : 0;
        if (silueta == null || giro != giroSilueta) {
            silueta = Silueta.de(datosCoche, giro);
            giroSilueta = giro;
        }
        Auto yo = auto(juego.x, juego.suelo + .15f + juego.acera, juego.z, juego.ang, vboCoche, verticesCoche, silueta);
        Matrix.rotateM(yo.m, 0, (float) -Math.toDegrees(Math.atan(juego.pendiente)), 1, 0, 0);
        System.arraycopy(yo.m, 0, yo.suelo, 0, 16);  // los calcos siguen la pendiente, no el balanceo
        Matrix.rotateM(yo.m, 0, (float) Math.toDegrees(juego.alabeo), 0, 0, 1);
        Matrix.rotateM(yo.m, 0, (float) Math.toDegrees(juego.cabeceo), 1, 0, 0);
        if (giro != 0) Matrix.rotateM(yo.m, 0, 90 * giro, 0, 1, 0);
        yo.propio = true;
        yo.freno = juego.freno;
        yo.nitro = juego.usandoNitro;
        yo.neon = Tuning.NEONES[Tuning.leer(tuning).v[Tuning.NEON]];
        Carrera ca = juego.carrera;
        if (ca != null)
            for (Carrera.Corredor o : ca.otros) {
                if (Math.hypot(o.x - juego.x, o.z - juego.z) > 320) continue;
                String k = o.coche + ":" + o.tuning;
                int[] v = rivales.get(k);
                if (v == null) continue;
                Auto a = auto(o.x, juego.mundo.piso(o.x, o.z, juego.suelo) + .15f, o.z, o.ang, v[0], v[1], siluetas.get(k));
                a.nitro = o.nitro;
                a.id = o.id;
                a.neon = Tuning.NEONES[Tuning.leer(o.tuning).v[Tuning.NEON]];
            }
        for (Trafico.Otro o : juego.trafico.coches) {
            if (Math.hypot(o.x - juego.x, o.z - juego.z) > 180) continue;
            auto(o.x, o.y + .05f, o.z, o.ang, vboOtros[o.tipo], nOtros[o.tipo], siluetaOtros[o.tipo]).freno = o.frena;
        }
    }

    private void coches(boolean sombra, int progPrevio, int um) {
        if (!sombra) {
            GLES30.glUseProgram(progCoche);
            GLES30.glActiveTexture(GLES30.GL_TEXTURE3);
            GLES30.glBindTexture(GLES30.GL_TEXTURE_CUBE_MAP, texCoche);
            GLES30.glActiveTexture(GLES30.GL_TEXTURE0);
        }
        int prog = sombra ? progPrevio : progCoche;
        int m = u(prog, "uM");
        for (Auto a : autos) {
            double d = Math.hypot(a.m[12] - juego.x, a.m[14] - juego.z);
            if (sombra && d > 55) continue;
            // un coche que se cruce con el objetivo no se dibuja
            if (!sombra && !a.propio && Math.hypot(a.m[12] - cx, a.m[14] - cz) < 3.2f) continue;
            GLES30.glUniformMatrix4fv(m, 1, false, a.m, 0);
            if (!sombra) {
                GLES30.glUniform1f(u(progCoche, "uFreno"), a.freno ? 1 : 0);
                // las farolas solo se reflejan en los coches cercanos
                GLES30.glUniform1i(u(progCoche, "uNFarol"), d < 30 ? Math.min(4, nFarol) : 0);
            }
            atributos(a.vbo);
            GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, a.n);
        }
        if (sombra) return;
        GLES30.glUseProgram(progPrevio);
    }

    /** Llamaradas de escape: cuatro destellos decrecientes por salida, del naranja al color del nitro. */
    private void llamas(Auto a, int color) {
        float r = ((color >> 16) & 255) / 255f, g = ((color >> 8) & 255) / 255f, b = (color & 255) / 255f;
        float vivo = .85f + .15f * (float) Math.sin(t0 * 47 + a.id);
        for (int lado = -1; lado <= 1; lado += 2)
            for (int i = 0; i < 4; i++) {
                float k = i / 3f, tam = (.3f - .17f * k) * vivo;
                calco(4, lado * .48f, .42f, a.s.atras - .08f - i * .2f * vivo, tam, tam,
                        (1.6f - k) * (1 - k) + r * k, (.75f - .3f * k) * (1 - k) + g * k, .2f * (1 - k) + b * 1.4f * k);
            }
    }

    private void calco(int tipo, float x, float y, float z, float ancho, float largo, float r, float g, float b) {
        GLES30.glUniform1i(u(progCalco, "uTipo"), tipo);
        GLES30.glUniform3f(u(progCalco, "uPos"), x, y, z);
        GLES30.glUniform2f(u(progCalco, "uTam"), ancho, largo);
        GLES30.glUniform3f(u(progCalco, "uColor"), r, g, b);
        GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 6);
    }

    /** Sombra de contacto, neón, resplandor de freno, haces y destellos: cuadros mezclados sobre el asfalto. */
    private void calcos() {
        GLES30.glUseProgram(progCalco);
        for (int i = 1; i < 5; i++) GLES30.glDisableVertexAttribArray(i);
        // un cuadro fijo en su propio búfer: dibujar sin atributos hace caer algunos controladores
        if (vboCalco == 0) {
            int[] b = new int[1];
            GLES30.glGenBuffers(1, b, 0);
            vboCalco = b[0];
            FloatBuffer q = ByteBuffer.allocateDirect(12 * 4).order(ByteOrder.nativeOrder()).asFloatBuffer();
            q.put(new float[]{-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1}).position(0);
            GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, vboCalco);
            GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, 12 * 4, q, GLES30.GL_STATIC_DRAW);
        }
        GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, vboCalco);
        GLES30.glEnableVertexAttribArray(0);
        GLES30.glVertexAttribPointer(0, 2, GLES30.GL_FLOAT, false, 8, 0);
        GLES30.glUniformMatrix4fv(u(progCalco, "uVP"), 1, false, vp, 0);
        GLES30.glUniform3f(u(progCalco, "uDer"), vista[0], vista[4], vista[8]);
        GLES30.glUniform3f(u(progCalco, "uArr"), vista[1], vista[5], vista[9]);
        GLES30.glEnable(GLES30.GL_BLEND);
        GLES30.glDepthMask(false);
        GLES30.glEnable(GLES30.GL_POLYGON_OFFSET_FILL);
        GLES30.glPolygonOffset(-2, -4);
        boolean oscuro = hora == 2 || juego.enTunel, luces = oscuro || hora == 1;
        for (Auto a : autos) {
            double d = Math.hypot(a.m[12] - juego.x, a.m[14] - juego.z);
            if (d > 90 || (!a.propio && Math.hypot(a.m[12] - cx, a.m[14] - cz) < 3.2f)) continue;
            Silueta s = a.s;
            float centro = (s.delante + s.atras) / 2, medioLargo = (s.delante - s.atras) / 2;
            GLES30.glUniformMatrix4fv(u(progCalco, "uM"), 1, false, a.suelo, 0);
            GLES30.glUniform2f(u(progCalco, "uRuedas"), s.ejeX, s.ejeZ);
            GLES30.glBlendFunc(GLES30.GL_ZERO, GLES30.GL_ONE_MINUS_SRC_ALPHA);
            calco(0, 0, .012f, centro, s.medio + .55f, medioLargo + .6f, 0, 0, 0);
            GLES30.glBlendFunc(GLES30.GL_ONE, GLES30.GL_ONE);
            if (a.neon != 0) {
                float k = hora == 2 ? .75f : hora == 1 ? .55f : .3f;
                calco(1, 0, .02f, centro, s.medio + 1f, medioLargo + .9f, ((a.neon >> 16) & 255) / 255f * k, ((a.neon >> 8) & 255) / 255f * k, (a.neon & 255) / 255f * k);
            }
            if (a.nitro && d < 60) {
                GLES30.glDisable(GLES30.GL_POLYGON_OFFSET_FILL);
                llamas(a, a.propio ? Tuning.FUEGO[Tuning.leer(tuning).v[Tuning.NITRO]] : 0x2a8cff);
                GLES30.glEnable(GLES30.GL_POLYGON_OFFSET_FILL);
            }
            if (a.freno) calco(2, 0, .025f, s.atras - .9f, s.medio + .7f, 1.5f, oscuro ? .75f : .4f, .03f, .01f);
            if (luces && d < 70) {
                float k = oscuro ? .34f : .12f;
                // el haz del jugador ya lo pinta la ciudad de noche
                if (!a.propio || !oscuro) calco(3, 0, .03f, s.delante + 4f, 2.4f, 4.2f, k, k * .9f, k * .7f);
                // el destello solo se ve de frente
                float ax = a.suelo[8], az = a.suelo[10];
                float deFrente = (cx - a.m[12]) * ax + (cz - a.m[14]) * az;
                if (deFrente > 0) {
                    GLES30.glDisable(GLES30.GL_POLYGON_OFFSET_FILL);
                    for (int lado = -1; lado <= 1; lado += 2)
                        calco(4, lado * s.faro[0], s.faro[1], s.faro[2] + .08f, .75f, .45f, k * 2.6f, k * 2.4f, k * 2f);
                    GLES30.glEnable(GLES30.GL_POLYGON_OFFSET_FILL);
                }
            }
        }
        GLES30.glDisable(GLES30.GL_POLYGON_OFFSET_FILL);
        if (hora == 2) {
            GLES30.glBlendFunc(GLES30.GL_ONE, GLES30.GL_ONE);
            GLES30.glUniformMatrix4fv(u(progCalco, "uM"), 1, false, identidad, 0);
            for (int i = 0; i < nFarol; i++)
                calco(4, faroles[3 * i], faroles[3 * i + 1] + .2f, faroles[3 * i + 2], 1.5f, 1.5f, .5f, .33f, .19f);
        }
        GLES30.glDepthMask(true);
        GLES30.glDisable(GLES30.GL_BLEND);
    }
    private final Efectos efectos = new Efectos();
    private int vboFx;
    private final FloatBuffer bufferFx = ByteBuffer.allocateDirect(Efectos.VERTICES * Malla.PASO * 4).order(ByteOrder.nativeOrder()).asFloatBuffer();

    /** Humo y chispas, mezclados sobre la escena ya dibujada. */
    private void particulas() {
        efectos.construir(vista[0], vista[4], vista[8], vista[1], vista[5], vista[9]);
        if (efectos.vertices == 0) return;
        bufferFx.clear();
        bufferFx.put(efectos.datos, 0, efectos.vertices * Malla.PASO).position(0);
        if (vboFx == 0) {
            int[] b = new int[1];
            GLES30.glGenBuffers(1, b, 0);
            vboFx = b[0];
        }
        GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, vboFx);
        GLES30.glBufferData(GLES30.GL_ARRAY_BUFFER, efectos.vertices * Malla.PASO * 4, bufferFx, GLES30.GL_STREAM_DRAW);
        GLES30.glUseProgram(progMundo);
        GLES30.glUniformMatrix4fv(u(progMundo, "uM"), 1, false, identidad, 0);
        GLES30.glEnable(GLES30.GL_BLEND);
        GLES30.glBlendFunc(GLES30.GL_SRC_ALPHA, GLES30.GL_ONE_MINUS_SRC_ALPHA);
        GLES30.glDepthMask(false);
        atributos(vboFx);
        GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, efectos.vertices);
        GLES30.glDepthMask(true);
        GLES30.glDisable(GLES30.GL_BLEND);
    }

    /** Llamas del nitro, con el coche en la matriz "modelo". */
    private void fuego(int um, double t) {
        float[] m = modelo.clone();
        Matrix.translateM(m, 0, 0, .42f, -2.12f);
        Matrix.scaleM(m, 0, 1, 1, .8f + .35f * (float) Math.abs(Math.sin(t * 37)));
        GLES30.glUniformMatrix4fv(um, 1, false, m, 0);
        atributos(vboFuego);
        GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, nFuego);
    }

    /** Sube lo que cambia: coches rivales, arcos de la carrera, huellas y llamas. */
    private void preparar() {
        Carrera ca = juego.carrera;
        if (ca != null)
            for (Carrera.Corredor o : ca.otros) {
                String k = o.coche + ":" + o.tuning;
                if (rivales.containsKey(k)) continue;
                float[] d = Coches.crear(o.coche, Tuning.leer(o.tuning));
                siluetas.put(k, Silueta.de(d, 0));
                rivales.put(k, new int[]{subir(d), d.length / Malla.PASO});
                break;
            }
        if (ca != pistaDe || (ca != null && (pistaGen != juego.mundo.generacion || juego.mundo.zonas.size() != pistaZonas))) {
            if (vboPista != 0) GLES30.glDeleteBuffers(1, new int[]{vboPista}, 0);
            vboPista = 0;
            nPista = 0;
            if (ca != null && ca.p.length > 1 && juego.listo) {
                float[] d = Pista.crear(ca, juego.mundo);
                vboPista = subir(d);
                nPista = d.length / Malla.PASO;
                pistaDe = ca;
                pistaGen = juego.mundo.generacion;
                pistaZonas = juego.mundo.zonas.size();
            } else pistaDe = null;
        }
        if (versionHuellas != juego.versionHuellas) {
            versionHuellas = juego.versionHuellas;
            if (vboHuellas != 0) GLES30.glDeleteBuffers(1, new int[]{vboHuellas}, 0);
            nHuellasG = Math.min(500, juego.nHuellas) * 6;
            vboHuellas = nHuellasG > 0 ? subir(java.util.Arrays.copyOf(juego.huellas, nHuellasG * Malla.PASO)) : 0;
        }
        int f = Tuning.leer(tuning).v[Tuning.NITRO];
        if (vboFuego == 0 || fuegoCargado != f) {
            if (vboFuego != 0) GLES30.glDeleteBuffers(1, new int[]{vboFuego}, 0);
            float[] d = Pista.fuego(Tuning.FUEGO[f]);
            vboFuego = subir(d);
            nFuego = d.length / Malla.PASO;
            fuegoCargado = f;
        }
    }

    private int pistaZonas;

    @Override
    public void onDrawFrame(GL10 gl) {
        long ahora = System.nanoTime();
        float dt = antes == 0 ? 0 : Math.min(.05f, (ahora - antes) / 1e9f);
        antes = ahora;
        double t = (ahora - inicio) / 1e9;
        t0 = t;
        cuadros++;
        if (ahora - desdeFps > 1_000_000_000L) {
            fps = cuadros;
            cuadros = 0;
            desdeFps = ahora;
            // resolución dinámica para mantener la fluidez
            if (!automatica) escala = 1;
            else if (fps < 45) escala = Math.max(.5f, escala - .1f);
            else if (fps > 56) escala = Math.min(1, escala + .05f);
        }
        juego.mojado = mojado || lluvia;
        juego.actualizar(dt, t);
        efectos.actualizar(juego, dt, hora, lluvia);

        for (Integer b; (b = juego.mundo.borrar.poll()) != null; ) GLES30.glDeleteBuffers(1, new int[]{b}, 0);
        for (Mundo.Zona z : juego.mundo.zonas.values())
            if (z.vbo == 0 && z.datos != null) {
                if (z.verticesTunel > 0) {
                    z.vboTunel = subir(z.datosTunel);
                    z.datosTunel = null;
                }
                z.vbo = subir(z.datos);
                z.datos = null;
                break;  // una por cuadro para no dar tirones
            }
        float[] imp = coche < 0 ? importado : null;
        int quiero = imp != null ? -1 : Math.max(0, coche);
        String tu = tuning;
        if (cocheCargado != quiero || imp != subido || !tu.equals(tuningCargado)) {
            if (vboCoche != 0) GLES30.glDeleteBuffers(1, new int[]{vboCoche}, 0);
            float[] d = imp != null ? imp : Coches.crear(quiero, Tuning.leer(tu));
            tuningCargado = tu;
            datosCoche = d;
            silueta = null;
            vboCoche = subir(d);
            verticesCoche = d.length / Malla.PASO;
            cocheCargado = quiero;
            subido = imp;
        }
        for (int i = 1; i < 9; i++)
            if (vboOtros[i] == 0) {
                float[] d = Coches.crear(new int[]{6, 6, 7, 2, 3, 15, 11, 5, 4}[i]);
                vboOtros[i] = subir(d);
                siluetaOtros[i] = Silueta.de(d, 0);
                nOtros[i] = d.length / Malla.PASO;
            }
        cercanos();
        preparar();
        reunir();

        lienzos();
        float x = juego.x, z = juego.z, y = juego.suelo;
        int h = hora;
        boolean t2 = h == 1;
        float[] sol = h == 1 ? new float[]{.55f, .24f, .62f} : h == 2 ? new float[]{-.4f, .6f, .5f} : new float[]{.45f, .72f, .32f};
        float l = (float) Math.sqrt(sol[0] * sol[0] + sol[1] * sol[1] + sol[2] * sol[2]);
        for (int i = 0; i < 3; i++) sol[i] /= l;
        if (h != horaCubo || texCoche == 0) {
            cubo(sol, h);
            entornoCoches(h);
        }

        boolean conSombra = sombras && calidad > 0 && !juego.enTunel;
        if (conSombra) {
            Matrix.orthoM(luzP, 0, -48, 48, -48, 48, 1, 340);
            Matrix.setLookAtM(luzV, 0, x + sol[0] * 160, y + sol[1] * 160, z + sol[2] * 160, x, y, z, 0, 1, 0);
            Matrix.multiplyMM(luzVP, 0, luzP, 0, luzV, 0);
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fboSombra);
            GLES30.glViewport(0, 0, SOMBRA, SOMBRA);
            GLES30.glEnable(GLES30.GL_DEPTH_TEST);
            GLES30.glClear(GLES30.GL_DEPTH_BUFFER_BIT);
            GLES30.glUseProgram(progSombra);
            GLES30.glUniformMatrix4fv(GLES30.glGetUniformLocation(progSombra, "uVP"), 1, false, luzVP, 0);
            escena(progSombra, true);
        }

        // cámara de persecución, baja, que no se mete en los edificios
        float a = juego.camAng + juego.mira, fx = (float) Math.sin(a), fz = (float) Math.cos(a);
        // al derrapar la cámara se abre un poco
        float lejosCam = 6.8f + Math.min(1.2f, Math.abs(juego.vel) * .02f) + (juego.derrapando ? Math.min(1.1f, Math.abs(juego.vl) * .12f) : 0);
        float wx = x - fx * lejosCam, wy = y + 2.9f, wz = z - fz * lejosCam;
        if (juego.enTunel) {
            // la cámara sigue el eje del tramo en el que está el coche, sin salirse del tubo
            wx = x - fx * 6.5f;
            wz = z - fz * 6.5f;
            wy = y + 2.6f;
            Mundo.Tunel tn = juego.tunelEn(x, z);
            if (tn != null) {
                float largo = (float) Math.hypot(tn.bx - tn.ax, tn.bz - tn.az), nx = -(tn.bz - tn.az) / largo, nz = (tn.bx - tn.ax) / largo;
                float lat = (wx - tn.ax) * nx + (wz - tn.az) * nz, max = tn.ancho / 2 - 1.2f;
                if (Math.abs(lat) > max) {
                    float sobra = lat - Math.signum(lat) * max;
                    wx -= nx * sobra;
                    wz -= nz * sobra;
                }
            }
        } else {
            // se recorre una esfera desde el coche hacia la cámara; si topa, se acerca poco y sobre todo sube
            float d = 1;
            while (d < lejosCam) {
                float px = x - fx * (d + .4f), pz = z - fz * (d + .4f);
                if (juego.choca(px, pz) || juego.choca(px + fz * .5f, pz - fx * .5f) || juego.choca(px - fz * .5f, pz + fx * .5f)) break;
                d += .5f;
            }
            float libre = Math.max(4.6f, Math.min(lejosCam, d));
            wx = x - fx * libre;
            wz = z - fz * libre;
            wy += (lejosCam - libre) * 1.3f;
            wy += Math.max(0, juego.mundo.alt(wx, wz) - y);
            // si hay otro vehículo entre el coche y la cámara, se mira por encima
            for (Trafico.Otro o : juego.trafico.coches) wy = sobre(o.x, o.y, o.z, fx, fz, libre, wy);
            if (juego.carrera != null)
                for (Carrera.Corredor o : juego.carrera.otros) wy = sobre(o.x, juego.mundo.piso(o.x, o.z, y), o.z, fx, fz, libre, wy);
            wy = despejar(x, y, z, wx, wy, wz);
        }
        float s = camaraPuesta && Math.hypot(cx - wx, cz - wz) < 60 ? (float) (1 - Math.exp(-8 * dt)) : 1;
        cx += (wx - cx) * s;
        cy += (wy - cy) * s;
        cz += (wz - cz) * s;
        camaraPuesta = juego.listo;
        // el suavizado tampoco puede dejar la cámara dentro del terreno o de un tablero
        if (!juego.enTunel) cy = despejar(x, y, z, cx, cy, cz);
        // el campo de visión se abre con la velocidad
        float fovQuiero = 59 + Math.min(16, Math.abs(juego.vel) * .28f) + (juego.usandoNitro ? 9 : 0) + (juego.derrapando ? 3 : 0);
        fov += (fovQuiero - fov) * (float) (1 - Math.exp(-4 * dt));
        // en horizontal el ángulo vertical es menor para no deformar
        Matrix.perspectiveM(proj, 0, ancho > alto ? fov * .75f : fov, ancho / (float) alto, .6f, 1300);
        // la cámara tiembla con el nitro, a toda velocidad y en los golpes
        float tiembla = juego.golpe * .25f + (juego.usandoNitro ? .025f : 0) + Math.max(0, Math.abs(juego.vel) - 30) * .0007f;
        float tx = (float) Math.sin(t * 53) * tiembla, ty = (float) Math.sin(t * 71 + 1) * tiembla;
        Matrix.setLookAtM(vista, 0, cx + tx * fz, cy + ty, cz - tx * fx, x + fx * 8, y + 1.5f, z + fz * 8, 0, 1, 0);
        Matrix.multiplyMM(vp, 0, proj, 0, vista, 0);

        escenaL.usar();
        mundo(sol, t2, conSombra, t);
        calcos();
        particulas();

        GLES30.glDisable(GLES30.GL_DEPTH_TEST);
        for (int i = 0; i < 5; i++) GLES30.glDisableVertexAttribArray(i);
        float bloom = calidad == 0 ? 0 : h == 2 ? 1.1f : t2 ? .85f : .45f;
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0);
        if (bloom > 0) {
            GLES30.glUseProgram(progBrillo);
            GLES30.glUniform1i(u(progBrillo, "uT"), 0);
            pasada(brilloA, escenaL.tex, 1, 0, 0);
            for (int i = 1; i <= 1; i++) {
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
        GLES30.glUniform1f(u(progFinal, "uLluvia"), lluvia && !juego.enTunel ? 1 : 0);
        GLES30.glUniform1f(u(progFinal, "uTiempo"), (float) (t % 100));
        // líneas de velocidad y desenfoque radial solo por encima de 160 km/h
        float rapido = Math.max(0, Math.min(1, (Math.abs(juego.vel) - 44.4f) / 12f));
        GLES30.glUniform1f(u(progFinal, "uVel"), calidad == 0 ? 0 : rapido);
        GLES30.glUniform1f(u(progFinal, "uNitro"), calidad == 0 || !juego.usandoNitro ? 0 : 1);
        GLES30.glUniform1f(u(progFinal, "uGolpe"), juego.golpe);
        GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 3);
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0);
    }

    private float fov = 60;

    /** Sube la cámara sobre los cambios de rasante y la baja si tiene un puente encima. */
    private float despejar(float x, float y, float z, float camX, float camY, float camZ) {
        float alturaCoche = y + 1.2f;
        for (float k = .4f; k <= 1.01f; k += .2f) {
            float px = x + (camX - x) * k, pz = z + (camZ - z) * k;
            float suelo = juego.mundo.piso(px, pz, y);
            float linea = alturaCoche + (camY - alturaCoche) * k;
            if (linea < suelo + .9f) camY += (suelo + .9f - linea) / k;
        }
        for (float k = .4f; k <= 1.01f; k += .2f) {
            float tablero = juego.mundo.tableroEntre(x + (camX - x) * k, z + (camZ - z) * k, y + 2f, camY + 1.5f);
            if (!Float.isNaN(tablero)) camY = Math.min(camY, Math.max(y + 1.5f, tablero - 1.4f));
        }
        return camY;
    }

    private float sobre(float ox, float oy, float oz, float fx, float fz, float largo, float wy) {
        float atras = (juego.x - ox) * fx + (juego.z - oz) * fz, lat = Math.abs((ox - juego.x) * fz - (oz - juego.z) * fx);
        return atras > 2.5f && atras < largo + 3 && lat < 2.4f ? Math.max(wy, oy + 4.4f) : wy;
    }

    /** Entorno precalculado: cielo y siluetas en un cubemap, solo al cambiar la hora. */
    private void cubo(float[] sol, int hora) {
        horaCubo = hora;
        int[] t = new int[1];
        if (texCubo == 0 || !GLES30.glIsTexture(texCubo)) {
            GLES30.glGenTextures(1, t, 0);
            texCubo = t[0];
        }
        GLES30.glActiveTexture(GLES30.GL_TEXTURE1);
        GLES30.glBindTexture(GLES30.GL_TEXTURE_CUBE_MAP, texCubo);
        for (int c = 0; c < 6; c++)
            GLES30.glTexImage2D(GLES30.GL_TEXTURE_CUBE_MAP_POSITIVE_X + c, 0, GLES30.GL_RGBA8, CUBO, CUBO, 0, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, null);
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_CUBE_MAP, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR_MIPMAP_LINEAR);
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_CUBE_MAP, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR);
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_CUBE_MAP, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE);
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_CUBE_MAP, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE);
        GLES30.glGenFramebuffers(1, t, 0);
        int fbo = t[0];
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbo);
        GLES30.glViewport(0, 0, CUBO, CUBO);
        GLES30.glDisable(GLES30.GL_DEPTH_TEST);
        for (int i = 0; i < 5; i++) GLES30.glDisableVertexAttribArray(i);
        float[][] caras = {{1, 0, 0, 0, -1, 0}, {-1, 0, 0, 0, -1, 0}, {0, 1, 0, 0, 0, 1}, {0, -1, 0, 0, 0, -1}, {0, 0, 1, 0, -1, 0}, {0, 0, -1, 0, -1, 0}};
        float[] p = new float[16], v = new float[16], m = new float[16], mi = new float[16];
        Matrix.perspectiveM(p, 0, 90, 1, .1f, 10);
        for (int c = 0; c < 6; c++) {
            float[] k = caras[c];
            Matrix.setLookAtM(v, 0, 0, 0, 0, k[0], k[1], k[2], k[3], k[4], k[5]);
            Matrix.multiplyMM(m, 0, p, 0, v, 0);
            Matrix.invertM(mi, 0, m, 0);
            GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT0, GLES30.GL_TEXTURE_CUBE_MAP_POSITIVE_X + c, texCubo, 0);
            cielo(mi, sol, 0, 0, 0, 0, 0, 1);
        }
        GLES30.glDeleteFramebuffers(1, new int[]{fbo}, 0);
        GLES30.glActiveTexture(GLES30.GL_TEXTURE1);
        GLES30.glBindTexture(GLES30.GL_TEXTURE_CUBE_MAP, texCubo);
        GLES30.glGenerateMipmap(GLES30.GL_TEXTURE_CUBE_MAP);
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0);
    }

    /** Cubemap de reflejos de los coches: se calcula una vez por cambio de hora. */
    private void entornoCoches(int hora) {
        final int lado = 128;
        int[] t = new int[1];
        if (texCoche == 0) {
            GLES30.glGenTextures(1, t, 0);
            texCoche = t[0];
        }
        GLES30.glActiveTexture(GLES30.GL_TEXTURE3);
        GLES30.glBindTexture(GLES30.GL_TEXTURE_CUBE_MAP, texCoche);
        for (int c = 0; c < 6; c++)
            GLES30.glTexImage2D(GLES30.GL_TEXTURE_CUBE_MAP_POSITIVE_X + c, 0, GLES30.GL_RGBA8, lado, lado, 0, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, null);
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_CUBE_MAP, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR_MIPMAP_LINEAR);
        GLES30.glTexParameteri(GLES30.GL_TEXTURE_CUBE_MAP, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR);
        GLES30.glGenFramebuffers(1, t, 0);
        int fbo = t[0];
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbo);
        GLES30.glViewport(0, 0, lado, lado);
        GLES30.glDisable(GLES30.GL_DEPTH_TEST);
        for (int i = 0; i < 5; i++) GLES30.glDisableVertexAttribArray(i);
        GLES30.glUseProgram(progEnt);
        GLES30.glUniform1f(u(progEnt, "uTarde"), hora == 1 ? 1 : 0);
        GLES30.glUniform1f(u(progEnt, "uNoche"), hora == 2 ? 1 : 0);
        float[][] caras = {{1, 0, 0, 0, -1, 0}, {-1, 0, 0, 0, -1, 0}, {0, 1, 0, 0, 0, 1}, {0, -1, 0, 0, 0, -1}, {0, 0, 1, 0, -1, 0}, {0, 0, -1, 0, -1, 0}};
        float[] p = new float[16], v = new float[16], m = new float[16], mi = new float[16];
        Matrix.perspectiveM(p, 0, 90, 1, .1f, 10);
        for (int c = 0; c < 6; c++) {
            float[] k = caras[c];
            Matrix.setLookAtM(v, 0, 0, 0, 0, k[0], k[1], k[2], k[3], k[4], k[5]);
            Matrix.multiplyMM(m, 0, p, 0, v, 0);
            Matrix.invertM(mi, 0, m, 0);
            GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT0, GLES30.GL_TEXTURE_CUBE_MAP_POSITIVE_X + c, texCoche, 0);
            GLES30.glUniformMatrix4fv(u(progEnt, "uInv"), 1, false, mi, 0);
            GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 3);
        }
        GLES30.glDeleteFramebuffers(1, new int[]{fbo}, 0);
        GLES30.glGenerateMipmap(GLES30.GL_TEXTURE_CUBE_MAP);
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0);
    }

    private void cielo(float[] inversa, float[] sol, float ox, float oy, float oz, float dx, float dz, float entorno) {
        GLES30.glUseProgram(progCielo);
        GLES30.glUniformMatrix4fv(u(progCielo, "uInv"), 1, false, inversa, 0);
        GLES30.glUniform3f(u(progCielo, "uOjo"), ox, oy, oz);
        GLES30.glUniform3f(u(progCielo, "uSol"), sol[0], sol[1], sol[2]);
        GLES30.glUniform1f(u(progCielo, "uTarde"), hora == 1 ? 1 : 0);
        GLES30.glUniform1f(u(progCielo, "uNoche"), hora == 2 ? 1 : 0);
        GLES30.glUniform1f(u(progCielo, "uEntorno"), entorno);
        GLES30.glUniform2f(u(progCielo, "uDesp"), dx, dz);
        GLES30.glActiveTexture(GLES30.GL_TEXTURE2);
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texRuido);
        GLES30.glUniform1i(u(progCielo, "uRuido"), 2);
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0);
        GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 3);
    }

    /** Elige los tramos de túnel y las farolas más próximos para el sombreador. */
    private void cercanos() {
        java.util.List<Mundo.Tunel> ts = new java.util.ArrayList<>();
        java.util.List<float[]> fs = new java.util.ArrayList<>();
        final float x = juego.x, z = juego.z;
        for (Mundo.Zona zn : juego.mundo.zonas.values()) {
            for (Mundo.Tunel s : zn.tuneles) if (Math.hypot(s.ax - x, s.az - z) < 130) ts.add(s);
            if (hora == 2) for (float[] f : zn.faroles) if (Math.hypot(f[0] - x, f[2] - z) < 90) fs.add(f);
        }
        ts.sort((a, b) -> Double.compare(Math.hypot(a.ax - x, a.az - z), Math.hypot(b.ax - x, b.az - z)));
        fs.sort((a, b) -> Double.compare(Math.hypot(a[0] - x, a[2] - z), Math.hypot(b[0] - x, b[2] - z)));
        nTun = Math.min(16, ts.size());
        for (int i = 0; i < nTun; i++) {
            Mundo.Tunel s = ts.get(i);
            tun[4 * i] = s.ax; tun[4 * i + 1] = s.az; tun[4 * i + 2] = s.bx; tun[4 * i + 3] = s.bz;
            tunY[3 * i] = s.ya; tunY[3 * i + 1] = s.yb; tunY[3 * i + 2] = s.ancho / 2;
        }
        nFarol = Math.min(16, fs.size());
        for (int i = 0; i < nFarol; i++) System.arraycopy(fs.get(i), 0, faroles, 3 * i, 3);
    }

    private static int u(int p, String n) { return GLES30.glGetUniformLocation(p, n); }

    private void pasada(Lienzo destino, int textura, float extraer, float dx, float dy) {
        destino.usar();
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, textura);
        GLES30.glUniform1f(u(progBrillo, "uExtraer"), extraer);
        GLES30.glUniform2f(u(progBrillo, "uD"), dx, dy);
        GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 3);
    }

    /** Primero el mapa, de cerca a lejos; el cielo después, solo en los huecos. */
    private void mundo(float[] sol, boolean t2, boolean conSombra, double t) {
        GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT | GLES30.GL_DEPTH_BUFFER_BIT);
        GLES30.glEnable(GLES30.GL_DEPTH_TEST);
        GLES30.glDepthFunc(GLES30.GL_LEQUAL);
        for (int p : new int[]{progMundo, progOpaco}) uniformes(p, sol, t2, conSombra, t);
        uniformesCoche(sol, t2, conSombra);
        int p = juego.verTunel ? progMundo : progOpaco;
        GLES30.glUseProgram(p);
        escena(p, false);
        for (int i = 0; i < 5; i++) GLES30.glDisableVertexAttribArray(i);
        Matrix.invertM(inv, 0, vp, 0);
        cielo(inv, sol, cx, cy, cz, cx, cz, 0);
    }

    private void uniformesCoche(float[] sol, boolean t2, boolean conSombra) {
        GLES30.glUseProgram(progCoche);
        GLES30.glUniformMatrix4fv(u(progCoche, "uVP"), 1, false, vp, 0);
        GLES30.glUniformMatrix4fv(u(progCoche, "uLuz"), 1, false, luzVP, 0);
        GLES30.glUniform3f(u(progCoche, "uOjo"), cx, cy, cz);
        GLES30.glUniform3f(u(progCoche, "uSol"), sol[0], sol[1], sol[2]);
        GLES30.glUniform1f(u(progCoche, "uTarde"), t2 ? 1 : 0);
        GLES30.glUniform1f(u(progCoche, "uNoche"), hora == 2 ? 1 : 0);
        GLES30.glUniform1f(u(progCoche, "uEnTunel"), juego.enTunel ? 1 : 0);
        GLES30.glUniform1f(u(progCoche, "uConSombra"), conSombra ? 1 : 0);
        if (nFarol > 0) GLES30.glUniform3fv(u(progCoche, "uFarol"), Math.min(4, nFarol), faroles, 0);
        GLES30.glUniform1i(u(progCoche, "uEnt"), 3);
        GLES30.glUniform1i(u(progCoche, "uSombra"), 0);
    }

    private void uniformes(int p, float[] sol, boolean t2, boolean conSombra, double t) {
        GLES30.glUseProgram(p);
        float plano = juego.suelo + .15f;
        GLES30.glUniformMatrix4fv(u(p, "uVP"), 1, false, vp, 0);
        GLES30.glUniformMatrix4fv(u(p, "uLuz"), 1, false, luzVP, 0);
        GLES30.glUniform3f(u(p, "uOjo"), cx, cy, cz);
        GLES30.glUniform3f(u(p, "uSol"), sol[0], sol[1], sol[2]);
        GLES30.glUniform3f(u(p, "uCoche"), juego.x, juego.suelo + .1f, juego.z);
        GLES30.glUniform2f(u(p, "uDir"), (float) Math.sin(juego.ang), (float) Math.cos(juego.ang));
        GLES30.glUniform2f(u(p, "uTam"), rw, rh);
        GLES30.glUniform1f(u(p, "uTarde"), t2 ? 1 : 0);
        GLES30.glUniform1f(u(p, "uNoche"), hora == 2 ? 1 : 0);
        GLES30.glUniform1f(u(p, "uEnTunel"), juego.enTunel ? 1 : 0);
        GLES30.glUniform1i(u(p, "uNTun"), juego.verTunel ? nTun : 0);
        if (nTun > 0) {
            GLES30.glUniform4fv(u(p, "uTun"), nTun, tun, 0);
            GLES30.glUniform3fv(u(p, "uTunY"), nTun, tunY, 0);
        }
        GLES30.glUniform1i(u(p, "uNFarol"), nFarol);
        if (nFarol > 0) GLES30.glUniform3fv(u(p, "uFarol"), nFarol, faroles, 0);
        GLES30.glUniform1f(u(p, "uMojado"), mojado || lluvia ? 1 : 0);
        GLES30.glUniform1f(u(p, "uPlano"), plano);
        GLES30.glUniform1f(u(p, "uTiempo"), (float) (t % 1000));
        GLES30.glUniform1f(u(p, "uFreno"), juego.freno ? 1 : 0);
        GLES30.glUniform1f(u(p, "uConSombra"), conSombra ? 1 : 0);
        GLES30.glUniform2i(u(p, "uFase"), Juego.fase(0, t), Juego.fase(1, t));
        GLES30.glActiveTexture(GLES30.GL_TEXTURE1);
        GLES30.glBindTexture(GLES30.GL_TEXTURE_CUBE_MAP, texCubo);
        GLES30.glUniform1i(u(p, "uCubo"), 1);
        GLES30.glActiveTexture(GLES30.GL_TEXTURE2);
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texRuido);
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0);
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texSombra);
        GLES30.glUniform1i(u(p, "uSombra"), 0);
        GLES30.glUniform2f(u(p, "uDesp"), cx, cz);
        GLES30.glUniform1i(u(p, "uRuido"), 2);
    }
}
