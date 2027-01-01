"""Todo el sonido del juego, sintetizado aquí (sin muestras ajenas): python3 sonido.py  -> assets/sonido/
Bucles y golpes en WAV mono 22 kHz; música en OGG estéreo 44,1 kHz (necesita ffmpeg)."""
import os, subprocess, sys, tempfile, wave
import numpy as np
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../assets/sonido"); os.makedirs(D, exist_ok=True)
SR = 22050; rng = np.random.default_rng(29)


def guarda(n, x, pico=.89, sr=SR):
    x = np.asarray(x, float); x = x - x.mean(); x = x / max(1e-9, np.abs(x).max()) * pico
    with wave.open(f"{D}/{n}.wav", "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((x * 32767).astype("<i2").tobytes())


def banda(x, a, b, sr=SR, q=2.0):
    """Filtro circular suave por FFT: el resultado sigue siendo un bucle perfecto."""
    F = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / sr); f[0] = 1e-3
    g = 1 / np.sqrt(1 + (a / f) ** (2 * q)) if a else 1.0
    g = g * (1 / np.sqrt(1 + (f / b) ** (2 * q)) if b else 1.0)
    return np.fft.irfft(F * g, len(x))


def motor(rpm, fases, tono, aspereza, seg=1.2):
    """Suma de explosiones de escape: cada cilindro es un pulso amortiguado; `fases` reparte los encendidos en el ciclo (0..1)."""
    ciclo = 120.0 / rpm; k = max(2, round(seg / ciclo)); n = int(round(k * ciclo * SR)); x = np.zeros(n)
    fuerza = 1 + rng.uniform(-.14, .14, len(fases))
    for c in range(k):
        for i, f in enumerate(fases):
            p = (c + f) / k * n; j = int(p); fr = p - j; a = fuerza[i] * (1 + rng.normal(0, .035)); x[j % n] += a * (1 - fr); x[(j + 1) % n] += a * fr
    t = np.arange(int(.09 * SR)) / SR; r = np.zeros_like(t)
    for f, d, a in tono:
        r += a * np.exp(-t * d) * np.sin(2 * np.pi * f * t + .4)
    r += rng.normal(0, 1, len(t)) * np.exp(-t * 240) * aspereza
    R = np.zeros(n); R[:min(n, len(r))] = r[:n]; y = np.fft.irfft(np.fft.rfft(x) * np.fft.rfft(R), n)
    adm = banda(rng.normal(0, 1, n), 500, 2600) * (.6 + .4 * np.cos(2 * np.pi * np.arange(n) / n * k * len(fases)))      # admisión
    y = y / np.abs(y).max() + adm / np.abs(adm).max() * (.05 + .09 * rpm / 8000)
    y = np.tanh(y * (1.3 + rpm / 4500)); return banda(y, 45, 2400 + rpm * .75)


TIPOS = {"i4": ([0, .25, .5, .75], [(118, 34, 1), (236, 48, .7), (505, 80, .5), (1150, 150, .28)], .30),
         "v6": ([0, 1 / 6, 1 / 3, .5, 2 / 3, 5 / 6], [(96, 30, 1), (212, 44, .8), (430, 74, .55), (980, 130, .32)], .22),
         "v8": ([0, .125, .27, .375, .5, .645, .75, .895], [(72, 24, 1.2), (146, 36, .9), (330, 66, .5), (720, 120, .22)], .26)}
for n, (f, t, a) in TIPOS.items():
    for r in (1100, 2800, 5000, 7400):
        guarda(f"motor_{n}_{r}", motor(r, f, t, a), .8)

T = lambda s: np.arange(int(s * SR)) / SR
def ruido(s): return rng.normal(0, 1, int(s * SR))
# neumáticos: chirrido con varios formantes que tiemblan
n = int(1.6 * SR); t = np.arange(n) / SR; x = np.zeros(n)
for f, a in ((780, 1), (1140, .8), (1630, .5), (2290, .25)):
    fm = np.cumsum(f * (1 + .012 * np.sin(2 * np.pi * 5 / 1.6 * t + f) + .008 * np.sin(2 * np.pi * 13 / 1.6 * t))) / SR; fm += (round(fm[-1]) - fm[-1]) * t / t[-1]; x += a * np.sin(2 * np.pi * fm + .8 * np.sin(4 * np.pi * fm))
