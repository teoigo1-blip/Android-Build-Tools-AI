"""Doce coches de tuning de diseño propio. Cada uno se define por unas pocas medidas y un kit; perfil() saca las curvas.

Medidas en metros. L = largo (morro positivo). Ninguna copia un modelo comercial ni lleva marcas.
"""
from scipy.interpolate import PchipInterpolator as P


def perfil(L1, L0, hn, hc, hd, hr, La, Lf, Lr, Lc, w, ej, R, Lb, wn=.60, wz=.82, wb=.075, faro="recto", puertas=2, suelo=.15, rejilla=None, cab=.80, **kit):
    """hn/hc/hd/hr: alto de morro, base del parabrisas, maletero y techo. La, Lf, Lr, Lc: pie y cima del parabrisas, cima y pie de la luneta. Lb: montante central."""
    hf = max(hc - .05, 2 * R + .135); hz = max(hd - .015, 2 * R + .16)
    alto = {L0: hd - .06, L0 + .16: hd, ej[1]: max(hz, hd), (Lb + La) / 2 - .35: hc + .012, La + .04: hc, ej[0]: hf, (ej[0] + L1 - .34) / 2: (hf * .55 + (hn + .09) * .45), L1 - .34: hn + .075, L1 - .13: hn, L1: hn - .115}
    bajo = {L0: suelo + .18, L0 + .3: suelo + .07, ej[1]: suelo, ej[0]: suelo, L1 - .25: suelo, L1: suelo + .015}
    ancho = {L0: w * wz, L0 + .24: w * .945, ej[1]: w, (ej[0] + ej[1]) / 2 - .1: w * .93, (ej[0] + ej[1]) / 2 + .5: w * .925, ej[0]: w * .985, L1 - .40: w * .905, L1 - .14: w * (wn + .13), L1: w * wn}
    m = (Lf + Lr) / 2
    techo = {La: hc - .015, La - .16: hc + .085, Lf + .16: hr - .085, Lf: hr - .03, m: hr, Lr: hr - .035}
    n = 3
    for k in range(1, n + 1):                       # caída de la luneta, algo convexa
        t = k / n; techo[Lr + (Lc - Lr) * t] = (hr - .035) + (hd - .012 - hr + .035) * (t ** 1.25)
    g = w * cab
    base = {La: g - wb, (La + Lf) / 2: g - .015, m: g, Lr: g - .03, Lc: g - .15}
    r = P(sorted(techo), [techo[q] for q in sorted(techo)]); z0 = hc + .045

    def lateral(a, b, pie):
        """Ventana entre a (delante) y b (detrás), siguiendo la línea de techo."""
        arriba = [(a + (b - a) * t, float(r(a + (b - a) * t)) - .062) for t in (0, .25, .5, .75, 1)]
        arriba = [(l, z) for l, z in arriba if z > pie + .035]
        return [(arriba[0][0] + (.05 if a > Lb else 0), pie)] + arriba + [(arriba[-1][0] - (.03 if b < Lb else -.03), pie)]

    fin = Lc
    while float(r(fin)) - .062 < z0 + .075:
        fin += .02
    ini = La
    while float(r(ini)) - .062 < z0 + .05:
        ini -= .02
    ven = [lateral(ini, Lb, z0), lateral(Lb - .08, max(fin, Lr - .55) if puertas == 2 else fin, z0)]
    pu = [(La - .10, Lb + .02)] if puertas == 2 else [(La - .12, Lb + .02), (Lb + .02, max(ej[1] + R + .10, Lb - .82))]
    return dict(alto=alto, bajo=bajo, ancho=ancho, techo=techo, base=base, ejes=ej, rueda=R, n=11, puertas=pu, ventanas=ven, parabrisas=(La - .12, Lf + .10),
                luneta=(Lr - .06, Lc + .16), faro=faro, rejilla=rejilla, hebras=10, kit=dict(kit))


