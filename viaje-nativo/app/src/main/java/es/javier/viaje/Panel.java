package es.javier.viaje;

import android.content.Context;
import android.graphics.*;
import android.view.MotionEvent;
import android.view.View;

/** Controles táctiles, velocímetro, límite, minimapa y avisos. */
final class Panel extends View {
    private final Juego juego;
    private final Dibujo dibujo;
    private final Runnable menu;
    Runnable mapa, salirCarrera;
    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final float d;
    private int dedoMira = -1;
    private float miraX, miraBase;
    boolean mostrarFps = true;

    Panel(Context c, Juego juego, Dibujo dibujo, Runnable menu) {
        super(c);
        this.juego = juego;
        this.dibujo = dibujo;
        this.menu = menu;
        d = getResources().getDisplayMetrics().density;
    }

    private float radio() { return Math.min(34 * d, alto() / 11.5f); }

    /** Girar abajo a la izquierda; freno y acelerador abajo a la derecha, con derrape y nitro encima. */
    private float[][] botones() {
        float w = ancho(), r = radio(), y = alto() - r - 18 * d, hueco = 2 * r + 18 * d, m = r + 16 * d, arriba = y - 2 * r - 12 * d;
        return new float[][]{{m, y, r}, {m + hueco, y, r}, {w - m - hueco, y, r}, {w - m, y, r},
                {w - m, arriba, r}, {w - m - hueco, arriba, r}};
    }

    /** Márgenes que ocupan la cámara frontal y las esquinas: {izquierda, arriba, derecha, abajo}. */
    private int[] margen() {
        int[] m = new int[4];
        if (android.os.Build.VERSION.SDK_INT >= 28) {
            android.view.WindowInsets in = getRootWindowInsets();
            android.view.DisplayCutout c = in == null ? null : in.getDisplayCutout();
            if (c != null) {
                m[0] = c.getSafeInsetLeft(); m[1] = c.getSafeInsetTop();
                m[2] = c.getSafeInsetRight(); m[3] = c.getSafeInsetBottom();
            }
        }
        return m;
    }

    private float ancho() { int[] m = margen(); return getWidth() - m[0] - m[2]; }
    private float alto() { int[] m = margen(); return getHeight() - m[1] - m[3]; }
    private float[] mapaCentro() { return new float[]{64 * d, 64 * d, 50 * d}; }
    private float[] botonMenu() { return new float[]{ancho() - 34 * d, 34 * d, 22 * d}; }

    private static boolean en(float x, float y, float[] b) { return Math.hypot(x - b[0], y - b[1]) < b[2] * 1.15f; }

    @Override
    public boolean onTouchEvent(MotionEvent e) {
        int a = e.getActionMasked(), idx = e.getActionIndex();
        float[][] b = botones();
        int[] mg = margen();
        if (a == MotionEvent.ACTION_DOWN || a == MotionEvent.ACTION_POINTER_DOWN) {
            float x = e.getX(idx) - mg[0], y = e.getY(idx) - mg[1];
            Carrera fin = juego.carrera;
            if (fin != null && fin.miFin >= 0 && y > alto() * .1f && y < alto() * .9f && x > ancho() * .3f && x < ancho() * .7f) { salirCarrera.run(); return true; }
            if (en(x, y, botonMenu())) { menu.run(); return true; }
            if (mapa != null && Math.hypot(x - mapaCentro()[0], y - mapaCentro()[1]) < mapaCentro()[2]) { mapa.run(); return true; }
            boolean boton = false;
            for (float[] q : b) boton |= en(x, y, q);
            if (!boton && dedoMira < 0) {
                dedoMira = e.getPointerId(idx);
                miraX = x;
                miraBase = juego.mira;
                juego.mirando = true;
            }
        }
        boolean[] on = new boolean[6];
        for (int i = 0; i < e.getPointerCount(); i++) {
            boolean sube = i == idx && (a == MotionEvent.ACTION_UP || a == MotionEvent.ACTION_POINTER_UP);
            if (e.getPointerId(i) == dedoMira) {
                if (sube) { dedoMira = -1; juego.mirando = false; }
                else juego.mira = Math.max(-3.1f, Math.min(3.1f, miraBase + (e.getX(i) - mg[0] - miraX) / ancho() * 4));
                continue;
            }
            if (sube) continue;
            for (int k = 0; k < 6; k++) if (en(e.getX(i) - mg[0], e.getY(i) - mg[1], b[k])) on[k] = true;
        }
        if (a == MotionEvent.ACTION_CANCEL || a == MotionEvent.ACTION_UP) {
            on = new boolean[6];
            dedoMira = -1;
            juego.mirando = false;
        }
        juego.izq = on[0];
        juego.der = on[1];
        juego.freno = on[2];
        juego.gas = on[3];
        juego.botonNitro = on[4];
        juego.botonDerrape = on[5];
        invalidate();
        return true;
    }

