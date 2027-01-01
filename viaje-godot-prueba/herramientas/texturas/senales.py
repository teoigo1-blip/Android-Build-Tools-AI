"""Señales, marcas viales y rótulos de comercio: python3 senales.py -> rendering/texturas/{senales,marcas,rotulos}.png
Señales dibujadas aquí según su forma y color reglamentarios; los rótulos son palabras genéricas, sin marcas reales."""
import math, os
from PIL import Image, ImageDraw, ImageFont
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../rendering/texturas"); S = 4
DIR = ["/usr/share/fonts/opentype/inter", "/usr/share/fonts/truetype/dejavu", "/usr/share/fonts/truetype/crosextra", "/usr/share/fonts"]


def F(n, px):
    for d in DIR:
        for r, _, fs in os.walk(d):
            for f in fs:
                if f.rsplit(".", 1)[0] == n:
                    return ImageFont.truetype(os.path.join(r, f), int(px))
    raise SystemExit("falta la fuente " + n)


ROJO, AZUL, BL, NE = (178, 18, 24), (14, 66, 150), (236, 236, 232), (16, 16, 18)
N = 128 * S; hoja = Image.new("RGBA", (1024 * S, 512 * S), (128, 128, 128, 0))


def ficha(k, pinta):
    im = Image.new("RGBA", (N, N), (128, 128, 128, 0)); pinta(ImageDraw.Draw(im), im); hoja.paste(im, (k % 8 * N, k // 8 * N))


def poli(n, r, a0): return [(N / 2 + r * math.cos(a0 + 2 * math.pi * i / n), N / 2 + r * math.sin(a0 + 2 * math.pi * i / n)) for i in range(n)]
def disco(d, r, c): d.ellipse([N / 2 - r, N / 2 - r, N / 2 + r, N / 2 + r], fill=c)
def txt(d, x, y, t, tam, c, f="Inter-Black"): d.text((x, y), t, font=F(f, tam), fill=c, anchor="mm")


def stop(d, im):
    d.polygon(poli(8, N * .49, math.pi / 8), fill=BL); d.polygon(poli(8, N * .455, math.pi / 8), fill=ROJO); txt(d, N / 2, N * .5, "STOP", N * .27, BL)


def ceda(d, im):
    for r, c in ((.0, ROJO), (.13, BL)):
        e = N * r; d.polygon([(N * .01 + e * 1.35, N * .09 + e * .78), (N * .99 - e * 1.35, N * .09 + e * .78), (N / 2, N * .95 - e * 1.55)], fill=c)


def prohibido(d, im): disco(d, N * .49, BL); disco(d, N * .46, ROJO); d.rectangle([N * .17, N * .42, N * .83, N * .58], fill=BL)


def persona(d, x, y, e, c):
    d.ellipse([x - .07 * e, y - .45 * e, x + .07 * e, y - .31 * e], fill=c); w = int(.085 * e)
    for l in ([(0, -.28), (-.02, .05)], [(-.02, .05), (.14, .24), (.17, .44)], [(-.02, .05), (-.10, .25), (-.24, .42)], [(0, -.24), (.15, -.08), (.24, -.02)], [(0, -.24), (-.14, -.10), (-.17, .04)]):
        d.line([(x + a * e, y + b * e) for a, b in l], fill=c, width=w, joint="curve")


def peatones(d, im):
    d.rounded_rectangle([N * .02, N * .02, N * .98, N * .98], N * .07, fill=BL); d.rounded_rectangle([N * .045, N * .045, N * .955, N * .955], N * .06, fill=AZUL); d.polygon([(N * .5, N * .13), (N * .11, N * .84), (N * .89, N * .84)], fill=BL)
    persona(d, N * .5, N * .55, N * .46, NE); [d.rectangle([N * (.24 + .11 * i), N * .76, N * (.30 + .11 * i), N * .81], fill=NE) for i in range(5)]


def rotonda(d, im):
    disco(d, N * .49, BL); disco(d, N * .465, AZUL)
    for a in (0, 120, 240):
        d.arc([N * .24, N * .24, N * .76, N * .76], a + 12, a + 92, fill=BL, width=int(N * .085)); b = math.radians(a + 4); x, y = N / 2 + N * .218 * math.cos(b), N / 2 + N * .218 * math.sin(b); t = (math.sin(b), -math.cos(b)); n = (math.cos(b), math.sin(b))
        d.polygon([(x + t[0] * N * .10, y + t[1] * N * .10), (x - t[0] * N * .05 + n[0] * N * .10, y - t[1] * N * .05 + n[1] * N * .10), (x - t[0] * N * .05 - n[0] * N * .10, y - t[1] * N * .05 - n[1] * N * .10)], fill=BL)


def peatonal(d, im):
    d.rounded_rectangle([N * .14, N * .02, N * .86, N * .98], N * .05, fill=BL); d.ellipse([N * .2, N * .07, N * .8, N * .67], fill=AZUL); persona(d, N * .42, N * .37, N * .44, BL); persona(d, N * .62, N * .42, N * .30, BL); txt(d, N / 2, N * .82, "20", N * .24, NE)


def camino(d, im):
    d.polygon([(N * .03, N * .36), (N * .80, N * .36), (N * .98, N * .5), (N * .80, N * .64), (N * .03, N * .64)], fill=(92, 60, 34)); d.line([(N * .05, N * .45), (N * .78, N * .45)], fill=(74, 47, 26), width=S); d.line([(N * .05, N * .56), (N * .78, N * .56)], fill=(74, 47, 26), width=S); txt(d, N * .42, N * .5, "CAMINO", N * .145, (240, 226, 190), "Inter-Bold")


def obligatorio(d, im):
    disco(d, N * .49, BL); disco(d, N * .465, AZUL); d.rectangle([N * .44, N * .36, N * .56, N * .8], fill=BL); d.polygon([(N * .5, N * .14), (N * .29, N * .42), (N * .71, N * .42)], fill=BL)


for k, f in enumerate((stop, ceda, prohibido, peatones, rotonda, peatonal, camino, obligatorio)):
    ficha(k, f)
for k in range(11):
    v = 20 + 10 * k
    def lim(d, im): disco(d, N * .49, BL); disco(d, N * .475, ROJO); disco(d, N * .365, BL); txt(d, N / 2, N * .505, str(v), N * (.42 if v < 100 else .31), NE, "Inter-Bold")
    ficha(8 + k, lim)
hoja = hoja.resize((1024, 512), Image.LANCZOS); hoja.save(f"{D}/senales.png", optimize=True)

# marcas viales: 8 fichas de 128 x 256 (1,7 x 3,9 m); arriba = hacia donde se circula
W, H = 128 * S, 256 * S; m = Image.new("L", (1024 * S, H)); d0 = ImageDraw.Draw(m)


def punta(d, x, y, a, e):
    c, s = math.cos(a), math.sin(a); d.polygon([(x + (u * c - w * s) * e, y + (u * s + w * c) * e) for u, w in ((1, 0), (-.25, .62), (-.25, -.62))], fill=255)


def recta(d, x0): d.rectangle([x0 + W * .44, H * .36, x0 + W * .56, H * .97], fill=255); d.polygon([(x0 + W * .5, H * .03), (x0 + W * .22, H * .40), (x0 + W * .78, H * .40)], fill=255)


def lado(d, x0, s, y=.42):
    d.line([(x0 + W * .5, H * .97), (x0 + W * .5, H * (y + .07)), (x0 + W * (.5 + .22 * s), H * y)], fill=255, width=int(W * .12), joint="curve"); d.polygon([(x0 + W * (.5 + .47 * s), H * (y - .035)), (x0 + W * (.5 + .16 * s), H * (y - .15)), (x0 + W * (.5 + .22 * s), H * (y + .12))], fill=255)


recta(d0, 0); lado(d0, W, -1); lado(d0, 2 * W, 1); recta(d0, 3 * W); lado(d0, 3 * W, 1, .66); recta(d0, 4 * W); lado(d0, 4 * W, -1, .66)
x = 5 * W; d0.polygon([(x + W * .10, H * .12), (x + W * .90, H * .12), (x + W * .5, H * .95)], fill=255); d0.polygon([(x + W * .25, H * .17), (x + W * .75, H * .17), (x + W * .5, H * .74)], fill=0)
t = Image.new("L", (W, int(W * .36))); ImageDraw.Draw(t).text((W / 2, W * .18), "STOP", font=F("Inter-Bold", W * .36), fill=255, anchor="mm"); m.paste(t.resize((W, int(H * .62)), Image.LANCZOS), (6 * W, int(H * .19)))
x = 7 * W; d0.rectangle([x, 0, x + W, H], fill=255)
m.resize((1024, 256), Image.LANCZOS).save(f"{D}/marcas.png", optimize=True)

# rótulos: 4 x 16 de 256 x 64
PAL = "BAR|FARMACIA|PANADERÍA|CAFETERÍA|MODA|CALZADOS|ÓPTICA|PELUQUERÍA|FRUTERÍA|LIBRERÍA|FERRETERÍA|BAZAR|TAPAS|HELADOS|PESCADERÍA|FLORES|JOYERÍA|MÓVILES|GIMNASIO|CERVECERÍA|PIZZERÍA|CHURROS|VINOS|MARISCOS|PAPELERÍA|ALIMENTACIÓN|CARNICERÍA|DEPORTES|MUEBLES|JUGUETES|MÚSICA|ABOGADOS|CLÍNICA DENTAL|VETERINARIA|INMOBILIARIA|LAVANDERÍA|TINTORERÍA|PASTELERÍA|REGALOS|COPISTERÍA|RESTAURANTE|MESÓN|BODEGA|FREIDURÍA|ASADOR|HAMBURGUESERÍA|KEBAB|ESTÉTICA|PERFUMERÍA|FOTOGRAFÍA|AUTOESCUELA|ACADEMIA|VIAJES|ELECTRÓNICA|ILUMINACIÓN|CORTINAS|RELOJERÍA|CERÁMICA|ARTESANÍA|HERBOLARIO|MASCOTAS|BICICLETAS|CERRAJERÍA|QUIOSCO".split("|")
EST = [((20, 20, 24), (255, 214, 120)), ((150, 18, 26), (255, 240, 225)), ((16, 54, 120), (235, 244, 255)), ((236, 232, 222), (30, 30, 34)), ((18, 92, 62), (236, 250, 236)), ((238, 176, 32), (30, 20, 8)), ((70, 26, 84), (250, 220, 255)), ((24, 24, 28), (130, 230, 255)), ((214, 92, 30), (255, 246, 232)), ((240, 240, 236), (168, 22, 30)), ((12, 110, 128), (240, 255, 255))]
FU = ["Inter-Black", "Inter-Bold", "DejaVuSerif-Bold", "Caladea-Bold", "DejaVuSansCondensed-Bold", "Caladea-BoldItalic", "Carlito-Bold"]
r = Image.new("RGB", (1024 * 2, 1024 * 2)); d = ImageDraw.Draw(r)
for k, p in enumerate(PAL):
    fo, le = EST[(k * 7 + k // 5) % len(EST)]; fo, le = ((12, 110, 50), (235, 255, 235)) if p in ("FARMACIA", "HERBOLARIO") else (fo, le); x, y = k % 4 * 512, k // 4 * 128; d.rectangle([x, y, x + 511, y + 127], fill=fo); f = FU[k * 5 % len(FU)]; tam = 92
    while d.textlength(p, font=F(f, tam)) > 440:
        tam -= 4
    if k % 3 == 0:
        d.rectangle([x + 10, y + 10, x + 501, y + 117], outline=le, width=4)
    d.text((x + 256, y + 64), p, font=F(f, tam), fill=le, anchor="mm")
r.resize((1024, 1024), Image.LANCZOS).save(f"{D}/rotulos.png", optimize=True); print(len(PAL), "rótulos")
