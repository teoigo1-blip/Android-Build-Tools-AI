package es.javier.viaje;

import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.zip.GZIPInputStream;
import java.util.zip.GZIPOutputStream;

/** Descargas con caché en disco: lo que se ha bajado una vez funciona sin conexión. */
final class Red {
    static File carpeta;

    static byte[] pedir(String url, String cuerpo) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(12000);
            c.setReadTimeout(30000);
            c.setRequestProperty("User-Agent", "ViajePeninsula/1.0 (juego personal Android)");
            if (cuerpo != null) {
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
                try (OutputStream o = c.getOutputStream()) { o.write(cuerpo.getBytes("UTF-8")); }
            }
            if (c.getResponseCode() != 200) {
                android.util.Log.w("Viaje", "HTTP " + c.getResponseCode() + " " + url);
                return null;
            }
            try (InputStream in = c.getInputStream()) { return leer(in); }
        } catch (Exception e) {
            android.util.Log.w("Viaje", "Red: " + url.split("\\?")[0] + " " + e);
            return null;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private static byte[] leer(InputStream in) throws IOException {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        byte[] b = new byte[16384];
        for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
        return o.toByteArray();
    }

    static byte[] guardado(String nombre) {
        File f = new File(carpeta, nombre);
        if (!f.exists()) return null;
        try (InputStream in = new GZIPInputStream(new FileInputStream(f))) { return leer(in); }
        catch (IOException e) { return null; }
    }

    static void guardar(String nombre, byte[] datos) {
        File tmp = new File(carpeta, nombre + "." + Thread.currentThread().getId() + ".tmp");
        try (OutputStream o = new GZIPOutputStream(new FileOutputStream(tmp))) { o.write(datos); }
        catch (IOException e) { return; }
        tmp.renameTo(new File(carpeta, nombre));
    }
}