    private void texto(Canvas c, String s, float x, float y, float t, Paint.Align al) {
        p.setStyle(Paint.Style.FILL);
        p.setTextSize(t * d);
        p.setTextAlign(al);
        p.setFakeBoldText(true);
        p.setColor(Color.WHITE);
        p.setShadowLayer(4 * d, 0, d, 0xaa000000);
        c.drawText(s, x, y, p);
        p.clearShadowLayer();
    }

    private final java.util.Map<Integer, android.graphics.Bitmap> botonesHechos = new java.util.HashMap<>();
    private final android.graphics.RectF caja = new android.graphics.RectF();
    private final float[] apretado = new float[6];
    private float puntosVistos, rotuloEscala;
    private String rotuloPrevio = "";

    /** Botón de metal cepillado con bisel y desgaste; se dibuja una vez y se guarda. */
    private android.graphics.Bitmap metal(int radio, int tinte) {
        int clave = radio * 31 + tinte;
        android.graphics.Bitmap b = botonesHechos.get(clave);
        if (b != null) return b;
        int n = radio * 2;
        int[] px = new int[n * n];
        java.util.Random azar = new java.util.Random(clave);
        float[] veta = new float[n];
        for (int i = 0; i < n; i++) veta[i] = (azar.nextFloat() - .5f) * .16f;
        byte[] ruido = Texturas.ruido();
        for (int y = 0; y < n; y++)
            for (int x = 0; x < n; x++) {
                float dx = (x - radio + .5f) / radio, dy = (y - radio + .5f) / radio, d = (float) Math.sqrt(dx * dx + dy * dy);
                if (d > 1) continue;
                int k = ((y % Texturas.LADO) * Texturas.LADO + (x % Texturas.LADO)) * 4;
                float grano = ((ruido[k + 2] & 255) - 128) / 700f + ((ruido[k] & 255) - 128) / 900f;
                float luz = .62f - dy * .22f + veta[y] + grano;
                // bisel: aro claro arriba y oscuro abajo
                if (d > .84f) luz = .55f - dy * .65f + grano;
                if (d > .8f && d <= .84f) luz *= .45f;
                if (azar.nextFloat() < .004f) luz += .25f;
                luz = Math.max(0, Math.min(1.15f, luz));
                int a = (int) (((tinte >>> 24) & 255) * Math.min(1, (1 - d) * radio / 1.5f));
                int r = Math.min(255, (int) (((tinte >> 16) & 255) * luz * 1.35f)), g = Math.min(255, (int) (((tinte >> 8) & 255) * luz * 1.35f));
                int az = Math.min(255, (int) ((tinte & 255) * luz * 1.35f));
                px[y * n + x] = Color.argb(a, r, g, az);
            }
        b = android.graphics.Bitmap.createBitmap(px, n, n, android.graphics.Bitmap.Config.ARGB_8888);
        botonesHechos.put(clave, b);
        return b;
    }