guarda("derrape", x * (.75 + .25 * banda(ruido(1.6), 0, 24) / 1) + banda(ruido(1.6), 500, 3200) * 2.2, .7)
guarda("viento", banda(ruido(3), 160, 700, q=1.2), .6); guarda("lluvia", banda(ruido(3), 1200, 7000, q=1) + .5 * banda(ruido(3), 200, 600), .5)
guarda("nitro", banda(ruido(1.5), 700, 5200) + .7 * banda(ruido(1.5), 70, 190), .75)
x = banda(ruido(1.5), 2600, 6200, q=3); t = T(1.5); guarda("turbo", .5 * x / np.abs(x).max() + .6 * np.sin(2 * np.pi * 3000 * t) * .5 + .2 * np.sin(2 * np.pi * 4200 * t), .5)
t = T(.42); guarda("soplido", banda(ruido(.42), 900, 6500) * np.exp(-t * 9) * (1 - np.exp(-t * 220)) * (1 + .5 * np.sin(2 * np.pi * 34 * t * np.exp(-t))), .7)
# sirena europea de dos tonos, en bucle
t = T(1.2); f = np.where(t < .6, 440.0, 585.0); p = 2 * np.pi * np.cumsum(f) / SR; guarda("sirena", banda(np.sign(np.sin(p)) * .5 + np.sin(p) + .4 * np.sin(3 * p), 250, 3000), .7)
for i in range(3):
    s = .75; t = T(s); m = np.zeros_like(t)
    for f in rng.uniform(190, 2600, 14):
        m += np.sin(2 * np.pi * f * t + rng.uniform(0, 6)) * np.exp(-t * rng.uniform(9, 30)) * rng.uniform(.2, 1)
    guarda(f"golpe_{i}", ruido(s) * np.exp(-t * 26) * 1.2 + m * .55 + 2.2 * np.sin(2 * np.pi * 62 * t * np.exp(-t * 2)) * np.exp(-t * 14), .9)
t = T(.16); guarda("bordillo", banda(ruido(.16) * np.exp(-t * 34), 60, 900) + .5 * np.sin(2 * np.pi * 88 * t) * np.exp(-t * 26), .85)
t = T(.05); guarda("toque", np.sin(2 * np.pi * 1500 * t) * np.exp(-t * 90), .5)
t = T(.28); guarda("cuenta", (np.sin(2 * np.pi * 620 * t) + .3 * np.sin(2 * np.pi * 1240 * t)) * np.minimum(1, (.28 - t) * 30) * np.minimum(1, t * 300), .7)
t = T(.85); guarda("salida", (np.sin(2 * np.pi * 1040 * t) + .4 * np.sin(2 * np.pi * 2080 * t)) * np.minimum(1, (.85 - t) * 6) * np.minimum(1, t * 300), .75)
def notas(fs, paso, cola):
    x = np.zeros(int((len(fs) * paso + cola) * SR))
    for i, f in enumerate(fs):
        t = T(cola + paso); y = (np.sin(2 * np.pi * f * t) + .35 * np.sin(4 * np.pi * f * t) + .15 * np.sin(6 * np.pi * f * t)) * np.exp(-t * 7) * np.minimum(1, t * 400); j = int(i * paso * SR); x[j:j + len(y)] += y[:len(x) - j]
    return x
guarda("control", notas([660, 990], .07, .35), .7); guarda("dinero", notas([1320, 1760, 2640], .055, .35), .6)
guarda("victoria", notas([440, 554, 659, 880, 1109, 1319], .11, .9), .8); guarda("derrota", notas([440, 392, 349, 330], .2, .9), .7)
t = T(.7); guarda("claxon", banda((np.sign(np.sin(2 * np.pi * 415 * t)) + np.sign(np.sin(2 * np.pi * 523 * t))) * np.minimum(1, t * 90) * np.minimum(1, (.7 - t) * 25), 200, 2600), .7)

