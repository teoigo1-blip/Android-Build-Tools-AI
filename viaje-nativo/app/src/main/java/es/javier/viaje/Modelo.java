package es.javier.viaje;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.opengl.Matrix;
import android.util.Base64;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import org.json.JSONArray;
import org.json.JSONObject;

/** Lector de coches .glb (glTF 2.0 sin Draco) y escritor de .glb para el modo realista. */
final class Modelo {
    private final JSONObject j;
    private final ByteBuffer bin;
    private final byte[] png;
    private final Malla m = new Malla();

    private Modelo(JSONObject j, ByteBuffer bin, byte[] png) {
        this.j = j;
        this.bin = bin;
        this.png = png;
    }

    /** Devuelve los vértices en el formato de Malla, con 4,4 m de largo y apoyado en el suelo. */
    static float[] leer(byte[] glb, byte[] png) throws Exception {
        ByteBuffer b = ByteBuffer.wrap(glb).order(ByteOrder.LITTLE_ENDIAN);
        if (glb.length < 20 || b.getInt(0) != 0x46546C67) throw new Exception("No es un archivo .glb");
        int nj = b.getInt(12);
        JSONObject j = new JSONObject(new String(glb, 20, nj, "UTF-8"));
        if (String.valueOf(j.optJSONArray("extensionsRequired")).contains("draco"))
            throw new Exception("El modelo usa compresión Draco; expórtalo sin comprimir");
        int ini = 20 + nj + 8;
        ByteBuffer bin = ByteBuffer.wrap(glb, ini, glb.length - ini).slice().order(ByteOrder.LITTLE_ENDIAN);
        Modelo mo = new Modelo(j, bin, png);
        float[] id = new float[16];
        Matrix.setIdentityM(id, 0);
        JSONArray raices = j.getJSONArray("scenes").getJSONObject(j.optInt("scene")).getJSONArray("nodes");
        for (int i = 0; i < raices.length(); i++) mo.nodo(raices.getInt(i), id, 0);
        return ajustar(mo.m.datos());
    }

    private String nombreMalla = "", nombreNodo = "";

    private void nodo(int n, float[] padre, int nivel) throws Exception {
        if (nivel > 32) return;
        JSONObject o = j.getJSONArray("nodes").getJSONObject(n);
        float[] local = new float[16], mundo = new float[16];
        Matrix.setIdentityM(local, 0);
        JSONArray a = o.optJSONArray("matrix");
        if (a != null) for (int i = 0; i < 16; i++) local[i] = (float) a.getDouble(i);
        else {
            JSONArray t = o.optJSONArray("translation"), r = o.optJSONArray("rotation"), s = o.optJSONArray("scale");
            if (r != null) {
                float x = (float) r.getDouble(0), y = (float) r.getDouble(1), z = (float) r.getDouble(2), w = (float) r.getDouble(3);
                local[0] = 1 - 2 * (y * y + z * z); local[1] = 2 * (x * y + z * w); local[2] = 2 * (x * z - y * w);
                local[4] = 2 * (x * y - z * w); local[5] = 1 - 2 * (x * x + z * z); local[6] = 2 * (y * z + x * w);
                local[8] = 2 * (x * z + y * w); local[9] = 2 * (y * z - x * w); local[10] = 1 - 2 * (x * x + y * y);
            }
            if (s != null) for (int c = 0; c < 3; c++) for (int f = 0; f < 3; f++) local[c * 4 + f] *= (float) s.getDouble(c);
            if (t != null) for (int i = 0; i < 3; i++) local[12 + i] = (float) t.getDouble(i);
        }
        Matrix.multiplyMM(mundo, 0, padre, 0, local, 0);
        if (o.has("mesh")) {
            JSONObject malla = j.getJSONArray("meshes").getJSONObject(o.getInt("mesh"));
            nombreMalla = malla.optString("name");
            nombreNodo = o.optString("name");
            JSONArray ps = malla.getJSONArray("primitives");
            for (int i = 0; i < ps.length(); i++) primitiva(ps.getJSONObject(i), mundo);
        }
        JSONArray h = o.optJSONArray("children");
        if (h != null) for (int i = 0; i < h.length(); i++) nodo(h.getInt(i), mundo, nivel + 1);
    }