TUNING = {
    # cupé de tres volúmenes, capó largo y aristas vivas
    "ascua": perfil(2.30, -2.24, .74, .95, 1.03, 1.35, .98, .12, -.82, -1.52, .955, (1.42, -1.36), .345, -.50, caja=0.7, faro="visera", parrilla=(.30, .075, .01), llanta="malla", piloto="barras", toma="ranuras", escape="gordo"),
    # biplaza corto, techo en arco continuo
    "mamba": perfil(2.06, -2.02, .69, .93, .99, 1.30, .86, .08, -.55, -1.72, .965, (1.29, -1.27), .35, -.42, wn=.56, faro="gota", llanta="siete", piloto="gota", toma="ranuras", escape="doble"),
    # cupé de portón, morro bajo y fino
    "carmin": perfil(2.18, -2.06, .66, .91, 1.00, 1.31, .98, .16, -.72, -1.74, .93, (1.32, -1.26), .325, -.46, wn=.62, caja=0.3, faro="fino", parrilla=(.24, .035, .03), llanta="malla", piloto="barra", toma="ninguna", escape="gordo", canards=True),
    # cabina adelantada, muy ancho y bajo
    "mercurio": perfil(2.12, -2.22, .67, .92, 1.01, 1.27, 1.14, .30, -.62, -1.66, .985, (1.34, -1.36), .35, -.34, wn=.66, faro="triple", parrilla=(.16, .045, -.02), llanta="diez", piloto="barras", toma="rejilla", escape="doble", techo=True),
    # cupé pequeño de cabina retrasada
    "avispa": perfil(2.20, -1.92, .66, .92, .98, 1.27, .66, -.08, -.78, -1.52, .96, (1.36, -1.17), .345, -.62, wn=.58, wz=.86, faro="gota", llanta="diez", piloto="redondo", toma="ranuras", escape="gordo", canards=True, techo=True),
    # gran turismo musculoso de zaga redondeada
    "cobre": perfil(2.32, -2.16, .70, .95, 1.02, 1.33, .84, .02, -.86, -1.78, .985, (1.44, -1.30), .36, -.58, wn=.57, wz=.78, faro="oval", parrilla=(.20, .04, -.05), llanta="doble", piloto="redondo", toma="rejilla", escape="doble", canards=True),
    # familiar de tres puertas
    "cobalto": perfil(2.18, -2.18, .73, .96, 1.05, 1.40, 1.02, .22, -1.55, -2.02, .945, (1.36, -1.34), .34, -.44, caja=0.4, faro="visera", parrilla=(.26, .085, .015), llanta="siete", piloto="alto", toma="prominente", escape="doble"),
    # americano propio: morro vertical, hombros altos
    "forja": perfil(2.40, -2.32, .87, 1.03, 1.08, 1.38, .82, .06, -.80, -1.58, .99, (1.48, -1.40), .365, -.54, wn=.80, wz=.88, caja=0.8, faro="cuadro", parrilla=(.40, .15, -.03), llanta="cinco", piloto="barras", toma="prominente", escape="gordo"),
    # berlina ancha de cuatro puertas
    "granate": perfil(2.26, -2.26, .74, .99, 1.07, 1.43, 1.10, .24, -.92, -1.66, .945, (1.38, -1.34), .34, -.14, caja=0.45, faro="fino", parrilla=(.24, .11, 0), llanta="diez", piloto="barra", toma="rejilla", escape="doble", puertas=4, canards=True),
    # cupé cuadrado y ligero, años ochenta
    "papel": perfil(2.08, -2.06, .74, .94, 1.01, 1.34, .90, .24, -.78, -1.30, .885, (1.26, -1.22), .315, -.44, wn=.78, wz=.90, caja=1, faro="cuadro", parrilla=(.40, .10, 0), llanta="malla", piloto="alto", toma="ranuras", escape="gordo"),
    # fastback largo y bajo
    "indigo": perfil(2.30, -2.20, .66, .91, .97, 1.26, .92, .06, -.56, -1.92, .955, (1.40, -1.34), .34, -.48, wn=.62, faro="triple", parrilla=(.36, .04, .02), llanta="malla", piloto="barra", toma="ninguna", escape="doble", canards=True),
    # compacto alto de cinco puertas
    "grillo": perfil(1.96, -1.90, .78, 1.00, 1.08, 1.47, 1.02, .30, -1.18, -1.66, .92, (1.23, -1.21), .335, -.10, wn=.70, wz=.84, faro="oval", parrilla=(.36, .055, .01), llanta="cinco", piloto="alto", toma="ranuras", escape="lateral", puertas=4),
}

# Coches patrulla: carrocerías propias, sin preparar. Un compacto deportivo de cinco puertas y un todocamino con caída de cupé.
PATRULLAS = {
    "patrulla": perfil(2.18, -2.18, .71, .97, 1.08, 1.43, 1.06, .20, -1.20, -1.98, .925, (1.36, -1.32), .335, -.16, wn=.66, wz=.84, faro="fino", puertas=4, rejilla=(.42, .19, -.02)),
    "patrulla_todo": perfil(2.20, -2.22, .84, 1.10, 1.18, 1.56, 1.06, .18, -1.05, -2.00, .945, (1.36, -1.34), .365, -.16, wn=.70, wz=.86, faro="triple", puertas=4, suelo=.24, rejilla=(.40, .24, -.03)),
}
# taxis: dos siluetas corrientes de cinco puertas (carrocería de tráfico, pocos triángulos)
TAXIS = {
    "taxi_cinco": perfil(2.20, -2.16, .74, .99, 1.12, 1.50, 1.22, .22, -1.18, -2.06, .895, (1.38, -1.30), .325, -.14, wn=.64, wz=.90, cab=.845, faro="gota", puertas=4, rejilla=(.40, .12, -.03)),
    "taxi_mono": perfil(2.20, -2.24, .82, 1.07, 1.14, 1.64, 1.36, .36, -1.62, -2.18, .91, (1.38, -1.36), .335, -.12, wn=.66, wz=.93, cab=.855, faro="visera", puertas=4, rejilla=(.42, .15, -.03)),
}
