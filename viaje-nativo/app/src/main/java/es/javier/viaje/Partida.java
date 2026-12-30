package es.javier.viaje;

import java.io.*;
import java.net.*;
import java.util.*;
import java.util.concurrent.*;

/**
 * Multijugador en la misma red wifi. El anfitrión acepta conexiones TCP, se anuncia por UDP y reenvía los mensajes.
 * Los mensajes son líneas de texto con campos separados por "|".
 */
final class Partida {
    static final int PUERTO = 47800, PUERTO_AVISO = 47801, MAXIMO = 8;
    private static final String MARCA = "VIAJEPENINSULA1";

    interface Oyente {
        /** Mensaje de otro jugador (ya con su número). */
        void mensaje(String[] campos);
        void cerrada(String motivo);
    }

    private static final class Cable {
        final Socket s;
        final BufferedReader in;
        final ExecutorService salida = Executors.newSingleThreadExecutor();
        final PrintWriter out;
        int id;
        String datos = "";

        Cable(Socket s) throws IOException {
            this.s = s;
            s.setTcpNoDelay(true);
            in = new BufferedReader(new InputStreamReader(s.getInputStream(), "UTF-8"));
            out = new PrintWriter(new OutputStreamWriter(s.getOutputStream(), "UTF-8"), true);
        }

        void enviar(String l) {
            try { salida.execute(() -> out.println(l)); } catch (RejectedExecutionException ignored) { }
        }

        void cerrar() {
            salida.shutdownNow();
            try { s.close(); } catch (IOException ignored) { }
        }
    }

    final boolean anfitrion;
    private volatile Oyente oyente;
    private volatile boolean viva = true;
    private ServerSocket servidor;
    private DatagramSocket aviso;
    private final List<Cable> cables = new CopyOnWriteArrayList<>();
    private int siguiente = 1;
    /** Número del jugador local; el anfitrión es el 0. */
    volatile int id = 0;

    private Partida(boolean anfitrion, Oyente o) {
        this.anfitrion = anfitrion;
        oyente = o;
    }

    void oyente(Oyente o) { oyente = o; }

    int invitados() { return cables.size(); }

    private static Thread hilo(Runnable r) {
        Thread t = new Thread(r, "partida");
        t.setDaemon(true);
        t.start();
        return t;
    }

    static Partida crear(String nombre, Oyente o) throws IOException {
        Partida p = new Partida(true, o);
        p.servidor = new ServerSocket();
        p.servidor.setReuseAddress(true);
        p.servidor.bind(new InetSocketAddress(PUERTO));
        hilo(p::aceptar);
        hilo(() -> p.anunciar(nombre));
        return p;
    }

    private void aceptar() {
        while (viva) {
            try {
                Cable c = new Cable(servidor.accept());
                if (cables.size() >= MAXIMO - 1) { c.cerrar(); continue; }
                c.id = siguiente++;
                cables.add(c);
                c.enviar("ID|" + c.id);
                hilo(() -> escuchar(c));
            } catch (IOException e) {
                if (viva) cerrar("Error de red: " + e.getMessage());
            }
        }
    }

    private void anunciar(String nombre) {
        try (DatagramSocket s = new DatagramSocket()) {
            aviso = s;
            s.setBroadcast(true);
            byte[] b = (MARCA + "|" + limpiar(nombre)).getBytes("UTF-8");
            while (viva) {
                for (InetAddress d : difusiones())
                    try { s.send(new DatagramPacket(b, b.length, d, PUERTO_AVISO)); } catch (IOException ignored) { }
                Thread.sleep(700);
            }
        } catch (IOException | InterruptedException ignored) { }
    }

    private static List<InetAddress> difusiones() {
        List<InetAddress> r = new ArrayList<>();
        try {
            r.add(InetAddress.getByName("255.255.255.255"));
            for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces()))
                if (n.isUp() && !n.isLoopback())
                    for (InterfaceAddress a : n.getInterfaceAddresses())
                        if (a.getBroadcast() != null) r.add(a.getBroadcast());
        } catch (IOException ignored) { }
        return r;
    }

    /** Direcciones IPv4 de este dispositivo en la red local. */
    static String direcciones() {
        StringBuilder b = new StringBuilder();
        try {
            for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces()))
                for (InetAddress a : Collections.list(n.getInetAddresses()))
                    if (a instanceof Inet4Address && !a.isLoopbackAddress() && a.isSiteLocalAddress())
                        b.append(b.length() > 0 ? ", " : "").append(a.getHostAddress());
        } catch (IOException ignored) { }
        return b.length() == 0 ? "(sin wifi)" : b.toString();
    }

    /** Busca anfitriones durante unos segundos: dirección -> nombre. Llamar fuera del hilo principal. */
    static Map<String, String> buscar(int milisegundos) {
        Map<String, String> r = new LinkedHashMap<>();
        try (DatagramSocket s = new DatagramSocket(null)) {
            s.setReuseAddress(true);
            s.bind(new InetSocketAddress(PUERTO_AVISO));
            s.setSoTimeout(300);
            byte[] b = new byte[256];
            long fin = System.currentTimeMillis() + milisegundos;
            while (System.currentTimeMillis() < fin) {
                DatagramPacket d = new DatagramPacket(b, b.length);
                try { s.receive(d); } catch (SocketTimeoutException e) { continue; }
                String[] p = new String(b, 0, d.getLength(), "UTF-8").split("\\|");
                if (p.length > 1 && p[0].equals(MARCA)) r.put(d.getAddress().getHostAddress(), p[1]);
            }
        } catch (IOException ignored) { }
        return r;
    }

    static Partida unirse(String ip, Oyente o) throws IOException {
        Partida p = new Partida(false, o);
        Socket s = new Socket();
        s.connect(new InetSocketAddress(ip, PUERTO), 5000);
        Cable c = new Cable(s);
        p.cables.add(c);
        hilo(() -> p.escuchar(c));
        return p;
    }

    private void escuchar(Cable c) {
        try {
            for (String l; viva && (l = c.in.readLine()) != null; ) {
                if (l.length() > 60000) break;
                String[] f = l.split("\\|");
                if (f.length == 0) continue;
                if (anfitrion) {
                    // el número lo pone el anfitrión, no el invitado
                    if (f.length > 1) f[1] = String.valueOf(c.id);
                    String sana = String.join("|", f);
                    for (Cable otro : cables) if (otro != c) otro.enviar(sana);
                } else if (f[0].equals("ID") && f.length > 1) {
                    id = Integer.parseInt(f[1]);
                }
                Oyente o = oyente;
                if (o != null) o.mensaje(f);
            }
        } catch (IOException | NumberFormatException ignored) { }
        cables.remove(c);
        c.cerrar();
        if (!viva) return;
        if (anfitrion) {
            String l = "FUERA|" + c.id;
            for (Cable otro : cables) otro.enviar(l);
            Oyente o = oyente;
            if (o != null) o.mensaje(l.split("\\|"));
        } else cerrar("Se ha perdido la conexión con el anfitrión");
    }

    static String limpiar(String s) { return s.replace("|", " ").replace("\n", " "); }

    void enviar(String linea) {
        for (Cable c : cables) c.enviar(linea);
    }

    void cerrar(String motivo) {
        if (!viva) return;
        viva = false;
        for (Cable c : cables) c.cerrar();
        cables.clear();
        try { if (servidor != null) servidor.close(); } catch (IOException ignored) { }
        if (aviso != null) aviso.close();
        Oyente o = oyente;
        if (o != null && motivo != null) o.cerrada(motivo);
    }
}
