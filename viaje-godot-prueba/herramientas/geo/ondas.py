"""Coordina los semáforos: los que se siguen en una misma calle se abren de forma que quien sale de uno en verde encuentre abierto el siguiente.

Uso suelto, para medir una lista ya hecha: python ondas.py extras.json
Ciclo de 40 s: la calle principal de cada cruce tiene 22 s de verde y la que la corta 12. Mismos números en world/semaforos.gd y rendering/semaforo.gdshader.
"""
import json, math, sys
from collections import defaultdict
import numpy as np

CICLO, VERDE, ABRE = 40, (22.0, 12.0), (0.0, 25.5)
PASO = 10.0


def sobran(l):
    """Los que quedan al otro lado del cruce para quien ya lo ha pasado: allí no hay que parar otra vez."""
    gr = defaultdict(list); fuera = set()
    for k, s in enumerate(l):
        gr[s[6]].append(k)
    for g in gr.values():
        for k in g:
            for j in g:
                if j != k and j not in fuera and l[k][2] * l[j][2] + l[k][3] * l[j][3] > .8:
                    dx, dz = l[k][0] - l[j][0], l[k][1] - l[j][1]; a = dx * l[j][2] + dz * l[j][3]; b = abs(dx * l[j][3] - dz * l[j][2])
                    if 7 < a < 60 and b < max(l[k][4], l[j][4]) + 2:
                        fuera.add(k)
    return fuera


