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
N = 128 * S; hoja = Image.new("RGBA", (1024 * S, 1024 * S), (128, 128, 128, 0))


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


# ---- de la 19 en adelante (mismo orden que SENALES en herramientas/geo/provincia.py)
def tri(d):
    for q, c in ((0.0, ROJO), (.135, BL)):
        e = N * q; d.polygon([(N / 2, N * .05 + e * 1.55), (N * .99 - e * 1.35, N * .91 - e * .78), (N * .01 + e * 1.35, N * .91 - e * .78)], fill=c)


def peligro(g):
    def f(d, im): tri(d); g(d)
    return f


def rojo(g):
    def f(d, im): disco(d, N * .49, BL); disco(d, N * .475, ROJO); disco(d, N * .365, BL); g(d)
    return f


def azul(g, redondo=False):
    def f(d, im):
        if redondo:
            disco(d, N * .49, BL); disco(d, N * .465, AZUL)
        else:
            d.rounded_rectangle([N * .02, N * .02, N * .98, N * .98], N * .07, fill=BL); d.rounded_rectangle([N * .045, N * .045, N * .955, N * .955], N * .06, fill=AZUL)
        g(d)
    return f


L_ = lambda d, p, c, w=.06: d.line([(N * x, N * y) for x, y in p], fill=c, width=int(N * w), joint="curve")
def P_(d, p, c): d.polygon([(N * x, N * y) for x, y in p], fill=c)
def flecha(d, p, c, w=.06, t=.11):
    L_(d, p, c, w); (x0, y0), (x1, y1) = p[-2], p[-1]; m = math.hypot(x1 - x0, y1 - y0) or 1; u, v = (x1 - x0) / m, (y1 - y0) / m; P_(d, [(x1 + u * t, y1 + v * t), (x1 - v * t * .85, y1 + u * t * .85), (x1 + v * t * .85, y1 - u * t * .85)], c)


def coche(d, x, y, e, c):
    P_(d, [(x - .5 * e, y), (x - .5 * e, y - .2 * e), (x - .33 * e, y - .24 * e), (x - .2 * e, y - .46 * e), (x + .2 * e, y - .46 * e), (x + .33 * e, y - .24 * e), (x + .5 * e, y - .2 * e), (x + .5 * e, y)], c)
    for s in (-1, 1): d.ellipse([N * (x + s * .3 * e - .1 * e), N * (y - .09 * e), N * (x + s * .3 * e + .1 * e), N * (y + .11 * e)], fill=c)


def sem(d):
    d.rounded_rectangle([N * .42, N * .36, N * .58, N * .80], N * .03, fill=NE)
    for y, c in ((.435, (214, 30, 30)), (.58, (236, 170, 20)), (.725, (30, 160, 70))): d.ellipse([N * .45, N * (y - .05), N * .55, N * (y + .05)], fill=c)


def rotp(d):
    for a in (0, 120, 240):
        d.arc([N * .33, N * .42, N * .67, N * .76], a + 12, a + 88, fill=NE, width=int(N * .05)); b = math.radians(a + 2); x, y = .5 + .145 * math.cos(b), .59 + .145 * math.sin(b); t = (math.sin(b), -math.cos(b)); q = (math.cos(b), math.sin(b)); P_(d, [(x + t[0] * .08, y + t[1] * .08), (x - t[0] * .03 + q[0] * .07, y - t[1] * .03 + q[1] * .07), (x - t[0] * .03 - q[0] * .07, y - t[1] * .03 - q[1] * .07)], NE)


def ninos(d): persona(d, N * .41, N * .62, N * .40, NE); persona(d, N * .60, N * .66, N * .32, NE)
def autovia(d, c=BL):
    P_(d, [(.16, .90), (.40, .12), (.47, .12), (.47, .90)], c); P_(d, [(.84, .90), (.60, .12), (.53, .12), (.53, .90)], c); d.rectangle([N * .08, N * .40, N * .92, N * .48], fill=c); d.rectangle([N * .08, N * .48, N * .92, N * .50], fill=AZUL)
def finaut(d): autovia(d); L_(d, [(.10, .92), (.90, .08)], ROJO, .09)
def ciervo(d):
    P_(d, [(.34, .62), (.40, .53), (.60, .52), (.66, .44), (.72, .46), (.70, .52), (.64, .60), (.60, .66), (.38, .67)], NE); L_(d, [(.40, .64), (.33, .80)], NE, .025); L_(d, [(.44, .65), (.46, .81)], NE, .025); L_(d, [(.58, .64), (.66, .76)], NE, .025); L_(d, [(.55, .65), (.55, .81)], NE, .025); L_(d, [(.68, .45), (.63, .33), (.57, .31)], NE, .018); L_(d, [(.69, .45), (.72, .33), (.78, .30)], NE, .018)
