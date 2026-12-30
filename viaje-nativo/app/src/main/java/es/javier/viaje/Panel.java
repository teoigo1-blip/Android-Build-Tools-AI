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

    private float[][] botones() {
        float w = getWidth(), h = getHeight(), r = Math.min(40 * d, w / 9.5f), y = h - r - 34 * d;
        float arriba = y - 2 * r - 10 * d;
        return new float[][]{{r + 10 * d, y, r}, {3 * r + 18 * d, y, r}, {w - 3 * r - 18 * d, y, r}, {w - r - 10 * d, y, r},
                {w - r - 10 * d, arriba, r * .9f}, {w - 3 * r - 18 * d, arriba, r * .9f}};
    }

    private float[] botonMenu() { return new float[]{getWidth() - 40 * d, 180 * d, 26 * d}; }

    private static boolean en(float x, float y, float[] b) { return Math.hypot(x - b[0], y - b[1]) < b[2] * 1.15f; }

    @Override
    public boolean onTouchEvent(MotionEvent e) {
        int a = e.getActionMasked(), idx = e.getActionIndex();
        float[][] b = botones();
        if (a == MotionEvent.ACTION_DOWN || a == MotionEvent.ACTION_POINTER_DOWN) {
            float x = e.getX(idx), y = e.getY(idx);
            Carrera fin = juego.carrera;
            if (fin != null && fin.miFin >= 0 && y > getHeight() * .25f && y < getHeight() * .6f) { salirCarrera.run(); return true; }
            if (en(x, y, botonMenu())) { menu.run(); return true; }
            if (mapa != null && Math.hypot(x - (getWidth() - 76 * d), y - 76 * d) < 62 * d) { mapa.run(); return true; }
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
                else juego.mira = Math.max(-3.1f, Math.min(3.1f, miraBase + (e.getX(i) - miraX) / getWidth() * 4));
                continue;
            }
            if (sube) continue;
            for (int k = 0; k < 6; k++) if (en(e.getX(i), e.getY(i), b[k])) on[k] = true;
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

    private void circulo(Canvas c, float x, float y, float r, int color) {
        p.setStyle(Paint.Style.FILL);
        p.setColor(color);
        c.drawCircle(x, y, r, p);
    }

    @Override
    protected void onDraw(Canvas c) {
        float w = getWidth(), h = getHeight();
        cuentavueltas(c, 58 * d, 54 * d, 44 * d);
        Carrera ca = juego.carrera;
        // depósito de nitro
        p.setStyle(Paint.Style.FILL);
        p.setColor(0x88000000);
        c.drawRoundRect(14 * d, 182 * d, 134 * d, 192 * d, 5 * d, 5 * d, p);
        p.setColor(0xff000000 | Tuning.FUEGO[Tuning.leer(dibujo.tuning).v[Tuning.NITRO]]);
        c.drawRoundRect(14 * d, 182 * d, (14 + 120 * juego.nitro) * d, 192 * d, 5 * d, 5 * d, p);
        if (ca == null) {
        circulo(c, 38 * d, 118 * d, 25 * d, 0xffdd2222);
        circulo(c, 38 * d, 118 * d, 19 * d, Color.WHITE);
        p.setColor(Color.BLACK);
        p.setTextSize(17 * d);
        p.setTextAlign(Paint.Align.CENTER);
        c.drawText(String.valueOf(juego.limite), 38 * d, 124 * d, p);
        }
        if (!juego.calle.isEmpty()) {
            p.setColor(0xfff4581c);
            c.drawRect(14 * d, 154 * d, 18 * d, 174 * d, p);
            texto(c, juego.calle, 25 * d, 170 * d, 15, Paint.Align.LEFT);
        }
        minimapa(c, w - 76 * d, 76 * d, 62 * d);
        float[] m = botonMenu();
        circulo(c, m[0], m[1], m[2], 0x88000000);
        texto(c, "≡", m[0], m[1] + 10 * d, 28, Paint.Align.CENTER);
        float[][] b = botones();
        String[] s = {"◀", "▶", "▼", "▲"};
        boolean[] on = {juego.izq, juego.der, juego.freno, juego.gas};
        for (int i = 0; i < 4; i++) {
            circulo(c, b[i][0], b[i][1], b[i][2], on[i] ? 0xccf4581c : 0x66000000);
            texto(c, s[i], b[i][0], b[i][1] + 9 * d, 26, Paint.Align.CENTER);
        }
        circulo(c, b[4][0], b[4][1], b[4][2], juego.botonNitro ? 0xee1f7ae0 : 0x881f7ae0);
        texto(c, "NITRO", b[4][0], b[4][1] + 5 * d, 13, Paint.Align.CENTER);
        circulo(c, b[5][0], b[5][1], b[5][2], juego.botonDerrape ? 0xccf4581c : 0x66000000);
        texto(c, "DERRAPE", b[5][0], b[5][1] + 4 * d, 11, Paint.Align.CENTER);
        if (juego.puntos > 0) texto(c, juego.puntos + " pts", w - 14 * d, 232 * d, 17, Paint.Align.RIGHT);
        if (juego.rotuloTiempo > 0) texto(c, juego.rotulo, w / 2, h * .42f, 22, Paint.Align.CENTER);
        String aviso = juego.mundo.estado.isEmpty() ? juego.aviso : juego.mundo.estado;
        if (!aviso.isEmpty()) {
            p.setTextSize(14 * d);
            float a = Math.min(w - 20 * d, p.measureText(aviso) + 30 * d);
            p.setStyle(Paint.Style.FILL);
            p.setColor(juego.mundo.estado.isEmpty() ? 0xdd0a6b3f : 0xcc000000);
            c.drawRoundRect(w / 2 - a / 2, 212 * d, w / 2 + a / 2, 244 * d, 8 * d, 8 * d, p);
            c.save();
            c.clipRect(w / 2 - a / 2, 212 * d, w / 2 + a / 2, 244 * d);
            texto(c, aviso, w / 2, 233 * d, 14, Paint.Align.CENTER);
            c.restore();
        }
        if (ca != null) carrera(c, ca, w, h);
        if (mostrarFps) texto(c, dibujo.fps + " fps", 14 * d, h - b[0][2] * 2 - 46 * d, 11, Paint.Align.LEFT);
        texto(c, "© OpenStreetMap · PNOA y LiDAR © IGN (CC BY 4.0)", w / 2, h - 10 * d, 9, Paint.Align.CENTER);
        postInvalidateDelayed(66);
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
        texto(c, ca.puesto() + "º / " + (ca.otros.size() + 1), 14 * d, 112 * d, 30, Paint.Align.LEFT);
        texto(c, Carrera.reloj(ca.miFin >= 0 ? ca.miFin : ca.tiempo) + "   " + Math.max(0, Math.round((ca.largo() - ca.miS) / 10) * 10) + " m",
                14 * d, 138 * d, 16, Paint.Align.LEFT);
        if (ca.estado == Carrera.ESPERANDO) texto(c, "Esperando a los demás…", w / 2, h * .34f, 20, Paint.Align.CENTER);
        else if (ca.estado == Carrera.CUENTA) texto(c, String.valueOf((int) Math.ceil(Math.min(3, -ca.tiempo))), w / 2, h * .36f, 90, Paint.Align.CENTER);
        else if (ca.tiempo < 1.2f) texto(c, "¡YA!", w / 2, h * .36f, 70, Paint.Align.CENTER);
        if (ca.miFin < 0) return;
        java.util.List<String> l = ca.clasificacion();
        p.setStyle(Paint.Style.FILL);
        p.setColor(0xdd10141c);
        float arriba = h * .27f;
        c.drawRoundRect(w * .12f, arriba, w * .88f, arriba + (l.size() * 26 + 80) * d, 14 * d, 14 * d, p);
        texto(c, "META", w / 2, arriba + 32 * d, 26, Paint.Align.CENTER);
        for (int i = 0; i < l.size(); i++) texto(c, l.get(i), w * .18f, arriba + (62 + i * 26) * d, 16, Paint.Align.LEFT);
        texto(c, "Toca aquí para salir", w / 2, arriba + (l.size() * 26 + 68) * d, 13, Paint.Align.CENTER);
    }

    private final Path recorte = new Path();

    private void minimapa(Canvas c, float x, float y, float r) {
        circulo(c, x, y, r, 0xcc1c2430);
        c.save();
        recorte.reset();
        recorte.addCircle(x, y, r, Path.Direction.CW);
        c.clipPath(recorte);
        c.translate(x, y);
        c.rotate((float) Math.toDegrees(juego.ang) - 180);
        float e = r / 130;
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeCap(Paint.Cap.ROUND);
        for (Mundo.Zona z : juego.mundo.zonas.values())
            for (Mundo.Calle k : z.calles) {
                if (Math.abs(k.ax - juego.x) > 190 || Math.abs(k.az - juego.z) > 190) continue;
                p.setColor(k.coche ? Color.WHITE : 0xff8a8f99);
                p.setStrokeWidth((k.coche ? 3 : 1.2f) * d);
                c.drawLine((k.ax - juego.x) * e, (k.az - juego.z) * e, (k.bx - juego.x) * e, (k.bz - juego.z) * e, p);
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