# portón seccional: motor eléctrico, cadena y golpe al llegar arriba
t = T(1.15); g_ = np.random.default_rng(7); m_ = np.sin(2 * np.pi * 96 * t) + .5 * np.sin(2 * np.pi * 192 * t + .6 * np.sin(2 * np.pi * 11 * t)) + .3 * np.sin(2 * np.pi * 417 * t); c_ = banda(g_.normal(0, 1, len(t)), 900, 4200) * (.5 + .5 * np.sign(np.sin(2 * np.pi * 23 * t))) * 1.6
x_ = (m_ * .55 + c_ * .45) * np.minimum(1, t * 14) * np.minimum(1, np.maximum(0, .98 - t) * 10); k_ = np.maximum(t - .93, 0); x_ += np.where(t > .93, np.exp(-k_ * 34) * (np.sin(2 * np.pi * 88 * k_) * 3 + g_.normal(0, .8, len(t))), 0); guarda("porton", x_, .6)
# logro conseguido
guarda("logro", notas([784, 988, 1175, 1568], .085, .9), .75)

# =============================================================== música
MR = 44100; mid = lambda n: 440 * 2 ** ((n - 69) / 12)


def sierra(f, n, desaf=0.0):
    t = np.arange(n) / MR; x = np.zeros(n)
    for d in ((-1, 0, 1) if desaf else (0,)):
        g = f * (1 + d * desaf); k = np.arange(1, max(2, int(min(48, 9000 / g))) + 1); x += (np.sin(2 * np.pi * np.outer(k, t * g) + d * 1.7) / k[:, None]).sum(0)
    return x * .5


def paso_bajo(x, fc):
    """Un polo doble con corte variable (vectorizado por bloques)."""
    from scipy.signal import lfilter
    fc = np.broadcast_to(np.asarray(fc, float), x.shape); y = np.zeros_like(x); z1 = z2 = np.zeros(1); B = 256
    for i in range(0, len(x), B):
        a = 1 - np.exp(-2 * np.pi * min(fc[i], 18000) / MR); u, z1 = lfilter([a], [1, a - 1], x[i:i + B], zi=z1); y[i:i + B], z2 = lfilter([a], [1, a - 1], u, zi=z2)
    return y


class Pista:
    def __init__(s, bpm, compases):
        s.neg = 60 / bpm; s.n = int(round(compases * 4 * s.neg * MR)); s.b = {}

    def pon(s, bus, x, negra, vol=1.0, pan=0.0):
        b = s.b.setdefault(bus, np.zeros((s.n, 2))); i = int(round(negra * s.neg * MR)); L = vol * np.cos((pan + 1) * np.pi / 4) * 1.414; R = vol * np.sin((pan + 1) * np.pi / 4) * 1.414
        idx = (i + np.arange(len(x))) % s.n; b[idx, 0] += x * L; b[idx, 1] += x * R      # lo que sobra vuelve al principio: bucle sin corte


def kick(f=48, d=9): t = np.arange(int(.38 * MR)) / MR; return np.tanh(1.9 * np.sin(2 * np.pi * (f * t + 5.2 * (1 - np.exp(-t * 34)))) * np.exp(-t * d)) + rng.normal(0, .25, len(t)) * np.exp(-t * 500)
def caja(): t = np.arange(int(.26 * MR)) / MR; r = rng.normal(0, 1, len(t)); r = r - paso_bajo(r, 900); return r * np.exp(-t * 17) * .7 + np.sin(2 * np.pi * (186 * t + 1.1 * (1 - np.exp(-t * 60)))) * np.exp(-t * 22) * .9
def plato(d=70): t = np.arange(int(.32 * MR)) / MR; r = rng.normal(0, 1, len(t)); r = r - paso_bajo(r, 7500); return r * np.exp(-t * d)
def palma(): t = np.arange(int(.2 * MR)) / MR; r = rng.normal(0, 1, len(t)); r = paso_bajo(r, 2600) - paso_bajo(r, 700); e = sum(np.exp(-np.maximum(t - q, 0) * 90) * (t >= q) for q in (0, .011, .023)); return r * e * 1.4