    /** Pinta el botón i hundiéndose suavemente al pulsarlo. */
    private void boton(Canvas c, int i, float[] q, boolean on, int normal, int pulsado) {
        apretado[i] += ((on ? 1 : 0) - apretado[i]) * .55f;
        float r = q[2] * (1 - .08f * apretado[i]);
        caja.set(q[0] - r, q[1] - r, q[0] + r, q[1] + r);
        p.setStyle(Paint.Style.FILL);
        p.setColor(0xffffffff);
        // al 60 % para no tapar el coche ni la calzada
        p.setAlpha(on ? 220 : 153);
        c.drawBitmap(metal(Math.round(q[2]), on ? pulsado : normal), null, caja, p);
    }

    private void circulo(Canvas c, float x, float y, float r, int color) {
        p.setStyle(Paint.Style.FILL);
        p.setColor(color);
        c.drawCircle(x, y, r, p);
    }

    @Override
    protected void onDraw(Canvas c) {
        float w = ancho(), h = alto();
        int[] mg = margen();
        c.save();
        c.translate(mg[0], mg[1]);
        Carrera ca = juego.carrera;
        float[] mc = mapaCentro();
        minimapa(c, mc[0], mc[1], mc[2]);
        if (ca == null) {
            circulo(c, 146 * d, 34 * d, 22 * d, 0xffdd2222);
            circulo(c, 146 * d, 34 * d, 17 * d, Color.WHITE);
            p.setColor(Color.BLACK);
            p.setTextSize(15 * d);
            p.setTextAlign(Paint.Align.CENTER);
            c.drawText(String.valueOf(juego.limite), 146 * d, 39 * d, p);
        }
        if (!juego.calle.isEmpty()) {
            float yc = (ca == null ? 128 : 178) * d;
            p.setStyle(Paint.Style.FILL);
            p.setColor(0xfff4581c);
            c.drawRect(14 * d, yc - 13 * d, 17 * d, yc + 3 * d, p);
            texto(c, juego.calle, 23 * d, yc, 13, Paint.Align.LEFT);
        }
        float[] m = botonMenu();
        circulo(c, m[0], m[1], m[2], 0x66000000);
        texto(c, "≡", m[0], m[1] + 9 * d, 24, Paint.Align.CENTER);
        // velocímetro abajo a la derecha, junto a los pedales, con el nitro en curva alrededor
        float rb = radio(), vx = w - 2 * (rb + 16 * d) - 2 * rb - 18 * d - 62 * d, vy = h - 62 * d;
        cuentavueltas(c, vx, vy, 42 * d);
        float rn = 54 * d;
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeCap(Paint.Cap.ROUND);
        p.setStrokeWidth(5 * d);
        p.setColor(0x55000000);
        c.drawArc(vx - rn, vy - rn, vx + rn, vy + rn, 135, 180, false, p);
        p.setColor(0xee000000 | Tuning.FUEGO[Tuning.leer(dibujo.tuning).v[Tuning.NITRO]]);
        if (juego.nitro > .01f) c.drawArc(vx - rn, vy - rn, vx + rn, vy + rn, 135, 180 * juego.nitro, false, p);
        float[][] b = botones();
        String[] s = {"◀", "▶", "▼", "▲"};
        boolean[] on = {juego.izq, juego.der, juego.freno, juego.gas};
        for (int i = 0; i < 4; i++) {
            boton(c, i, b[i], on[i], 0x99505866, 0xeee8742a);
            texto(c, s[i], b[i][0], b[i][1] + 9 * d, 26, Paint.Align.CENTER);
        }
        boton(c, 4, b[4], juego.botonNitro, 0xbb2a8fb8, 0xff45c8e8);
        texto(c, "NITRO", b[4][0], b[4][1] + 5 * d, 13, Paint.Align.CENTER);
        boton(c, 5, b[5], juego.botonDerrape, 0x99505866, 0xeee8742a);
        texto(c, "DERRAPE", b[5][0], b[5][1] + 4 * d, 11, Paint.Align.CENTER);
        // el marcador sube contando y los avisos entran con un rebote
        puntosVistos += (juego.puntos - puntosVistos) * .25f;
        if (juego.puntos > 0) texto(c, Math.round(puntosVistos) + " pts", w - 66 * d, 40 * d, 16, Paint.Align.RIGHT);
        if (juego.rotuloTiempo > 0) {
            String nuevo = juego.rotulo.length() > 4 ? juego.rotulo.substring(0, 4) : juego.rotulo;
            if (!nuevo.equals(rotuloPrevio)) { rotuloPrevio = nuevo; rotuloEscala = 0; }
            rotuloEscala = Math.min(1, rotuloEscala + .2f);
            float k = rotuloEscala - 1, e = 1 + 2.7f * k * k * k + 1.7f * k * k;
            texto(c, juego.rotulo, w / 2, h * .26f, 22 * Math.max(.2f, e), Paint.Align.CENTER);
        } else rotuloPrevio = "";
        String aviso = juego.mundo.estado.isEmpty() ? juego.aviso : juego.mundo.estado;
        if (!aviso.isEmpty()) {
            p.setTextSize(14 * d);
            float a = Math.min(w - 20 * d, p.measureText(aviso) + 30 * d);
            p.setStyle(Paint.Style.FILL);
            p.setColor(juego.mundo.estado.isEmpty() ? 0xdd0a6b3f : 0xcc000000);
            c.drawRoundRect(w / 2 - a / 2, 12 * d, w / 2 + a / 2, 44 * d, 8 * d, 8 * d, p);
            c.save();
            c.clipRect(w / 2 - a / 2, 12 * d, w / 2 + a / 2, 44 * d);
            texto(c, aviso, w / 2, 33 * d, 14, Paint.Align.CENTER);
            c.restore();
        }
        if (ca != null) carrera(c, ca, w, h);
        if (mostrarFps) texto(c, dibujo.fps + " fps", 14 * d, h - b[0][2] * 2 - 30 * d, 10, Paint.Align.LEFT);
        texto(c, "© OpenStreetMap · PNOA y LiDAR © IGN (CC BY 4.0)", w / 2, h - 10 * d, 9, Paint.Align.CENTER);
        c.restore();
        postInvalidateDelayed(33);
    }