def barra(d): L_(d, [(.20, .20), (.80, .80)], ROJO, .085)
def bici(d, c):
    for x in (.30, .70): d.ellipse([N * (x - .145), N * .46, N * (x + .145), N * .75], outline=c, width=int(N * .035))
    L_(d, [(.30, .605), (.42, .40), (.62, .40), (.70, .605)], c, .03); L_(d, [(.42, .40), (.50, .605), (.30, .605)], c, .03); L_(d, [(.50, .605), (.62, .40), (.60, .33), (.67, .32)], c, .03); L_(d, [(.37, .36), (.45, .36)], c, .03)
def camion(d): d.rectangle([N * .22, N * .38, N * .56, N * .60], fill=NE); P_(d, [(.58, .44), (.70, .44), (.78, .53), (.78, .60), (.58, .60)], NE); [d.ellipse([N * (x - .05), N * .56, N * (x + .05), N * .66], fill=NE) for x in (.31, .48, .70)]
def tunel(d): d.pieslice([N * .14, N * .18, N * .86, N * .98], 180, 360, fill=BL); d.rectangle([N * .14, N * .57, N * .86, N * .88], fill=BL); d.pieslice([N * .27, N * .34, N * .73, N * .88], 180, 360, fill=NE); d.rectangle([N * .27, N * .60, N * .73, N * .88], fill=NE); P_(d, [(.44, .88), (.49, .58), (.51, .58), (.56, .88)], BL)
def surtidor(d): d.rounded_rectangle([N * .22, N * .18, N * .78, N * .82], N * .03, fill=BL); d.rectangle([N * .34, N * .28, N * .56, N * .74], fill=NE); d.rectangle([N * .38, N * .33, N * .52, N * .44], fill=BL); L_(d, [(.56, .42), (.64, .46), (.64, .66), (.69, .66), (.69, .40), (.62, .32)], NE, .03)
def curva(s): return lambda d: flecha(d, [(.5 - .07 * s, .80), (.5 - .07 * s, .60), (.5 + .03 * s, .49), (.5 + .10 * s, .44)], NE, .065, .085)
def cuesta(s, t):
    def g(d): P_(d, [(.27, .80), (.73, .80), (.73, .56)] if s > 0 else [(.27, .56), (.27, .80), (.73, .80)], NE); txt(d, N * (.45 if s > 0 else .55), N * .50, t, N * .115, NE, "Inter-Bold")
    return g
def giro(s): return lambda d: (flecha(d, [(.5 - .10 * s, .76), (.5 - .10 * s, .46), (.5 + .10 * s, .46)], NE, .07, .12), L_(d, [(.22, .22), (.78, .78)] if s < 0 else [(.78, .22), (.22, .78)], ROJO, .07))
def aparca(d, im, doble): disco(d, N * .49, BL); disco(d, N * .475, ROJO); disco(d, N * .385, AZUL); L_(d, [(.22, .22), (.78, .78)], ROJO, .085); doble and L_(d, [(.78, .22), (.22, .78)], ROJO, .085)
def sinsalida(d): d.rectangle([N * .44, N * .34, N * .56, N * .88], fill=BL); d.rectangle([N * .24, N * .20, N * .76, N * .34], fill=ROJO)


