"""Tren de cercanías y autobús urbano de diseño propio, con los colores que se ven en Málaga. Sin logotipos ni modelos comerciales.

Uso: python transporte.py carpeta   (escribe tren_cabeza, tren_cola, tren_medio y bus en .sculta; morro a -Y, Z arriba, metros)
"""
import os, sys
import numpy as np
from scipy.interpolate import PchipInterpolator as P

BLANCO = 'mat("blanco", color=(0.87,0.88,0.89))'
ROJO = 'mat("rojo", color=(0.80,0.07,0.07))'
MORADO = 'mat("morado", color=(0.36,0.14,0.36))'
NEGRO = 'mat("negro", color=(0.09,0.09,0.10))'
GRIS = 'mat("gris", color=(0.42,0.44,0.46))'
CRISTAL = 'mat("glass", color=(0.07,0.08,0.10))'
LUZ = 'mat("luz", color=(1.0,0.84,0.60))'


def curva(d):
    k = sorted(d); return P(k, [d[q] for q in k], extrapolate=True)


def loft(sec):
    return "loft([%s]) | rot(90,0,0)" % ",".join("(%g,[%s])" % (round(float(l), 3), ",".join("(%g,%g)" % (round(float(x), 4), round(float(z), 4)) for x, z in p)) for l, p in sec)


def cerrada(media):
    return list(media) + [(-x, z) for x, z in reversed(media) if x > 1e-4]


