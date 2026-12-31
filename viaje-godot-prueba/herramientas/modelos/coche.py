"""Escribe la fuente Sculta (.sculta) de un coche a partir de curvas de carrocería.

Uso: python coche.py deportivo|compacto|berlina salida.sculta
L = largo (morro positivo). En Sculta el morro mira a -Y y Z es arriba.
"""
import sys
import numpy as np
from scipy.interpolate import PchipInterpolator as P

# cada curva: {L: valor}. alto = capó/maletero, ancho = semiancho máximo, techo y base = habitáculo
COCHES = {
    "deportivo": dict(
        alto={-2.20: .93, -1.95: .985, -1.3: .97, -.5: .925, .6: .90, 1.0: .875, 1.5: .80, 1.9: .69, 2.12: .59, 2.26: .47},
        bajo={-2.20: .34, -1.9: .24, -1.3: .17, 1.3: .16, 2.0: .17, 2.26: .20},
        ancho={-2.20: .80, -1.95: .90, -1.36: .965, -.5: .905, .4: .895, 1.38: .95, 1.85: .86, 2.12: .70, 2.26: .50},
        techo={1.0: .86, .8: .97, .3: 1.18, .02: 1.255, -.4: 1.295, -.8: 1.27, -1.2: 1.18, -1.6: 1.045, -1.8: .96},
        base={1.0: .70, .5: .755, -.5: .77, -1.2: .73, -1.8: .62}, ejes=(1.38, -1.36), rueda=.335, sec=46, n=11, hebras=10,
        puertas=[(.82, -.52)], ventanas=[[(.70, .965), (.12, 1.195), (-.42, 1.235), (-.47, .965)], [(-.55, .965), (-.50, 1.235), (-.92, 1.195), (-1.22, 1.075), (-1.28, .965)]],
        parabrisas=(.90, .10), luneta=(-.90, -1.66), aleron=True),
    "compacto": dict(
        alto={-1.95: 1.0, -1.7: 1.02, -.5: .985, .6: .97, .9: .955, 1.3: .89, 1.65: .78, 1.85: .66, 1.95: .55},
        bajo={-1.95: .34, -1.7: .25, -1.2: .19, 1.2: .19, 1.8: .20, 1.95: .24},
        ancho={-1.95: .74, -1.75: .84, -1.2: .88, 0: .86, 1.2: .88, 1.6: .82, 1.85: .68, 1.95: .52},
        techo={1.05: .93, .85: 1.06, .4: 1.33, .1: 1.43, -.5: 1.465, -1.1: 1.44, -1.5: 1.36, -1.75: 1.15, -1.9: .98},
        base={1.05: .68, .5: .74, -.5: .76, -1.3: .73, -1.9: .66}, ejes=(1.22, -1.22), rueda=.305, sec=22, n=7, hebras=6,
        puertas=[(.78, -.15), (-.15, -1.0)], ventanas=[[(.74, 1.04), (.18, 1.36), (-.12, 1.39), (-.14, 1.04)], [(-.22, 1.04), (-.20, 1.395), (-.95, 1.385), (-1.12, 1.04)]],
        parabrisas=(.95, .20), luneta=(-1.52, -1.84), aleron=False),
    "berlina": dict(
        alto={-2.25: .98, -2.0: 1.03, -1.3: 1.02, -.5: .985, .7: .96, 1.0: .94, 1.5: .87, 1.95: .75, 2.15: .64, 2.25: .53},
        bajo={-2.25: .36, -2.0: .27, -1.3: .19, 1.3: .19, 2.0: .20, 2.25: .24},
        ancho={-2.25: .78, -2.0: .87, -1.4: .91, 0: .89, 1.4: .91, 1.9: .84, 2.15: .70, 2.25: .54},
        techo={1.1: .92, .9: 1.03, .4: 1.29, .1: 1.38, -.5: 1.42, -1.0: 1.38, -1.5: 1.21, -1.85: 1.03},
        base={1.1: .69, .5: .75, -.5: .77, -1.3: .74, -1.85: .66}, ejes=(1.40, -1.38), rueda=.32, sec=22, n=7, hebras=6,
        puertas=[(.80, -.18), (-.18, -1.05)], ventanas=[[(.78, 1.03), (.16, 1.32), (-.16, 1.345), (-.18, 1.03)], [(-.26, 1.03), (-.24, 1.345), (-.85, 1.33), (-1.25, 1.18), (-1.3, 1.03)]],
        parabrisas=(1.0, .18), luneta=(-1.08, -1.72), aleron=False),
}