def seguidos(l, nom, lejos=420.0):
    """[(a, b, metros)]: b es el próximo semáforo que ve quien pasa por a siguiendo la calle."""
    cu = defaultdict(list); out = []
    for k, s in enumerate(l):
        cu[(int(s[0] // 200), int(s[1] // 200))].append(k)
    for a, s in enumerate(l):
        mejor = None; c = (int(s[0] // 200), int(s[1] // 200))
        for i in range(-3, 4):
            for j in range(-3, 4):
                for b in cu.get((c[0] + i, c[1] + j), ()):
                    t = l[b]
                    if t[6] == s[6]:
                        continue
                    dx, dz = t[0] - s[0], t[1] - s[1]; d = math.hypot(dx, dz); al = dx * s[2] + dz * s[3]; la = abs(dx * s[3] - dz * s[2]); mismo = nom[a] != "" and nom[a] == nom[b]
                    if 8 < al and d < lejos and s[2] * t[2] + s[3] * t[3] > (.5 if mismo else .85) and la < (.6 if mismo else .12) * al + 5 and abs(s[8] - t[8]) < 4 + d * .1 and (mejor is None or d < mejor[2]):
                        mejor = (a, b, d)
        if mejor:
            out.append(mejor)
    return out


def tabla():
    """Parte de quien sale de un semáforo en verde que encuentra abierto el siguiente, según fases, distancia y desfase."""
    T = np.zeros((2, 2, 43, CICLO))
    for pa in (0, 1):
        t = np.arange(.5, VERDE[pa], 1.0); peso = np.where(t < 3, 4.0, 1.0)      # quien estaba parado en el rojo cuenta más
        for d in range(43):
            viaje = d * PASO / 12.0 + np.where(t < 3, 2.5, .8)
            for pb in (0, 1):
                for o in range(CICLO):
                    u = (ABRE[pa] + t + viaje - o - ABRE[pb]) % CICLO; T[pa, pb, d, o] = (peso * (u < VERDE[pb] + .6)).sum() / peso.sum()
    return T


def coordina(l, nom, cla):
    """Devuelve la lista sin los que sobran, con la fase 0 en la calle principal de cada cruce y el segundo del ciclo en que se abre cada uno al final."""
    q = sobran(l); k_ = [k for k in range(len(l)) if k not in q]; l = [list(l[k]) for k in k_]; nom = [nom[k] for k in k_]; cla = [cla[k] for k in k_]; gr = defaultdict(list)
    for k, s in enumerate(l):
        gr[s[6]].append(k)
    for g in gr.values():
        p = min(g, key=lambda k: (cla[k], -sum(1 for j in g if abs(l[j][2] * l[k][2] + l[j][3] * l[k][3]) > .7), -l[k][4]))
        for k in g:
            l[k][5] = 0 if abs(l[k][2] * l[p][2] + l[k][3] * l[p][3]) > .7 else 1
    T = tabla(); seg = seguidos(l, nom); ve = defaultdict(list)
    for a, b, d in seg:
        h = min(int(d / PASO + .5), 42); w = (4 if cla[a] <= 2 else 3 if cla[a] == 3 else 1.5) * (1 + 120 / (d + 40))
        ve[l[a][6]].append((1, l[b][6], T[l[a][5], l[b][5], h], w)); ve[l[b][6]].append((0, l[a][6], T[l[a][5], l[b][5], h], w))
    off = {g: 0 for g in gr}; o = np.arange(CICLO)

    def coste(g, sin=None):
        s = np.zeros(CICLO)
        for sale, v, t, w in ve[g]:
            if sin is None or v in sin:
                s += w * (t[(off[v] - o) % CICLO] if sale else t[(o - off[v]) % CICLO])
        return s
    # de las avenidas hacia fuera; luego cada cruce busca su mejor momento hasta que nadie mejora
    hecho = set()
    for r in sorted(gr, key=lambda g: -sum(e[3] for e in ve[g])):
        cola = [] if r in hecho else [r]
        while cola:
            g = max(cola, key=lambda g: sum(e[3] for e in ve[g] if e[1] in hecho)); cola.remove(g)
            if g in hecho:
                continue
            off[g] = int(np.argmax(coste(g, hecho))) if hecho & {e[1] for e in ve[g]} else 0; hecho.add(g); cola += [e[1] for e in ve[g] if e[1] not in hecho and e[1] not in cola]
    for _ in range(60):
        n = 0
        for g in gr:
            s = coste(g); m = int(np.argmax(s))
            if s[m] > s[off[g]] + 1e-6:
                off[g] = m; n += 1
        if not n:
            break
    for s in l:
        s.append(round((off[s[6]] + ABRE[s[5]]) % CICLO, 1))
    return l, len(q), seg


def verde(s, t):
    return (t - s[9]) % CICLO < VERDE[s[5]]


def medir(l, seg, lejos=250.0):
    """De los que arrancan al ponerse verde un semáforo, cuántos encuentran en verde el siguiente."""
    b = [verde(l[b], l[a][9] + 1 + d / 12.0 + 2.5) for a, b, d in seg if d < lejos]; c = [verde(l[b], l[a][9] + 1 + d / 12.0 + 2.5) for a, b, d in seg if d <= 120]
    return sum(b) / max(len(b), 1), sum(c) / max(len(c), 1), len(b), len(c)


if __name__ == "__main__":
    l = json.load(open(sys.argv[1]))["semaforos"]; l9 = [s[:9] for s in l]; seg = seguidos(l9, [""] * len(l)); viejo = lambda s, t: (t + s[6] * 3.7 - s[5] * 13) % 26 < 9.5
    for lejos in (120, 250):
        v = [viejo(l[b], -l[a][6] * 3.7 + l[a][5] * 13 + 1 + d / 12 + 2.5) for a, b, d in seg if d < lejos]; print("antes, hasta", lejos, "m:", round(sum(v) / len(v), 2), "de", len(v))
    n, q, seg = coordina(l9, [""] * len(l), [3] * len(l)); print("quitados", q, "ahora (250 m, 120 m, pares)", [round(float(u), 2) for u in medir(n, seg)])
    d2 = sum(1 for a, b, d in seg if any(l2[0] == b and l2[1] != a and n[l2[1]][6] == n[a][6] for l2 in seg)); print("pares en doble sentido", d2)