    private float[] datos(int acc) throws Exception {
        JSONObject a = j.getJSONArray("accessors").getJSONObject(acc);
        JSONObject v = j.getJSONArray("bufferViews").getJSONObject(a.getInt("bufferView"));
        String tipo = a.getString("type");
        int comp = tipo.equals("SCALAR") ? 1 : tipo.equals("VEC2") ? 2 : tipo.equals("VEC3") ? 3 : 4;
        int ct = a.getInt("componentType"), tam = ct == 5126 || ct == 5125 ? 4 : ct == 5123 || ct == 5122 ? 2 : 1;
        int n = a.getInt("count"), paso = v.optInt("byteStride", comp * tam);
        int ini = v.optInt("byteOffset") + a.optInt("byteOffset");
        boolean norm = a.optBoolean("normalized");
        if (n > 600000) throw new Exception("El modelo tiene demasiados vértices");
        float[] r = new float[n * comp];
        for (int i = 0; i < n; i++)
            for (int c = 0; c < comp; c++) {
                int p = ini + i * paso + c * tam;
                float x;
                if (ct == 5126) x = bin.getFloat(p);
                else if (ct == 5125) x = bin.getInt(p);
                else if (ct == 5123) x = (bin.getShort(p) & 0xffff) / (norm ? 65535f : 1);
                else if (ct == 5121) x = (bin.get(p) & 0xff) / (norm ? 255f : 1);
                else if (ct == 5122) x = bin.getShort(p) / (norm ? 32767f : 1);
                else x = bin.get(p) / (norm ? 127f : 1);
                r[i * comp + c] = x;
            }
        return r;
    }

    private Bitmap textura(int tex) throws Exception {
        int img = j.getJSONArray("textures").getJSONObject(tex).getInt("source");
        JSONObject o = j.getJSONArray("images").getJSONObject(img);
        byte[] b = null;
        if (o.has("bufferView")) {
            JSONObject v = j.getJSONArray("bufferViews").getJSONObject(o.getInt("bufferView"));
            b = new byte[v.getInt("byteLength")];
            ByteBuffer d = bin.duplicate();
            d.position(v.optInt("byteOffset"));
            d.get(b);
        } else {
            String uri = o.optString("uri");
            b = uri.startsWith("data:") ? Base64.decode(uri.substring(uri.indexOf(',') + 1), Base64.DEFAULT) : png;
        }
        return b == null ? null : BitmapFactory.decodeByteArray(b, 0, b.length);
    }

    private static int srgb(double v) { return (int) (255 * Math.pow(Math.max(0, Math.min(1, v)), 1 / 2.2)); }

    private void primitiva(JSONObject p, float[] t) throws Exception {
        if (p.optInt("mode", 4) != 4) return;
        JSONObject at = p.getJSONObject("attributes");
        float[] pos = datos(at.getInt("POSITION"));
        float[] uv = at.has("TEXCOORD_0") ? datos(at.getInt("TEXCOORD_0")) : null;
        float[] col = at.has("COLOR_0") ? datos(at.getInt("COLOR_0")) : null;
        float[] ind = p.has("indices") ? datos(p.getInt("indices")) : null;
        double[] base = {1, 1, 1};
        Bitmap bm = null;
        String nombreMaterial = "";
        double rugosidad = .5, opacidad = 1;
        if (p.has("material")) {
            JSONObject mt = j.getJSONArray("materials").getJSONObject(p.getInt("material"));
            JSONObject pbr = mt.optJSONObject("pbrMetallicRoughness");
            if (pbr != null) {
                JSONArray f = pbr.optJSONArray("baseColorFactor");
                if (f != null) {
                    for (int i = 0; i < 3; i++) base[i] = f.getDouble(i);
                    if ("BLEND".equals(mt.optString("alphaMode"))) opacidad = f.optDouble(3, 1);
                }
                JSONObject tx = pbr.optJSONObject("baseColorTexture");
                if (tx != null) bm = textura(tx.getInt("index"));
                rugosidad = pbr.optDouble("roughnessFactor", 1);
            }
            nombreMaterial = mt.optString("name");
        }
        int mat = Materiales.detectar(nombreMaterial, nombreMalla, nombreNodo, rugosidad, opacidad);
        int inicio = m.n;
        int n = ind != null ? ind.length : pos.length / 3;
        if (m.n / Malla.PASO + n > 450000) throw new Exception("El modelo es demasiado grande para el móvil");
        float[][] tri = new float[3][3];
        int[] color = new int[3];
        for (int i = 0; i + 2 < n; i += 3) {
            for (int k = 0; k < 3; k++) {
                int v = ind != null ? (int) ind[i + k] : i + k;
                float x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
                for (int c = 0; c < 3; c++) tri[k][c] = t[c] * x + t[4 + c] * y + t[8 + c] * z + t[12 + c];
                double r = base[0], g = base[1], b = base[2];
                if (col != null) {
                    int ancho = col.length / (pos.length / 3);
                    r *= col[v * ancho]; g *= col[v * ancho + 1]; b *= col[v * ancho + 2];
                }
                int cr = srgb(r), cg = srgb(g), cb = srgb(b);
                if (bm != null && uv != null) {
                    float u = uv[v * 2] - (float) Math.floor(uv[v * 2]), w = uv[v * 2 + 1] - (float) Math.floor(uv[v * 2 + 1]);
                    int px = bm.getPixel((int) (u * (bm.getWidth() - 1)), (int) (w * (bm.getHeight() - 1)));
                    cr = cr * ((px >> 16) & 255) / 255;
                    cg = cg * ((px >> 8) & 255) / 255;
                    cb = cb * (px & 255) / 255;
                }
                color[k] = (cr << 16) | (cg << 8) | cb;
            }
            float ux = tri[1][0] - tri[0][0], uy = tri[1][1] - tri[0][1], uz = tri[1][2] - tri[0][2];
            float vx = tri[2][0] - tri[0][0], vy = tri[2][1] - tri[0][1], vz = tri[2][2] - tri[0][2];
            float nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
            float l = (float) Math.sqrt(nx * nx + ny * ny + nz * nz);
            if (l == 0) continue;
            for (int k = 0; k < 3; k++)
                m.v(tri[k][0], tri[k][1], tri[k][2], nx / l, ny / l, nz / l, Materiales.color(Materiales.material(mat, color[k]), color[k]), 0, 0, Materiales.material(mat, color[k]));
        }
        Materiales.suavizar(m.d, inicio, m.n, 42);
    }

