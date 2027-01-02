"""Pinta las texturas propias del juego (sin imágenes externas): trim sheet de fachadas, entorno nocturno, humo y ruido.
Uso: python texturas.py carpeta_salida
Fachadas: tira vertical de 14 capas de 256x256. RGB = color (0,75 = tono del muro). A = cristal o rótulo que puede encenderse.
"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

D = sys.argv[1]; N = 512; rng = np.random.default_rng(5)
MURO = (191, 191, 191)


def capa():
    im = Image.new("RGB", (N, N), MURO); a = Image.new("L", (N, N), 0)
    r = np.asarray(im).astype(float) * (1 + (np.asarray(Image.fromarray((rng.random((64, 64)) * 255).astype("u1")).resize((N, N), Image.BICUBIC)) / 255.0 - .5)[..., None] * .10)
    return Image.fromarray(r.clip(0, 255).astype("u1")), a


def interior(im, a, caja, tipo="cortina"):
    x0, y0, x1, y1 = caja; w, h = x1 - x0, y1 - y0; y, x = np.mgrid[0:h, 0:w] / max(h, 1)
    v = .62 + .38 * (1 - y); col = np.stack([v * 255, v * 226, v * 190], -1)
    if tipo == "cortina":
        k = (np.minimum(x * h, w - x * h) < w * .24); col[k] *= (.55 + .25 * np.sin(x * h / 5)[..., None])[k]
        col[: int(h * .1)] *= .6
    im.paste(Image.fromarray(col.clip(0, 255).astype("u1")), (x0, y0)); ImageDraw.Draw(a).rectangle([x0, y0, x1 - 1, y1 - 1], fill=255)


def marco(im, a, caja, g=9, tono=(232, 230, 224), cruz=True, trav=None):
    d, e = ImageDraw.Draw(im), ImageDraw.Draw(a); x0, y0, x1, y1 = caja
    l = [(x0 - g, y0 - g, x1 + g, y0), (x0 - g, y1, x1 + g, y1 + g), (x0 - g, y0, x0, y1), (x1, y0, x1 + g, y1)]
    if cruz:
        m = (x0 + x1) // 2; l.append((m - g // 2, y0, m + g // 2, y1))
    if trav:
        l.append((x0, trav - 4, x1, trav + 4))
    for q in l:
        d.rectangle(q, fill=tono); e.rectangle(q, fill=0)


def sombra(im, caja, f=.62, alto=20):
    """Franja oscura bajo un saliente."""
    x0, y0, x1, _ = caja; b = np.asarray(im).astype(float).copy()
    k = np.linspace(f, 1, alto)[:, None, None]; b[y0:y0 + alto, x0:x1] *= k; im.paste(Image.fromarray(b.astype("u1")))


def persiana(im, a, caja, tono=(150, 140, 122)):
    d = ImageDraw.Draw(im); x0, y0, x1, y1 = caja; ImageDraw.Draw(a).rectangle(caja, fill=0)
    for y in range(y0, y1, 10):
        d.rectangle([x0, y, x1, min(y + 7, y1)], fill=tono); d.rectangle([x0, min(y + 7, y1), x1, min(y + 10, y1)], fill=tuple(int(c * .6) for c in tono))


capas = []
# 0 ventana con persiana
im, a = capa(); c = (140, 120, 372, 380); interior(im, a, c); persiana(im, a, (140, 120, 372, 200)); marco(im, a, c); ImageDraw.Draw(im).rectangle([118, 390, 394, 408], fill=(215, 212, 205)); sombra(im, (118, 408, 394, 0)); capas.append((im, a))
# 1 balconera alta con contraventanas de madera
im, a = capa(); c = (180, 70, 332, 470); interior(im, a, c); marco(im, a, c, trav=150); d = ImageDraw.Draw(im)
for x in (100, 344):
    persiana(im, a, (x, 66, x + 68, 474), (62, 84, 74))
d.rectangle([84, 38, 428, 56], fill=(225, 220, 208)); sombra(im, (84, 56, 428, 0), .7, 10); capas.append((im, a))
# 2 ventana doble moderna
im, a = capa(); c = (60, 130, 452, 370); interior(im, a, c); marco(im, a, c, 6, (70, 72, 78), True); d = ImageDraw.Draw(im); d.rectangle([254, 0, 258, 512], fill=(170, 170, 170)); marco(im, a, (60, 130, 256, 370), 5, (70, 72, 78), True); capas.append((im, a))
# 3 ventana con arco
im, a = capa(); c = (165, 150, 347, 430); interior(im, a, c); marco(im, a, c, trav=230); d = ImageDraw.Draw(im)
d.pieslice([145, 60, 367, 240], 180, 360, fill=(228, 222, 208)); d.pieslice([165, 80, 347, 230], 180, 360, fill=(120, 95, 70)); d.rectangle([165, 146, 347, 154], fill=(228, 222, 208)); d.rectangle([136, 436, 376, 452], fill=(228, 222, 208)); capas.append((im, a))
# 4 muro con ventanuco
im, a = capa(); c = (216, 160, 296, 270); interior(im, a, c); marco(im, a, c, 7, cruz=False); d = ImageDraw.Draw(im); d.rectangle([400, 0, 416, 512], fill=(150, 150, 150)); d.rectangle([414, 0, 417, 512], fill=(110, 110, 110)); capas.append((im, a))
# 5 oficina: banda de cristal
im, a = capa(); c = (0, 90, 512, 400); interior(im, a, c, "plano"); d, e = ImageDraw.Draw(im), ImageDraw.Draw(a)
for x in range(0, 513, 128):
    d.rectangle([x - 5, 90, x + 5, 400], fill=(60, 63, 70)); e.rectangle([x - 5, 90, x + 5, 400], fill=0)
capas.append((im, a))


def tienda(rotulo, fondo, cosas):
    im, a = capa(); d, e = ImageDraw.Draw(im), ImageDraw.Draw(a)
    d.rectangle([0, 0, 512, 512], fill=(40, 39, 41)); d.rectangle([0, 478, 512, 512], fill=(90, 86, 82))
    d.rectangle([26, 40, 486, 104], fill=rotulo); e.rectangle([26, 40, 486, 104], fill=255)
    x = 60
    while x < 440:
        w = int(rng.integers(16, 40)); d.rectangle([x, 56, x + w, 90], fill=(238, 232, 220)); x += w + 10
    c = (30, 130, 482, 470); y, xx = np.mgrid[0:340, 0:452]
    v = (.55 + .45 * np.exp(-((y - 20) / 120.0) ** 2))[..., None] * np.array(fondo); im.paste(Image.fromarray(v.clip(0, 255).astype("u1")), (30, 130)); e.rectangle([30, 130, 481, 469], fill=255)
    cosas(d)
    # interior sobrio: menos saturación, viñeta, desenfoque y luz cálida cenital
    v = np.asarray(im.crop((30, 130, 482, 470)).filter(ImageFilter.GaussianBlur(3.2))).astype(float)
    g = v.mean(-1, keepdims=True); v = g + (v - g) * .42; yy, xx = np.mgrid[-1:1:340j, -1:1:452j]
    v *= (np.clip(1.12 - .55 * np.abs(xx) ** 2.4 - .45 * np.clip(yy, 0, 1) ** 1.5, .15, 1.1) * .80)[..., None] * np.array([1.0, .93, .82])
    im.paste(Image.fromarray(v.clip(0, 255).astype("u1")), (30, 130)); d = ImageDraw.Draw(im)
    for x in range(80, 470, 90):
        d.ellipse([x - 5, 142, x + 5, 149], fill=(255, 236, 200))
    marco(im, a, c, 16, (14, 14, 16), False)
    for x in (180, 332):
        d.rectangle([x - 5, 130, x + 5, 470], fill=(14, 14, 16)); e.rectangle([x - 5, 130, x + 5, 470], fill=0)
    return im, a


def ropa(d):
    for x in (75, 130, 215, 280, 370, 430):
        t = tuple(int(q) for q in rng.integers(40, 170, 3)); d.ellipse([x - 9, 205, x + 9, 226], fill=(70, 55, 45)); d.polygon([(x - 24, 232), (x + 24, 232), (x + 17, 330), (x - 17, 330)], fill=t); d.rectangle([x - 13, 330, x - 3, 450], fill=(45, 42, 48)); d.rectangle([x + 3, 330, x + 13, 450], fill=(45, 42, 48))


def estantes(d):
    for y in (215, 290, 365, 440):
        d.rectangle([36, y, 476, y + 8], fill=(110, 80, 55)); x = 42
        while x < 460:
            w, h = int(rng.integers(8, 24)), int(rng.integers(20, 56)); d.rectangle([x, y - h, x + w, y], fill=tuple(int(q) for q in rng.integers(60, 235, 3))); x += w + int(rng.integers(3, 9))


capas.append(tienda((176, 58, 96), (255, 226, 190), ropa))          # 6 ropa
capas.append(tienda((58, 126, 170), (225, 240, 255), estantes))      # 7 comercio
# 8 bar
im, a = tienda((196, 128, 56), (255, 190, 110), lambda d: [d.rectangle([40, 370, 470, 462], fill=(92, 52, 30))] + [d.ellipse([x, 190, x + 30, 220], fill=(255, 250, 220)) for x in (90, 235, 390)] + [d.ellipse([x, 300, x + 40, 345], fill=(60, 40, 35)) for x in (70, 140, 215, 300, 380)]); capas.append((im, a))
# 9 portal
im, a = capa(); c = (170, 110, 342, 490); interior(im, a, c, "plano"); marco(im, a, c, 16, (70, 48, 34), True); d = ImageDraw.Draw(im); d.rectangle([140, 80, 372, 96], fill=(222, 216, 204)); d.rectangle([0, 440, 150, 512], fill=(120, 116, 110)); d.rectangle([362, 440, 512, 512], fill=(120, 116, 110)); capas.append((im, a))
# 10 cierre metálico
im, a = capa(); d = ImageDraw.Draw(im); persiana(im, a, (40, 96, 472, 500), (128, 132, 138)); d.rectangle([28, 60, 484, 96], fill=(80, 82, 86))
for _ in range(5):
    p = [(int(x), int(y)) for x, y in zip(np.linspace(90, 420, 7), rng.integers(250, 430, 7))]; d.line(p, fill=tuple(int(q) for q in rng.integers(60, 200, 3)), width=9, joint="curve")
capas.append((im, a))
# 11 zócalo liso
im, a = capa(); d = ImageDraw.Draw(im); d.rectangle([0, 400, 512, 512], fill=(120, 116, 110)); d.rectangle([0, 392, 512, 402], fill=(215, 210, 200)); capas.append((im, a))
_est = rng.bit_generator.state
# 12 terraza de los años 60 a 80: hueco en sombra, puerta corredera, antepecho de obra con barandilla y toldo verde o naranja
im, a = capa(); d, e = ImageDraw.Draw(im), ImageDraw.Draw(a); d.rectangle([22, 40, 490, 404], fill=(74, 72, 69)); c = (120, 120, 392, 396); interior(im, a, c); marco(im, a, c, 7, (176, 178, 180)); d, e = ImageDraw.Draw(im), ImageDraw.Draw(a)
for k in range(13):
    d.polygon([(40 + k * 33, 44), (73 + k * 33, 44), (69 + k * 34, 128), (34 + k * 34, 128)], fill=(44, 92, 62) if k % 2 == 0 else (60, 116, 78))
e.rectangle([22, 40, 490, 130], fill=0)
d.rectangle([14, 318, 498, 430], fill=(214, 210, 202)); e.rectangle([14, 318, 498, 430], fill=0); d.rectangle([14, 300, 498, 307], fill=(70, 70, 72)); e.rectangle([14, 300, 498, 307], fill=0)
for x in range(20, 498, 34):
    d.rectangle([x, 300, x + 4, 320], fill=(70, 70, 72))
d.rectangle([14, 426, 498, 436], fill=(150, 147, 141)); sombra(im, (14, 438, 498, 0), .72, 16); capas.append((im, a))
# 13 terraza de obra nueva: cristal de lado a lado, antepecho de vidrio y canto de forjado blanco
im, a = capa(); d, e = ImageDraw.Draw(im), ImageDraw.Draw(a); d.rectangle([0, 56, 512, 428], fill=(62, 62, 64)); c = (36, 84, 476, 420); interior(im, a, c, "plano"); marco(im, a, c, 6, (48, 50, 54), True); d, e = ImageDraw.Draw(im), ImageDraw.Draw(a)
v = np.asarray(im).astype(float).copy(); v[292:426] = v[292:426] * .55 + np.array([128, 150, 156]) * .45; im = Image.fromarray(v.clip(0, 255).astype("u1")); d = ImageDraw.Draw(im)
d.rectangle([0, 286, 512, 293], fill=(196, 200, 204)); e.rectangle([0, 286, 512, 293], fill=0); d.rectangle([0, 426, 512, 470], fill=(232, 231, 228)); e.rectangle([0, 426, 512, 470], fill=0); sombra(im, (0, 472, 512, 0), .7, 18); capas.append((im, a))
rng.bit_generator.state = _est
tira = Image.new("RGBA", (256, 256 * len(capas)))
for i, (im, a) in enumerate(capas):
    # color y alfa se reducen por separado: juntos, el color se perdería donde alfa = 0
    peq = im.resize((256, 256), Image.BOX).convert("RGBA"); peq.putalpha(a.resize((256, 256), Image.BOX)); tira.paste(peq, (0, 256 * i))
tira.save(D + "/fachadas.png")

# entorno nocturno equirectangular: lo que reflejan la chapa y los charcos
W, H = 1024, 512; y, x = np.mgrid[0:H, 0:W]; e = (H / 2 - y) / (H / 2)
c = np.zeros((H, W, 3)); arriba = np.clip(e, 0, 1)[..., None]
c += np.where(e[..., None] >= 0, np.array([26, 24, 44]) * (1 - arriba) ** 3 + np.array([5, 8, 24]) + np.array([90, 46, 18]) * np.exp(-arriba * 9), np.array([9, 9, 12]) + np.array([26, 17, 10]) * np.exp(np.clip(e, -1, 0)[..., None] * 6))
im = Image.fromarray(c.clip(0, 255).astype("u1")); d = ImageDraw.Draw(im); px = 0
while px < W:
    w, h = int(rng.integers(26, 74)), int(rng.integers(30, 105)); t = int(rng.integers(12, 26)); d.rectangle([px, 256 - h, px + w, 256], fill=(t, t, t + 5))
    for q in range(px + 4, px + w - 5, 8):
        for r in range(256 - h + 6, 246, 10):
            if rng.random() < .42:
                k = rng.random() * .5 + .5; d.rectangle([q, r, q + 4, r + 5], fill=(int(255 * k), int(190 * k), int(105 * k)) if rng.random() < .75 else (int(150 * k), int(195 * k), int(255 * k)))
    px += w + int(rng.integers(0, 22))
n = Image.new("RGB", (W, H)); g = ImageDraw.Draw(n)
for _ in range(17):
    q = int(rng.integers(0, W - 60)); r = int(rng.integers(190, 246)); g.rectangle([q, r, q + int(rng.integers(20, 60)), r + 7], fill=[(255, 30, 140), (30, 190, 255), (150, 60, 255), (60, 255, 170)][int(rng.integers(4))])
for q in range(16, W, 64):
    g.ellipse([q - 7, 168, q + 7, 178], fill=(255, 205, 140))
g.rectangle([0, 84, W, 88], fill=(70, 85, 120))
s = np.asarray(im).astype(float) + np.asarray(n) + np.asarray(n.filter(ImageFilter.GaussianBlur(9))).astype(float) * 1.3
s[256:] += s[255::-1] * .22          # reflejo tenue del suelo mojado
eq = np.asarray(Image.fromarray(s.clip(0, 255).astype("u1")).filter(ImageFilter.GaussianBlur(.6))).astype(float)
# cubemap precalculado (orden +X -X +Y -Y +Z -Z, convención de OpenGL): una lectura directa, sin trigonometría en el shader
F = 256; t = (np.arange(F) + .5) / F * 2 - 1; U, V = np.meshgrid(t, t); uno = np.ones_like(U)
caras = [(uno, -V, -U), (-uno, -V, U), (U, uno, V), (U, -uno, -V), (U, -V, uno), (-U, -V, -uno)]
cubo = np.zeros((F * 6, F, 3))
for i, (dx, dy, dz) in enumerate(caras):
    l = np.sqrt(dx * dx + dy * dy + dz * dz); px = ((np.arctan2(dx, dz) / (2 * np.pi) + .5) * W - .5) % W; py = np.clip((.5 - np.arcsin(dy / l) / np.pi) * H - .5, 0, H - 1.001)
    x0, y0 = np.floor(px).astype(int), np.floor(py).astype(int); fx, fy = (px - x0)[..., None], (py - y0)[..., None]; x1 = (x0 + 1) % W
    cubo[i * F:(i + 1) * F] = (eq[y0, x0 % W] * (1 - fx) + eq[y0, x1] * fx) * (1 - fy) + (eq[y0 + 1, x0 % W] * (1 - fx) + eq[y0 + 1, x1] * fx) * fy
Image.fromarray(cubo.clip(0, 255).astype("u1")).save(D + "/cubo.png")

# bocanada de humo suave (alfa) y ruido repetible
def ruido(n, oct):
    r = np.zeros((n, n)); k = 1.0
    for o in range(oct):
        m = 4 * 2 ** o; g = np.random.default_rng(o + 1).random((m, m)); g = np.pad(g, ((2, 2), (2, 2)), "wrap"); f = n // m
        r += k * np.asarray(Image.fromarray((g * 255).astype("u1")).resize(((m + 4) * f, (m + 4) * f), Image.BICUBIC))[2 * f:2 * f + n, 2 * f:2 * f + n] / 255.0; k *= .55
    r -= r.min(); return r / r.max()
v, u = np.mgrid[-1:1:128j, -1:1:128j]; rad = np.hypot(u, v); al = np.clip(1 - rad, 0, 1) ** 1.3 * (.45 + .75 * ruido(128, 4)); al[rad > .97] = 0
Image.fromarray(np.dstack([np.full((128, 128, 3), 255), al.clip(0, 1) * 255]).astype("u1"), "RGBA").save(D + "/humo.png")
Image.fromarray((ruido(256, 6) * 255).astype("u1")).save(D + "/ruido.png")
