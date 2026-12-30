package es.javier.viaje;

import android.content.Context;
import android.graphics.*;
import android.util.LruCache;
import android.view.MotionEvent;
import android.view.ScaleGestureDetector;
import android.view.View;
import java.util.Set;
import java.util.concurrent.*;

/** Mapa de teselas para tocar el destino. */
final class Mapa extends View {
    interface Accion { void en(double lat, double lon, boolean guiar); }

    interface Recorrido { void en(java.util.List<double[]> puntos); }

    /** Si no es null, se marcan varios puntos para una carrera. */
    private Recorrido recorrido;
    private final java.util.List<double[]> puntos = new java.util.ArrayList<>();

    Mapa(Context c, double lat, double lon, Recorrido r, Runnable cerrar) {
        this(c, lat, lon, (Accion) null, cerrar);
        recorrido = r;
        puntos.add(new double[]{cx, cy});
        zoom = 16;
    }

    private final Accion accion;
    private final Runnable cerrar;
    private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    private final float d;
    private double cx, cy;      // centro en coordenadas de mundo 0..1
    private double zoom = 15;
    private double[] marca;
    private final double[] yo;
    private final LruCache<String, Bitmap> teselas = new LruCache<>(80);
    private final Set<String> pidiendo = ConcurrentHashMap.newKeySet();
    private final ExecutorService hilos = Executors.newFixedThreadPool(2);
    private final ScaleGestureDetector pellizco;
    private float ux, uy, x0, y0;
    private boolean movido;

    Mapa(Context c, double lat, double lon, Accion accion, Runnable cerrar) {
        super(c);
        this.accion = accion;
        this.cerrar = cerrar;
        d = getResources().getDisplayMetrics().density;
        cx = X(lon);
        cy = Y(lat);
        yo = new double[]{cx, cy};
        pellizco = new ScaleGestureDetector(c, new ScaleGestureDetector.SimpleOnScaleGestureListener() {
            @Override public boolean onScale(ScaleGestureDetector g) {
                zoom = Math.max(5, Math.min(18, zoom + Math.log(g.getScaleFactor()) / Math.log(2)));
                movido = true;
                invalidate();
                return true;
            }
        });
    }

    private static double X(double lon) { return (lon + 180) / 360; }
    private static double Y(double lat) {
        double r = Math.toRadians(lat);
        return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2;
    }
    private static double lat(double y) { return Math.toDegrees(Math.atan(Math.sinh(Math.PI * (1 - 2 * y)))); }

    private double escala() { return 256 * Math.pow(2, zoom) * d / 2; }

    private float[][] botones() {
        float w = getWidth(), h = getHeight();
        return new float[][]{{10 * d, h - 90 * d, w / 2 - 5 * d, h - 34 * d}, {w / 2 + 5 * d, h - 90 * d, w - 10 * d, h - 34 * d},
                {w - 62 * d, 40 * d, w - 10 * d, 92 * d}, {w - 62 * d, 104 * d, w - 10 * d, 156 * d}, {w - 62 * d, 164 * d, w - 10 * d, 216 * d}};
    }