def env(n, a, d, s, r):
    t = np.arange(n) / MR; L = n / MR; return np.minimum(1, t / a) * (s + (1 - s) * np.exp(-t / d)) * np.clip((L - t) / r, 0, 1)


def mezcla(p, nombre, eco, bombeo, vols):
    out = np.zeros((p.n, 2)); t = np.arange(p.n) / MR; fase = (t / p.neg) % 1; duck = 1 - bombeo * np.exp(-fase * 5.5) * (1 - np.exp(-fase * 60))
    ir = np.zeros((p.n, 2)); m = int(1.9 * MR); tt = np.arange(m) / MR; ir[:m] = rng.normal(0, 1, (m, 2)) * np.exp(-tt * 3.6)[:, None]; ir /= np.sqrt((ir ** 2).sum(0))
    for k, x in p.b.items():
        v, rev, dk = vols[k]; x = x * v
        if eco and k in eco:
            r = int(.75 * p.neg * MR); y = x.copy()
            for q in range(1, 4):
                y += np.roll(x[:, ::-1] if q % 2 else x, r * q, 0) * eco[k] ** q
            x = y
        if rev:
            x = x + np.fft.irfft(np.fft.rfft(x, axis=0) * np.fft.rfft(ir, axis=0), p.n, axis=0) * rev
        out += x * (duck[:, None] if dk else 1)
    out -= out.mean(0); out = np.tanh(out / np.percentile(np.abs(out), 99.7) * 1.15) * .86
    f = tempfile.mktemp(".raw"); (out * 32767).astype("<i2").tofile(f)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(MR), "-ac", "2", "-i", f, "-c:a", "libvorbis", "-q:a", "2.5", f"{D}/{nombre}.ogg"], check=True); os.remove(f)
    print(nombre, round(p.n / MR, 1), "s, rms %.3f" % np.sqrt((out ** 2).mean()), flush=True)


