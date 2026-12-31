"""Decoración de los coches patrulla: python3 patrullas.py -> rendering/texturas/{nacional,civil}.png
1024x1408: costado izquierdo, costado derecho, planta (vista desde arriba, morro a la izquierda), trasera y frontal. 4,8 m = 1024 px.
Colores, rótulos y bandera; sin escudos oficiales ni marcas de coche."""
import os
from PIL import Image, ImageDraw, ImageFont
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../rendering/texturas"); S = 3; K = 1024 / 4.8 * S
F = lambda px, n="Inter-Black": ImageFont.truetype(next(p for p in (f"/usr/share/fonts/opentype/inter/{n}.otf", "/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf") if os.path.exists(p)), int(px * S))
ROJO, ORO = (170, 21, 27), (241, 191, 0)


def bandera(d, x, y, an, al):
    d.rectangle([x, y, x + an, y + al], fill=ROJO); d.rectangle([x, y + al / 4, x + an, y + al * 3 / 4], fill=ORO)


class Hoja:
    def __init__(s, fondo): s.im = Image.new("RGB", (1024 * S, 1408 * S), fondo); s.d = ImageDraw.Draw(s.im)

    def lado(s, k, pinta):
        """El dibujo se hace con el morro a la izquierda; el derecho se refleja, salvo los rótulos."""
        im = Image.new("RGB", (1024 * S, 320 * S)); d = ImageDraw.Draw(im); pinta(d, False)
        if k:
            im = im.transpose(Image.FLIP_LEFT_RIGHT); d = ImageDraw.Draw(im)
        pinta(d, True, k); s.im.paste(im, (0, 320 * S * k))

    def texto(s, d, x, y, t, tam, col, ancla="lm"): d.text((x, y), t, font=F(tam), fill=col, anchor=ancla)


def P(z, y): return ((2.4 - z) * K, 320 * S - y * K)       # punto del costado en metros


def nacional():
    AZUL, BL = (13, 26, 62), (236, 239, 243); h = Hoja(AZUL)

    def pinta(d, rot, k=0):
        if not rot:
            d.rectangle([0, 0, 1024 * S, 320 * S], fill=AZUL)
            d.polygon([P(1.0, 1.6), P(.42, 1.30), P(-1.25, 1.30), P(-1.60, 1.02), P(-1.85, .80), P(-2.4, .74), P(-2.4, 1.6)], fill=BL)       # techo y aleta trasera blancos
            d.polygon([P(-1.72, .93), P(-2.02, .56), P(-2.10, .56), P(-1.80, .93)], fill=BL)
        else:
            x = (lambda z: (2.4 - z) * K) if not k else (lambda z: (2.4 + z) * K)
            i = .92 if not k else -1.02
            h.texto(d, x(i), 320 * S - .76 * K, "POLICÍA", 47, BL); w = d.textlength("POLICÍA", font=F(47)); bandera(d, x(i) + w + 9 * S, 320 * S - .855 * K, 62 * S, .19 * K)
            h.texto(d, x(i), 320 * S - .52 * K, "NACIONAL", 47, BL)
            h.texto(d, x(1.62), 320 * S - .80 * K, "091", 22, BL, "mm"); h.texto(d, x(-1.95), 320 * S - .84 * K, "091", 20, AZUL, "mm")
    for k in (0, 1): h.lado(k, pinta)
    y0 = 640 * S; h.d.rectangle([(2.4 - .55) * K, y0, 1024 * S, y0 + 448 * S], fill=BL)         # planta: techo blanco
    capo(h, y0, "POLICÍA", BL, 38, True)
    tras(h, "POLICÍA", BL, AZUL); h.guarda("nacional")


def civil():
    VER, BL, AZ = (8, 66, 48), (240, 242, 241), (24, 36, 84); h = Hoja(BL)

    def pinta(d, rot, k=0):
        if not rot:
            d.rectangle([0, 0, 1024 * S, 320 * S], fill=BL)
            d.polygon([P(.86, .97), P(-2.4, .97), P(-2.4, .52), P(-1.6, .40), P(-1.0, .30), P(.62, .30)], fill=VER)
            for q in range(24):                     # damero junto a las ventanillas
                a = P(1.05 - q * .14, 1.05); b = P(1.05 - (q + 1) * .14, .97); m = (a[1] + b[1]) / 2; y = (a[1], m) if q % 2 else (m, b[1]); d.rectangle([a[0], y[0], b[0], y[1]], fill=AZ)
        else:
            x = (lambda z: (2.4 - z) * K) if not k else (lambda z: (2.4 + z) * K); i = .60 if not k else -1.10
            h.texto(d, x(i), 320 * S - .80 * K, "GUARDIA CIVIL", 38, BL); bandera(d, x(-.55 if not k else -1.05), 320 * S - .66 * K, .50 * K, .20 * K)
            h.texto(d, x(-1.85), 320 * S - .84 * K, "062", 22, BL, "mm")
    for k in (0, 1): h.lado(k, pinta)
    y0 = 640 * S; h.d.rectangle([(2.4 - 2.02) * K, y0 + 40 * S, (2.4 - .90) * K, y0 + 408 * S], fill=VER)        # capó verde
    capo(h, y0, "GUARDIA CIVIL", BL, 30, False)
    tras(h, "GUARDIA CIVIL", VER, BL); h.guarda("civil")


def capo(h, y0, t, col, tam, flag):
    w = int(h.d.textlength(t, font=F(tam))) + (70 * S if flag else 0) + 8 * S; im = Image.new("RGBA", (w, int(tam * 1.5 * S))); d = ImageDraw.Draw(im); d.text((4 * S, tam * .75 * S), t, font=F(tam), fill=col, anchor="lm")
    if flag: bandera(d, w - 62 * S, tam * .35 * S, 56 * S, tam * .8 * S)
    im = im.rotate(-90, expand=True); h.im.paste(im, (int((2.4 - 1.62) * K), y0 + 224 * S - im.height // 2), im)


def tras(h, t, col, fondo):
    y = 1088 * S; h.d.rectangle([0, y, 1024 * S, 1408 * S], fill=fondo); tam = 40 if len(t) < 9 else 26
    h.texto(h.d, 224 * S, y + 320 * S - .56 * K, t, tam, col, "mm"); bandera(h.d, 196 * S, y + 320 * S - .43 * K, 56 * S, 20 * S)


def guarda(s, n): s.im.resize((1024, 1408), Image.LANCZOS).save(f"{D}/{n}.png")
Hoja.guarda = guarda
nacional(); civil()
