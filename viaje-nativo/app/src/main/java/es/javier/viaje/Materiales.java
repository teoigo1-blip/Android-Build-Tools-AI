package es.javier.viaje;

import java.util.*;

/** Asigna materiales a las piezas de un .glb por sus nombres y suaviza sus normales. */
final class Materiales {
    /** Parte "CarBody_paint-01" en car, body, paint, 01: así "trim" no se confunde con "rim". */
    private static List<String> palabras(String s) {
        String t = s.replaceAll("([a-z])([A-Z])", "$1 $2").toLowerCase(Locale.ROOT);
        return Arrays.asList(t.split("[^a-záéíóúñ]+"));
    }

    private static boolean alguna(List<String> p, String junto, String... claves) {
        for (String c : claves) {
            if (p.contains(c) || p.contains(c + "s")) return true;
            if (c.length() >= 5 && junto.contains(c)) return true;
        }
        return false;
    }

    /** Material según un nombre, o -1 si el nombre no dice nada. El orden importa. */
    private static int porNombre(String nombre) {
        List<String> p = palabras(nombre);
        String j = String.join("", p);
        if (alguna(p, j, "taillight", "taillamp", "rearlight", "brakelight", "stoplight", "piloto", "freno") && !alguna(p, j, "caliper", "pinza")) return Malla.PILOTO;
        if (alguna(p, j, "headlight", "headlamp", "frontlight", "faro", "optica")) return Malla.FARO;
        if (alguna(p, j, "caliper", "pinza")) return Malla.PINTURA;
        if (alguna(p, j, "glass", "window", "windshield", "windscreen", "cristal", "luna", "parabrisas", "ventanilla", "vidrio")) return Malla.CRISTAL;
        if (alguna(p, j, "tire", "tyre", "rubber", "neumatico", "neumático", "goma")) return Malla.GOMA;
        if (alguna(p, j, "rim", "alloy", "llanta", "hubcap")) return Malla.LLANTA;
        if (alguna(p, j, "chrome", "cromo")) return Malla.CROMO;
        if (alguna(p, j, "wheel", "rueda")) return RUEDA;
        if (alguna(p, j, "trim", "plastic", "bumper", "grill", "grille", "interior", "seat", "moldura", "plastico", "plástico")) return Malla.LISO;
        if (alguna(p, j, "body", "paint", "carpaint", "chassis", "carroceria", "carrocería", "pintura", "chapa")) return Malla.PINTURA;
        return -1;
    }

    /** Rueda sin separar llanta y neumático: se decide por el color de cada vértice. */
    static final int RUEDA = -2;

    /** El nombre del material manda; después el de la malla y el del nodo; si no, la rugosidad del archivo. */
    static int detectar(String material, String malla, String nodo, double rugosidad, double opacidad) {
        for (String s : new String[]{material, malla, nodo}) {
            int m = porNombre(s);
            if (m != -1) return m;
        }
        if (opacidad < .9) return Malla.CRISTAL;
        return rugosidad > .7 ? Malla.LISO : Malla.PINTURA;
    }

    static float luminancia(int c) { return (.3f * ((c >> 16) & 255) + .59f * ((c >> 8) & 255) + .11f * (c & 255)) / 255f; }

    /** Material final de un vértice. */
    static int material(int m, int color) {
        return m != RUEDA ? m : luminancia(color) < .28f ? Malla.GOMA : Malla.LLANTA;
    }

    /** Color final: cristales negros tintados, goma muy oscura y ópticas con su tono. */
    static int color(int m, int color) {
        if (m == Malla.CRISTAL) return 0x0a1018;
        if (m == Malla.GOMA) return luminancia(color) < .14f ? color : 0x101114;
        if (m == Malla.PILOTO) return 0xc4120c;
        if (m == Malla.FARO) return 0xfff0c8;
        return color;
    }

    /** Auto Smooth: promedia las normales de las caras que comparten vértice y forman menos de "grados". */
    static void suavizar(float[] d, int desde, int hasta, float grados) {
        final int P = Malla.PASO;
        int n = (hasta - desde) / P;
        float[] cara = new float[n];  // normales por triángulo, ponderadas por área
        Map<Long, List<Integer>> puntos = new HashMap<>();
        for (int t = 0; t + 2 < n; t += 3) {
            int a = desde + t * P, b = a + P, c = b + P;
            float ux = d[b] - d[a], uy = d[b + 1] - d[a + 1], uz = d[b + 2] - d[a + 2];
            float vx = d[c] - d[a], vy = d[c + 1] - d[a + 1], vz = d[c + 2] - d[a + 2];
            cara[t] = uy * vz - uz * vy; cara[t + 1] = uz * vx - ux * vz; cara[t + 2] = ux * vy - uy * vx;
            for (int k = 0; k < 3; k++) puntos.computeIfAbsent(clave(d, desde + (t + k) * P), x -> new ArrayList<>()).add(t);
        }
        float corte = (float) Math.cos(Math.toRadians(grados));
        for (int i = 0; i < n; i++) {
            int o = desde + i * P, t = i - i % 3;
            List<Integer> vecinas = puntos.get(clave(d, o));
            if (vecinas == null || vecinas.size() > 64) continue;
            float fx = d[o + 3], fy = d[o + 4], fz = d[o + 5], x = 0, y = 0, z = 0;
            for (int q : vecinas) {
                float l = (float) Math.sqrt(cara[q] * cara[q] + cara[q + 1] * cara[q + 1] + cara[q + 2] * cara[q + 2]);
                if (l == 0 || (cara[q] * fx + cara[q + 1] * fy + cara[q + 2] * fz) / l < corte) continue;
                x += cara[q]; y += cara[q + 1]; z += cara[q + 2];
            }
            float l = (float) Math.sqrt(x * x + y * y + z * z);
            if (l > 0 && t + 2 < n) { d[o + 3] = x / l; d[o + 4] = y / l; d[o + 5] = z / l; }
        }
    }

    private static long clave(float[] d, int o) {
        long h = Float.floatToIntBits(d[o] + 0f);
        h = h * 1000003L ^ Float.floatToIntBits(d[o + 1] + 0f);
        return h * 1000003L ^ Float.floatToIntBits(d[o + 2] + 0f);
    }
}
