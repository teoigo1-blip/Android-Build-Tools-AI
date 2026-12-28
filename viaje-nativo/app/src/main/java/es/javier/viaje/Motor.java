package es.javier.viaje;

import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;

/** Sonido de motor sintetizado según la velocidad y el acelerador. */
final class Motor implements Runnable {
    private final Juego juego;
    private volatile boolean vivo;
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

    @Override
    public void run() {
        int hz = 22050;
        AudioTrack a;
        try {
            a = new AudioTrack.Builder()
                    .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).build())
                    .setAudioFormat(new AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(hz)
                            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                    .setBufferSizeInBytes(Math.max(8192, AudioTrack.getMinBufferSize(hz, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT)))
                    .build();
            a.play();
        } catch (RuntimeException e) {
            return;
        }
        short[] b = new short[512];
        double fase = 0, f = 40, vol = .1;
        while (vivo) {
            double v = Math.abs(juego.vel) * 3.6;
            // cinco marchas: las revoluciones suben y caen en cada cambio
            double marcha = Math.min(4, Math.floor(v / 35)), rev = (v - marcha * 35) / 35;
            double fo = 38 + Math.min(1.3, rev) * 55 + marcha * 7, vo = juego.gas ? .22 : .11;
            for (int i = 0; i < b.length; i++) {
                f += (fo - f) * .0006;
                vol += (vo - vol) * .001;
                fase += f / hz;
                double s = Math.sin(2 * Math.PI * fase) * .5 + Math.sin(4 * Math.PI * fase) * .3
                        + Math.sin(6 * Math.PI * fase + 1) * .2 + ((fase * .5) % 1 - .5) * .35;
                b[i] = (short) (s * vol * 16000);
            }
            a.write(b, 0, b.length);
        }
        a.release();
    }
}