def tren(tipo):
    punta = tipo != "medio"; cola = tipo == "cola"
    w = curva({-12: 1.47, 9.3: 1.47, 10.3: 1.455, 11.0: 1.39, 11.5: 1.25, 11.85: 1.03, 12.08: .74})
    zt = curva({-12: 3.86, 9.3: 3.86, 10.0: 3.79, 10.7: 3.52, 11.25: 3.08, 11.7: 2.48, 11.95: 2.02, 12.08: 1.72})
    zb = curva({-12: .92, 9.3: .92, 10.2: .78, 11.0: .58, 11.7: .52, 12.08: .66})
    Ls = [-12, 9.3, 9.7, 10.1, 10.5, 10.9, 11.2, 11.45, 11.7, 11.88, 12.0, 12.08] if punta else [-12, 12]
    sec = []
    for l in Ls:
        a, h, b = (float(w(l)), float(zt(l)), float(zb(l))) if punta else (1.47, 3.86, .92)
        q = [(0, 0), (.90, 0), (.985, .035), (1, .10), (1, .70), (.985, .79), (.94, .87), (.84, .935), (.66, .975), (.36, .995), (0, 1)]
        sec.append((l, cerrada([(a * x, b + (h - b) * z) for x, z in q])))
    o = ["# Tren de cercanías, %s: generado por herramientas/modelos/transporte.py" % tipo, "_caja = " + loft(sec)]
    y0 = -9.0 if punta else -11.75
    o.append("_banda = box(4, %g, 0.94, at=(0,%g,2.44))" % (11.75 - y0, (11.75 + y0) / 2))
    corte = " | cut(_banda)"
    if punta:
        # máscara roja del frontal, inclinada hacia atrás por arriba, y parabrisas
        o.append("_rojo = extrude2d([(-12.4,1.20),(-11.0,1.20),(-10.55,1.75),(-9.95,3.05),(-9.55,4.2),(-12.4,4.2)], -2, 2, plane=\"yz\")")
        o.append("_luna = extrude2d(fillet2d([(-0.98,2.10,0.16),(0.98,2.10,0.16),(0.90,3.28,0.28),(-0.90,3.28,0.28)], segs=4), -12.4, -10.35, plane=\"xz\")")
        o.append("_faro = union([extrude2d(fillet2d([(s*0.66,1.40),(s*1.20,1.52),(s*1.16,1.78),(s*0.70,1.60)], r=0.04, segs=2), -12.4, -10.9, plane=\"xz\") for s in [-1,1]])")
        o.append("_toma = extrude2d(fillet2d([(-0.46,0.66,0.06),(0.46,0.66,0.06),(0.52,1.06,0.06),(-0.52,1.06,0.06)], segs=3), -12.4, -11.6, plane=\"xz\")")
        o.append("mascara = _caja | intersect(_rojo) | cut(_luna) | cut(_faro) | smooth(40) | " + ROJO)
        o.append("luna = _caja | intersect(_luna) | smooth(40) | " + CRISTAL)
        # ópticas oscuras con el faro (o el piloto) dentro, para que se distingan de la máscara roja
        o.append("_foco = union([extrude2d([(s*0.74,1.455),(s*1.13,1.55),(s*1.10,1.70),(s*0.77,1.59)], -12.4, -10.9, plane=\"xz\") for s in [-1,1]])")
        o.append("opticas = _caja | intersect(_faro) | cut(_foco) | " + CRISTAL)
        o.append("faros = _caja | intersect(_foco) | " + ('mat("tail", color=(0.8,0.02,0.02))' if cola else 'mat("head", color=(1,1,1))'))
        o.append("toma = _caja | intersect(_toma) | " + NEGRO)
        o.append("destino = box(0.86,0.05,0.13, at=(0,-10.99,3.33), rot=(38,0,0)) | mat(\"led\", color=(1.0,0.45,0.06))")
        o.append("limpia = [box(0.03,0.03,0.72, at=(s*0.34,-11.66,2.45), rot=(46,0,s*14)) for s in [-1,1]] | " + NEGRO)
        o.append("cabina = [box(0.04,0.62,0.66, at=(s*1.470,-9.45,2.48)) for s in [-1,1]] | " + CRISTAL)
        corte += " | cut(_rojo) | cut(_toma)"
    o.append("caja = _caja%s | smooth(35) | %s" % (corte, BLANCO))
    o.append("banda = _caja | intersect(_banda)%s | mat(\"oscuro\", color=(0.13,0.14,0.15))" % (" | cut(_rojo)" if punta else ""))
    pu = [-5.2, 4.9] if punta else [-5.6, 5.6]
    # ventanas corridas, que de noche dejan ver la luz de dentro
    ven = []; y = y0 + .35
    while y + 1.5 < 11.6:
        if all(abs(y + .75 - p) > 1.62 for p in pu):
            ven.append(y + .75); y += 1.66
        else:
            y += .1
    o.append("ventanas = [box(0.03,1.50,0.70, at=(s*1.475,y,2.44)) for s in [-1,1] for y in [%s]] | %s" % (",".join("%g" % v for v in ven), LUZ))
    o.append("puertas = [box(0.07,1.56,2.02, at=(s*1.475,y,2.04)) for s in [-1,1] for y in [%g,%g]] | mat(\"puerta\", color=(0.70,0.71,0.73))" % tuple(pu))
    o.append("marcos = [box(0.10,0.07,2.02, at=(s*1.475,y+d,2.04)) for s in [-1,1] for y in [%g,%g] for d in [-0.79,0.79]] | %s" % (*pu, ROJO))
    o.append("hojas = [box(0.10,0.52,0.92, at=(s*1.475,y+d,2.42)) for s in [-1,1] for y in [%g,%g] for d in [-0.37,0.37]] | %s" % (*pu, LUZ))
    o.append("junta = [box(0.10,0.025,2.0, at=(s*1.475,y,2.04)) for s in [-1,1] for y in [%g,%g]] | %s" % (*pu, NEGRO))
    a = -10.45 if punta else -11.95
    tr = []; c = [a] + [p + d for p in pu for d in (-.84, .84)] + [11.95]
    for k in range(0, len(c), 2):
        tr.append((c[k], c[k + 1]))
    o.append("linea = [box(0.03,%s)] | %s" % ("), box(0.03,".join("%g,0.075, at=(%g,%g,1.90)" % (q - p, s * 1.475, (p + q) / 2) for p, q in tr for s in (-1, 1)), ROJO))
    o.append("linea_alta = [box(0.04,%g,0.06, at=(s*1.470,%g,2.975)) for s in [-1,1]] | %s" % (11.95 - y0, (11.95 + y0) / 2, ROJO))
    o.append("linea_baja = [box(0.03,%s)] | %s" % ("), box(0.03,".join("%g,0.13, at=(%g,%g,1.33)" % (q - p, s * 1.475, (p + q) / 2) for p, q in tr for s in (-1, 1)), MORADO))
    # bajos, bogies y ruedas
    bo = [-7.9, 8.6] if punta else [-8.6, 8.6]
    o.append("bajos = [box(2.3,%g,0.50, at=(0,0.35,0.70)), box(2.5,2.6,0.42, at=(0,-2.4,0.62)), box(2.5,1.9,0.42, at=(0,2.6,0.62))] | %s" % (9.6, NEGRO))
    o.append("bogies = [box(0.16,2.9,0.30, at=(s*1.02,y,0.60)) for s in [-1,1] for y in [%g,%g]] | %s" % (*bo, GRIS))
    o.append("ruedas = [cyl(0.45,0.13, segs=14, axis=x, at=(s*0.80,y+d,0.45)) for s in [-1,1] for y in [%g,%g] for d in [-1.15,1.15]] | %s" % (*bo, NEGRO))
    # equipos del techo tras un carenado
    eq = [(-5.6, 4.4), (.2, 3.4), (6.0, 4.8)] if punta else [(-8.4, 4.2), (8.2, 4.4)]
    o.append("equipos = [%s] | %s" % (", ".join("extrude2d([(-0.98,3.80),(0.98,3.80),(0.80,4.16),(-0.80,4.16)], %g, %g, plane=\"xz\")" % (y - l / 2, y + l / 2) for y, l in eq), GRIS))
    o.append("rejillas = [%s] | %s" % (", ".join("box(1.2,%g,0.02, at=(0,%g,4.17))" % (l * .7, y) for y, l in eq), NEGRO))
    if not punta:
        o.append("pantografo = [box(1.5,1.3,0.10, at=(0,0,3.98)), tube([(0,0.55,4.0),(0,-0.75,4.55),(0,0.35,5.15)], r=0.035), box(1.5,0.07,0.05, at=(0,0.28,5.18)), box(1.5,0.07,0.05, at=(0,0.44,5.18))] | " + NEGRO)
    o.append("fuelle = [%s] | mat(\"goma\", color=(0.14,0.14,0.15))" % ", ".join("box(%g,0.09,%g, at=(0,%g,%g))" % (2.44 - .1 * (k % 2), 2.56 - .1 * (k % 2), e * (12.02 + .09 * k), 2.28) for e in ((1,) if punta else (-1, 1)) for k in range(4)))
    return "\n".join(o) + "\n"