    /** Velocímetro redondo con arco de revoluciones y marcha. */
    private void cuentavueltas(Canvas c, float x, float y, float r) {
        circulo(c, x, y, r + 6 * d, 0x99080a10);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(6 * d);
        p.setStrokeCap(Paint.Cap.BUTT);
        float rpm = juego.rpm;
        for (int i = 0; i < 27; i++) {
            float f = i / 26f;
            p.setColor(f <= rpm ? (f > .82f ? 0xffff3b30 : f > .6f ? 0xffffb020 : 0xff27c7ff) : 0x44ffffff);
            c.drawArc(x - r, y - r, x + r, y + r, 135 + i * 10, 7, false, p);
        }
        texto(c, String.valueOf(Math.round(Math.abs(juego.vel) * 3.6f)), x, y + 7 * d, 27, Paint.Align.CENTER);
        texto(c, "km/h", x, y + 20 * d, 9, Paint.Align.CENTER);
        texto(c, juego.vel < -.5f ? "R" : String.valueOf(juego.marcha), x, y + 41 * d, 17, Paint.Align.CENTER);
    }

    private void carrera(Canvas c, Carrera ca, float w, float h) {
        texto(c, ca.puesto() + "º / " + (ca.otros.size() + 1), 14 * d, 140 * d, 24, Paint.Align.LEFT);
        texto(c, Carrera.reloj(ca.miFin >= 0 ? ca.miFin : ca.tiempo) + "   " + Math.max(0, Math.round((ca.largo() - ca.miS) / 10) * 10) + " m",
                14 * d, 158 * d, 13, Paint.Align.LEFT);
        if (ca.estado == Carrera.ESPERANDO) texto(c, "Esperando a los demás…", w / 2, h * .34f, 20, Paint.Align.CENTER);
        else if (ca.estado == Carrera.CUENTA) texto(c, String.valueOf((int) Math.ceil(Math.min(3, -ca.tiempo))), w / 2, h * .36f, 90, Paint.Align.CENTER);
        else if (ca.tiempo < 1.2f) texto(c, "¡YA!", w / 2, h * .36f, 70, Paint.Align.CENTER);
        if (ca.miFin < 0) return;
        java.util.List<String> l = ca.clasificacion();
        p.setStyle(Paint.Style.FILL);
        p.setColor(0xdd10141c);
        float arriba = h * .08f;
        c.drawRoundRect(w * .3f, arriba, w * .7f, arriba + (l.size() * 26 + 80) * d, 14 * d, 14 * d, p);
        texto(c, "META", w / 2, arriba + 32 * d, 26, Paint.Align.CENTER);
        for (int i = 0; i < l.size(); i++) texto(c, l.get(i), w * .34f, arriba + (62 + i * 26) * d, 16, Paint.Align.LEFT);
        texto(c, "Toca aquí para salir", w / 2, arriba + (l.size() * 26 + 68) * d, 13, Paint.Align.CENTER);
    }

