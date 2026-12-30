package es.javier.viaje;

import java.util.*;

/** Camino más corto por las calles cargadas, para preparar carreras sin conexión. */
final class Rutas {
    /** Cada calle es {ax, az, bx, bz}. Devuelve los puntos del camino o null si no hay. */
    static List<float[]> camino(List<float[]> calles, float x0, float z0, float x1, float z1) {
        Map<Long, List<Long>> vecinos = new HashMap<>();
        Map<Long, float[]> puntos = new HashMap<>();
        for (float[] c : calles) {
            long a = nodo(puntos, c[0], c[1]), b = nodo(puntos, c[2], c[3]);
            if (a == b) continue;
            vecinos.computeIfAbsent(a, k -> new ArrayList<>()).add(b);
            vecinos.computeIfAbsent(b, k -> new ArrayList<>()).add(a);
        }
        Long origen = cercano(puntos, x0, z0), destino = cercano(puntos, x1, z1);
        if (origen == null || destino == null) return null;
        Map<Long, Float> coste = new HashMap<>();
        Map<Long, Long> previo = new HashMap<>();
        PriorityQueue<Object[]> cola = new PriorityQueue<>((a, b) -> Float.compare((float) a[0], (float) b[0]));
        coste.put(origen, 0f);
        cola.add(new Object[]{0f, origen, 0f});
        while (!cola.isEmpty()) {
            Object[] e = cola.poll();
            long n = (long) e[1];
            float hecho = (float) e[2];
            if (hecho > coste.get(n)) continue;
            if (n == destino) {
                LinkedList<float[]> r = new LinkedList<>();
                for (Long q = destino; q != null; q = previo.get(q)) r.addFirst(puntos.get(q));
                return r;
            }
            for (long v : vecinos.getOrDefault(n, Collections.emptyList())) {
                float[] a = puntos.get(n), b = puntos.get(v), f = puntos.get(destino);
                float nuevo = hecho + (float) Math.hypot(a[0] - b[0], a[1] - b[1]);
                Float antes = coste.get(v);
                if (antes != null && antes <= nuevo) continue;
                coste.put(v, nuevo);
                previo.put(v, n);
                cola.add(new Object[]{nuevo + (float) Math.hypot(b[0] - f[0], b[1] - f[1]), v, nuevo});
            }
        }
        return null;
    }

    private static long nodo(Map<Long, float[]> puntos, float x, float z) {
        long k = Mundo.clave(Math.round(x), Math.round(z));
        puntos.putIfAbsent(k, new float[]{x, z});
        return k;
    }

    private static Long cercano(Map<Long, float[]> puntos, float x, float z) {
        Long r = null;
        double md = 80;
        for (Map.Entry<Long, float[]> e : puntos.entrySet()) {
            double d = Math.hypot(e.getValue()[0] - x, e.getValue()[1] - z);
            if (d < md) { md = d; r = e.getKey(); }
        }
        return r;
    }
}