def bus():
    o = ["# Autobús urbano, 11 x 2,5 x 3,1 m: generado por herramientas/modelos/transporte.py. Lo pintado (paint) lo elige el juego"]
    # costado: testero algo tendido; luego se redondean las esquinas
    o.append("_caja = extrude2d([(-5.50,0.42),(5.48,0.42),(5.50,1.2),(5.42,2.98),(5.30,3.06),(-5.02,3.06),(-5.22,2.98),(-5.50,1.25)], -1.25, 1.25, plane=\"yz\") | bevel(sharp, 0.10, segs=3)")
    R = .50; ej = (-2.95, 3.05)
    o.append("_arcos = union([cyl(%g, 0.62, segs=22, axis=x, at=(s*1.10,y,%g)) for s in [-1,1] for y in [%g,%g]])" % (R + .09, R, *ej))
    o.append("_lunas = union([box(3, 9.94, 1.62, at=(0,0.30,2.02)) | bevel(sharp, 0.05)])")
    o.append("_frente = extrude2d(fillet2d([(-1.17,1.24,0.10),(1.17,1.24,0.10),(1.17,2.98,0.10),(-1.17,2.98,0.10)], segs=3), -5.7, -4.9, plane=\"xz\")")
    o.append("_atras = extrude2d(fillet2d([(-1.02,1.72,0.08),(1.02,1.72,0.08),(1.02,2.72,0.08),(-1.02,2.72,0.08)], segs=3), 5.2, 5.7, plane=\"xz\")")
    # paneles de color: bajos entre ejes, zaga y una onda que sube al techo
    pan = "extrude2d([(-2.20,0.50),(2.28,0.50),(2.28,1.19),(-2.20,1.19)], -2, 2, plane=\"yz\"), extrude2d([(-2.20,2.85),(5.6,2.85),(5.6,3.2),(-1.9,3.2)], -2, 2, plane=\"yz\") | cut(box(1.9,20,1, at=(0,0,3.0)))"
    o.append("_color = union([%s])" % pan)
    o.append("caja = _caja | cut(_arcos) | cut(_lunas) | cut(_frente) | cut(_atras) | cut(_color) | smooth(35) | mat(\"blanco\", color=(0.90,0.90,0.90))")
    o.append("color = _caja | intersect(_color) | cut(_lunas) | cut(_atras) | cut(_arcos) | smooth(35) | mat(\"paint\", color=(0.2,0.6,0.85))")
    o.append("lunas = _caja | intersect(_lunas) | cut(_frente) | cut(_atras) | smooth(35) | " + CRISTAL)
    o.append("frente = _caja | intersect(_frente) | smooth(35) | " + CRISTAL)
    o.append("atras = _caja | intersect(_atras) | " + CRISTAL)
    # interior encendido de noche: paños detrás de montantes
    o.append("paños = [box(0.04,1.32,1.02, at=(1.250,y,2.16)) for y in [-3.55,-2.1,-0.65,0.8,2.25,3.7]] | " + LUZ.replace("1.0,0.84,0.60", "1.0,0.90,0.74"))
    o[-1] = o[-1].replace("paños", "panos")
    o.append("panos_d = [box(0.04,1.32,1.02, at=(-1.250,y,2.16)) for y in [-3.25,-1.72,2.00]] | " + LUZ.replace("1.0,0.84,0.60", "1.0,0.90,0.74"))
    # onda clara sobre las ventanas
    for s in (1, -1):
        pts = [(-2.36, 2.95), (-2.02, 2.72), (-1.72, 2.30), (-1.60, 1.80), (-1.62, 1.20)]
        for i, ((a, b), (c, d)) in enumerate(zip(pts, pts[1:])):
            n = np.array([-(d - b), c - a]); n = n / np.hypot(*n) * .045
            o.append("onda%d%s = extrude2d([(%g,%g),(%g,%g),(%g,%g),(%g,%g)], %g, %g, plane=\"yz\") | mat(\"paint\", color=(0.2,0.6,0.85))" % (i, "a" if s > 0 else "b", a - n[0], b - n[1], c - n[0], d - n[1], c + n[0], d + n[1], a + n[0], b + n[1], *sorted((s * 1.24, s * 1.282))))
    # puertas dobles en el costado derecho (-X)
    dy = [-4.45, .12, 4.18]
    o.append("puertas = [box(0.05,1.16,2.22, at=(-1.258,y,1.56)) for y in [%g,%g,%g]] | mat(\"puerta\", color=(0.10,0.10,0.11))" % tuple(dy))
    o.append("hojas = [box(0.05,0.46,1.94, at=(-1.272,y+d,1.60)) for y in [%g,%g,%g] for d in [-0.27,0.27]] | %s" % (*dy, CRISTAL))
    o.append("barras = [box(0.02,0.03,1.0, at=(-1.30,y+d,1.45)) for y in [%g,%g,%g] for d in [-0.07,0.07]] | mat(\"barra\", color=(0.85,0.68,0.10))" % tuple(dy))
    # frontal: letrero, faros dobles, parachoques, matrícula, limpias y retrovisores
    o.append("letrero = box(1.96,0.04,0.34, at=(0,-5.27,2.73), rot=(-9,0,0)) | mat(\"panel\", color=(0.03,0.03,0.035))")
    o.append("opticas = [extrude2d(fillet2d([(s*0.66,0.62),(s*1.16,0.66),(s*1.16,1.14),(s*0.84,1.10)], r=0.05, segs=2), -5.525, -5.46, plane=\"xz\") for s in [-1,1]] | mat(\"lens\", color=(0.30,0.31,0.33))")
    o.append("faros = [cyl(0.085,0.05, segs=12, axis=y, at=(s*x,-5.52,z)) for s in [-1,1] for (x,z) in [(0.86,0.78),(1.03,0.98)]] | mat(\"head\", color=(1,1,1))" .replace("for (x,z) in [(0.86,0.78),(1.03,0.98)]", "for x in [0.84,1.04]").replace("-5.52,z", "-5.52,0.40+x*0.50"))
    o.append("labio = box(2.36,0.06,0.10, at=(0,-5.49,0.50)) | " + GRIS)
    o.append("matricula = box(0.52,0.02,0.12, at=(0,-5.515,0.64)) | mat(\"placa\", color=(0.86,0.86,0.84))")
    o.append("limpia = [box(0.03,0.03,0.80, at=(s*0.52,-5.46,1.50), rot=(0,s*58,0)) for s in [-1,1]] | " + NEGRO)
    o.append("espejos = [box(0.14,0.16,0.42, at=(s*1.38,-5.52,2.30)) | bevel(sharp,0.03) for s in [-1,1]] + [box(0.24,0.07,0.06, at=(s*1.24,-5.42,2.56)) for s in [-1,1]] | " + NEGRO)
    o.append("pilotos = [box(0.16,0.04,0.56, at=(s*1.06,5.49,1.12)) for s in [-1,1]] + [box(0.5,0.04,0.07, at=(0,5.44,2.86))] | mat(\"tail\", color=(0.8,0.02,0.02))")
    o.append("rejilla = [box(1.5,0.03,0.035, at=(0,5.505,z)) for z in [0.74,0.84,0.94,1.04,1.14,1.24]] | " + GRIS)
    o.append("techo = [box(1.9,3.2,0.20, at=(0,1.9,3.14)) | bevel(sharp,0.05), box(1.5,1.3,0.14, at=(0,-2.4,3.11))] | mat(\"techo\", color=(0.80,0.81,0.82))")
    o.append("bajos = box(2.2,10.2,0.22, at=(0,0,0.42)) | " + NEGRO)
    o.append("pasos = [pipe(%g,%g,0.05, segs=22, axis=x, at=(s*1.235,y,%g)) | intersect(box(4,20,2, at=(0,0,1.42))) for s in [-1,1] for y in [%g,%g]] | %s" % (R + .12, R + .07, R, *ej, NEGRO))
    o.append("gomas = [cyl(%g,0.28, segs=20, axis=x, at=(s*1.07,y,%g)) for s in [-1,1] for y in [%g,%g]] | %s" % (R, R, *ej, NEGRO))
    o.append("llantas = [cyl(0.29,0.03, segs=14, axis=x, at=(s*1.215,y,%g)) for s in [-1,1] for y in [%g,%g]] | mat(\"rim\", color=(0.55,0.57,0.60))" % (R, *ej))
    o.append("bujes = [cyl(0.11,0.07, segs=10, axis=x, at=(s*1.225,y,%g)) for s in [-1,1] for y in [%g,%g]] | %s" % (R, *ej, GRIS))
    return "\n".join(o) + "\n"


if __name__ == "__main__":
    for n in ("cabeza", "cola", "medio"):
        open(os.path.join(sys.argv[1], "tren_%s.sculta" % n), "w").write(tren(n))
    open(os.path.join(sys.argv[1], "bus.sculta"), "w").write(bus())
