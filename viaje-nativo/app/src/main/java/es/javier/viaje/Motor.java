package es.javier.viaje;

import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;
import java.util.Random;

/** Todo el sonido, sintetizado: motor, turbo, escape, ruedas, nitro, viento, golpes, cuenta atrás y música. */
final class Motor implements Runnable {
    private static final int HZ = 22050;
    private final Juego juego;
    private volatile boolean vivo;
    volatile boolean musica = true;
    private Thread hilo;

    Motor(Juego j) { juego = j; }

    void arrancar() {
        if (vivo) return;
        vivo = true;
        hilo = new Thread(this, "motor");
        hilo.start();
    }

    void parar() {
        vivo = false;
        if (hilo != null) try { hilo.join(500); } catch (InterruptedException ignored) { }
    }

    private static double seno(double f) { return Math.sin(2 * Math.PI * f); }

    @Override
    public void run() {
        AudioTrack a;
        try {
            a = new AudioTrack.Builder()
                    .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).build())
                    .setAudioFormat(new AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(HZ)
                            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                    .setBufferSizeInBytes(Math.max(8192, AudioTrack.getMinBufferSize(HZ, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT)))
                    .build();
            a.play();
        } catch (RuntimeException e) {
            return;
        }
        short[] b = new short[512];
        Random azar = new Random();
        double fase = 0, f = 45, vol = .1, turbo = 0, faseTurbo = 0, soplo = 0, chirrido = 0, fc = 0, grave = 0, medio = 0;
        double descarga = 0, petardo = 0, golpe = 0, pitido = 0, fPitido = 660, fasePitido = 0, faseNitro = 0;
        double bombo = 0, caja = 0, plato = 0, fBombo = 0, fBajo = 0, fMelodia = 0;
        int golpes = juego.golpes, cuenta = 0, marcha = 1, paso = -1;
        boolean gas = false;
        long muestra = 0;
        final int semicorchea = HZ * 60 / 128 / 4;
        final int[] bajo = {0, 0, 12, 0, 0, 12, 0, 3, -4, -4, 8, -4, -2, -2, 10, -2};
        final int[] melodia = {24, 27, 31, 36, 31, 27, 24, 31};
        while (vivo) {
            double v = Math.abs(juego.vel) * 3.6, rpm = juego.rpm;
            Carrera ca = juego.carrera;
            // sucesos: golpes, cambios de marcha, soltar el gas y cuenta atrás
            if (juego.golpes != golpes) { golpes = juego.golpes; golpe = 1; }
            if (juego.marcha != marcha) { if (juego.marcha > marcha && juego.gas) petardo = .7; marcha = juego.marcha; }
            if (gas && !juego.gas && turbo > .5) { descarga = turbo; if (rpm > .6) petardo = 1; }
            gas = juego.gas;
            int n = 0;
            if (ca != null && ca.estado == Carrera.CUENTA) n = (int) Math.ceil(Math.min(3, -ca.tiempo));
            else if (ca != null && ca.estado == Carrera.CORRIENDO && cuenta > 0) n = -1;
            if (n != cuenta) {
                if (n != 0 && (n > 0 || cuenta > 0)) { pitido = 1; fPitido = n > 0 ? 660 : 1320; }
                cuenta = Math.max(0, n);
            }
            boolean conMusica = musica && ca != null && ca.estado < Carrera.TERMINADA;
            double fo = 42 + rpm * 128, vo = juego.gas ? .26 : .13;
            for (int i = 0; i < b.length; i++, muestra++) {
                double ruido = azar.nextDouble() * 2 - 1;
                grave += (ruido - grave) * .08;
                medio += (ruido - medio) * .4;
                f += (fo - f) * .002;
                vol += (vo - vol) * .001;
                fase += f / HZ;
                // ocho cilindros: armónicos, un medio tono bajo y saturación
                double s = seno(fase) * .5 + seno(2 * fase) * .35 + seno(3 * fase + 1) * .2 + seno(.5 * fase) * .45
                        + ((fase * 1.5) % 1 - .5) * .3 + grave * .9 * (.5 + .5 * seno(fase));
                double total = Math.tanh(s * (1.2 + rpm * 1.4)) * vol;
                turbo += ((juego.gas ? Math.min(1, v / 90) : 0) - turbo) * .00012;
                faseTurbo += (1500 + turbo * 2600) / HZ;
                total += seno(faseTurbo) * turbo * turbo * .03;
                descarga *= .99975;
                total += (ruido - medio) * descarga * (.14 + .08 * seno(muestra * 26.0 / HZ));
                petardo *= .9992;
                if (petardo > .05 && azar.nextInt(90) == 0) total += ruido * petardo * .9;
                soplo += ((juego.usandoNitro ? 1 : 0) - soplo) * .0015;
                faseNitro += (190 + soplo * 240) / HZ;
                total += soplo * (medio * .3 + seno(faseNitro) * .06);
                chirrido += ((juego.derrapando && Math.abs(juego.vl) > 3 ? 1 : 0) - chirrido) * .002;
                fc += (980 + 260 * grave) / HZ;
                total += chirrido * (seno(fc) * .09 + seno(fc * 1.51) * .04 + (ruido - medio) * .07);
                total += grave * Math.min(1, v * v / 40000) * .5;
                golpe *= .9993;
                total += golpe * (grave * 2.2 + (azar.nextInt(30) == 0 ? ruido * .8 : 0));
                if (pitido > .001) {
                    fasePitido += fPitido / HZ;
                    total += seno(fasePitido) * pitido * .3;
                    pitido *= fPitido > 1000 ? .99985 : .9996;
                }
                if (conMusica) {
                    if (muestra % semicorchea == 0) {
                        paso++;
                        if (paso % 4 == 0) bombo = 1;
                        if (paso % 8 == 4) caja = 1;
                        if (paso % 2 == 1 || paso % 16 > 13) plato = 1;
                    }
                    int q = Math.max(0, paso);
                    bombo *= .9985; caja *= .9982; plato *= .995;
                    fBombo += (45 + bombo * bombo * 110) / HZ;
                    fBajo += 55 * Math.pow(2, bajo[(q / 2) % 16] / 12.0) / HZ;
                    fMelodia += 110 * Math.pow(2, (melodia[q % 8] + bajo[(q / 16 * 4) % 16]) / 12.0) / HZ;
                    double m = seno(fBombo) * bombo * .38 + medio * caja * .28 + (ruido - medio) * plato * .07
                            + Math.tanh(((fBajo % 1) - .5) * 3) * (q % 2 == 0 ? .11 : .07) * (1 - bombo * .7)
                            + ((q / 64) % 2 == 1 ? (fMelodia % 1 < .5 ? .035 : -.035) : 0);
                    total += m;
                }
                b[i] = (short) (Math.tanh(total) * 19000);
            }
            a.write(b, 0, b.length);
        }
        a.release();
    }
}