    private final Path recorte = new Path();

    private void minimapa(Canvas c, float x, float y, float r) {
        circulo(c, x, y, r + 3 * d, 0xeeffffff);
        circulo(c, x, y, r, 0xf0101826);
        c.save();
        recorte.reset();
        recorte.addCircle(x, y, r, Path.Direction.CW);
        c.clipPath(recorte);
        c.translate(x, y);
        c.rotate((float) Math.toDegrees(juego.ang) - 180);
        float e = r / 105;
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeCap(Paint.Cap.ROUND);
        // primero las peatonales, luego las calles y encima las avenidas
        for (int capa = 0; capa < 3; capa++) {
            p.setColor(capa == 0 ? 0xff3d4a60 : capa == 1 ? 0xff9fb0c8 : 0xfff2f5fa);
            p.setStrokeWidth((capa == 0 ? 1.2f : capa == 1 ? 3f : 5.5f) * d);
            for (Mundo.Zona z : juego.mundo.zonas.values())
                for (Mundo.Calle k : z.calles) {
                    if ((!k.coche ? 0 : k.ancho < 9 ? 1 : 2) != capa) continue;
                    if (Math.abs(k.ax - juego.x) > 160 || Math.abs(k.az - juego.z) > 160) continue;
                    c.drawLine((k.ax - juego.x) * e, (k.az - juego.z) * e, (k.bx - juego.x) * e, (k.bz - juego.z) * e, p);
                }
        }
        double[][] ruta = juego.ruta;
        if (ruta != null) {
            p.setColor(0xff1fa2ff);
            p.setStrokeWidth(4 * d);
            for (int i = 1; i < ruta.length; i++)
                c.drawLine((juego.mundo.x(ruta[i - 1][1]) - juego.x) * e, (juego.mundo.z(ruta[i - 1][0]) - juego.z) * e,
                        (juego.mundo.x(ruta[i][1]) - juego.x) * e, (juego.mundo.z(ruta[i][0]) - juego.z) * e, p);
        }
        Carrera ca = juego.carrera;
        if (ca != null)
            for (Carrera.Corredor o : ca.otros) {
                p.setStyle(Paint.Style.FILL);
                p.setColor(o.ia ? 0xffffd21a : 0xff39ff88);
                c.drawCircle((o.x - juego.x) * e, (o.z - juego.z) * e, 4 * d, p);
            }
        c.restore();
        Path f = new Path();
        f.moveTo(x, y - 8 * d);
        f.lineTo(x + 6 * d, y + 7 * d);
        f.lineTo(x - 6 * d, y + 7 * d);
        f.close();
        p.setStyle(Paint.Style.FILL);
        p.setColor(0xfff4581c);
        c.drawPath(f, p);
    }
}