def f(d):
    k = sorted(d)
    return P(k, [d[i] for i in k], extrapolate=True)


def suaviza(pts, n):
    """Curva suave por los puntos, muestreada con n puntos por media sección."""
    p = np.array(pts); s = np.concatenate([[0], np.cumsum(np.sqrt(np.hypot(*np.diff(p, axis=0).T)))])
    t = np.linspace(0, s[-1], n)
    return np.column_stack([P(s, p[:, 0])(t), P(s, p[:, 1])(t)])


def seccion(media):
    der = [(round(float(x), 4), round(float(y), 4)) for x, y in media]
    return der + [(-x, y) for x, y in reversed(der) if x > 1e-4]


def lista(s):
    return "[" + ",".join("(%g,[%s])" % (round(float(z), 3), ",".join("(%g,%g)" % q for q in p)) for z, p in s) + "]"


def hacer(nombre):
    c = COCHES[nombre]; alto, bajo, ancho, techo, base = (f(c[k]) for k in ("alto", "bajo", "ancho", "techo", "base"))
    L0, L1 = min(c["alto"]), max(c["alto"]); hi = nombre == "deportivo"
    u = np.linspace(0, 1, c["sec"]); Ls = L0 + (L1 - L0) * (0.5 - 0.5 * np.cos(np.pi * u)) * .55 + (L1 - L0) * u * .45
    cuerpo = []
    for l in Ls:
        w, h, b = float(ancho(l)), float(alto(l)), float(bajo(l))
        for e in c["ejes"]:
            w += .028 * np.exp(-((l - e) / .36) ** 2)
        m = b + (h - b) * .52
        ab = suaviza([(w * .80, b), (w * .945, b + .05), (w * .985, (b + m) / 2), (w, m)], 5 if hi else 3)
        ar = suaviza([(w, m), (w * .975, m + (h - m) * .52), (w * .90, m + (h - m) * .84), (w * .72, h - .022), (w * .38, h - .004), (0, h)], c["n"])
        cuerpo.append((l, seccion([(0, b)] + list(ab) + list(ar[1:]))))
    G0, G1 = min(c["techo"]), max(c["techo"])

    def cabina(e):
        out = []
        for l in np.linspace(G0, G1, 26 if hi else 14):
            g, r = float(base(l)) + e, float(techo(l)) + e
            z0 = min(.6, r - .2); k = max(0, r - .92)
            t = g - .52 * k
            m = suaviza([(g, z0), (g - .01, min(.90, r - .06)), (t + .005, r - .055), (t - .05, r - .018), (t * .55, r - .003), (0, r)], 12 if hi else 7)
            out.append((l, seccion([(0, z0)] + list(m))))
        return out

    ej, R = c["ejes"], c["rueda"]
    o = ["# %s: generado por herramientas/modelos/coche.py. Morro a -Y, Z arriba, metros." % nombre,
         "_cuerpo = loft(%s) | rot(90,0,0)" % lista(cuerpo),
         "_dentro = loft(%s) | rot(90,0,0)" % lista(cabina(0)),
         "_fuera = loft(%s) | rot(90,0,0)" % lista(cabina(.014))]
    # las siluetas laterales se dibujan en (y, z) con y = -L
    lat = lambda q: "[" + ",".join("(%g,%g)" % (-l, z) for l, z in q) + "]"
    o.append("_arcos = union([cyl(%g, 0.62, segs=%d, axis=x, at=(s*0.92, y, %g)) for s in [-1,1] for y in [%g,%g]])" % (R + .05, 40 if hi else 20, R + .01, -ej[0], -ej[1]))
    o.append("_arcos2 = union([cyl(%g, 0.64, segs=%d, axis=x, at=(s*0.92, y, %g)) for s in [-1,1] for y in [%g,%g]])" % (R + .068, 40 if hi else 20, R + .01, -ej[0], -ej[1]))
    zf = float(alto(L1 - .16)) - .035
    # faros y pilotos: trozos de la propia chapa, enrasados
    o.append("_faro = union([extrude2d([%s], %g, %g, plane=\"xz\") for s in [-1,1]])" % (
        ",".join("(s*%g,%g)" % q for q in ([(.34, zf - .005), (.60, zf + .035), (.82, zf + .095), (.86, zf + .035), (.66, zf - .055), (.36, zf - .065)])), -(L1 + .1), -(L1 - .62)))
    zt = float(alto(L0)) - .10
    o.append("_piloto = union([extrude2d([(s*0.34,%g),(s*0.86,%g),(s*0.86,%g),(s*0.36,%g)], %g, %g, plane=\"xz\") for s in [-1,1]])" % (zt + .045, zt + .055, zt - .055, zt - .04, -L0 - .22, -L0 + .1))
    o.append("_banda = box(0.70, 0.30, 0.10, at=(0, %g, %g))" % (-L0, zt + .002))
    zb = float(bajo(L1))
    o.append("_boca = extrude2d(fillet2d([(-0.42,%g,0.03),(0.42,%g,0.03),(0.50,%g,0.03),(-0.50,%g,0.03)]), %g, %g, plane=\"xz\")" % (zb + .16, zb + .16, zb + .03, zb + .03, -(L1 + .1), -(L1 - .10)))
    o.append("_tomas = union([extrude2d([(s*0.56,%g),(s*0.80,%g),(s*0.80,%g),(s*0.60,%g)], %g, %g, plane=\"xz\") for s in [-1,1]])" % (zb + .14, zb + .19, zb + .04, zb + .04, -(L1 + .1), -(L1 - .42)))
    juntas = []
    for a, b in c["puertas"]:
        zz = float(alto(a)) + .1
        for l in (a, b):
            juntas.append("box(0.5, 0.009, %g, at=(s*1.0, %g, %g))" % (zz - .3, -l, (zz + .3) / 2))
        juntas.append("box(0.5, %g, 0.009, at=(s*1.0, %g, 0.30))" % (a - b, -(a + b) / 2))
    capo = float(max(c["techo"])) + .02
    o.append("_juntas = union([%s for s in [-1,1]])" % " for s in [-1,1]] + [".join(juntas))
    o.append("_capo = union([box(0.008, %g, 0.5, at=(s*0.60, %g, %g), rot=(0,0,s*3)) for s in [-1,1]])" % (L1 - .32 - capo, -(L1 - .32 + capo) / 2, float(alto(1.3)) + .22))
    corta = "_cuerpo | cut(_arcos2) | cut(_faro) | cut(_piloto) | cut(_banda) | cut(_boca) | cut(_tomas)" + (" | cut(_juntas) | cut(_capo)" if hi else "")
    o.append("carroceria = %s | mat(\"paint\", color=(0.6,0.02,0.02), metallic=0.7, roughness=0.25) | smooth(38)" % corta)
    o.append("faros = _cuerpo | intersect(_faro) | mat(\"lens\", color=(0.05,0.055,0.065), metallic=0.4, roughness=0.05) | smooth(38)")
    o.append("pilotos = _cuerpo | intersect(_piloto) | mat(\"tail\", color=(0.5,0.01,0.01), roughness=0.12, emissive=(1.0,0.03,0.02)) | smooth(38)")
    o.append("cristal = _dentro | mat(\"glass\", color=(0.01,0.014,0.02), metallic=0.5, roughness=0.04) | smooth(38)")
    o.append("_vent = union([%s])" % ",".join("extrude2d(fillet2d(%s, r=0.03, segs=3), -1.2, 1.2, plane=\"yz\")" % ("[" + ",".join("(%g,%g)" % (-l, z) for l, z in v) + "]") for v in c["ventanas"]))
    a, b = c["parabrisas"]; d, e = c["luneta"]
    gb = lambda l: float(base(l)); gt = lambda l: gb(l) - .52 * max(0, float(techo(l)) - .92)
    o.append("_luna = extrude2d([(-%g,%g),(%g,%g),(%g,%g),(-%g,%g)], 0.8, 1.7) | add(extrude2d([(-%g,%g),(%g,%g),(%g,%g),(-%g,%g)], 0.8, 1.7))" % (
        gt(a) - .07, -a, gt(a) - .07, -a, gt(b) - .09, -b, gt(b) - .09, -b, gt(d) - .09, -d, gt(d) - .09, -d, gt(e) - .08, -e, gt(e) - .08, -e))
    o.append("techo = _fuera | cut(_vent) | cut(_luna) | mat(\"paint\", color=(0.6,0.02,0.02), metallic=0.7, roughness=0.25) | smooth(38)")
    N = "mat(\"trim\", color=(0.012,0.012,0.014), metallic=0.1, roughness=0.5)"
    o.append("banda = _cuerpo | intersect(_banda) | mat(\"trim\", color=(0.012,0.012,0.014), metallic=0.1, roughness=0.5)")
    o.append("junta = box(%g, 0.012, 0.014, at=(0,%g,0.52)) | %s" % (2 * float(ancho(L0)) - .10, -L0 + .002, N))
    o.append("pasos = _cuerpo | intersect(_arcos2) | cut(_arcos) | %s" % N)
    o.append("fondo = union([box(1.2, 0.05, 0.22, at=(0,%g,%g)), box(0.34, 0.05, 0.2, at=(0.68,%g,%g)), box(0.34, 0.05, 0.2, at=(-0.68,%g,%g))]) | %s" % (-(L1 - .12), zb + .1, -(L1 - .45), zb + .11, -(L1 - .45), zb + .11, N))
    o.append("lamas = union([box(0.9, 0.02, 0.010, at=(0,%g,z)) for z in [%g,%g,%g]]) | %s" % (-(L1 - .06), zb + .065, zb + .095, zb + .125, N))
    wl = float(ancho(0))
    zs = float(bajo(0))
    o.append("faldon = union([box(0.10, %g, 0.07, at=(s*%g, %g, %g)) for s in [-1,1]]) | %s" % (ej[0] - ej[1] - 2 * R - .16, wl * .82 + .06, -(ej[0] + ej[1]) / 2, zs + .01, N))
    o.append("labio = extrude2d(fillet2d([(-0.55,%g,0.2),(0.55,%g,0.2),(0.86,%g,0.05),(-0.86,%g,0.05)], segs=5), %g, %g) | %s" % (-(L1 + .045), -(L1 + .045), -(L1 - .45), -(L1 - .45), zb - .055, zb - .03, N))
    o.append("difusor = union([box(1.3,0.16,0.16, at=(0,%g,0.29))] + [box(0.02,0.2,0.15, at=(x,%g,0.26)) for x in [-0.45,-0.15,0.15,0.45]]) | %s" % (-L0 - .08, -L0 - .05, N))
    o.append("matricula = box(0.50,0.02,0.11, at=(0,%g,%g)) | mat(\"plate\", color=(0.7,0.7,0.68), roughness=0.5)" % (-L0 + .006, zt - .17))
    zr = float(alto(.62)) + .07
    o.append("espejos = union([ellipsoid(0.085,0.055,0.055, segs=%d, at=(s*%g,%g,%g)) for s in [-1,1]]) | mat(\"paint\", color=(0.6,0.02,0.02), metallic=0.7, roughness=0.25)" % (16 if hi else 8, float(ancho(.62)) - .03, -.62, zr))
    o.append("soportes = union([box(0.2,0.04,0.025, at=(s*%g,%g,%g)) for s in [-1,1]]) | %s" % (float(ancho(.62)) - .13, -.62, zr - .03, N))
    xe = .52 if hi else .45
    o.append("escapes = union([pipe(0.058,0.046,0.16, segs=%d, at=(s*x,%g,0.285), rot=(90,0,0)) for s in [-1,1] for x in [%s]]) | mat(\"chrome\", color=(0.75,0.77,0.8), metallic=1.0, roughness=0.12)" % (24 if hi else 10, -L0 + .03, "%g,%g" % (xe - .065, xe + .065) if hi else "%g" % xe))
    zn = zf + .012
    LL = [(.50, zn - .008), (.68, zn + .02)] if hi else [(.58, zn)]
    # el núcleo del faro sobresale un poco de la lente
    ns = []
    for x, z in LL:
        l = L1
        while l > 0:
            i = int(np.argmin(abs(Ls - l))); sec = np.array(cuerpo[i][1]); hz = np.interp(x, sorted(sec[sec[:, 0] >= 0][:, 0]), sorted(sec[sec[:, 0] >= 0][:, 1]))
            if float(ancho(l)) > x and float(alto(l)) * (1 - .10 * (x / float(ancho(l))) ** 3) > z:
                break
            l -= .01
        ns.append("ellipsoid(0.052,0.03,0.038, segs=%d, at=(s*%g,%g,%g))" % (16 if hi else 8, x, -(l - .012), z))
    o.append("nucleos = union([%s for s in [-1,1]]) | mat(\"head\", color=(1,1,1), roughness=0.1, emissive=(0.85,0.93,1.0))" % " for s in [-1,1]] + [".join(ns))
    if c["aleron"]:
        za = float(alto(L0 + .2))
        o.append("aleron = extrude2d(fillet2d([(-0.13,0.012,0.01),(0.12,-0.02,0.005),(0.13,0.0,0.005),(-0.02,0.035,0.05)], segs=4), -0.80, 0.80, plane=\"yz\") | move(0,%g,%g) | add(box(0.03,0.13,0.2, at=(-0.52,%g,%g))) | add(box(0.03,0.13,0.2, at=(0.52,%g,%g))) | add(box(0.016,0.27,0.11, at=(0.80,%g,%g))) | add(box(0.016,0.27,0.11, at=(-0.80,%g,%g))) | mat(\"trim\", color=(0.012,0.012,0.014), metallic=0.1, roughness=0.35)" % (
            (-L0 - .10, za + .19) + (-L0 - .11, za + .09) * 2 + (-L0 - .10, za + .19) * 2))
    # rueda suelta, centrada en el origen; +X es la cara exterior
    s = 36 if hi else 18; ri = R * .73
    o.append("rueda_goma = pipe(%g,%g,0.235, segs=%d) | bevel(outer_rim, 0.03, segs=2) | rot(0,90,0) | mat(\"tyre\", color=(0.012,0.012,0.013), roughness=0.9) | smooth(42)" % (R, ri, s))
    o.append("_aro = pipe(%g,%g,0.225, segs=%d) | rot(0,90,0)" % (ri + .004, ri - .022, s))
    n = c["hebras"]
    o.append("_radio = box(0.035,0.030,%g, at=(0.072,0,%g), rot=(0,6,0))" % (ri - .02, ri / 2 + .005))
    o.append("rueda_llanta = _aro | add(_radio | radial(%d, axis=x)) | add(cyl(0.05,0.07, segs=%d, axis=x, at=(0.07,0,0))) | mat(\"rim\", color=(0.55,0.57,0.62), metallic=1.0, roughness=0.22) | smooth(35)" % (n, 20 if hi else 8))
    if hi:
        o.append("rueda_disco = cyl(0.17,0.022, segs=32, axis=x, at=(0.0,0,0)) | mat(\"disc\", color=(0.3,0.3,0.32), metallic=1.0, roughness=0.35)")
        o.append("pinza = box(0.055,0.09,0.15, at=(0.028,0.14,0)) | bevel(sharp,0.01) | mat(\"caliper\", color=(0.9,0.55,0.0), metallic=0.2, roughness=0.35)")
    return "\n".join(o) + "\n"


if __name__ == "__main__":
    open(sys.argv[2], "w").write(hacer(sys.argv[1]))
