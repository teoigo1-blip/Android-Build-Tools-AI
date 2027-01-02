"""Escribe la fuente Sculta (.sculta) de un coche a partir de curvas de carrocería.

Uso: python coche.py <carrocería> salida.sculta   (las de COCHES, o compacto/berlina para tráfico)
Todas son siluetas propias inspiradas en un arquetipo; ninguna copia un modelo comercial.
L = largo (morro positivo). En Sculta el morro mira a -Y y Z es arriba.
"""
import sys
import numpy as np
from scipy.interpolate import PchipInterpolator as P

# cada curva: {L: valor}. alto = capó/maletero, ancho = semiancho máximo, techo y base = habitáculo
COCHES = {
    # cupé japonés de los 90: capó largo, luna trasera tendida
    "jdm_cupe": dict(
        alto={-2.20: .93, -1.95: .985, -1.3: .97, -.5: .925, .6: .90, 1.0: .875, 1.5: .80, 1.9: .69, 2.12: .59, 2.26: .47},
        bajo={-2.20: .34, -1.9: .24, -1.3: .17, 1.3: .16, 2.0: .17, 2.26: .20},
        ancho={-2.20: .80, -1.95: .90, -1.36: .965, -.5: .905, .4: .895, 1.38: .95, 1.85: .86, 2.12: .70, 2.26: .50},
        techo={1.0: .86, .8: .97, .3: 1.18, .02: 1.255, -.4: 1.295, -.8: 1.27, -1.2: 1.18, -1.6: 1.045, -1.8: .96},
        base={1.0: .70, .5: .755, -.5: .77, -1.2: .73, -1.8: .62}, ejes=(1.38, -1.36), rueda=.335, n=11, hebras=10,
        puertas=[(.82, -.52)], ventanas=[[(.70, .965), (.12, 1.195), (-.42, 1.235), (-.47, .965)], [(-.55, .965), (-.50, 1.235), (-.92, 1.195), (-1.22, 1.075), (-1.28, .965)]],
        parabrisas=(.90, .10), luneta=(-.90, -1.66), faro="rasgado"),
    # cupé cuadrado de tracción total: tres volúmenes y pasos de rueda anchos
    "jdm_turbo": dict(
        alto={-2.28: 1.00, -2.1: 1.045, -1.3: 1.03, -.5: .985, .7: .965, 1.05: .945, 1.6: .895, 2.05: .82, 2.22: .73, 2.30: .62},
        bajo={-2.28: .32, -2.0: .23, -1.3: .17, 1.3: .17, 2.1: .17, 2.30: .19},
        ancho={-2.28: .84, -2.05: .91, -1.36: .965, -.4: .90, .4: .90, 1.40: .965, 1.95: .90, 2.20: .80, 2.30: .66},
        techo={1.05: .92, .85: 1.02, .42: 1.23, .15: 1.32, -.35: 1.36, -.85: 1.335, -1.2: 1.22, -1.55: 1.09, -1.7: 1.03},
        base={1.05: .70, .5: .755, -.5: .77, -1.2: .74, -1.7: .67}, ejes=(1.40, -1.34), rueda=.34, n=10, hebras=6,
        puertas=[(.84, -.50)], ventanas=[[(.74, 1.015), (.20, 1.255), (-.40, 1.30), (-.45, 1.015)], [(-.53, 1.015), (-.48, 1.30), (-.90, 1.265), (-1.22, 1.115), (-1.26, 1.015)]],
        parabrisas=(.96, .20), luneta=(-.96, -1.56), faro="recto"),
    # berlina deportiva japonesa
    "jdm_berlina": dict(
        alto={-2.22: 1.02, -2.0: 1.065, -1.3: 1.05, -.5: 1.01, .7: .985, 1.0: .965, 1.5: .90, 1.95: .79, 2.12: .68, 2.22: .56},
        bajo={-2.22: .34, -2.0: .25, -1.3: .18, 1.3: .18, 2.0: .18, 2.22: .21},
        ancho={-2.22: .80, -2.0: .88, -1.36: .93, 0: .89, 1.32: .93, 1.9: .86, 2.12: .72, 2.22: .56},
        techo={1.1: .94, .9: 1.05, .42: 1.30, .12: 1.395, -.5: 1.43, -1.0: 1.385, -1.45: 1.22, -1.8: 1.07},
        base={1.1: .69, .5: .75, -.5: .77, -1.3: .74, -1.8: .66}, ejes=(1.36, -1.30), rueda=.33, n=9, hebras=12,
        puertas=[(.80, -.18), (-.18, -1.02)], ventanas=[[(.78, 1.045), (.16, 1.335), (-.16, 1.36), (-.18, 1.045)], [(-.26, 1.045), (-.24, 1.36), (-.85, 1.34), (-1.22, 1.19), (-1.27, 1.045)]],
        parabrisas=(1.0, .18), luneta=(-1.06, -1.68), faro="rasgado"),
    # muscle americano: morro alto y plano, zaga corta en fastback
    "muscle": dict(
        alto={-2.38: .98, -2.2: 1.045, -1.5: 1.05, -.6: .985, .5: .975, .9: .975, 1.7: .955, 2.2: .90, 2.36: .82, 2.42: .72},
        bajo={-2.38: .40, -2.1: .29, -1.4: .20, 1.4: .20, 2.2: .22, 2.42: .27},
        ancho={-2.38: .86, -2.1: .94, -1.42: .985, -.6: .915, .3: .905, 1.45: .965, 2.1: .92, 2.32: .86, 2.42: .78},
        techo={.92: .95, .74: 1.05, .38: 1.23, .10: 1.315, -.35: 1.345, -.85: 1.32, -1.4: 1.215, -1.95: 1.085, -2.1: 1.04},
        base={.92: .72, .4: .775, -.5: .78, -1.4: .74, -2.1: .66}, ejes=(1.46, -1.40), rueda=.355, n=9, hebras=5,
        puertas=[(.70, -.62)], ventanas=[[(.60, 1.015), (.18, 1.225), (-.45, 1.285), (-.52, 1.015)], [(-.60, 1.015), (-.53, 1.285), (-.92, 1.245), (-1.12, 1.12), (-1.10, 1.015)]],
        parabrisas=(.84, .16), luneta=(-1.00, -1.92), faro="redondo"),
    # compacto europeo de tres puertas
    "euro_hatch": dict(
        alto={-1.95: 1.0, -1.7: 1.02, -.5: .985, .6: .97, .9: .955, 1.3: .89, 1.65: .78, 1.85: .66, 1.95: .55},
        bajo={-1.95: .34, -1.7: .25, -1.2: .17, 1.2: .17, 1.8: .18, 1.95: .22},
        ancho={-1.95: .74, -1.75: .84, -1.2: .905, 0: .86, 1.2: .905, 1.6: .82, 1.85: .68, 1.95: .52},
        techo={1.05: .93, .85: 1.06, .4: 1.31, .1: 1.40, -.5: 1.435, -1.1: 1.41, -1.5: 1.33, -1.75: 1.13, -1.9: .98},
        base={1.05: .68, .5: .74, -.5: .76, -1.3: .73, -1.9: .66}, ejes=(1.24, -1.24), rueda=.325, n=9, hebras=9,
        puertas=[(.78, -.45)], ventanas=[[(.74, 1.04), (.18, 1.33), (-.40, 1.375), (-.44, 1.04)], [(-.52, 1.04), (-.48, 1.375), (-1.00, 1.345), (-1.16, 1.04)]],
        parabrisas=(.95, .20), luneta=(-1.52, -1.84), faro="redondo"),
    # cupé europeo de motor trasero: morro bajo y techo que cae hasta la zaga
    "euro_cupe": dict(
        alto={-2.18: .80, -2.0: .90, -1.5: 1.0, -.6: .965, .4: .93, .9: .885, 1.4: .82, 1.8: .73, 2.05: .62, 2.17: .48},
        bajo={-2.18: .36, -1.9: .25, -1.2: .16, 1.2: .16, 1.95: .17, 2.17: .22},
        ancho={-2.18: .74, -1.95: .88, -1.22: .985, -.3: .895, .5: .885, 1.24: .935, 1.8: .82, 2.05: .66, 2.17: .46},
        techo={1.0: .87, .82: .98, .4: 1.17, .1: 1.265, -.3: 1.295, -.75: 1.265, -1.25: 1.15, -1.7: 1.00, -1.95: .89},
        base={1.0: .69, .5: .745, -.4: .76, -1.2: .72, -1.95: .56}, ejes=(1.22, -1.22), rueda=.345, n=11, hebras=5,
        puertas=[(.78, -.48)], ventanas=[[(.72, .985), (.18, 1.185), (-.40, 1.235), (-.44, .985)], [(-.52, .985), (-.48, 1.235), (-.90, 1.165), (-1.18, 1.05), (-1.12, .985)]],
        parabrisas=(.92, .16), luneta=(-.92, -1.72), faro="oval"),
    # superdeportivo en cuña, motor central
    "super_cuna": dict(
        alto={-2.24: .88, -2.0: .94, -1.3: .97, -.6: .93, .3: .885, .9: .845, 1.33: .825, 1.62: .745, 1.95: .60, 2.15: .48, 2.28: .37},
        bajo={-2.24: .32, -1.9: .20, -1.2: .13, 1.2: .13, 2.0: .13, 2.28: .16},
        ancho={-2.24: .88, -1.95: .975, -1.32: 1.01, -.6: .94, .3: .925, 1.32: .985, 1.9: .92, 2.15: .80, 2.28: .62},
        techo={1.24: .80, 1.05: .87, .55: 1.03, .20: 1.12, -.15: 1.155, -.6: 1.125, -1.1: 1.04, -1.6: .955, -1.8: .93},
        base={1.24: .66, .7: .74, -.3: .76, -1.0: .72, -1.8: .60}, ejes=(1.33, -1.32), rueda=.345, n=10, hebras=5,
        puertas=[(.95, -.30)], ventanas=[[(.80, .915), (.36, 1.045), (-.22, 1.095), (-.36, .915)], [(-.44, .925), (-.32, 1.085), (-.60, 1.055), (-.86, .94)]],
        parabrisas=(1.12, .26), luneta=(-.70, -1.55), faro="rasgado"),
    # gran turismo de motor delantero
    "super_gt": dict(
        alto={-2.26: .89, -2.0: .965, -1.4: 1.0, -.7: .95, .2: .915, .7: .90, 1.3: .86, 1.85: .76, 2.15: .63, 2.32: .46},
        bajo={-2.26: .33, -1.9: .22, -1.3: .14, 1.4: .14, 2.1: .15, 2.32: .19},
        ancho={-2.26: .80, -2.0: .92, -1.36: 1.005, -.6: .915, .3: .90, 1.45: .97, 2.0: .87, 2.2: .71, 2.32: .50},
        techo={.62: .89, .45: .99, .08: 1.16, -.18: 1.225, -.55: 1.25, -.95: 1.22, -1.4: 1.12, -1.85: .985, -2.0: .93},
        base={.62: .71, .2: .765, -.6: .775, -1.3: .73, -2.0: .60}, ejes=(1.45, -1.32), rueda=.35, n=11, hebras=10,
        puertas=[(.45, -.80)], ventanas=[[(.36, .975), (-.06, 1.145), (-.62, 1.195), (-.70, .975)], [(-.78, .975), (-.70, 1.19), (-1.05, 1.14), (-1.32, 1.03), (-1.28, .975)]],
        parabrisas=(.55, -.06), luneta=(-1.05, -1.82), faro="oval"),
}
from tuning import PATRULLAS, TAXIS, TUNING
COCHES.update(TUNING | PATRULLAS | TAXIS)
TRAFICO = {"compacto": "euro_hatch", "berlina": "jdm_berlina", "taxi_cinco": "taxi_cinco", "taxi_mono": "taxi_mono", "aparcado_compacto": "euro_hatch", "aparcado_berlina": "jdm_berlina"}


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
    bajo_pol = nombre in TRAFICO; c = COCHES[TRAFICO.get(nombre, nombre)]; alto, bajo, ancho, techo, base = (f(c[k]) for k in ("alto", "bajo", "ancho", "techo", "base"))
    L0, L1 = min(c["alto"]), max(c["alto"]); hi = not bajo_pol; mini = nombre.startswith("aparcado"); sec = 40 if hi else 13 if mini else 22; nar = c["n"] if hi else 4 if mini else 7
    u = np.linspace(0, 1, sec); Ls = L0 + (L1 - L0) * (0.5 - 0.5 * np.cos(np.pi * u)) * .55 + (L1 - L0) * u * .45
    cuerpo, gordo = [], []; kq = c.get("kit", {}).get("caja", 0)
    for l in Ls:
        w, h, b = float(ancho(l)), float(alto(l)), float(bajo(l))
        for e in c["ejes"]:
            w += .028 * np.exp(-((l - e) / .36) ** 2)
        m = b + (h - b) * .52
        ab = suaviza([(w * .80, b), (w * .945, b + .05), (w * .985, (b + m) / 2), (w, m)], 5 if hi else 3)
        q = lambda a, b: a + (b - a) * kq
        ar = suaviza([(w, m), (w * q(.975, .992), m + (h - m) * q(.52, .60)), (w * q(.90, .965), m + (h - m) * q(.84, .90)), (w * q(.72, .86), h - q(.022, .012)), (w * q(.38, .45), h - .004), (0, h)], nar)
        cuerpo.append((l, seccion([(0, b)] + list(ab) + list(ar[1:]))))
        gordo.append((l, seccion([(0, b)] + [(x + (.042 if x > w * .6 else 0), z) for x, z in list(ab) + list(ar[1:-1])] + [(0, h)])))
    G0, G1 = min(c["techo"]), max(c["techo"])

    def cabina(e):
        out = []
        for l in np.linspace(G0, G1, 26 if hi else 9 if mini else 14):
            g, r = float(base(l)) + e, float(techo(l)) + e
            z0 = min(.6, r - .2); k = max(0, r - .92)
            t = g - .52 * k
            m = suaviza([(g, z0), (g - .01, min(.90, r - .06)), (t + .005, r - .055), (t - .05, r - .018), (t * .55, r - .003), (0, r)], 12 if hi else 5 if mini else 7)
            out.append((l, seccion([(0, z0)] + list(m))))
        return out

    ej, R = c["ejes"], c["rueda"]; kit = c.get("kit", {}) if hi else {}; taxi = nombre.startswith("taxi")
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
    xm = float(ancho(L1 - .16))
    FORMAS = {"rasgado": [(.34, zf - .005), (.60, zf + .035), (.82, zf + .095), (.86, zf + .035), (.66, zf - .055), (.36, zf - .065)],
              "recto": [(.40, zf - .01), (.80, zf + .01), (.86, zf + .0), (.86, zf - .10), (.80, zf - .11), (.40, zf - .11)],
              "redondo": [(.60 + .125 * np.cos(t), zf - .055 + .095 * np.sin(t)) for t in np.linspace(0, 2 * np.pi, 13)[:-1]],
              "visera": [(.36, zf + .00), (.62, zf + .03), (.86, zf + .05), (.88, zf - .06), (.66, zf - .10), (.38, zf - .085)],
              "gota": [(.42, zf - .05), (.58, zf + .02), (.80, zf + .115), (.88, zf + .10), (.78, zf - .01), (.60, zf - .085), (.46, zf - .10)],
              "fino": [(.30, zf - .035), (.60, zf - .01), (.88, zf + .04), (.88, zf - .02), (.62, zf - .075), (.30, zf - .085)],
              "triple": [(.44, zf + .00), (.70, zf + .04), (.88, zf + .06), (.84, zf - .02), (.68, zf - .05), (.62, zf - .10), (.50, zf - .10)],
              "cuadro": [(.46, zf - .015), (.84, zf - .015), (.86, zf - .125), (.46, zf - .125)],
              "oval": [(.60 + .155 * np.cos(t), zf - .02 + .105 * np.sin(t) + .05 * np.cos(t)) for t in np.linspace(0, 2 * np.pi, 13)[:-1]]}
    o.append("_faro = union([extrude2d([%s], %g, %g, plane=\"xz\") for s in [-1,1]])" % (",".join("(s*%g,%g)" % q for q in FORMAS[c["faro"]]), -(L1 + .1), -(L1 - .62)))
    zt = float(alto(L0)) - .10
    PIL = {"": [[(.34, .045), (.86, .055), (.86, -.055), (.36, -.04)]],
           "barras": [[(.36, .05), (.86, .055), (.86, .018), (.36, .014)], [(.36, -.012), (.86, -.008), (.86, -.048), (.36, -.05)]],
           "gota": [[(.46, .05), (.66, .085), (.90, .06), (.90, -.03), (.70, -.055), (.52, -.02)]],
           "barra": [[(.06, .022), (.88, .040), (.88, -.028), (.60, -.034), (.52, -.018), (.06, -.016)]],
           "redondo": [[(x + .062 * np.cos(t), .0 + .062 * np.sin(t)) for t in np.linspace(0, 2 * np.pi, 15)[:-1]] for x in (.47, .64)],
           "alto": [[(.58, .06), (.90, .06), (.90, -.16), (.70, -.15), (.66, -.03), (.58, -.02)]],
           "taxi": [[(.50, .035), (.95, .075), (.95, -.12), (.72, -.10), (.64, -.035), (.50, -.03)]]}["taxi" if taxi else kit.get("piloto", "")]
    o.append("_piloto = union([%s])" % ", ".join("extrude2d([%s], %g, %g, plane=\"xz\")" % (",".join("(%g,%g)" % (sg * x, zt + z) for x, z in q), -L0 - .24, -L0 + .1) for q in PIL for sg in (-1, 1)))
    anb = .01 if taxi else {"barra": .02, "gota": .40, "alto": .54, "redondo": .36}.get(kit.get("piloto", ""), .35)
    o.append("_banda = box(%g, 0.30, 0.10, at=(0, %g, %g))" % (2 * anb, -L0, zt + .002))
    zb = float(bajo(L1))
    if kit:
        o.append("_boca = extrude2d(fillet2d([(-0.40,%g,0.04),(0.40,%g,0.04),(0.47,%g,0.04),(-0.47,%g,0.04)]), %g, %g, plane=\"xz\")" % (zb + .235, zb + .235, zb + .035, zb + .035, -(L1 + .1), -(L1 - .12)))
        o.append("_tomas = union([extrude2d([(s*0.54,%g),(s*0.76,%g),(s*0.84,%g),(s*0.80,%g),(s*0.58,%g)], %g, %g, plane=\"xz\") for s in [-1,1]])" % (zb + .19, zb + .235, zb + .20, zb + .05, zb + .05, -(L1 + .1), -(L1 - .46)))
    else:
        o.append("_boca = extrude2d(fillet2d([(-0.42,%g,0.03),(0.42,%g,0.03),(0.50,%g,0.03),(-0.50,%g,0.03)]), %g, %g, plane=\"xz\")" % (zb + .16, zb + .16, zb + .03, zb + .03, -(L1 + .1), -(L1 - .10)))
        o.append("_tomas = union([extrude2d([(s*0.56,%g),(s*0.80,%g),(s*0.80,%g),(s*0.60,%g)], %g, %g, plane=\"xz\") for s in [-1,1]])" % (zb + .14, zb + .19, zb + .04, zb + .04, -(L1 + .1), -(L1 - .42)))
    if kit:         # entradas laterales y parrilla: piezas negras hundidas en la chapa
        HU = "mat(\"trim\", color=(0.006,0.006,0.007), metallic=0.1, roughness=0.6)"
        o.append("huecos = _cuerpo | intersect(_tomas) | move(0,0.035,0) | %s" % HU)
        if kit.get("parrilla"):
            an, al, dz = kit["parrilla"]; zp = zf - .06 + dz
            o.append("_parr = extrude2d(fillet2d([(-%g,%g,0.03),(%g,%g,0.03),(%g,%g,0.04),(-%g,%g,0.04)]), %g, %g, plane=\"xz\")" % (an, zp + al / 2, an, zp + al / 2, an * .88, zp - al / 2, an * .88, zp - al / 2, -(L1 + .1), -(L1 - .30)))
            o.append("parrilla = _cuerpo | intersect(_parr) | move(0,0.03,0) | %s" % HU)
            k = max(2, int(al / .022)); o.append("barras = _cuerpo | move(0,0.012,0) | intersect(_parr) | intersect(union([box(2,1.2,0.007, at=(0,%g,z)) for z in [%s]])) | %s" % (-L1, ",".join("%g" % (zp - al / 2 + al * (i + .5) / k) for i in range(k)), HU.replace("0.006,0.006,0.007", "0.10,0.10,0.11")))
    if c.get("rejilla"):         # coches de serie: parrilla negra sobrepuesta
        an, al, dz = c["rejilla"]; zp = zf - .10 + dz
        o.append("_parr = extrude2d(fillet2d([(-%g,%g,0.05),(%g,%g,0.05),(%g,%g,0.06),(-%g,%g,0.06)]), %g, %g, plane=\"xz\")" % (an, zp + al / 2, an, zp + al / 2, an * .72, zp - al / 2, an * .72, zp - al / 2, -(L1 + .1), -(L1 - .30)))
        o.append("parrilla = _cuerpo | intersect(_parr) | move(0,-0.006,0) | mat(\"trim\", color=(0.006,0.006,0.007), metallic=0.1, roughness=0.6)")
    juntas = []
    for a, b in c["puertas"]:
        zz = float(alto(a)) + .1
        for l in (a, b):
            juntas.append("box(0.5, 0.009, %g, at=(s*1.0, %g, %g))" % (zz - .3, -l, (zz + .3) / 2))
        juntas.append("box(0.5, %g, 0.009, at=(s*1.0, %g, 0.30))" % (a - b, -(a + b) / 2))
    capo = float(max(c["techo"])) + .02
    o.append("_juntas = union([%s for s in [-1,1]])" % " for s in [-1,1]] + [".join(juntas))
    o.append("_capo = union([box(0.008, %g, 0.5, at=(s*0.60, %g, %g), rot=(0,0,s*3)) for s in [-1,1]])" % (L1 - .32 - capo, -(L1 - .32 + capo) / 2, float(alto(1.3)) + .22))
    corta = "_cuerpo | cut(_arcos2) | cut(_faro) | cut(_piloto) | cut(_banda) | cut(_boca) | cut(_tomas)" + (" | cut(_parr)" if kit.get("parrilla") else "") + (" | cut(_juntas) | cut(_capo)" if hi else "")
    CAR = "mat(\"carbon\", color=(0.03,0.03,0.034), metallic=0.2, roughness=0.3)"
    if kit:
        # capó de carbono: panel enrasado, tallado de la propia chapa
        c0, c1 = capo + .03, L1 - .30; xa, xb = float(ancho(c0)) * .70, float(ancho(c1)) * .66
        o.append("_pcapo = extrude2d(fillet2d([(-%g,%g,0.05),(%g,%g,0.05),(%g,%g,0.12),(-%g,%g,0.12)]), %g, 1.4)" % (xa, -c0, xa, -c0, xb, -c1, xb, -c1, float(alto(c1)) - .20))
        corta = corta.replace(" | cut(_capo)", "") + " | cut(_pcapo)"
        ran = []
        if kit["toma"] in ("ranuras", "rejilla"):
            lm = c0 * .45 + c1 * .55; zc = float(alto(lm))
            ran = ["box(0.17, 0.028, 0.30, at=(s*%g, %g, %g), rot=(0,0,s*-14))" % (.25, -(lm + q), zc + .10) for q in ((-.10, 0, .10) if kit["toma"] == "ranuras" else (-.12, -.06, 0, .06, .12))]
            o.append("_ran = union([%s for s in [-1,1]])" % " for s in [-1,1]] + [".join(ran))
        o.append("capo = _cuerpo | intersect(_pcapo)%s | %s | smooth(38)" % (" | cut(box(3,6,2, at=(0,0,-0.4)) | intersect(_ran))" if False else "", CAR))
        if ran:
            # rejillas: láminas negras casi a ras
            o.append("ranuras = _cuerpo | move(0,0,0.006) | intersect(_ran) | mat(\"trim\", color=(0.004,0.004,0.005), roughness=0.8)")
        if kit["toma"] == "prominente":
            lm = c0 * .62 + c1 * .38; zc = float(alto(lm))
            o.append("toma = extrude2d(fillet2d([(%g,%g,0.01),(%g,%g,0.03),(%g,%g,0.12),(%g,%g,0.01)], segs=5), -0.27, 0.27, plane=\"yz\") | bevel(sharp, 0.02, segs=2) | %s | smooth(40)" % (-(lm + .30), zc - .16, -(lm + .27), zc + .055, -(lm - .02), zc + .085, -(lm - .42), zc - .06, CAR))
            o.append("toma_boca = box(0.44, 0.02, 0.055, at=(0,%g,%g)) | mat(\"trim\", color=(0.004,0.004,0.005), roughness=0.8)" % (-(lm + .285), zc + .012))
    o.append("carroceria = %s | mat(\"paint\", color=(0.6,0.02,0.02), metallic=0.7, roughness=0.25) | smooth(38)" % corta)
    o.append("faros = _cuerpo | intersect(_faro) | mat(\"lens\", color=(0.05,0.055,0.065), metallic=0.4, roughness=0.05) | smooth(38)")
    o.append("pilotos = _cuerpo | intersect(_piloto) | mat(\"tail\", color=(0.5,0.01,0.01), roughness=0.12, emissive=(1.0,0.03,0.02)) | smooth(38)")
    o.append("cristal = _dentro | mat(\"glass\", color=(0.01,0.014,0.02), metallic=0.5, roughness=0.04) | smooth(38)")
    o.append("_vent = union([%s])" % ",".join("extrude2d(fillet2d(%s, r=0.03, segs=3), -1.2, 1.2, plane=\"yz\")" % ("[" + ",".join("(%g,%g)" % (-l, z) for l, z in v) + "]") for v in c["ventanas"]))
    a, b = c["parabrisas"]; d, e = c["luneta"]
    gb = lambda l: float(base(l)); gt = lambda l: gb(l) - .52 * max(0, float(techo(l)) - .92)
    o.append("_luna = extrude2d([(-%g,%g),(%g,%g),(%g,%g),(-%g,%g)], 0.8, 1.7) | add(extrude2d([(-%g,%g),(%g,%g),(%g,%g),(-%g,%g)], 0.8, 1.7))" % (
        gt(a) - .07, -a, gt(a) - .07, -a, gt(b) - .09, -b, gt(b) - .09, -b, gt(d) - (.06 if taxi else .09), -d, gt(d) - (.06 if taxi else .09), -d, gt(e) - (.05 if taxi else .08), -e, gt(e) - (.05 if taxi else .08), -e))
    o.append("techo = _fuera | cut(_vent) | cut(_luna) | mat(\"paint\", color=(0.6,0.02,0.02), metallic=0.7, roughness=0.25) | smooth(38)")
    N = "mat(\"trim\", color=(0.012,0.012,0.014), metallic=0.1, roughness=0.5)"
    o.append("banda = _cuerpo | intersect(_banda) | mat(\"trim\", color=(0.012,0.012,0.014), metallic=0.1, roughness=0.5)")
    o.append("junta = box(%g, 0.012, 0.014, at=(0,%g,0.52)) | %s" % (2 * float(ancho(L0)) - .10, -L0 + .002, N))
    o.append("pasos = _cuerpo | intersect(_arcos2) | cut(_arcos) | %s" % N)
    o.append("fondo = union([box(1.2, 0.05, 0.22, at=(0,%g,%g)), %s]) | %s" % (-(L1 - .12), zb + .1, "" if kit else "box(0.34, 0.05, 0.2, at=(0.68,%g,%g)), box(0.34, 0.05, 0.2, at=(-0.68,%g,%g))" % (-(L1 - .45), zb + .11, -(L1 - .45), zb + .11), N))
    if kit:
        o.append("intercooler = union([box(0.80, 0.03, 0.011, at=(0,%g,%g+i*0.021)) for i in range(8)] + [box(0.03,0.05,0.18, at=(s*0.40,%g,%g)) for s in [-1,1]]) | mat(\"chrome\", color=(0.55,0.57,0.6), metallic=0.9, roughness=0.3)" % (-(L1 - .07), zb + .062, -(L1 - .075), zb + .135))
    else:
        o.append("lamas = union([box(0.9, 0.02, 0.010, at=(0,%g,z)) for z in [%g,%g,%g]]) | %s" % (-(L1 - .06), zb + .065, zb + .095, zb + .125, N))
    wl = float(ancho(0))
    zs = float(bajo(0))
    o.append("faldon = union([box(0.10, %g, 0.07, at=(s*%g, %g, %g)) for s in [-1,1]]) | %s" % (ej[0] - ej[1] - 2 * R - .16, wl * .82 + .06, -(ej[0] + ej[1]) / 2, zs + .01, N))
    o.append("labio = extrude2d(fillet2d([(-0.55,%g,0.2),(0.55,%g,0.2),(0.86,%g,0.05),(-0.86,%g,0.05)], segs=5), %g, %g) | %s" % (-(L1 + .045), -(L1 + .045), -(L1 - .45), -(L1 - .45), zb - .055, zb - .03, N))
    if kit:
        # aletines sobre los pasos de rueda, faldón marcado y aletas delanteras
        o.append("_gordo = loft(%s) | rot(90,0,0)" % lista(gordo))
        an = ["cyl(%g, 0.30, segs=44, axis=x, at=(s*%g,%g,%g))" % (R + .115, float(ancho(e)) + .02, -e, R + .01) for e in ej]
        o.append("aletines = _gordo | intersect(union([%s for s in [-1,1]])) | cut(union([cyl(%g, 0.9, segs=44, axis=x, at=(s*1.0,y,%g)) for s in [-1,1] for y in [%g,%g]])) | mat(\"paint\", color=(0.6,0.02,0.02), metallic=0.7, roughness=0.25) | smooth(45)" % (" for s in [-1,1]] + [".join(an), R + .062, R + .01, -ej[0], -ej[1]))
        lf = ej[0] - ej[1] - 2 * R - .22
        o.append("faldon_alto = union([extrude2d(fillet2d([(%g,0.17,0.02),(%g,0.17,0.02),(%g,0.33,0.02),(%g,0.24,0.02)]), -0.055, 0.055, plane=\"yz\") | move(s*%g,0,0) for s in [-1,1]]) | mat(\"paint\", color=(0.6,0.02,0.02), metallic=0.7, roughness=0.25)" % (-(ej[0] - R - .11), -(ej[1] + R + .11), -(ej[1] + R + .12), -(ej[0] - R - .13), wl * .985))
        if kit.get("canards"):
            xc = float(ancho(L1 - .34)); o.append("canards = union([box(0.12,0.30,0.012, at=(s*%g,%g,z), rot=(s*0+9,0,s*-16)) for s in [-1,1] for z in [0.30,0.39]]) | %s" % (xc - .005, -(L1 - .36), CAR))
        if kit.get("techo"):
            lt = (max(c["techo"]) * .30 + min(c["techo"]) * .14); zt2 = max(c["techo"].values())
            lt = [k for k, v_ in c["techo"].items() if v_ == zt2][0] + .12
            o.append("toma_techo = extrude2d(fillet2d([(%g,%g,0.01),(%g,%g,0.03),(%g,%g,0.10),(%g,%g,0.01)], segs=5), -0.20, 0.20, plane=\"yz\") | bevel(sharp, 0.018, segs=2) | %s | smooth(40)" % (-(lt + .16), zt2 - .06, -(lt + .13), zt2 + .062, -(lt - .10), zt2 + .066, -(lt - .42), zt2 - .05, CAR))
    o.append("difusor = union([box(1.3,0.16,0.16, at=(0,%g,0.29))] + [box(0.02,0.2,0.15, at=(x,%g,0.26)) for x in [-0.45,-0.15,0.15,0.45]]) | %s" % (-L0 - .08, -L0 - .05, N))
    o.append("matricula = box(0.50,0.02,0.11, at=(0,%g,%g)) | mat(\"plate\", color=(0.7,0.7,0.68), roughness=0.5)" % (-L0 + .006, zt - .17))
    zr = float(alto(.62)) + .07
    o.append("espejos = union([ellipsoid(0.085,0.055,0.055, segs=%d, at=(s*%g,%g,%g)) for s in [-1,1]]) | mat(\"paint\", color=(0.6,0.02,0.02), metallic=0.7, roughness=0.25)" % (16 if hi else 8, float(ancho(.62)) - .03, -.62, zr))
    o.append("soportes = union([box(0.2,0.04,0.025, at=(s*%g,%g,%g)) for s in [-1,1]]) | %s" % (float(ancho(.62)) - .13, -.62, zr - .03, N))
    xe = .52 if hi else .45
    esc = kit.get("escape", "doble" if hi else "")
    if esc == "gordo":
        cu = "[pipe(0.085,0.070,0.24, segs=28, at=(s*0.50,%g,0.285), rot=(86,0,0)) for s in [-1,1]]" % (-L0 + .06)
    elif esc == "lateral":
        cu = "[pipe(0.045,0.036,0.20, segs=20, at=(s*%g,%g+q,0.20), rot=(0,90,0)) for s in [-1,1] for q in [0,0.11]]" % (wl - .01, -(ej[1] + R + .34))
    else:
        cu = "[pipe(0.058,0.046,0.16, segs=%d, at=(s*x,%g,0.285), rot=(90,0,0)) for s in [-1,1] for x in [%s]]" % (24 if hi else 10, -L0 + .03, "0.455,0.585" if hi else "0.45")
    if not taxi:
        o.append("escapes = union(%s) | mat(\"chrome\", color=(0.75,0.77,0.8), metallic=1.0, roughness=0.12)" % cu)
    zn = zf + .012
    LL = {"rasgado": [(.50, zn - .008), (.68, zn + .02)], "recto": [(.52, zn - .07), (.70, zn - .07)], "redondo": [(.60, zn - .07)], "oval": [(.60, zn - .03)], "visera": [(.52, zn - .055), (.71, zn - .04)], "gota": [(.62, zn - .035), (.75, zn + .03)], "fino": [(.46, zn - .065), (.58, zn - .055), (.70, zn - .04)],
          "triple": [(.57, zn - .055), (.70, zn - .015), (.80, zn + .01)], "cuadro": [(.56, zn - .08), (.74, zn - .08)]}[c["faro"]] if hi else [(.58, zn)]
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
    # rueda suelta, centrada en el origen; +X es la cara exterior
    s = 36 if hi else 12 if mini else 18; ri = R * .73
    o.append("rueda_goma = pipe(%g,%g,0.235, segs=%d) | bevel(outer_rim, 0.03, segs=2) | rot(0,90,0) | mat(\"tyre\", color=(0.012,0.012,0.013), roughness=0.9) | smooth(42)" % (R, ri, s))
    o.append("_aro = pipe(%g,%g,0.225, segs=%d) | rot(0,90,0)" % (ri + .004, ri - .022, s))
    n = c["hebras"]; est = kit.get("llanta")
    RIM = "mat(\"rim\", color=(0.55,0.57,0.62), metallic=1.0, roughness=0.22) | smooth(35)"
    if est:
        ri2 = ri - .035          # garganta profunda: los radios quedan hundidos tras un labio pulido
        rad = {"cinco": ("box(0.040,0.075,%g, at=(0.050,0,%g), rot=(0,9,0))" % (ri2 - .01, ri2 / 2 + .01), 5), "siete": ("box(0.036,0.050,%g, at=(0.050,0,%g), rot=(0,9,0))" % (ri2 - .01, ri2 / 2 + .01), 7),
               "diez": ("box(0.032,0.027,%g, at=(0.050,0,%g), rot=(0,9,0))" % (ri2 - .01, ri2 / 2 + .01), 10),
               "doble": ("box(0.032,0.022,%g, at=(0.050,0.022,%g), rot=(0,9,0)) | add(box(0.032,0.022,%g, at=(0.050,-0.022,%g), rot=(0,9,0)))" % (ri2 - .01, ri2 / 2 + .01, ri2 - .01, ri2 / 2 + .01), 6),
               "malla": ("box(0.026,0.016,%g, at=(0.050,0.028,%g), rot=(13,7,0)) | add(box(0.026,0.016,%g, at=(0.050,-0.028,%g), rot=(-13,7,0)))" % (ri2 - .02, ri2 / 2 + .02, ri2 - .02, ri2 / 2 + .02), 9)}[est]
        o.append("_radio = " + rad[0])
        o.append("rueda_llanta = pipe(%g,%g,0.20, segs=%d, at=(-0.02,0,0), rot=(0,90,0)) | add(_radio | radial(%d, axis=x)) | add(cyl(0.048,0.055, segs=20, axis=x, at=(0.045,0,0))) | %s" % (ri2 + .012, ri2 - .010, s, rad[1], RIM))
        o.append("rueda_labio = pipe(%g,%g,0.070, segs=%d, at=(0.083,0,0), rot=(0,90,0)) | bevel(sharp, 0.008) | mat(\"chrome\", color=(0.8,0.82,0.85), metallic=1.0, roughness=0.1) | smooth(40)" % (ri + .004, ri2 + .004, s))
    else:
        o.append("_radio = box(0.035,0.030,%g, at=(0.072,0,%g), rot=(0,6,0))" % (ri - .02, ri / 2 + .005))
        o.append("rueda_llanta = _aro | add(_radio | radial(%d, axis=x)) | add(cyl(0.05,0.07, segs=%d, axis=x, at=(0.07,0,0))) | %s" % (n, 20 if hi else 8, RIM))
    if hi:
        o.append("rueda_disco = cyl(0.17,0.022, segs=32, axis=x, at=(0.0,0,0)) | mat(\"disc\", color=(0.3,0.3,0.32), metallic=1.0, roughness=0.35)")
        o.append("pinza = box(0.055,0.09,0.15, at=(0.028,0.14,0)) | bevel(sharp,0.01) | mat(\"caliper\", color=(0.9,0.55,0.0), metallic=0.2, roughness=0.35)")
    if taxi:
        # franja azul en las puertas delanteras, de arriba delante a abajo detrás, y el letrero del techo
        AZ = "mat(\"azul\", color=(0.10,0.34,0.76))"; l0, l1 = c["puertas"][0]; z1, z0 = float(alto((l0 + l1) / 2)) - .10, float(bajo(0)) + .16; an = .17
        o.append("_franja = extrude2d(%s, -1.3, 1.3, plane=\"yz\")" % lat([(l0 - .06, z1), (l0 - .06 - an, z1), (l1 + .10, z0), (l1 + .10 + an, z0)]))
        for s_ in (1, -1):
            o.append("franja%d = _cuerpo | intersect(_franja) | intersect(box(1.3,9,3, at=(%g,0,1))) | move(%g,0,0) | %s" % (s_ + 1, s_ * .95, s_ * .012, AZ))
            lx = l1 - .40; zx = float(bajo(lx)) + (float(alto(lx)) - float(bajo(lx))) * .56
            o.append("rotulo%d = text3d(\"TAXI\", height=0.11, depth=0.01) | rot(90,0,%d) | move(%g,%g,%g) | %s" % (s_ + 1, 90 * s_, s_ * (float(ancho(lx)) + .004), -lx, zx, AZ))
        # zaga: hueco de la matrícula, tirador, juntas del portón, defensa negra con catadióptricos, tercera luz y visera sobre la luneta
        yl = -L0; za = float(ancho(L0)); lr = c["luneta"][0]; zl = float(techo(lr))
        o.append("zaga_negra = union([box(0.66,0.016,0.17, at=(0,%g,%g)), box(%g,0.05,0.15, at=(0,%g,0.33)), box(%g,0.014,0.010, at=(0,%g,%g))] + [box(0.010,0.014,%g, at=(s*%g,%g,%g)) for s in [-1,1]]) | %s" % (yl + .001, zt - .17, 2 * za - .16, yl - .004, 1.30, yl + .004, zt - .285, .24, .655, yl + .003, zt - .165, N))
        o.append("tirador = box(0.40,0.022,0.022, at=(0,%g,%g)) | mat(\"chrome\", color=(0.75,0.77,0.8), metallic=1.0, roughness=0.12)" % (yl + .010, zt - .070))
        o.append("catadioptricos = union([box(0.20,0.02,0.035, at=(s*%g,%g,0.45)) for s in [-1,1]] + [box(0.26,0.02,0.022, at=(0,%g,%g))]) | mat(\"tail\", color=(0.5,0.01,0.01), roughness=0.12, emissive=(1.0,0.03,0.02))" % (za - .22, yl + .004, -lr + .115, zl - .012))
        o.append("visera = box(%g,0.20,0.026, at=(0,%g,%g), rot=(-7,0,0)) | bevel(sharp,0.008) | mat(\"paint\", color=(0.6,0.02,0.02), metallic=0.7, roughness=0.25)" % (2 * (gt(lr) - .05), -lr - .03, zl - .006))
        lt = max(c["techo"], key=c["techo"].get); zt3 = max(c["techo"].values())
        o.append("letrero = box(0.44,0.13,0.15, at=(0,%g,%g)) | mat(\"caja\", color=(0.03,0.03,0.03))" % (-lt, zt3 + .075))
        o.append("letras = [text3d(\"TAXI\", height=0.10, depth=0.012) | rot(90,0,0) | move(-0.03,%g,%g), text3d(\"TAXI\", height=0.10, depth=0.012) | rot(90,0,180) | move(0.03,%g,%g)] | mat(\"led\", color=(1.0,0.55,0.08))" % (-lt - .068, zt3 + .075, -lt + .068, zt3 + .075))
        o.append("libre = [box(0.06,0.01,0.10, at=(s*0.18,%g+s*-0.068,%g)) for s in [-1,1]] | mat(\"led\", color=(0.05,0.95,0.20))" % (-lt, zt3 + .075))
    if mini:
        # de lejos y quieto no hacen falta los detalles pequeños
        fuera = ("lamas", "soportes", "escapes", "difusor", "nucleos", "fondo", "junta ", "faldon", "labio", "espejos", "banda", "matricula")
        o = [q.replace("segs=20, axis=x, at=(s*0.92", "segs=12, axis=x, at=(s*0.92") for q in o if not q.startswith(fuera)]
        k = next(i for i, q in enumerate(o) if q.startswith("rueda_goma")); o[k] = "rueda_goma = cyl(%g,0.225, segs=12, axis=x) | mat(\"tyre\", color=(0.012,0.012,0.013), roughness=0.9) | smooth(42)" % R
        k = next(i for i, q in enumerate(o) if q.startswith("rueda_llanta")); o[k] = "rueda_llanta = cyl(%g,0.02, segs=%d, axis=x, at=(0.112,0,0)) | %s" % (ri * .92, s, RIM)
    return "\n".join(o) + "\n"


if __name__ == "__main__":
    if sys.argv[1] == "ejes":
        c = COCHES[TRAFICO.get(sys.argv[2], sys.argv[2])]
        print(c["ejes"][0], c["ejes"][1], c["rueda"], round(float(f(c["ancho"])(c["ejes"][0])) - .115, 3))
    else:
        open(sys.argv[2], "w").write(hacer(sys.argv[1]))