    private static boolean en(float x, float y, float[] r) { return x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]; }

    @Override
    public boolean onTouchEvent(MotionEvent e) {
        pellizco.onTouchEvent(e);
        float x = e.getX(), y = e.getY();
        switch (e.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                ux = x0 = x; uy = y0 = y; movido = false;
                break;
            case MotionEvent.ACTION_POINTER_DOWN:
                movido = true;
                break;
            case MotionEvent.ACTION_POINTER_UP:
                int q = e.getActionIndex() == 0 ? 1 : 0;
                ux = e.getX(q); uy = e.getY(q);
                break;
            case MotionEvent.ACTION_MOVE:
                if (Math.hypot(x - x0, y - y0) > 10 * d) movido = true;
                if (movido && e.getPointerCount() == 1 && !pellizco.isInProgress()) {
                    cx -= (x - ux) / escala();
                    cy -= (y - uy) / escala();
                }
                ux = x; uy = y;
                invalidate();
                break;
            case MotionEvent.ACTION_UP:
                if (movido) break;
                float[][] b = botones();
                if (en(x, y, b[2])) cerrar.run();
                else if (en(x, y, b[3])) zoom = Math.min(18, zoom + 1);
                else if (en(x, y, b[4])) zoom = Math.max(5, zoom - 1);
                else if (recorrido != null) {
                    if (en(x, y, b[0])) {
                        if (puntos.size() > 1) {
                            java.util.List<double[]> r = new java.util.ArrayList<>();
                            for (double[] pt : puntos) r.add(new double[]{lat(pt[1]), pt[0] * 360 - 180});
                            recorrido.en(r);
                        }
                    } else if (en(x, y, b[1])) {
                        if (!puntos.isEmpty()) puntos.remove(puntos.size() - 1);
                    } else if (puntos.size() < 20) puntos.add(new double[]{cx + (x - getWidth() / 2f) / escala(), cy + (y - getHeight() / 2f) / escala()});
                } else if (marca != null && (en(x, y, b[0]) || en(x, y, b[1])))
                    accion.en(lat(marca[1]), marca[0] * 360 - 180, en(x, y, b[0]));
                else marca = new double[]{cx + (x - getWidth() / 2f) / escala(), cy + (y - getHeight() / 2f) / escala()};
                invalidate();
                break;
        }
        return true;
    }

    private Bitmap tesela(int z, int x, int y) {
        String k = z + "_" + x + "_" + y;
        Bitmap b = teselas.get(k);
        if (b != null || !pidiendo.add(k)) return b;
        hilos.execute(() -> {
            byte[] datos = Red.guardado("mapa_" + k);
            if (datos == null) {
                datos = Red.pedir("https://tile.openstreetmap.org/" + z + "/" + x + "/" + y + ".png", null);
                if (datos != null) Red.guardar("mapa_" + k, datos);
            }
            Bitmap nueva = datos == null ? null : BitmapFactory.decodeByteArray(datos, 0, datos.length);
            if (nueva != null) {
                teselas.put(k, nueva);
                pidiendo.remove(k);
                postInvalidate();
            } else postDelayed(() -> pidiendo.remove(k), 5000);
        });
        return null;
    }

    private void boton(Canvas c, float[] r, String s, int color, float t) {
        p.setColor(color);
        c.drawRoundRect(r[0], r[1], r[2], r[3], 10 * d, 10 * d, p);
        p.setColor(Color.WHITE);
        p.setTextSize(t * d);
        p.setTextAlign(Paint.Align.CENTER);
        c.drawText(s, (r[0] + r[2]) / 2, (r[1] + r[3]) / 2 + t * d * .35f, p);
    }

    @Override
    protected void onDraw(Canvas c) {
        c.drawColor(0xffd8d8d4);
        int z = (int) Math.floor(zoom), n = 1 << z;
        double e = escala(), lado = e / n;
        double izq = cx - getWidth() / 2.0 / e, arriba = cy - getHeight() / 2.0 / e;
        for (int x = (int) Math.floor(izq * n); x <= (cx + getWidth() / 2.0 / e) * n; x++)
            for (int y = (int) Math.floor(arriba * n); y <= (cy + getHeight() / 2.0 / e) * n; y++) {
                if (x < 0 || y < 0 || x >= n || y >= n) continue;
                Bitmap b = tesela(z, x, y);
                if (b == null) continue;
                float px = (float) ((x / (double) n - izq) * e), py = (float) ((y / (double) n - arriba) * e);
                c.drawBitmap(b, null, new RectF(px, py, (float) (px + lado + 1), (float) (py + lado + 1)), p);
            }
        p.setColor(0xfff4581c);
        c.drawCircle((float) ((yo[0] - izq) * e), (float) ((yo[1] - arriba) * e), 9 * d, p);
        if (marca != null) {
            float x = (float) ((marca[0] - izq) * e), y = (float) ((marca[1] - arriba) * e);
            p.setColor(0xff0a63c9);
            c.drawCircle(x, y - 18 * d, 11 * d, p);
            c.drawRect(x - 1.5f * d, y - 18 * d, x + 1.5f * d, y, p);
        }
        float[][] b = botones();
        boton(c, b[2], "✕", 0xdd222a36, 22);
        boton(c, b[3], "+", 0xdd222a36, 26);
        boton(c, b[4], "−", 0xdd222a36, 26);
        if (recorrido != null) {
            p.setStrokeWidth(5 * d);
            for (int i = 0; i < puntos.size(); i++) {
                float x = (float) ((puntos.get(i)[0] - izq) * e), y = (float) ((puntos.get(i)[1] - arriba) * e);
                p.setColor(0xff0a63c9);
                if (i > 0) c.drawLine((float) ((puntos.get(i - 1)[0] - izq) * e), (float) ((puntos.get(i - 1)[1] - arriba) * e), x, y, p);
                c.drawCircle(x, y, 11 * d, p);
                p.setColor(Color.WHITE);
                p.setTextSize(12 * d);
                c.drawText(i == 0 ? "S" : String.valueOf(i), x, y + 4 * d, p);
            }
            boton(c, b[0], puntos.size() > 1 ? "Empezar carrera" : "Toca las calles", puntos.size() > 1 ? 0xff0a6b3f : 0xdd222a36, 16);
            boton(c, b[1], "Borrar último", 0xdd222a36, 16);
        } else if (marca != null) {
            boton(c, b[0], "Guiarme aquí", 0xff0a6b3f, 16);
            boton(c, b[1], "Ir al instante", 0xfff4581c, 16);
        } else {
            boton(c, new float[]{10 * d, b[0][1], getWidth() - 10 * d, b[0][3]}, "Toca tu destino en el mapa", 0xdd222a36, 16);
        }
        p.setColor(0xff333333);
        p.setTextSize(9 * d);
        c.drawText("© colaboradores de OpenStreetMap", getWidth() / 2f, getHeight() - 12 * d, p);
    }

    @Override
    protected void onDetachedFromWindow() {
        hilos.shutdownNow();
        super.onDetachedFromWindow();
    }
}