    private static float[] ajustar(float[] d) throws Exception {
        if (d.length == 0) throw new Exception("El modelo no tiene geometría");
        float[] mn = {1e9f, 1e9f, 1e9f}, mx = {-1e9f, -1e9f, -1e9f};
        for (int i = 0; i < d.length; i += Malla.PASO)
            for (int c = 0; c < 3; c++) {
                mn[c] = Math.min(mn[c], d[i + c]);
                mx[c] = Math.max(mx[c], d[i + c]);
            }
        boolean girar = mx[0] - mn[0] > mx[2] - mn[2];
        float e = 4.4f / Math.max(1e-6f, Math.max(mx[0] - mn[0], mx[2] - mn[2]));
        for (int i = 0; i < d.length; i += Malla.PASO) {
            float x = (d[i] - (mn[0] + mx[0]) / 2) * e, y = (d[i + 1] - mn[1]) * e, z = (d[i + 2] - (mn[2] + mx[2]) / 2) * e;
            float nx = d[i + 3], nz = d[i + 5];
            if (girar) {
                float a = x; x = -z; z = a;
                a = nx; nx = -nz; nz = a;
            }
            d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = nx; d[i + 5] = nz;
        }
        return d;
    }

    /** Empaqueta la malla como .glb para mostrar el mismo coche en el modo realista. */
    static byte[] escribir(float[] d) throws Exception {
        int n = d.length / Malla.PASO;
        ByteBuffer bin = ByteBuffer.allocate(n * 36).order(ByteOrder.LITTLE_ENDIAN);
        float[] mn = {1e9f, 1e9f, 1e9f}, mx = {-1e9f, -1e9f, -1e9f};
        for (int i = 0; i < n; i++)
            for (int c = 0; c < 3; c++) {
                float v = d[i * Malla.PASO + c];
                mn[c] = Math.min(mn[c], v);
                mx[c] = Math.max(mx[c], v);
                bin.putFloat(v);
            }
        for (int i = 0; i < n; i++) for (int c = 0; c < 3; c++) bin.putFloat(d[i * Malla.PASO + 3 + c]);
        for (int i = 0; i < n; i++) for (int c = 0; c < 3; c++) bin.putFloat((float) Math.pow(d[i * Malla.PASO + 6 + c], 2.2));
        int t = n * 12;
        String s = "{\"asset\":{\"version\":\"2.0\"},\"scene\":0,\"scenes\":[{\"nodes\":[0]}],\"nodes\":[{\"mesh\":0}],"
                + "\"materials\":[{\"doubleSided\":true,\"pbrMetallicRoughness\":{\"metallicFactor\":0.2,\"roughnessFactor\":0.45}}],"
                + "\"meshes\":[{\"primitives\":[{\"attributes\":{\"POSITION\":0,\"NORMAL\":1,\"COLOR_0\":2},\"material\":0}]}],"
                + "\"accessors\":[{\"bufferView\":0,\"componentType\":5126,\"count\":" + n + ",\"type\":\"VEC3\",\"min\":[" + mn[0] + "," + mn[1] + "," + mn[2]
                + "],\"max\":[" + mx[0] + "," + mx[1] + "," + mx[2] + "]},{\"bufferView\":1,\"componentType\":5126,\"count\":" + n
                + ",\"type\":\"VEC3\"},{\"bufferView\":2,\"componentType\":5126,\"count\":" + n + ",\"type\":\"VEC3\"}],"
                + "\"bufferViews\":[{\"buffer\":0,\"byteOffset\":0,\"byteLength\":" + t + "},{\"buffer\":0,\"byteOffset\":" + t + ",\"byteLength\":" + t
                + "},{\"buffer\":0,\"byteOffset\":" + 2 * t + ",\"byteLength\":" + t + "}],\"buffers\":[{\"byteLength\":" + 3 * t + "}]}";
        while (s.length() % 4 != 0) s += " ";
        byte[] js = s.getBytes("UTF-8");
        ByteBuffer g = ByteBuffer.allocate(28 + js.length + 3 * t).order(ByteOrder.LITTLE_ENDIAN);
        g.putInt(0x46546C67).putInt(2).putInt(g.capacity()).putInt(js.length).putInt(0x4E4F534A).put(js)
                .putInt(3 * t).putInt(0x004E4942).put(bin.array());
        return g.array();
    }
}