def cancion(nombre, bpm, comp, acordes, arp, bajo, bat, fc0, eco, vols, bombeo, voz):
    """acordes: un acorde por compás (raíz midi, intervalos). Las partes entran y salen por bloques de 8 compases."""
    p = Pista(bpm, comp); K, C, H, HA, PA = kick(), caja(), plato(), plato(11), palma(); neg = p.neg
    for c in range(comp):
        raiz, ints = acordes[c % len(acordes)]; blo = c // 8; ult = c % 8 == 7; n = int(neg * 4 * MR)
        for i in ints:          # colchón
            x = sierra(mid(raiz + 12 + i), n + int(.2 * MR), .004) * env(n + int(.2 * MR), .06, 1.5, .75, .25)
            p.pon("pad", paso_bajo(x, fc0 * (1 + .8 * np.sin(2 * np.pi * (c % 16) / 16))), c * 4, .5, (i % 5 - 2) * .22)
        if blo % 4 != 0 or c >= 4:
            for b, l, o in bajo:
                m = int(l * neg * MR); x = sierra(mid(raiz - 12 + o), m, .002) + .8 * np.sin(2 * np.pi * mid(raiz - 12 + o) * np.arange(m) / MR); p.pon("bajo", np.tanh(paso_bajo(x * env(m, .004, .16, .55, .02), 260 + 1500 * np.exp(-np.arange(m) / MR * 9)) * 1.6), c * 4 + b)
        if blo % 4 != 2 or c % 8 >= 4:
            for b, g in bat["k"]: p.pon("kick", K, c * 4 + b, g)
            for b, g in bat["c"]: p.pon("caja", C, c * 4 + b, g)
        for b, g in bat["h"]: p.pon("hat", H, c * 4 + b, g * (.6 + .4 * rng.random()), .25)
        for b in bat.get("a", []): p.pon("hat", HA, c * 4 + b, .6, -.2)
        for b in bat.get("p", []): p.pon("palma", PA, c * 4 + b, .8, .35 if b % 1 else -.35)
        if ult:
            for q in range(6): p.pon("caja", C, c * 4 + 2.5 + q * .25, .35 + q * .1)
        if blo % 4 != 0:
            for k, (b, g) in enumerate(arp):
                i = ints[g % len(ints)] + 12 * (g // len(ints)); m = int(.42 * neg * MR); f = mid(raiz + 24 + i); x = sierra(f, m, .003) if voz != "pulso" else np.tanh(3 * np.sin(2 * np.pi * f * np.arange(m) / MR)) * .6
                p.pon("arp", paso_bajo(x * env(m, .003, .09, .1, .03), 900 + 3800 * (.5 + .5 * np.sin(2 * np.pi * c / 8)) * np.exp(-np.arange(m) / MR * 7)), c * 4 + b, .55, .5 * np.sin(k * 1.3))
        if blo % 4 >= 2:         # melodía: notas del acorde con adorno frigio
            for b, l, g in ((0, 1.5, 2), (1.5, .5, 3), (2, 1.25, 4), (3.25, .25, 3), (3.5, .5, 2)) if c % 2 == 0 else ((0, 2.5, 1), (2.75, .25, 2), (3, 1, 0)):
                i = ints[g % len(ints)] + 12 * (g // len(ints)); m = int(l * neg * MR); t = np.arange(m) / MR; f = mid(raiz + 24 + i) * (1 + .006 * np.sin(2 * np.pi * 5.5 * t) * np.minimum(1, t * 3)); fa = np.cumsum(f) / MR
                p.pon("solo", paso_bajo((np.sin(2 * np.pi * fa) + .5 * np.sin(4 * np.pi * fa) + .3 * np.sin(6 * np.pi * fa)) * env(m, .012, .5, .6, .06), 3800), c * 4 + b, .6)
    mezcla(p, nombre, eco, bombeo, vols)


men, may, dom = (0, 3, 7, 12), (0, 4, 7, 12), (0, 4, 7, 10)
V = {"pad": (.20, .35, True), "bajo": (.62, 0, True), "kick": (.95, 0, False), "caja": (.62, .16, False), "hat": (.20, .05, False), "palma": (.34, .25, False), "arp": (.34, .25, True), "solo": (.30, .35, True)}
ocho = [(i * .5, .9 if i % 2 else .5) for i in range(8)]; dieciseis = [(i * .25, (.4, .3, .9, .35)[i % 4]) for i in range(16)]
# 1: electro nocturno en la menor
cancion("musica_1", 126, 48, [(45, men), (45, men), (41, may), (43, may)], [(i * .25, (0, 2, 1, 3, 2, 4, 1, 3)[i % 8]) for i in range(16)], [(i * .5 + .25, .24, 12 if i % 4 == 3 else 0) for i in range(8)] + [(0, .24, 0)],
        {"k": [(i, 1) for i in range(4)], "c": [(1, 1), (3, 1)], "h": dieciseis, "a": [.5, 1.5, 2.5, 3.5]}, 900, {"arp": .45, "solo": .35}, V, .75, "sierra")
# 2: drum and bass con cadencia andaluza (la m, sol, fa, mi)
cancion("musica_2", 172, 64, [(45, men), (45, men), (43, may), (43, may), (41, may), (41, may), (40, dom), (40, dom)], [(i * .5, (0, 3, 2, 4, 1, 3, 5, 2)[i]) for i in range(8)], [(0, 1.4, 0), (1.5, .4, 12), (2.5, 1.2, 0), (3.75, .24, 7)],
        {"k": [(0, 1), (2.5, .95)], "c": [(1, 1), (3, 1), (1.75, .22), (2.25, .2)], "h": dieciseis, "p": [.5, 1.5, 2, 3.5]}, 1100, {"arp": .5, "solo": .4}, V, .35, "pulso")
# 3: crucero lento, para pasear
cancion("musica_3", 96, 32, [(41, (0, 4, 7, 11)), (43, may), (40, (0, 3, 7, 10)), (45, (0, 3, 7, 10))], [(i * .25, (0, 1, 2, 3, 4, 3, 2, 1)[i % 8]) for i in range(16)], [(0, .9, 0), (1.25, .24, 0), (1.5, .45, 12), (2.5, .45, 0), (3.25, .6, 7)],
        {"k": [(0, 1), (1.75, .7), (2.5, .9)], "c": [(1, 1), (3, 1)], "h": ocho, "a": [3.5]}, 1300, {"arp": .5, "solo": .45}, V, .45, "sierra")