MAS = (peligro(lambda d: (L_(d, [(.5, .36), (.5, .80)], NE, .09), L_(d, [(.34, .62), (.66, .62)], NE, .045))), peligro(rotp), peligro(sem), peligro(curva(1)), peligro(curva(-1)),
       peligro(lambda d: flecha(d, [(.44, .82), (.44, .72), (.57, .62), (.44, .53), (.47, .47)], NE, .055, .075)), peligro(lambda d: (P_(d, [(.24, .78), (.36, .74), (.43, .62), (.57, .62), (.64, .74), (.76, .78)], NE))),
       peligro(cuesta(-1, "8%")), peligro(cuesta(1, "8%")), peligro(lambda d: (L_(d, [(.35, .80), (.35, .64), (.45, .54), (.45, .40)], NE, .05), L_(d, [(.65, .80), (.65, .64), (.55, .54), (.55, .40)], NE, .05))),
       peligro(lambda d: persona(d, N * .5, N * .60, N * .46, NE)), peligro(ninos), peligro(lambda d: (flecha(d, [(.43, .44), (.43, .70)], NE, .05, .085), flecha(d, [(.57, .80), (.57, .55)], NE, .05, .085))), peligro(ciervo),
       rojo(giro(1)), rojo(giro(-1)), rojo(lambda d: (coche(d, .36, .60, .27, ROJO), coche(d, .64, .60, .27, NE))), lambda d, im: aparca(d, im, True), lambda d, im: aparca(d, im, False),
       azul(lambda d: flecha(d, [(.20, .5), (.66, .5)], BL, .13, .20), True), azul(lambda d: flecha(d, [(.80, .5), (.34, .5)], BL, .13, .20), True), azul(lambda d: flecha(d, [(.28, .28), (.60, .60)], BL, .13, .20), True),
       azul(lambda d: flecha(d, [(.5, .88), (.5, .36)], BL, .14, .22)), azul(lambda d: txt(d, N * .5, N * .5, "P", N * .80, BL)), azul(lambda d: txt(d, N * .5, N * .5, "H", N * .76, BL)), azul(surtidor), azul(lambda d: txt(d, N * .5, N * .5, "TAXI", N * .32, BL)),
       azul(sinsalida), azul(autovia), azul(finaut), lambda d, im: (disco(d, N * .49, (150, 150, 150)), disco(d, N * .465, BL), [L_(d, [(.18 + o, .80 + o * .2), (.74 + o, .16 + o * .2)], (110, 110, 112), .022) for o in (0, .05, .10)]),
       rojo(lambda d: None), azul(lambda d: bici(d, BL), True), rojo(camion), azul(tunel), azul(lambda d: (d.rounded_rectangle([N * .22, N * .16, N * .78, N * .84], N * .03, fill=BL), d.rounded_rectangle([N * .30, N * .28, N * .70, N * .70], N * .04, fill=NE), d.rectangle([N * .34, N * .33, N * .66, N * .50], fill=BL), [d.ellipse([N * (x - .05), N * .66, N * (x + .05), N * .76], fill=NE) for x in (.38, .62)])))
for k, f in enumerate(MAS):
    ficha(19 + k, f)
print(19 + len(MAS), "señales"); hoja = hoja.resize((1024, 1024), Image.LANCZOS); hoja.save(f"{D}/senales.png", optimize=True)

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

# rótulos: 4 x 24 de 256 x 64; los 64 primeros se reparten al azar y todos valen para los comercios que trae el mapa
PAL = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../geo/rotulos.txt"), encoding="utf-8").read().split("\n")[:-1]      # el generador del mapa usa el mismo orden
EST = [((20, 20, 24), (255, 214, 120)), ((150, 18, 26), (255, 240, 225)), ((16, 54, 120), (235, 244, 255)), ((236, 232, 222), (30, 30, 34)), ((18, 92, 62), (236, 250, 236)), ((238, 176, 32), (30, 20, 8)), ((70, 26, 84), (250, 220, 255)), ((24, 24, 28), (130, 230, 255)), ((214, 92, 30), (255, 246, 232)), ((240, 240, 236), (168, 22, 30)), ((12, 110, 128), (240, 255, 255))]
FU = ["Inter-Black", "Inter-Bold", "DejaVuSerif-Bold", "Caladea-Bold", "DejaVuSansCondensed-Bold", "Caladea-BoldItalic", "Carlito-Bold"]
r = Image.new("RGB", (1024 * 2, 1536 * 2)); d = ImageDraw.Draw(r)
for k, p in enumerate(PAL):
    fo, le = EST[(k * 7 + k // 5) % len(EST)]; fo, le = ((12, 110, 50), (235, 255, 235)) if p in ("FARMACIA", "HERBOLARIO") else (fo, le); x, y = k % 4 * 512, k // 4 * 128; d.rectangle([x, y, x + 511, y + 127], fill=fo); f = FU[k * 5 % len(FU)]; tam = 92
    while d.textlength(p, font=F(f, tam)) > 440:
        tam -= 4
    if k % 3 == 0:
        d.rectangle([x + 10, y + 10, x + 501, y + 117], outline=le, width=4)
    d.text((x + 256, y + 64), p, font=F(f, tam), fill=le, anchor="mm")
r.resize((1024, 1536), Image.LANCZOS).save(f"{D}/rotulos.png", optimize=True); print(len(PAL), "rótulos")
