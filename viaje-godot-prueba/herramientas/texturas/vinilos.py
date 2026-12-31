"""Vinilos laterales propios: python3 vinilos.py  -> rendering/texturas/vinilos.png
Atlas de 5 franjas de 1024x256 (4,8 m x 1,2 m de costado, morro a la izquierda). R color 1, G color 2, B rótulos (marcas inventadas)."""
import os, numpy as np
from PIL import Image, ImageDraw, ImageFont
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../rendering/texturas"); S = 4; W, H = 1024, 256
K = W * S / 4.8
px = lambda z, y: ((2.4 - z) * K, H * S - y * K)


def hoja(d, a, m, b, g, sesgo=.75):
    """Garra: Bézier de a a b pasando cerca de m, con grosor g que nace y muere en punta."""
    t = np.linspace(0, 1, 40)[:, None]; a, m, b = map(np.array, (a, m, b))
    p = (1 - t) ** 2 * a + 2 * t * (1 - t) * m + t ** 2 * b; v = np.gradient(p, axis=0); n = np.stack([-v[:, 1], v[:, 0]], 1) / np.maximum(np.hypot(v[:, 0], v[:, 1]), 1e-6)[:, None]
    e = (t ** sesgo * (1 - t) ** .9); e = e / e.max() * g / 2
    d.polygon([px(*q) for q in np.vstack([p + n * e, (p - n * e)[::-1]])], fill=255)


def garras(r, g):
    for a, m, b, k in [((-2.0, .42), (-.9, .30), (.55, .78), .17), ((-2.1, .62), (-1.3, .95), (-.15, .52), .13), ((-1.9, .84), (-1.2, .55), (-.45, .92), .10), ((-.95, .27), (-.2, .30), (.30, .50), .09),
                       ((-.7, .45), (-.35, .85), (.10, .86), .07), ((-1.75, .30), (-1.35, .55), (-1.0, .84), .09), ((-.35, .33), (.35, .45), (.78, .86), .06)]:
        hoja(r, a, m, b, k)
    for a, m, b, k in [((-1.7, .52), (-.6, .52), (.35, .88), .045), ((-1.2, .30), (-.5, .22), (.15, .34), .035), ((-1.95, .74), (-1.5, .80), (-1.05, .66), .035)]:
        hoja(g, a, m, b, k)


def llamas(r, g):
    for y, l, k, c in [(.80, -.9, .13, .10), (.68, -1.75, .17, -.08), (.54, -.75, .13, .10), (.42, -1.55, .15, -.07), (.30, -.5, .10, .06)]:
        t = np.linspace(0, 1, 60); z = 1.35 + (l - 1.35) * t; e = k * (1 - t) ** .75 * (1 + .25 * np.sin(t * 9)); o = y + c * np.sin(t * np.pi * 1.6) * t
        r.polygon([px(*q) for q in list(zip(z, o + e / 2)) + list(zip(z, o - e / 2))[::-1]], fill=255)
        z2 = 1.35 + (l * .62 - 1.35) * t; e2 = e * .36; r.polygon([px(*q) for q in list(zip(z2, o + e2 / 2)) + list(zip(z2, o - e2 / 2))[::-1]], fill=0); g.polygon([px(*q) for q in list(zip(z2, o + e2 / 2)) + list(zip(z2, o - e2 / 2))[::-1]], fill=255)


def rayo(r, g):
    def zigzag(d, l, a, k, dz=0, dy=0):
        p = np.array(l); h = np.array([0, .75, .85, 1.1, 1.2, 0]) * k
        d.polygon([px(z * a + dz, y + e + dy) for (z, y), e in zip(p, h)] + [px(z * a + dz, y - e + dy) for (z, y), e in list(zip(p, h))[::-1]], fill=255)
    E = [(1.05, .70), (.02, .44), (.30, .66), (-.92, .36), (-.58, .66), (-2.15, .90)]
    zigzag(r, E, 1, .085); zigzag(g, [(z, .62 + (y - .62) * .6) for z, y in E], .62, .035, -.62, -.25); zigzag(g, [(z, .62 + (y - .62) * .5) for z, y in E], .5, .03, -.55, .24)


def esquirlas(r, g):
    q = np.random.default_rng(29)
    for i in range(40):
        z = 0.8 - 2.9 * q.random() ** .62; y = .24 + .66 * q.random(); k = .10 + .34 * (0.8 - z) / 2.9 * q.random(); a = .62
        f = [(z + k * 1.3, y + k * a * .9), (z + k * .1, y + k * a * .80), (z - k * 1.5, y - k * a), (z - k * .1, y - k * a * .45)]
        (g if i % 4 == 0 else r).polygon([px(u, np.clip(v, .16, .95)) for u, v in f], fill=255)
    r.polygon([px(-.75, .18), px(-1.15, .18), px(-2.2, .72), px(-2.2, .98), px(-1.95, .98)], fill=255)


def ola(r, g):
    t = np.linspace(0, 1, 120); z = 1.15 - 3.35 * t
    for y0, am, e, ca in [(.50, .13, .16, r), (.70, .10, .07, r), (.40, .12, .045, g), (.80, .09, .028, g)]:
        o = y0 + am * np.sin(t * 5.2 + .4) + .10 * t; w = e * np.sin(np.pi * np.clip(t * 1.02, 0, 1)) ** .55
        ca.polygon([px(*q) for q in list(zip(z, o + w / 2)) + list(zip(z, o - w / 2))[::-1]], fill=255)


def rotulos(b):
    F = lambda t: ImageFont.truetype("/usr/share/fonts/opentype/inter/Inter-SemiBoldItalic.otf", int(t * K))
    y = .66
    for t, h in (("BOQUERÓN", .050), ("TURBO SUR", .046), ("TERRAL", .056), ("GIBRALFARO", .040), ("LEVANTE", .050)):
        f = F(h * 1.35); a = b.textlength(t, font=f); x, yy = px(.56, y); b.text((x - a / 2, yy), t, font=f, fill=255); y -= h + .024


sal = np.zeros((H * 5, W, 3), "u1")
for i, fn in enumerate((garras, llamas, rayo, esquirlas, ola)):
    c = [Image.new("L", (W * S, H * S)) for _ in range(3)]; d = [ImageDraw.Draw(q) for q in c]
    fn(d[0], d[1])
    if fn is not llamas:
        rotulos(d[2])
    sal[i * H:(i + 1) * H] = np.dstack([np.asarray(q.resize((W, H), Image.LANCZOS)) for q in c])
    sal[i * H:i * H + 6] = 0; sal[(i + 1) * H - 6:(i + 1) * H] = 0
Image.fromarray(sal).save(D + "/vinilos.png")
