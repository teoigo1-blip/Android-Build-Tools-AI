"""Provincia de Málaga: celdas de 200 m agrupadas en paquetes por zona, con relieve del IGN y calles de OpenStreetMap.

Uso: python provincia.py datos.pkl salida/ [zona]
Coordenadas: metros, x = este, z = sur, origen en la Alameda de Málaga; y = metros sobre el mar.
Todo lo que toca el suelo sigue una malla de alturas de 10 m, con cuadros de 2,5 m donde hace falta para que la calzada vaya llana de lado a lado; los puentes y túneles llevan altura propia.
"""
import gc, hashlib, heapq, json, math, os, pickle, random, struct, sys, time, zlib
from collections import defaultdict
from multiprocessing import Pool

import mapbox_earcut, networkx as nx, numpy as np, shapely
import ondas
from PIL import Image, ImageDraw
from scipy import ndimage, sparse
from scipy.sparse.linalg import cg, splu
from scipy.spatial import cKDTree
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import polygonize, transform, unary_union

LAT0, LON0 = 36.7180, -4.4215
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 110540
CELDA, TEX, G = 200.0, 128, 10.0            # celda, textura y paso de la malla de alturas
NG = int(CELDA / G)
SUB = 4                                     # junto a las calles, cada cuadro de 10 m se parte en 4 x 4 (2,5 m)
TESELA = 10                                 # celdas por lado en cada tarea
MARGEN = 70.0
VEL = {0: 100, 1: 60, 2: 80, 3: 60, 4: 50, 5: 30, 6: 20, 7: 20, 8: 30}
CARRILES = {0: 2, 1: 1, 2: 2, 3: 2, 4: 2, 5: 2, 6: 1, 7: 1, 8: 1}
MARGEN_FAROLA, MARGEN_ARBOL = 0.7, 1.0
GALIBO, RAMPA = 5.8, 0.055
ZONAS = {"capital": "Málaga capital", "costa": "Costa del Sol Occidental", "axarquia": "Axarquía", "guadalhorce": "Valle del Guadalhorce",
         "ronda": "Serranía de Ronda", "norte": "Antequera y norte"}
SUELO = -9999.0
T0 = time.time()


def log(*a):
    print(f"[{time.time() - T0:6.0f}s]", *a, flush=True)


def xz(q):
    return ((q[0] - LON0) * KX, (LAT0 - q[1]) * KZ)


def num(t, d):
    try:
        return float(str(t).split(";")[0].replace("m", "").strip())
    except (TypeError, ValueError):
        return d


def poligonos(g):
    if g is None or g.is_empty:
        return []
    if g.geom_type == "Polygon":
        return [g]
    return [p for h in getattr(g, "geoms", []) for p in poligonos(h)]


def lineas(g):
    if g is None or g.is_empty:
        return []
    if g.geom_type in ("LineString", "LinearRing"):
        return [g]
    return [p for h in getattr(g, "geoms", []) for p in lineas(h)]


def recortar(g, a, b, c, d):
    """clip_by_rect es rápido pero falla con anillos degenerados; entonces se usa la intersección normal."""
    try:
        return shapely.clip_by_rect(g, a, b, c, d)
    except shapely.errors.GEOSException:
        return shapely.make_valid(g).intersection(box(a, b, c, d))


def zona_de(x, z):
    lon, lat = x / KX + LON0, LAT0 - z / KZ
    if -4.53 <= lon <= -4.34 and lat < 36.765:
        return "capital"
    if lon > -4.44 and lat < 36.98:
        return "axarquia"
    if lon < -4.53 and lat < 36.66 + (lon + 4.53) * 0.22:
        return "costa"
    if lon < -4.95 and lat < 36.93:
        return "ronda"
    if lon <= -4.44 and lat < 36.93:
        return "guadalhorce"
    return "norte" if lat >= 36.93 else "guadalhorce"


# ================================================================ lectura
D = pickle.load(open(sys.argv[1], "rb")); SALIDA = sys.argv[2]; SOLO = sys.argv[3] if len(sys.argv) > 3 else None
S0, O0, PZ, ALT = D["mdt"]
ALT = ndimage.gaussian_filter(ALT, 1.0)


def mdt(x, z):
    x, z = np.asarray(x, float), np.asarray(z, float)
    f = (LAT0 - z / KZ - S0) / PZ - .5; c = (x / KX + LON0 - O0) / PZ - .5
    return ndimage.map_coordinates(ALT, [f, c], order=1, mode="nearest")


def relieve_fino(XY_, lisa=None):
    """Cota del MDT05 (LiDAR, 5 m) en cada punto; donde falta, la del MDT de 25 m."""
    z = mdt(XY_[:, 0], XY_[:, 1]); r = next((a for a in sys.argv if a.endswith("relieve.pkl") and os.path.exists(a)), None)
    if r is None:
        log("sin relieve de 5 m: se usa el de 25"); return z
    lo, la = XY_[:, 0] / KX + LON0, LAT0 - XY_[:, 1] / KZ; hecho = np.zeros(len(z), bool)
    for o, n, pa, pe, f_, c_, b in pickle.load(open(r, "rb")):
        c, f = (lo - o) / pa - .5, (la - n) / pe - .5; k = np.nonzero((c > 0) & (f > 0) & (c < c_ - 1.01) & (f < f_ - 1.01) & ~hecho)[0]
        if not len(k):
            continue
        u = np.cumsum(np.frombuffer(zlib.decompress(b), "<u2").reshape(f_, c_), axis=1, dtype="<u2"); i, j = f[k].astype(int), c[k].astype(int); q = [u[i + a, j + e] for a in (0, 1) for e in (0, 1)]; bien = np.min(q, axis=0) > 0
        a, e = f[k] - i, c[k] - j; v = ((q[0].astype(float) * (1 - e) + q[1] * e) * (1 - a) + (q[2].astype(float) * (1 - e) + q[3] * e) * a - 1) * .04
        bien &= np.abs(v - z[k]) < 60; z[k[bien]] = v[bien]; hecho[k[bien]] = True
    log("relieve de 5 m en", int(hecho.sum()), "de", len(z), "puntos"); return z


def tajo_de_ronda():
    """El MDT de 25 m redondea el Tajo y hunde los dos lados del Puente Nuevo: se rehacen las mesetas y el corte."""
    cx, cz = xz((-5.16588, 36.74072)); ux, uz = -.518, -.855
    nivel = float(max(mdt([cx + ux * 120], [cz + uz * 120])[0], mdt([cx - ux * 120], [cz - uz * 120])[0]))
    f0 = int((36.74072 - S0) / PZ); c0 = int((-5.16588 - O0) / PZ)
    for f in range(f0 - 8, f0 + 9):
        for c in range(c0 - 8, c0 + 9):
            x, z = ((c + .5) * PZ + O0 - LON0) * KX, (LAT0 - (f + .5) * PZ - S0) * KZ; a, b = (x - cx) * ux + (z - cz) * uz, abs((x - cx) * -uz + (z - cz) * ux)
            if abs(a) < 26 and b < 90:
                ALT[f, c] = min(ALT[f, c], nivel - 88)
            elif abs(a) < 130 and b < 34:
                ALT[f, c] = max(ALT[f, c], nivel - 1.5)
    log("Tajo de Ronda: meseta a", round(nivel, 1)); return cx, cz, ux, uz, nivel


TAJO = tajo_de_ronda()
limite = transform(lambda x, y: ((np.asarray(x) - LON0) * KX, (LAT0 - np.asarray(y)) * KZ), D["limite"]).buffer(0)
if SOLO:
    # recorte rápido para pruebas
    pass
MARCO = limite.buffer(1200).simplify(100); shapely.prepare(MARCO)
vias = []
# 7 = calle peatonal, tan ancha como dejen las fachadas; 8 = carril del campo, solo si sale de una carretera cercana
AC0 = STRtree([Polygon([xz(u) for u in c[0]]) for c in D["casas"] if len(c[0]) > 3]); PAV = STRtree([LineString([xz(u) for u in e[1]]) for e in D["vias"] if e[0] < 6 and len(e[1]) > 1])
ANCHO7 = []


def carriles_cercanos():
    """Carriles del campo a menos de 450 m del asfalto y unidos a él por otros carriles; lo que se aleja más se corta."""
    nx_ = nx.Graph(); out = []
    for k, p, n, t in D["vias"]:
        if k < 7:
            nx.add_path(nx_, n[:1] + n); continue
        q = [xz(u) for u in p]
        if k == 7:
            out.append((k, q, n, t)); nx.add_path(nx_, n); continue
        ok = np.zeros(len(q), bool); ok[np.unique(PAV.query(shapely.points(q), predicate="dwithin", distance=450.0)[0])] = True; a = 0
        while a < len(q):
            b = a
            while b < len(q) and ok[b]:
                b += 1
            if b - a > 1:
                out.append((k, q[a:b], n[a:b], t)); nx.add_path(nx_, n[a:b])
            a = b + 1
    asf_ = {m for k, _, n, _ in D["vias"] if k < 6 for m in n}; bien = set()
    for c in nx.connected_components(nx_):
        if not asf_.isdisjoint(c):
            bien |= c
    r = [e for e in out if e[2][0] in bien]; log("peatonales y carriles", len(out), "unidos a la red", len(r), "km de carril", round(sum(LineString(e[1]).length for e in r if e[0] == 8) / 1000)); return r


for k, p, n, t in [(k, [xz(q) for q in p], n, t) for k, p, n, t in D["vias"] if k < 7] + carriles_cercanos():
    if not MARCO.contains(Point(p[0])) and not MARCO.contains(Point(p[-1])):
        continue
    c = int(num(t.get("lanes"), CARRILES[k])) or 1
    uni = t.get("oneway") == "yes" or k == 0 or t.get("junction") == "roundabout"
    if t.get("oneway") == "-1":
        p.reverse(); n = n[::-1]; uni = True
    if uni and "lanes" not in t and k >= 4:
        c = 1
    c = min(c, 6)
    a = max(3.6 if c == 1 else c * 3.1, min(num(t.get("width"), c * 3.3), c * 4.0))
    if c == 1 and 2 <= k <= 6:          # un carril suelto: sitio para girar y, si es de doble sentido, para cruzarse
        a = max(a, (4.6 if uni else 5.4) if k < 6 else 4.0)
    if 2 <= k <= 6 and t.get("bridge") in (None, "no") and t.get("tunnel") in (None, "no"):
        # nunca más ancha que el hueco entre fachadas
        L_ = LineString(p); m_ = [L_.interpolate(s) for s in np.arange(min(4.0, L_.length / 2), L_.length, 6.0)]
        d_ = AC0.query_nearest(m_, return_distance=True, all_matches=False)[1] if len(AC0.geometries) else []
        d_ = d_[d_ > 1.2] if len(d_) else d_
        if len(d_) and np.percentile(d_, 8) * 2 - .9 < a:
            a = max(3.4, float(np.percentile(d_, 8)) * 2 - .9)
    if k == 0:
        a = c * 3.5 + 1.6
    elif k == 7:
        c = 1; ds = [float(AC0.query_nearest(Point((u[0] + w[0]) / 2, (u[1] + w[1]) / 2), return_distance=True)[1][0]) for u, w in zip(p, p[1:])]; w = 2 * float(np.percentile(ds, 25)); a = min(max(w - 3.0, 3.4), 7.0); ANCHO7.append((p, min(max(w, 5.0), 11.0)))
    elif k == 8:
        c = 1; a = 3.6
    q = [(p[0], n[0])]
    for u, m in zip(p[1:], n[1:]):
        if math.dist(u, q[-1][0]) > 0.3:
            q.append((u, m))
    if len(q) < 2:
        continue
    vias.append({"p": [u for u, _ in q], "n": [m for _, m in q], "a": a, "c": c, "u": uni, "k": k, "v": num(t.get("maxspeed"), VEL[k]), "nom": t.get("name") or t.get("ref") or "",
                 "puente": t.get("bridge") not in (None, "no"), "tunel": t.get("tunnel") not in (None, "no", "building_passage"), "capa": int(num(t.get("layer"), 0)), "rot": t.get("junction") == "roundabout", "dest": [u.strip() for u in (t.get("destination") or t.get("destination:street") or "").replace("|", ";").split(";") if u.strip()], "dref": (t.get("destination:ref") or "").split(";")[0].strip(), "ref": (t.get("ref") or "").split(";")[0].strip(), "sref": t.get("junction:ref") or "", "giros": t.get("turn:lanes") or t.get("turn:lanes:forward") or ""})
log(len(vias), "vías")


NID = [-50_000_000]


def partir(v, lin, huecos):
    """Corta una vía y deja como puente los tramos `huecos` (distancias a lo largo de ella)."""
    huecos = sorted(huecos); junta = [list(huecos[0])]; largo = lin.length; out = []
    for h in huecos[1:]:
        if h[0] < junta[-1][1] + 12:
            junta[-1][1] = max(junta[-1][1], h[1])
        else:
            junta.append(list(h))
    ac = [0.0]
    for a, b in zip(v["p"], v["p"][1:]):
        ac.append(ac[-1] + math.dist(a, b))
    cortes = []      # (distancia, empieza puente)
    for h in junta:
        cortes += [(max(h[0], 0.0), True), (min(h[1], largo), False)]
    pts = list(zip(ac, v["p"], v["n"])); tramo, arriba = [], False
    def cierra():
        if len(tramo) > 1:
            out.append({**v, "p": [q[0] for q in tramo], "n": [q[1] for q in tramo], "puente": arriba, "hecho": arriba})
    for d_, abre in cortes:
        while pts and pts[0][0] < d_ - .3:
            tramo.append(pts.pop(0)[1:])
        if pts and abs(pts[0][0] - d_) <= .3:
            nudo = pts.pop(0)[1:]
        else:
            q = lin.interpolate(d_); nudo = ((q.x, q.y), NID[0]); NID[0] -= 1
        tramo.append(nudo); cierra(); tramo = [nudo]; arriba = abre
    tramo += [q[1:] for q in pts]; cierra(); return out


def seno(l1, q, l2):
    """Seno del ángulo con que se cruzan dos líneas en q."""
    r = []
    for l in (l1, l2):
        s = l.project(q); a, b = l.interpolate(max(s - 2, 0)), l.interpolate(min(s + 2, l.length)); d = math.hypot(b.x - a.x, b.y - a.y) or 1; r.append(((b.x - a.x) / d, (b.y - a.y) / d))
    return abs(r[0][0] * r[1][1] - r[0][1] * r[1][0])


def encima(v, w):
    """1 si v pasa sobre w, -1 al revés, 0 si no se sabe (se decide por la altura)."""
    a, b = ((max(u["capa"], 1) if u["puente"] else u["capa"], u["puente"]) for u in (v, w))
    return (a > b) - (a < b)


AGUA_P = [q for c, p, *h in D["areas"] if c == "w" for q in poligonos(shapely.make_valid(Polygon([xz(u) for u in p], [[xz(u) for u in k] for k in (h[0] if h else []) if len(k) > 3]))) if q.area > 60]
SECOS = {(tuple(p[0]), len(p)) for p in D["secos"]}
CURSOS = [({"river": 12.0, "canal": 5.0, "stream": 3.0}.get(k, 1.6) if a <= 0 else min(a, 60.0), k, LineString([xz(u) for u in p])) for k, a, p, _ in D["cursos"]]; CURSOS = [c for c in CURSOS if c[2].length > 2 and MARCO.intersects(c[2])]
ARB_AG, ARB_CU = STRtree(AGUA_P or [Point(9e9, 9e9)]), STRtree([c[2] for c in CURSOS] or [Point(9e9, 9e9)])


def partir_pasos(vias):
    """Puentes que el mapa no marca: autovías sobre un paso inferior, calles con más capa que la de abajo, y calles que cruzan un río sin puente."""
    lin_ = [LineString(v["p"]) for v in vias]; arb = STRtree(lin_); nodos = [set(v["n"]) for v in vias]; sal = []; cu = defaultdict(int); suben = set()
    for j, w in enumerate(vias):
        if w["tunel"] and w["k"] < 8 and lin_[j].length < 320:
            enc = [i for i in arb.query(lin_[j], predicate="intersects") if i != j and vias[i]["k"] < 7 and not vias[i]["tunel"] and not nodos[i] & nodos[j]]
            if enc and all(vias[i]["k"] == 0 for i in enc):
                suben.add(j)
    for i, v in enumerate(vias):
        if v["puente"] or v["tunel"] or v["k"] > 6:
            sal.append(v); continue
        hu, l = [], lin_[i]
        for j in arb.query(l, predicate="intersects"):
            w = vias[j]
            if j == i or w["puente"] or w["k"] > 7 or not (j in suben and v["k"] == 0 or not w["tunel"] and (v["capa"] > w["capa"] or v["capa"] == w["capa"] and w["k"] == 0 and v["k"] > 0)):
                continue
            comun = [Point(p) for p, n in zip(v["p"], v["n"]) if n in nodos[j]]
            for q in shapely.get_parts(l.intersection(lin_[j])):
                q = q.centroid
                if any(q.distance(c) < 1.5 for c in comun):
                    continue
                s = l.project(q); m = (w["a"] / 2 + 4 + v["a"] / 2 * .6) / max(seno(l, q, lin_[j]), .35); hu.append([s - m, s + m]); cu["sobre calle"] += 1
        for j in ARB_CU.query(l, predicate="intersects"):
            a, k, c = CURSOS[j]
            if k in ("river", "canal"):
                for q in shapely.get_parts(l.intersection(c)):
                    q = q.centroid; s = l.project(q); m = (a / 2 + 4) / max(seno(l, q, c), .4); hu.append([s - m, s + m]); cu["sobre río"] += 1
        for j in ARB_AG.query(l, predicate="intersects"):
            for t in lineas(l.intersection(AGUA_P[j])):
                # de orilla a orilla; lo que sigue por dentro del cauce es un camino por el lecho
                s0, s1 = sorted((l.project(Point(t.coords[0])), l.project(Point(t.coords[-1]))))
                if 2 < t.length < 260 and (s0 > 1 or not AGUA_P[j].contains(Point(v["p"][0]))):
                    hu.append([s0 - 3, s1 + 3]); cu["sobre agua"] += 1
        sal += partir(v, l, hu) if hu else [v]
    for j in suben:
        vias[j]["tunel"] = False; vias[j]["capa"] = min(vias[j]["capa"], 0)
    log("puentes que el mapa no marca", dict(cu), "pasos bajo autovía", len(suben)); return sal


def estrechar_autovias():
    """Dos calzadas de autovía (o una y su ramal) no pueden pisarse: la mediana necesita su sitio."""
    idx_ = [i for i, v in enumerate(vias) if v["k"] <= 1]; ln = [LineString(vias[i]["p"]) for i in idx_]; arb = STRtree(ln or [Point(9e9, 9e9)]); nod = [set(vias[i]["n"]) for i in idx_]; cu = 0
    for a_, i in enumerate(idx_):
        v = vias[i]; L = ln[a_]
        if v["k"] != 0 or L.length < 20:
            continue
        ds = []
        for s in np.arange(10.0, L.length, 20.0):
            q = L.interpolate(s); d = [(ln[b_].distance(q), b_) for b_ in arb.query(q, predicate="dwithin", distance=16.0) if b_ != a_ and not nod[a_] & nod[b_] and vias[idx_[b_]]["k"] == 0 and vias[idx_[b_]]["capa"] == v["capa"]]
            if d:
                ds.append(min(d)[0])
        if len(ds) > 1:
            d = float(np.percentile(ds, 20)) - .9
            if 6.0 < d < v["a"]:
                v["a"] = max(v["c"] * 3.1, d); cu += 1
    log("calzadas de autovía estrechadas", cu)


estrechar_autovias()
vias = partir_pasos(vias)

# puntos cada 25 m como mucho, para que la rasante siga el terreno
nuevo = -1; pos = {}
for v in vias:
    p, n = [v["p"][0]], [v["n"][0]]
    for a, b, nb in zip(v["p"], v["p"][1:], v["n"][1:]):
        m = max(1, math.ceil(math.dist(a, b) / (6 if v["tunel"] else 8 if v["puente"] else 25)))
        for k in range(1, m):
            p.append((a[0] + (b[0] - a[0]) * k / m, a[1] + (b[1] - a[1]) * k / m)); n.append(nuevo); nuevo -= 1
        p.append(b); n.append(nb)
    v["p"], v["n"] = p, n
    for q, m in zip(p, n):
        pos[m] = q
ids = {m: i for i, m in enumerate(pos)}; XY = np.array(list(pos.values()))
grado = np.zeros(len(ids), int); clase_n = np.full(len(ids), 9); radio = np.zeros(len(ids))
libre_n = np.zeros(len(ids), bool); apoyado = np.zeros(len(ids), bool)
A, B, L_, S_ = [], [], [], []
for v in vias:
    v["i"] = i = [ids[m] for m in v["n"]]
    grado[i] += 2; grado[i[0]] -= 1; grado[i[-1]] -= 1
    radio[i] = np.maximum(radio[i], v["a"] / 2); clase_n[i] = np.minimum(clase_n[i], v["k"])
    if v["puente"] or v["tunel"]:
        libre_n[i[1:-1]] = True
    else:
        apoyado[i] = True
    s = 90.0 if v["k"] == 0 else 45.0 if v["k"] <= 3 else 28.0 if v["k"] < 7 else 11.0
    if v["rot"]:
        s = max(s, 130.0)      # las glorietas son llanas: la pendiente la toman las calles que llegan
    for a, b in zip(i, i[1:]):
        A.append(a); B.append(b); L_.append(max(1.0, math.dist(XY[a], XY[b]))); S_.append(s)
A, B, L_, S_ = map(np.array, (A, B, L_, S_)); N = len(ids)
# rasante suave: cerca del terreno y sin quiebros. Lo que se penaliza es el cambio de pendiente (una cuesta es una cuesta), con más calma cuanto más rápida es la vía;
# puentes y túneles siguen la línea de sus extremos. La pendiente solo pesa en las glorietas, que son llanas.
fid = np.zeros(N); np.add.at(fid, A, L_ / 2); np.add.at(fid, B, L_ / 2)
fid[libre_n & ~apoyado] *= 1e-5
SUAVE = {0: 75.0, 1: 50.0, 2: 40.0, 3: 36.0, 4: 30.0, 5: 26.0, 6: 22.0, 7: 9.0, 8: 11.0}


def quiebros():
    """Matriz de cambios de pendiente en cada nudo de paso, también de una vía a la que la continúa."""
    f, c, x, w = [], [], [], []; sale = defaultdict(list)
    def pon(a, b, d, lam):
        l1, l2 = max(1.0, math.dist(XY[a], XY[b])), max(1.0, math.dist(XY[b], XY[d])); r = len(w); f.extend([r] * 3); c.extend([a, b, d]); x.extend([1 / l1, -1 / l1 - 1 / l2, 1 / l2]); w.append(lam ** 4 / max((l1 + l2) / 2, 4.0))
    for v in vias:
        i = v["i"]; lam = SUAVE[v["k"]] * (1.5 if v["rot"] else 1)
        for a, b, d in zip(i, i[1:], i[2:]):
            if a != d:
                pon(a, b, d, lam)
        sale[i[0]].append((i[1], lam)); sale[i[-1]].append((i[-2], lam))
    n_ = 0
    for m, l in sale.items():
        u = [(XY[o] - XY[m]) / max(math.dist(XY[o], XY[m]), .1) for o, _ in l]; par = sorted((float(u[a] @ u[b]), a, b) for a in range(len(l)) for b in range(a)); usado = set()
        for co, a, b in par:
            if co > -.8 or a in usado or b in usado or l[a][0] == l[b][0]:
                continue
            usado |= {a, b}; pon(l[a][0], m, l[b][0], min(l[a][1], l[b][1])); n_ += 1
    log("quiebros", len(w), "de ellos entre vías", n_); return sparse.csr_matrix((x, (f, c)), (len(w), N)), np.array(w)


k = np.where(S_ > 100, S_, 2.5) ** 2 / L_
M = sparse.csr_matrix((np.concatenate([-k, -k, k, k]), (np.concatenate([A, B, A, B]), np.concatenate([B, A, A, B]))), (N, N)); _Q, _qw = quiebros(); M = M + _Q.T @ sparse.diags(_qw) @ _Q
Z0 = np.maximum(relieve_fino(XY), 0.6)
# dos calzadas que se tocan (sentidos separados por una raya, vías de servicio pegadas) van a la misma cota en todo lo que se tocan
_l0 = [LineString(v["p"]) for v in vias]; _t0 = STRtree(_l0); _ac = [np.concatenate([[0], np.cumsum(np.hypot(*np.diff(np.array(v["p"]), axis=0).T))]) for v in vias]
_f, _c, _x, _w = [], [], [], []
_fu = [i for i, v in enumerate(vias) if not v["puente"] and not v["tunel"] and v["k"] < 8]; _ok = set(_fu)
for i in _fu:
    v = vias[i]
    for j in _t0.query(_l0[i], predicate="dwithin", distance=v["a"] / 2 + 9).tolist():
        if j == i or j not in _ok:
            continue
        w = vias[j]; tope = (v["a"] + w["a"]) / 2 + .7; suyos = set(w["i"])
        for n in v["i"]:
            if n in suyos or not apoyado[n]:
                continue
            p = Point(XY[n]); d = _l0[j].distance(p)
            if d < tope:
                s_ = _l0[j].project(p); q = min(max(int(np.searchsorted(_ac[j], s_)) - 1, 0), len(w["i"]) - 2); t = min(max((s_ - _ac[j][q]) / max(_ac[j][q + 1] - _ac[j][q], .01), 0), 1); r_ = len(_w)
                _f += [r_] * 3; _c += [n, w["i"][q], w["i"][q + 1]]; _x += [1.0, t - 1, -t]; _w.append(500 * min(1, (tope - d) / 1.2 + .1))
if _w:
    _C = sparse.csr_matrix((_x, (_f, _c)), (len(_w), N)); M = (M + _C.T @ sparse.diags(_w) @ _C).tocsr()
log(len(_w), "nudos atados a la calzada de al lado")
ZR, f_ = Z0, fid.copy()
for _ in range(4):
    # lo que se sale de la línea (un muro, el hueco de un arroyo, el cruce bajo un puente sin marcar) cuenta cada vez menos
    ZR = splu((M + sparse.diags(f_ + 1e-7)).tocsc(), permc_spec="MMD_AT_PLUS_A", diag_pivot_thresh=0.0, options={"SymmetricMode": True}).solve(f_ * Z0)
    r_ = np.abs(ZR - Z0); f_ = fid / (1 + (r_ / 1.1) ** 2); info = "se aparta del terreno p50 %.2f p95 %.2f p99 %.2f máx %.1f" % (*np.percentile(r_[apoyado], [50, 95, 99]), r_[apoyado].max())
ZR = np.maximum(ZR, np.minimum(Z0, .6))


def quiebro(Y, t):
    """Cuánto cambia la pendiente en cada nudo, en %: lo que se nota como cambio de rasante."""
    q = np.abs(_Q @ Y) * 100; log("quiebros de rasante", t, "p50 %.2f p90 %.2f p99 %.2f" % tuple(np.percentile(q, [50, 90, 99])), "de más del 4 %:", int((q > 4).sum()), "del 8 %:", int((q > 8).sum()))


quiebro(Z0, "del terreno"); quiebro(ZR, "de la calle")
pend = np.abs(ZR[A] - ZR[B]) / L_
log(N, "nodos; rasante", info, "pendiente p99 %.2f máx %.2f" % (np.percentile(pend, 99), pend.max()))

lin = [LineString(v["p"]) for v in vias]; arbol_vias = STRtree(lin)
vec = defaultdict(list)
for a, b, l in zip(A.tolist(), B.tolist(), L_.tolist()):
    vec[a].append((b, l)); vec[b].append((a, l))


def L_v(i):
    p = np.array(vias[i]["p"]); return np.hypot(*np.diff(p, axis=0).T)


ACU = [np.concatenate([[0], np.cumsum(L_v(i))]) for i in range(len(vias))]


def z_en(i, p, Y):
    return float(np.interp(lin[i].project(p), ACU[i], Y[vias[i]["i"]]))


def pasa_debajo(i, k, y):
    """Si por debajo de ese trozo de calle pasa otra: ahí va un tablero, no un relleno que la taparía."""
    v = vias[i]; g = LineString(v["p"][k:k + 2]).buffer(v["a"] / 2 + .6, cap_style="flat")
    for j in arbol_vias.query(g, predicate="dwithin", distance=1.8):
        w = vias[j]
        if j != i and w["k"] < 8 and y - float(np.interp(lin[j].project(g.centroid), ACU[j], w["y"])) > 3.2:
            return True
    return False


def red_de_tren():
    """Vías de tren con su rasante: suave, pegada al terreno, igual que la calle en los pasos a nivel; puentes y túneles solo interpolan."""
    pr, arcos, rv = {}, [], []
    for p, n, t in D["rail"]:
        p = [xz(u) for u in p]
        if not MARCO.intersects(LineString(p)) or t["clase"] == "subway":
            continue
        q, m = [p[0]], [n[0]]
        for a, b, nb in zip(p, p[1:], n[1:]):
            d = math.dist(a, b); c = max(1, math.ceil(d / 10))
            for k in range(1, c):
                q.append((a[0] + (b[0] - a[0]) * k / c, a[1] + (b[1] - a[1]) * k / c)); m.append(NID[0]); NID[0] -= 1
            q.append(b); m.append(nb)
        for u, k in zip(q, m):
            pr.setdefault(k, (len(pr), u))
        rv.append({"p": q, "i": [pr[k][0] for k in m], **t})
    if not rv:
        return [], np.zeros(0), np.zeros((0, 2)), {}
    P = np.array([u for _, u in sorted(pr.values(), key=lambda e: e[0])]); n = len(P); lib, apo = np.zeros(n, bool), np.zeros(n, bool); a, b, l = [], [], []
    for v in rv:
        if v["puente"] or v["tunel"]:
            lib[v["i"][1:-1]] = True
        else:
            apo[v["i"]] = True
        a += v["i"][:-1]; b += v["i"][1:]
    a, b = np.array(a), np.array(b); l = np.maximum(np.hypot(*(P[a] - P[b]).T), .5); f = np.zeros(n); np.add.at(f, a, l / 2); np.add.at(f, b, l / 2); z = np.maximum(relieve_fino(P), .8); f[lib & ~apo] *= 1e-5
    # paso a nivel: manda la calle
    d, j = KP.query(P, distance_upper_bound=7.0); ok = np.isfinite(d) & apo; z[ok] = KPZ[j[ok]]; f[ok] *= 60
    k = 70.0 ** 2 / l; M_ = sparse.csr_matrix((np.concatenate([-k, -k, k, k]), (np.concatenate([a, b, a, b]), np.concatenate([b, a, a, b]))), (n, n)) + sparse.diags(f)
    y, info_ = cg(M_, f * z, x0=z, rtol=1e-7, maxiter=5000, M=sparse.diags(1 / M_.diagonal())); ve = defaultdict(list)
    for u, w, e in zip(a.tolist(), b.tolist(), l.tolist()):
        ve[u].append((w, e)); ve[w].append((u, e))
    log("tren", len(rv), "tramos", n, "puntos, en puente", sum(v["puente"] for v in rv), "en túnel", sum(v["tunel"] for v in rv)); return rv, y, P, ve


ap_ = np.array([k for k in range(N) if apoyado[k]]); KP = cKDTree(XY[ap_]); KPZ = ZR[ap_]
RV, RY, RP, RVEC = red_de_tren(); rlin = [LineString(v["p"]) for v in RV]; ARB_RV = STRtree(rlin or [Point(9e9, 9e9)]); RACU = [np.concatenate([[0], np.cumsum(np.hypot(*np.diff(np.array(v["p"]), axis=0).T))]) for v in RV]


def y_rail(j, q, Y):
    return float(np.interp(rlin[j].project(q), RACU[j], Y[RV[j]["i"]]))


def rampas(fuente, vecinos, pend, n, tope=14.0):
    """Altura añadida a cada nodo: `fuente` da la que necesitan los tableros; baja con rampa suave, sin perder nada en el tablero."""
    val = {m: (h, h) for m, h in fuente.items()}; cola = [(-h, m, h) for m, h in fuente.items()]; heapq.heapify(cola)
    while cola:
        h, m, h0 = heapq.heappop(cola); h = -h
        if h < val[m][0]:
            continue
        for o, d in vecinos[m]:
            hm = h - d * pend
            if hm > val.get(o, (0, 0))[0]:
                val[o] = (hm, h0); heapq.heappush(cola, (-hm, o, h0))
    s = np.zeros(n)
    for m, (h, h0) in val.items():
        f = min(1.0, h / h0); s[m] = min(f * f * (3 - 2 * f) * h0, tope)
    return s


# pasos inferiores: el relieve de 25 m no ve la trinchera, así que la calle que pasa por debajo se hunde hasta dejar gálibo, con rampas a los lados
hund, nbajos = np.zeros(len(ZR)), 0
for vuelta in range(3):      # la rampa de un paso puede bajar también la calle de encima: se repasa
    baja = {}
    for i, v in enumerate(vias):
        if not v["tunel"] or v["k"] > 7:
            continue
        s = set(v["n"]); falta_ = []
        for j in arbol_vias.query(lin[i], predicate="intersects"):
            w = vias[j]
            if j == i or w["tunel"] or w["k"] > 6 or s & set(w["n"]):      # también bajo los puentes: la calle de la orilla pasa por debajo del tablero
                continue
            for q in shapely.get_parts(lin[i].intersection(lin[j])):
                q = q.centroid; falta_.append((GALIBO + .4 - (z_en(j, q, ZR) - z_en(i, q, ZR)), q, w["a"] / 2))
        for j in ARB_RV.query(lin[i], predicate="intersects") if RV else ():
            if not RV[j]["tunel"] and not RV[j]["puente"]:
                for q in shapely.get_parts(lin[i].intersection(rlin[j])):
                    q = q.centroid; falta_.append((GALIBO + .4 - (y_rail(j, q, RY) - z_en(i, q, ZR)), q, 2.5))
        falta_ = [u for u in falta_ if u[0] > .1]
        if falta_:
            nbajos += vuelta == 0; corto = lin[i].length <= 320; h0 = max(u[0] for u in falta_)
            for m in v["i"]:
                # un paso corto baja entero; un túnel largo, solo alrededor de cada calle que cruza
                h = h0 if corto else max([u[0] for u in falta_ if math.dist(XY[m], (u[1].x, u[1].y)) < u[2] + 14] or [0.0])
                h = min(h, 9.0 - hund[m])
                if h > baja.get(m, 0):
                    baja[m] = h
    h_ = rampas(baja, vec, .062, N, tope=9.5); ZR -= h_; hund += h_
    if not baja:
        break
log("pasos inferiores hundidos", nbajos, "nodos", int((hund > 0).sum()), "vueltas", vuelta + 1, "máx %.1f" % hund.max())

# cruces a distinto nivel: [i, j, punto, orden]; orden 1 = i por encima, 0 = no consta
CRUCES = []
a_, b_ = arbol_vias.query(lin, predicate="intersects")
for i, j in zip(a_.tolist(), b_.tolist()):
    v, w = vias[i], vias[j]
    if i >= j or v["tunel"] or w["tunel"]:
        continue
    comun = set(v["n"]) & set(w["n"]); pc = [Point(pos[m]) for m in comun]; e = encima(v, w)
    if not v["puente"] and not w["puente"] and e == 0 or v["k"] == w["k"] == 6:      # dos ramales de servicio: rampas de aparcamiento en espiral
        continue
    for q in shapely.get_parts(lin[i].intersection(lin[j])):
        q = q.centroid
        if not any(q.distance(c) < 1.5 for c in pc):
            CRUCES.append((i, j, q, e))
# calles sobre el tren y tren sobre calles
CR_V, CR_T = [], []
if RV:
    for i, j in zip(*ARB_RV.query(lin, predicate="intersects")):
        v, t = vias[i], RV[j]
        if v["tunel"] or t["tunel"]:
            continue
        for q in shapely.get_parts(lin[i].intersection(rlin[j])):
            q = q.centroid
            if v["puente"] and (not t["puente"] or v["capa"] > t["capa"]):
                CR_V.append((i, j, q))
            elif t["puente"]:
                CR_T.append((j, i, q))


SUBE, RSUBE, fu, fr = np.zeros(N), np.zeros(len(RY)), {}, {}


def pide(fuente, nodos, sube, falta_):
    for m in nodos:
        h = min(sube[m] + falta_, 13.0)
        if h > fuente.get(m, 0.0):
            fuente[m] = h


for vuelta in range(8):
    Y, T, n_ = ZR + SUBE, RY + RSUBE, 0
    for i, j, q, e in CRUCES:
        d = z_en(i, q, Y) - z_en(j, q, Y)
        if e < 0 or e == 0 and d < 0:
            i, j, d = j, i, -d
        f = (GALIBO if vias[j]["k"] < 7 else 4.6) - d
        if f > .1:
            n_ += 1; pide(fu, vias[i]["i"], SUBE, f)
    for i, j, q in CR_V:
        f = 6.4 - (z_en(i, q, Y) - y_rail(j, q, T))
        if f > .1:
            n_ += 1; pide(fu, vias[i]["i"], SUBE, f)
    for j, i, q in CR_T:
        f = GALIBO + .3 - (y_rail(j, q, T) - z_en(i, q, Y))
        if f > .1:
            n_ += 1; pide(fr, RV[j]["i"], RSUBE, f)
    log("cruces a distinto nivel", len(CRUCES), "calle sobre tren", len(CR_V), "tren sobre calle", len(CR_T), "| pasada", vuelta, "sin gálibo", n_)
    if not n_:
        break
    SUBE = rampas(fu, vec, RAMPA, N); RSUBE = rampas(fr, RVEC, .035, len(RY))
for v in vias:
    i = v["i"]; v["z"] = ZR[i]; v["s"] = SUBE[i]; v["y"] = ZR[i] + SUBE[i]
    v["apoya"] = not (v["tunel"] or v["puente"])
for v in RV:
    i = v["i"]; v["z"] = RY[i]; v["s"] = RSUBE[i]; v["y"] = RY[i] + RSUBE[i]; v["alza"] = v["puente"] or v["s"].max() > .3
# puentes sin nada que los levante: el terreno de debajo se hunde para que se vea que lo son. Muestras: x, z, tablero, hueco, medio ancho
bajo_p = []
con_cruce = {k for i, j, _, _ in CRUCES for k in (i, j)} | {i for i, _, _ in CR_V}
for i, v in enumerate(vias):
    if not v["puente"]:
        continue
    l = ACU[i]; s = np.arange(0, l[-1] + .1, 4.0); p = np.array(v["p"]); y = np.interp(s, l, v["y"]); e0 = s if apoyado[v["i"][0]] else np.full(len(s), 1e9); e1 = l[-1] - s if apoyado[v["i"][-1]] else np.full(len(s), 1e9)
    bajo_p.append(np.column_stack([np.interp(s, l, p[:, 0]), np.interp(s, l, p[:, 1]), y, np.minimum(1.4 if i in con_cruce else 3.6, np.minimum(e0, e1) * .75), np.full(len(s), v["a"] / 2)]))
for v, l in zip(RV, RACU):
    if v["puente"]:
        s = np.arange(0, l[-1] + .1, 4.0); p = np.array(v["p"]); bajo_p.append(np.column_stack([np.interp(s, l, p[:, 0]), np.interp(s, l, p[:, 1]), np.interp(s, l, v["y"]), np.minimum(1.6, np.minimum(s, l[-1] - s) * .6), np.full(len(s), 2.0)]))
bajo_p = np.concatenate(bajo_p) if bajo_p else np.zeros((1, 5)) + 9e9; KB = cKDTree(bajo_p[:, :2])
huellas = [LineString(v["p"]).buffer(v["a"] / 2, cap_style="flat", quad_segs=4) for v in vias]


def revisar():
    """Comprobación final: gálibo de cada cruce y huella de cada puente. Devuelve los sitios dudosos para mirarlos en el juego."""
    Y, T, mal = ZR + SUBE, RY + RSUBE, []
    for i, j, q, e in CRUCES:
        d = z_en(i, q, Y) - z_en(j, q, Y); d = -d if e < 0 else abs(d) if e == 0 else d
        if d < (4.9 if vias[i if e < 0 else j]["k"] < 7 else 3.8):
            mal.append(("calle", round(d, 1), q, vias[i]["nom"], vias[j]["nom"]))
    for i, j, q in CR_V:
        d = z_en(i, q, Y) - y_rail(j, q, T)
        if d < 5.6:
            mal.append(("sobre tren", round(d, 1), q, vias[i]["nom"], ""))
    for j, i, q in CR_T:
        d = y_rail(j, q, T) - z_en(i, q, Y)
        if d < 5.2:
            mal.append(("tren", round(d, 1), q, vias[i]["nom"], ""))
    for i, v in enumerate(vias):
        if v["tunel"] and v["k"] < 7:
            for j in arbol_vias.query(lin[i], predicate="intersects"):
                w = vias[j]
                if j != i and not w["tunel"] and w["k"] < 7 and not set(v["n"]) & set(w["n"]):
                    q = lin[i].intersection(lin[j]).centroid; d = z_en(j, q, Y) - z_en(i, q, Y)
                    if d < 4.9:
                        mal.append(("túnel", round(d, 1), q, v["nom"], w["nom"]))
    # dos calles apoyadas que se cruzan sin nudo común ni capa: a ras
    sin = 0
    for a, b in zip(*arbol_vias.query(lin, predicate="crosses")):
        if a < b and vias[a]["k"] < 7 and vias[b]["k"] < 7 and not any(vias[u]["tunel"] or vias[u]["puente"] for u in (a, b)) and not set(vias[a]["n"]) & set(vias[b]["n"]):
            sin += 1; mal.append(("sin nudo", 0.0, lin[a].intersection(lin[b]).centroid, vias[a]["nom"], vias[b]["nom"]))
    pend = np.abs(Y[A] - Y[B]) / L_; cu = defaultdict(int)
    for m in mal:
        cu[m[0]] += 1
    log("revisión: puentes", sum(v["puente"] for v in vias), "de tren", sum(v["puente"] for v in RV), "dudosos", dict(cu), "subida máx", round(float(SUBE.max()), 1), round(float(RSUBE.max()), 1) if len(RSUBE) else 0, "pendiente máx %.2f p99.9 %.3f" % (pend.max(), np.percentile(pend, 99.9)))
    for m in sorted(mal, key=lambda m: (m[0], math.hypot(m[2].x, m[2].y)))[:400]:
        log("   dudoso", m[0], m[1], [round(m[2].x), round(m[2].y)], m[3], "|", m[4])


revisar(); quiebro(ZR + SUBE, "final")
ARB_H = STRtree(huellas)
# muestras de rasante para adaptar el terreno
mx, mz, mr = [], [], []
for i, v in enumerate(vias):
    if not v["apoya"]:
        continue
    p = np.array(v["p"]); l = np.concatenate([[0], np.cumsum(L_v(i))]); s = np.arange(0, l[-1] + 5, 5.0).clip(0, l[-1])
    mx.append(np.column_stack([np.interp(s, l, p[:, 0]), np.interp(s, l, p[:, 1])])); mz.append(np.interp(s, l, v["z"])); mr.append(np.full(len(s), v["a"] / 2))
for v, l in zip(RV, RACU):
    if not v["puente"] and not v["tunel"] and l[-1] > 1:
        p = np.array(v["p"]); s = np.arange(0, l[-1] + 5, 5.0).clip(0, l[-1]); x = np.column_stack([np.interp(s, l, p[:, 0]), np.interp(s, l, p[:, 1])]); q = KP.query(x, distance_upper_bound=12)[0] > 11; mx.append(x[q]); mz.append(np.interp(s, l, v["z"])[q]); mr.append(np.full(int(q.sum()), 1.5))
mx, mz, mr = np.concatenate(mx), np.concatenate(mz), np.concatenate(mr); KD = cKDTree(mx)
log(len(mz), "muestras de rasante")

PISO = 3.2


def contorno(p, hue):
    g = Polygon([xz(u) for u in p], [[xz(u) for u in h] for h in hue if len(h) > 3])
    if not g.is_valid:
        g = shapely.make_valid(g)
    g = [q for q in poligonos(g) if q.area > 6]
    return max(g, key=lambda q: q.area) if g else None


def color(t):
    """Color de OpenStreetMap a 0xRRGGBB, o -1."""
    c = (t or "").strip().lower(); NOM = {"white": "f2efe8", "yellow": "d8b45a", "beige": "d9c7a0", "red": "a5483a", "brown": "7d5a40", "grey": "9a9a98", "gray": "9a9a98", "orange": "cf8646", "cream": "e8dcc0", "pink": "d8a59c", "green": "7f9474", "blue": "7f97ad", "black": "33333a", "brick": "a5614a", "stone": "cfc0a2", "sandstone": "d9bd8b", "limestone": "ddd2b8", "concrete": "c4c0b8", "glass": "6f8a99"}
    c = NOM.get(c, c.lstrip("#"))
    if len(c) == 3:
        c = "".join(k * 2 for k in c)
    try:
        return int(c, 16) if len(c) == 6 else -1
    except ValueError:
        return -1


def altos(t, planta=0.0):
    """(base, cima) en metros, o None si no consta."""
    b = num(t.get("min_height"), num(t.get("building:min_level"), 0) * PISO); c = num(t.get("height"), 0) or num(t.get("building:levels"), 0) * PISO
    return (b, c) if c > b else (b, None)


casas = []
for p, t, ide, hue in D["casas"]:
    if MARCO.contains(Point(xz(p[0]))):
        g = contorno(p, hue)
        if g is not None:
            casas.append((g, altos(t)[1] or 0.0, ide, t))
partes = []
for p, t, ide, hue in D["partes"]:
    if MARCO.contains(Point(xz(p[0]))) and t.get("building:part") not in ("no", "steps"):
        g = contorno(p, hue); b, c = altos(t)
        if g is not None and c and c - b > .4:
            partes.append((g, b, c, ide, t))
# un edificio descrito por partes se dibuja con ellas, no con su contorno
AP = STRtree([p[0] for p in partes] or [Point(9e9, 9e9)]); quien = {}; con_partes = set()
for k, (g, h, ide, t) in enumerate(casas):
    dentro_ = [j for j in AP.query(g) if g.buffer(.5).contains(partes[j][0].representative_point())] if partes else []
    if dentro_ and unary_union([partes[j][0] for j in dentro_ if partes[j][1] < 3]).area > .5 * g.area:
        con_partes.add(k)
        for j in dentro_:
            quien[j] = k
log(len(partes), "partes;", len(con_partes), "edificios descritos por partes")
for k in sorted(con_partes, key=lambda k: -sum(1 for j in quien.values() if j == k))[:25]:
    log("   por partes:", casas[k][3].get("name", "?"), sum(1 for j in quien.values() if j == k), "partes, cima", max(partes[j][2] for j in quien if quien[j] == k), "en", [round(v) for v in casas[k][0].centroid.coords[0]])
# plantas del catastro
REG = pickle.load(open(sys.argv[4], "rb")) if len(sys.argv) > 4 else []
REG = [(Polygon([xz(q) for q in r]), h) for r, h in REG]; REG = [(g if g.is_valid else g.buffer(0), h) for g, h in REG]; AR = STRtree([g for g, _ in REG] or [Point(9e9, 9e9)])
log("registro:", len(REG))


# foto aérea del PNOA resumida: color del suelo y de las cubiertas cada 4 m y copas de árbol (ver orto.py)
ORTO = pickle.load(open(sys.argv[5], "rb"))["teselas"] if len(sys.argv) > 5 and os.path.exists(sys.argv[5]) else {}
log("foto aérea:", len(ORTO), "teselas")
CAT = pickle.load(open(sys.argv[6], "rb")) if len(sys.argv) > 6 and os.path.exists(sys.argv[6]) else None
if CAT is not None:
    CAT_XZ = np.column_stack([(CAT[:, 0] - LON0) * KX, (LAT0 - CAT[:, 1]) * KZ]); ARB_CAT = STRtree(shapely.points(CAT_XZ))
log("catastro:", 0 if CAT is None else len(CAT), "edificios con año y uso")


# lo que se ve en las fotos de calle: colores y tipo de fachada, bajos, señales y mobiliario
CALLE = None
if len(sys.argv) > 7 and os.path.exists(sys.argv[7]):
    import calle_datos; CALLE = calle_datos.Calle(sys.argv[7], {n: k for k, n in enumerate(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "rotulos.txt"), encoding="utf-8").read().split("\n")) if n})
    log("fotos de calle:", len(CALLE.P), "paredes,", len(CALLE.locales), "huecos en los bajos,", len(CALLE.puntos), "elementos,", CALLE.autores, "autores"); CALLE.entorno(0, 0, 0); log("paredes con color fiable", len(CALLE._tonos[1]))


def epoca_uso(p):
    """(época 0-5, uso 0-3) del edificio del Catastro cuyo centro cae en esta planta (el de más superficie); 0 si no se sabe."""
    if CAT is None:
        return 0, 0
    q = ARB_CAT.query(p, predicate="intersects")
    if not len(q):
        k = ARB_CAT.query_nearest(p, max_distance=4.0); q = k if len(k) else []
    if not len(q):
        return 0, 0
    c = CAT[max(q, key=lambda i: CAT[i, 4])]; a = int(c[2]); return (0 if a < 1500 else 1 if a < 1940 else 2 if a < 1960 else 3 if a < 1980 else 4 if a < 2000 else 5), {0: 0, 1: 1, 2: 2, 3: 3, 4: 2}[int(c[3])]


def catastro(g):
    """Altura del registro bajo una planta (media ponderada por superficie, a la baja), o 0 si cubre poco."""
    if not REG:
        return 0.0
    v = []
    for j in AR.query(g, predicate="intersects"):
        a = REG[j][0].intersection(g).area
        if a > 1:
            v.append((REG[j][1], a))
    s = sum(a for _, a in v)
    if s < .4 * g.area:
        return 0.0
    v.sort(); c = 0
    for h, a in v:
        c += a
        if c >= s * .5:
            return h / 2.5 * PISO


de_reg = 0
for k, (g, h, ide, t) in enumerate(casas):
    if h <= 0:
        h = catastro(g); de_reg += h > 0; casas[k] = (g, h, ide, t)
# lo que está en el catastro y no en OpenStreetMap: se agrupan las piezas contiguas de igual altura
if REG:
    AO = STRtree([c[0] for c in casas]); G_ = np.array([g for g, _ in REG], dtype=object); O_ = np.array([c[0] for c in casas], dtype=object); cub = np.zeros(len(REG)); ar_ = shapely.area(G_)
    for k in range(0, len(G_), 100000):
        i_, j_ = AO.query(G_[k:k + 100000], predicate="intersects"); np.add.at(cub, i_ + k, shapely.area(shapely.intersection(G_[k + i_], O_[j_])))
    falta = defaultdict(list)
    for k in np.nonzero((ar_ > 9) & (cub < .12 * ar_))[0]:
        c = G_[k].centroid
        if MARCO.contains(c):
            falta[(int(c.x // 400), int(c.y // 400), REG[k][1])].append(G_[k])
    antes_ = len(casas)
    for (_, _, h), gs in falta.items():
        for u in poligonos(unary_union([g.buffer(.06, join_style="mitre") for g in gs])):
            for q in [u] if u.area < 2500 else [w for g in gs if g.within(u) for w in poligonos(g)]:
                q = Polygon(q.exterior, [r for r in q.interiors if Polygon(r).area > 9]).simplify(.25); q = q if q.is_valid else max(poligonos(q.buffer(0)), key=lambda w: w.area, default=None)
                if q is not None and q.area > 16:
                    casas.append((q, h / 2.5 * PISO, -10 ** 11 - int(abs(q.centroid.x) * 7919 + abs(q.centroid.y) * 104729), {}))
    log("del catastro faltaban", len(casas) - antes_, "edificios de", int((cub < .12 * ar_).sum()), "piezas")
log("alturas: OpenStreetMap", sum(1 for c in casas if altos(c[3])[1]), "catastro", de_reg, "estimadas", sum(1 for c in casas if c[1] <= 0))
ARB_C = STRtree([c[0] for c in casas]); log(len(casas), "edificios")
arboles = [(xz(q), i, e) for q, i, e in D["arboles"]]
for p in D["hileras"]:
    l_ = LineString([xz(u) for u in p]); arboles += [((q.x, q.y), int(abs(q.x) * 7919 + abs(q.y) * 104729), -1) for q in (l_.interpolate(s_) for s_ in np.arange(0, l_.length + .1, 8.0))] if MARCO.intersects(l_) else []
pasos = [(xz(q), i) for q, i in D["pasos"]]
def pasos_vistos(pasos):
    lv_ = [LineString(v["p"]) for v in vias]; av_ = STRtree(lv_); dado_ = cKDTree([q for q, _ in pasos] or [(9e9, 9e9)]); nuevos_ = []
    for x, z, _ in CALLE.sitios(("marking--discrete--crosswalk-zebra", "construction--flat--crosswalk-plain"), junta=5.0):
        js = [j for j in av_.query(Point(x, z), predicate="dwithin", distance=12).tolist() if 1 < vias[j]["k"] < 7 and not vias[j]["tunel"] and lv_[j].distance(Point(x, z)) < vias[j]["a"] / 2 + 1.5]
        if js:
            j = min(js, key=lambda j: lv_[j].distance(Point(x, z))); q = lv_[j].interpolate(lv_[j].project(Point(x, z)))
            if dado_.query((q.x, q.y))[0] > 11 and all(math.dist((q.x, q.y), u) > 9 for u in nuevos_[-400:]):
                nuevos_.append((q.x, q.y))
    log("pasos de cebra: del mapa", len(pasos), "de las fotos", len(nuevos_)); pasos += [(q, 0) for q in nuevos_]
    return pasos


if CALLE:
    pasos = pasos_vistos(pasos)
ARB_A = STRtree([Point(q) for q, _, _ in arboles]); ARB_P = STRtree([Point(q) for q, _ in pasos])
capas = {c: [] for c in "awbogs"}
for c, p, *hue in D["areas"]:
    c = "s" if c == "w" and (tuple(p[0]), len(p)) in SECOS else c      # cauce que solo lleva agua cuando llueve: se ve el lecho
    q = Polygon([xz(u) for u in p], [[xz(u) for u in h] for h in (hue[0] if hue else []) if len(h) > 3])
    q = q if q.is_valid else q.buffer(0)
    if not q.is_empty and MARCO.intersects(q):
        capas[c].append(q)
# el mar queda a la derecha del sentido de la línea de costa
costa = [LineString([xz(q) for q in p]) for p in D["costa"]]
caja = box(*MARCO.buffer(6000).bounds); KC = STRtree(costa)
for trozo in polygonize(unary_union([unary_union(costa).intersection(caja), caja.exterior])):
    p = trozo.representative_point(); l = costa[KC.nearest(p)]; s = l.project(p); a, b, q = l.interpolate(max(0, s - 1)), l.interpolate(min(l.length, s + 1)), l.interpolate(s)
    if (b.x - a.x) * (p.y - q.y) - (b.y - a.y) * (p.x - q.x) > 0:
        # troceado: un solo polígono enorme haría lentas las consultas
        x0, z0, x1, z1 = trozo.bounds
        for i in range(math.floor(x0 / 4000), math.floor(x1 / 4000) + 1):
            for j in range(math.floor(z0 / 4000), math.floor(z1 / 4000) + 1):
                capas["w"] += [u for u in poligonos(recortar(trozo, i * 4000, j * 4000, (i + 1) * 4000, (j + 1) * 4000))]
# ---------------------------------------------------------------- hitos, semáforos y negocios
def hitos():
    """Monumentos con modelo propio: posición, giro y medidas sacados de su planta en OpenStreetMap (o un punto fijo si no aparece)."""
    out = []
    for ide, claves, q0, med, plano in (
            ("catedral", ("Catedral",), (-4.42000, 36.72010), (54, 110), True), ("alcazaba", ("Alcazaba",), (-4.41570, 36.72130), (70, 150), False),
            ("gibralfaro", ("Gibralfaro",), (-4.41080, 36.72370), (60, 170), False), ("farola", ("La Farola", "Farola de"), (-4.41330, 36.71440), (18, 18), True),
            ("plaza_toros", ("Malagueta", "Plaza de Toros", "Plaza de toros"), (-4.40990, 36.72020), (95, 95), True)):
        c0 = Point(xz(q0)); mejor = None
        for n, p, t in D["hitos"]:
            if not any(k in n for k in claves):
                continue
            g = Polygon([xz(q) for q in p]).buffer(0) if len(p) > 3 else Point(xz(p[0])); g = Point(xz(p[0])) if g.is_empty else g
            if g.centroid.distance(c0) < 260:
                log("  hito", ide, "|", n, "| área", round(g.area), "a", round(g.centroid.distance(c0)), "m", {k: t[k] for k in ("building", "historic", "tourism", "height", "man_made", "leisure", "amenity") if k in t})
                if mejor is None or g.area > mejor.area:
                    mejor = g
        g = mejor if mejor is not None and mejor.area > 60 else None
        c = (mejor or c0).centroid; giro, l1, l2 = 0.0, med[0], med[1]
        if g is not None:
            r = list(g.minimum_rotated_rectangle.exterior.coords); e = [(r[k + 1][0] - r[k][0], r[k + 1][1] - r[k][1]) for k in (0, 1)]; e.sort(key=lambda u: math.hypot(*u))
            l1, l2 = math.hypot(*e[0]), math.hypot(*e[1]); giro = math.atan2(e[1][0], e[1][1])
        log("  ->", ide, round(c.x), round(c.y), "giro", round(math.degrees(giro)), "medidas", round(l1), round(l2))
        # cota: la del terreno bajo la planta (las fortalezas llevan además su perímetro con alturas)
        h = {"id": ide, "x": round(c.x, 1), "z": round(c.y, 1), "y": round(max(float(mdt([c.x], [c.y])[0]), 0.5), 1), "giro": round(giro, 3), "corto": round(l1, 1), "largo": round(l2, 1), "g": g}
        if ide in ("alcazaba", "gibralfaro") and g is not None:
            p = max(poligonos(g), key=lambda q: q.area).exterior; q = Polygon(p).simplify(5.0)
            while len(q.exterior.coords) > 34:
                q = q.simplify(q.length / 90)
            h["muralla"] = [[round(a, 1), round(float(mdt([a], [b])[0]), 1), round(b, 1)] for a, b in list(q.exterior.coords)[:-1]]
            log("     muralla", len(h["muralla"]), "vértices, cotas", min(m[1] for m in h["muralla"]), max(m[1] for m in h["muralla"]))
        out.append(h)
    # La Rosaleda: planta, giro y alturas del modelo de city-3d (OpenStreetMap w146539049); la malla se modela con esa misma herramienta
    x0, z0 = xz((-4.42656, 36.73479)); cx, cz, tu = x0 + 1.2, z0 + 60.6, math.atan2(.9975, -.07); pl = []
    for k in range(48):
        a = k / 48 * 2 * math.pi; u, w = (math.copysign(abs(f(a)) ** (1 / 3), f(a)) * m / 2 for f, m in ((math.cos, 181.5), (math.sin, 131.4)))
        pl.append((cx + u * math.cos(tu) - w * math.sin(tu), cz + u * math.sin(tu) + w * math.cos(tu)))
    g = Polygon(pl); a, b = zip(*pl); y = round(max(float(np.median(mdt(a, b))), 0.5), 2)
    out.append({"id": "rosaleda", "x": round(x0, 1), "z": round(z0, 1), "y": y, "giro": 0, "corto": 131.4, "largo": 181.5, "g": g, "planta": [[round(q, 1) for q in p] for p in pl]}); log("  rosaleda", round(cx), round(cz), "cota", y)
    # plazas de toros, faros y torres vigía de la provincia
    vis = [(h["x"], h["z"]) for h in out]; cuenta = defaultdict(int)
    for n, p, t in D["hitos"]:
        if "oros" in n and len(p) > 3:
            g = Polygon([xz(q) for q in p]).buffer(0); c = g.centroid
            if not g.is_empty and 900 < g.area < 9500 and g.area > .7 * g.minimum_rotated_rectangle.area and limite.contains(c) and all(math.dist((c.x, c.y), v) > 200 for v in vis):
                l_ = 2 * math.sqrt(g.area / math.pi); vis.append((c.x, c.y)); cuenta["plaza de toros"] += 1
                out.append({"id": "plaza_toros", "nombre": n, "x": round(c.x, 1), "z": round(c.y, 1), "y": round(max(float(mdt([c.x], [c.y])[0]), .5), 1), "giro": 0, "corto": round(l_, 1), "largo": round(l_, 1), "g": g})
    for tipo, q, t in D["objetos"]:
        if tipo in ("faro", "torre_vigia"):
            x, z = xz(q)
            if limite.contains(Point(x, z)) and all(math.dist((x, z), v) > 120 for v in vis):
                vis.append((x, z)); cuenta[tipo] += 1; al = num(t.get("height"), 18.0 if tipo == "faro" else 11.0)
                out.append({"id": tipo, "nombre": t.get("name", ""), "x": round(x, 1), "z": round(z, 1), "y": round(max(float(mdt([x], [z])[0]), .5), 1), "giro": 0, "corto": round(min(al, 40.0), 1), "largo": 0, "g": Point(x, z).buffer(9)})
    # Puente Nuevo de Ronda: bajo el tablero real de la calle
    x, z = xz((-5.16588, 36.74072)); v = min((v for v in vias if v["puente"] or v["k"] > 1), key=lambda v: min(math.dist(q, (x, z)) for q in v["p"])); k = min(range(len(v["p"])), key=lambda k: math.dist(v["p"][k], (x, z)))
    if math.dist(v["p"][k], (x, z)) < 60:
        a, b = v["p"][max(k - 1, 0)], v["p"][min(k + 1, len(v["p"]) - 1)]
        out.append({"id": "puente_nuevo", "nombre": "Puente Nuevo", "x": round(x, 1), "z": round(z, 1), "y": round(float(v["y"][k]), 1), "giro": round(math.atan2(b[0] - a[0], b[1] - a[1]), 3), "pend": round(float(v["y"][min(k + 1, len(v["y"]) - 1)] - v["y"][max(k - 1, 0)]) / max(math.dist(v["p"][min(k + 1, len(v["y"]) - 1)], v["p"][max(k - 1, 0)]), 1), 4), "corto": 0, "largo": 0, "g": None}); cuenta["puente nuevo"] += 1
    log("  más hitos", dict(cuenta))
    # los demás castillos de la provincia: su perímetro real con torres
    vistos = [(h["x"], h["z"]) for h in out]; n = 0
    for nom, p in sorted(D["castillos"], key=lambda e: -len(e[1])):
        g = Polygon([xz(q) for q in p]).buffer(0)
        if g.is_empty or not 500 < g.area < 60000 or not limite.contains(g.centroid) or any(math.dist(g.centroid.coords[0], v) < 260 for v in vistos) or any(k in (nom or "").lower() for k in ("palacio", "casa")):
            continue
        q = Polygon(max(poligonos(g), key=lambda q: q.area).exterior).simplify(4.0)
        while len(q.exterior.coords) > 24:
            q = q.simplify(q.length / 70)
        if q.is_empty or q.geom_type != "Polygon" or len(q.exterior.coords) < 4:
            continue
        c = q.centroid; vistos.append((c.x, c.y)); n += 1
        out.append({"id": "castillo", "nombre": nom, "x": round(c.x, 1), "z": round(c.y, 1), "y": round(float(mdt([c.x], [c.y])[0]), 1), "giro": 0, "corto": 0, "largo": 0, "g": q, "muralla": [[round(a, 1), round(float(mdt([a], [b])[0]), 1), round(b, 1)] for a, b in list(q.exterior.coords)[:-1]]})
        log("  castillo", nom or "sin nombre", round(g.area), "m²")
    return out


HITOS = hitos()
# edificios con modelo propio: nombre en el mapa, medidas nominales (fachada, fondo), superficie admisible y hacia dónde mira la fachada
for ide, nom, cer, med, sup, mira in (("atarazanas", "Mercado de Atarazanas", (-228, -47), (42, 52), (1200, 5000), (0, 1)), ("ayuntamiento", "Ayuntamiento de Málaga", (578, -260), (62, 46), (1500, 6000), (0, 1)), ("pompidou", "Centro Pompidou Málaga", (791, -122), (20, 20), (0, 0), (-.1, 1)),
                                      ("teatro_romano", "Teatro Romano", (379, -345), (62, 40), (0, 0), (-.95, .3)), ("colomares", "Castillo Monumento Colomares", (-13475, 14101), (26, 30), (0, 0), (0, 1))):
    q_ = next((xz(m[2]) for m in D["monumentos"] if m[0] == nom and math.dist(xz(m[2]), cer) < 400), cer); g = None
    if sup[1]:
        l_ = [(casas[k][0].distance(Point(q_)), k) for k in ARB_C.query(Point(q_), predicate="dwithin", distance=70) if sup[0] < casas[k][0].area < sup[1]]
        g = casas[min(l_)[1]][0] if l_ else None
    if ide == "pompidou":          # el Cubo está en el Muelle Uno, del lado del puerto: a poniente del Paseo de la Farola
        log("  Pompidou en el mapa", [round(v) for v in q_], "edificios cerca", [(round(casas[k][0].area), round(casas[k][0].centroid.x), round(casas[k][0].centroid.y)) for k in ARB_C.query(Point(cer), predicate="dwithin", distance=45)])
        if math.dist(q_, cer) > 30:
            q_ = cer
    c = g.centroid if g is not None else Point(q_); giro, l1, l2 = math.atan2(*mira), *med
    if g is not None:
        r = list(g.minimum_rotated_rectangle.exterior.coords); e = [(r[k + 1][0] - r[k][0], r[k + 1][1] - r[k][1]) for k in (0, 1)]; u = max(e + [(-a, -b) for a, b in e], key=lambda u: (u[0] * mira[0] + u[1] * mira[1]) / math.hypot(*u)); o = e[1] if abs(e[0][0] * u[0] + e[0][1] * u[1]) > .5 * math.hypot(*e[0]) * math.hypot(*u) else e[0]
        giro, l1, l2 = math.atan2(*u), math.hypot(*o), math.hypot(*u); c = g.minimum_rotated_rectangle.centroid
    HITOS.append({"id": "x_" + ide, "nombre": nom, "x": round(c.x, 1), "z": round(c.y, 1), "y": round(max(float(mdt([c.x], [c.y])[0]), .5), 1), "giro": round(giro, 3), "corto": round(l1, 1), "largo": round(l2, 1), "g": g}); log("  modelo propio", ide, "con planta" if g is not None else "sin planta", HITOS[-1]["x"], HITOS[-1]["z"], round(math.degrees(giro)), round(l1), round(l2))
quita = [Point(h["x"], h["z"]).buffer(17) for h in HITOS if h["id"] == "x_pompidou"] + [h["g"].buffer(1.0) if h["g"] is not None else Point(h["x"], h["z"]).buffer(9 if h["id"] == "farola" else 24) for h in HITOS if h["id"].startswith("x_") and h["g"] is not None or h["id"] in ("catedral", "farola", "plaza_toros", "rosaleda", "faro", "torre_vigia")]
fuera_ = [k for k, c in enumerate(casas) if any(q.contains(c[0].centroid) for q in quita)]
quien = {j: k for j, k in quien.items() if k not in set(fuera_)}
# ---------------------------------------------------------------- campos de fútbol
SUP = {"grass": 0, "artificial_turf": 1, "artificial_grass": 1, "dirt": 2, "sand": 2, "ground": 2, "gravel": 2, "fine_gravel": 2, "compacted": 2, "clay": 2, "earth": 2, "unpaved": 2}
CAMPOS = []; ROSA = next(h for h in HITOS if h["id"] == "rosaleda")


def campo(q, t, dep=0):
    """Rectángulo de juego alrededor del contorno de OpenStreetMap, con su eje largo, como hace city-3d en pitches.ts."""
    r = q.minimum_rotated_rectangle
    if r.geom_type != "Polygon" or q.area < r.area * .8:
        return
    e = list(r.exterior.coords); a, b = (e[1][0] - e[0][0], e[1][1] - e[0][1]), (e[2][0] - e[1][0], e[2][1] - e[1][1]); a, b = (a, b) if math.hypot(*a) > math.hypot(*b) else (b, a)
    L, W = math.hypot(*a), math.hypot(*b)
    if not ((20 < L < 135 and 11 < W < 95 and L < W * 2.6) if dep == 0 else (12 < L < 130 and 7 < W < 90 and L < W * 6)):
        return
    c = r.centroid; x, z = zip(*(e[:4] + [(c.x, c.y)])); s = t.get("surface", "")
    CAMPOS.append({"q": r, "c": (c.x, c.y), "u": (a[0] / L, a[1] / L), "L": L, "W": W, "y": max(float(np.mean(mdt(x, z))), 0.4), "dep": dep, "tipo": SUP.get(s, 3 if s or dep else 1 if L > 55 else 3), "luz": t.get("lit") != "no", "est": False})


for p, t in D["campos"]:
    q = Polygon([xz(u) for u in p]).buffer(0)
    if not q.is_empty and q.geom_type == "Polygon" and limite.contains(q.centroid) and t.get("covered") != "yes" and t.get("indoor") != "yes":
        campo(q, t)
nf_ = len(CAMPOS)
for dep, s, p in D["pistas"]:
    q = Polygon([xz(u) for u in p]).buffer(0)
    if not q.is_empty and q.geom_type == "Polygon" and limite.contains(q.centroid):
        campo(q, {"surface": s}, dep or 4)
# varios trazados sobre el mismo césped: manda el grande
CAMPOS.sort(key=lambda c: -c["L"] * c["W"]); ok_ = []; arb_ = STRtree([c["q"] for c in CAMPOS])
for k, c in enumerate(CAMPOS):
    if not any(j < k and j in ok_ and CAMPOS[j]["q"].intersection(c["q"]).area > .12 * c["q"].area for j in sorted(arb_.query(c["q"]))):
        ok_.append(k)
CAMPOS = [CAMPOS[k] for k in ok_]
if not any(ROSA["g"].contains(Point(c["c"])) for c in CAMPOS):
    log("La Rosaleda no tiene el campo dibujado: se pone el reglamentario")
CAMPOS = [c for c in CAMPOS if not ROSA["g"].contains(Point(c["c"]))]; g_ = ROSA["g"].centroid
u_ = (-.07 / math.hypot(.07, .9975), .9975 / math.hypot(.07, .9975)); w_ = (-u_[1], u_[0])
CAMPOS.append({"q": Polygon([(g_.x + u_[0] * a * 52.5 + w_[0] * b * 34, g_.y + u_[1] * a * 52.5 + w_[1] * b * 34) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]), "c": (g_.x, g_.y), "u": u_, "L": 105.0, "W": 68.0, "y": ROSA["y"], "dep": 0, "tipo": 0, "luz": True, "est": True})
ARB_F = STRtree([c["q"] for c in CAMPOS]); log("campos de fútbol", len(D["campos"]), "en el mapa,", len(CAMPOS), "puestos; grandes", sum(c["L"] > 80 for c in CAMPOS), "por deporte", {k: sum(c["dep"] == k for c in CAMPOS) for k in range(5)})
# ---------------------------------------------------------------- superficies, muros, vías de tren y objetos
# firme: 0 losa, 1 asfalto, 2 tierra, 3 carril bici, 4 balasto, 5 piscina, 6 goma, 7 hormigón, 8 césped cuidado, 9 arena
FIR, PISC, APAR, MUELLE = [], [], [], []
for e in D["firmes"]:
    c, k, p = e[:3]; q = Polygon([xz(u) for u in p], [[xz(u) for u in r] for r in (e[3] if len(e) > 3 else []) if len(r) > 3]); q = q if q.is_valid else q.buffer(0)
    if q.is_empty or q.area < 6 or not MARCO.intersects(q):
        continue
    if c == 5:
        PISC += [u for u in poligonos(q.simplify(.25)) if 6 < u.area < 3000]; continue
    FIR.append((q, c))
    if k == "parking" and q.area > 120:
        APAR.append(q)
    if k == "pier":
        MUELLE.append(q)
PEAT = []
for f, a, k, p in D["sendas"]:
    l = LineString([xz(u) for u in p])
    if l.length < 3 or not MARCO.intersects(l):
        continue
    q = l.simplify(.3).buffer(a / 2, cap_style="flat", join_style="mitre", quad_segs=2); FIR.append((q if q.is_valid else q.buffer(0), f))
    if k == "pedestrian" and l.length > 18:
        PEAT.append(l)
    if k == "pier" and l.length > 18:
        MUELLE.append(q)
for p, w in ANCHO7:        # losa de fachada a fachada a los lados de lo que se pisa con el coche
    if LineString(p).length > 2:
        q = LineString(p).simplify(.3).buffer(w / 2, cap_style="flat", join_style="mitre", quad_segs=2); FIR.append((q if q.is_valid else q.buffer(0), 0))
TREN = []
for v_ in RV:       # raíles apoyados en el terreno; lo que va en puente o en rampa lleva tablero propio
    if not v_["puente"] and not v_["tunel"]:
        t_ = []
        for q_, h_ in [*zip(v_["p"], v_["s"]), (None, 9.0)]:
            if h_ <= .3:
                t_.append(q_)
            else:
                if len(t_) > 1:
                    TREN.append(LineString(t_))
                t_ = []
FIR += [(l.buffer(1.9, cap_style="flat", quad_segs=2), 4) for l in TREN]


def pasarelas():
    """Pasos elevados para peatones: tablero con gálibo sobre lo que cruzan y escaleras donde el terreno queda más bajo."""
    out = []; cu = defaultdict(int); sueltas = [(LineString([xz(u) for u in p]), c, set(n)) for h, a, c, p, n in D["pasarelas"]]; arb = STRtree([s[0] for s in sueltas] or [Point(9e9, 9e9)])

    def a_ras(j, q):
        """El paso de peatones pintado sobre un puente también lleva bridge=yes: comparte nudo con la calle, o va en su misma capa."""
        v = vias[j]
        for s in arb.query(q.buffer(.5), predicate="intersects"):
            l_, c, n = sueltas[s]
            if any(m in n and math.dist(pos[m], (q.x, q.y)) < 1.5 for m in v["n"]) or v["puente"] and max(v["capa"], 1) >= c:
                return True
        return False
    for ancho, ls in ((a_, [LineString([xz(u) for u in p]) for h, a, c, p, n in D["pasarelas"] if (4.2 if h == "service" else 2.6) == a_]) for a_ in (2.6, 4.2)):
        ls = [l for l in ls if l.length > 3 and MARCO.contains(l)]
        for l in lineas(shapely.line_merge(shapely.union_all(ls))) if ls else []:
            l = l.simplify(.3); a, b = l.coords[0], l.coords[-1]; e0, e1 = suelo_en(*a), suelo_en(*b); pide_ = -1e9; ras = False
            for j in arbol_vias.query(l, predicate="intersects"):
                if not vias[j]["tunel"]:
                    for q in shapely.get_parts(l.intersection(lin[j])):
                        if a_ras(j, q.centroid):
                            ras = True; continue
                        pide_ = max(pide_, float(np.interp(lin[j].project(q.centroid), ACU[j], vias[j]["y"])) + (5.9 if vias[j]["k"] < 7 else 3.4))
            for j in ARB_RV.query(l, predicate="intersects") if RV else ():
                if not RV[j]["tunel"]:
                    for q in shapely.get_parts(l.intersection(rlin[j])):
                        pide_ = max(pide_, y_rail(j, q.centroid, RY + RSUBE) + 6.6)
            n = max(1, round(l.length / 6)); p = [l.interpolate(k / n, normalized=True) for k in range(n + 1)]; agua_ = len(ARB_CU.query(l, predicate="intersects")) + len(ARB_AG.query(l, predicate="intersects"))
            if ras and pide_ < -1e8:
                cu["a ras de calle"] += 1; continue
            if pide_ < -1e8 and not agua_ and l.length < 12:
                cu["sin nada debajo"] += 1; continue
            y = [e0 + (e1 - e0) * k / n + .25 for k in range(n + 1)]
            if pide_ > min(y):
                y = [max(pide_, e0 + .25, e1 + .25)] * (n + 1); cu["elevadas"] += 1
            else:
                cu["a nivel"] += 1
            out.append({"l": l, "p": [(q.x, q.y) for q in p], "y": y, "a": ancho, "esc": [y[0] - e0 > .9, y[-1] - e1 > .9]})
    log("pasarelas", len(out), dict(cu)); return out


def suelo_en(x, z):
    d_, j_ = KP.query((x, z)); m_ = float(mdt([x], [z])[0]); return KPZ[j_] if d_ < 14 else m_ + (KPZ[j_] - m_) * max(0.0, 1 - (d_ - 14) / 30)


PASA = pasarelas(); ARB_PA = STRtree([p["l"] for p in PASA] or [Point(9e9, 9e9)])
MUROS = [({"muro": 0, "valla": 1, "seto": 2, "muralla": 4}[c], h, LineString([xz(u) for u in p]).simplify(.3)) for c, h, p in D["lineas"]]; MUROS = [m for m in MUROS if m[2].length > 1.5 and MARCO.intersects(m[2])]
OB = ("banco", "contenedor", "fuente", "marquesina", "estatua", "juegos", "valla_publi", "kiosco", "bandera", "coche_aparcado", "velero", "lancha", "canasta", "red_tenis", "jaula_padel", "torre_electrica", "aerogenerador", "antena", "deposito", "chimenea", "grua", "papelera", "hidrante", "buzon", "armario", "aparcabici")
ALTO_OB = {"antena": 30.0, "deposito": 25.0, "chimenea": 35.0, "grua": 45.0, "torre_electrica": 32.0}
OBJ = [(c, xz(q), t) for c, q, t in D["objetos"] if c in OB] + [("papelera", xz(q), {}) for q in D["papeleras"]]
def muebles_vistos(OBJ):
    hay_o = defaultdict(list); antes_ = len(OBJ)
    for c, q, _ in OBJ:
        hay_o[c].append(q)
    hay_o = {c: cKDTree(l) for c, l in hay_o.items()}
    for k_, c in calle_datos.OBJETO.items():
        OBJ += [(c, (x, z), {}) for x, z, _ in CALLE.sitios(k_, junta=2.5 if c == "banco" else 4.0) if c not in hay_o or hay_o[c].query((x, z))[0] > 5]
    log("mobiliario de las fotos", len(OBJ) - antes_)
    return OBJ


if CALLE:
    OBJ = muebles_vistos(OBJ)
nada = [Point(9e9, 9e9)]
ARB_FI, ARB_PI, ARB_AP, ARB_MU, ARB_PE, ARB_TR, ARB_LI, ARB_OB = (STRtree(l or nada) for l in ([f[0] for f in FIR], PISC, APAR, MUELLE, PEAT, TREN, [m[2] for m in MUROS], [Point(o[1]) for o in OBJ]))
log("superficies", len(FIR), "piscinas", len(PISC), "aparcamientos", len(APAR), "muelles", len(MUELLE), "peatonales", len(PEAT), "vías de tren", len(TREN), "muros", len(MUROS), "objetos", len(OBJ))
# edificios singulares: los que city-3d recoge en la provincia, para iluminarlos como monumentos
SING = set(); f_ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../herramientas/city-3d/data/extracts/spain.json")
if os.path.exists(f_):
    for e in json.load(open(f_)):
        if limite.contains(Point(xz((e[5], e[4])))) and e[10][0] in "wr" and not any(k in e[2].lower() for k in ("hotel", "terminal", "aparta")):
            SING.add(int(e[10][1:]) * (1 if e[10][0] == "w" else -1))
log("singulares", len(SING), "con edificio", sum(c[2] in SING for c in casas))
#
casas = [c + (k,) for k, c in enumerate(casas) if k not in set(fuera_)]; ARB_C = STRtree([c[0] for c in casas])


def semaforos():
    """[x, z, dx, dz, medio ancho, fase, grupo, sentido único, cota, segundo en que se abre]: (dx, dz) es el sentido de marcha al que manda; (x, z) la línea de parada en el eje."""
    por_nodo = defaultdict(list)
    for i, v in enumerate(vias):
        for k, m in enumerate(v["n"]):
            if m > 0 and v["k"] < 7:
                por_nodo[m].append((i, k))
    out = []; extra_sem = []
    def pon(v, p, d, l):
        n = math.hypot(*d) or 1; L = LineString(v["p"]); q = np.array(v["p"])
        y = float(np.interp(L.project(Point(p)), np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q, axis=0).T))]), v["y"])); out.append([p[0], p[1], d[0] / n, d[1] / n, v["a"] / 2, v["u"], y, v["nom"] or "", v["k"]])
    # cruces importantes de la ciudad en los que el mapa no trae ninguno: se ponen por deducción
    hay_ = cKDTree([xz(q) for q, _, _ in D["semaforos"]] or [(9e9, 9e9)]); mas = []
    luz_ = ve_ = None
    if CALLE:
        l_ = CALLE.sitios("object--traffic-light", junta=1.5); luz_ = cKDTree([q[:2] for q in l_] or [(9e9, 9e9)]); ve_ = cKDTree([q[:2] for q in CALLE.puntos if q[3] >= 1546300800] or [(9e9, 9e9)])
    for m, l in por_nodo.items():
        brazos = 0; menor = 0; mal_ = False
        for i, k in l:
            v = vias[i]; b_ = (k > 0) + (k < len(v["n"]) - 1); mal_ |= v["rot"] or v["tunel"] or v["puente"] or v["k"] == 0 or v["v"] > 60
            brazos += b_ if v["k"] in (2, 3, 4) else 0; menor += b_
        if brazos < 3 or mal_ or len({vias[i]["nom"] for i, _ in l if vias[i]["nom"]}) < 2:
            continue
        x, z = pos[m]
        if luz_ is not None and hay_.query((x, z))[0] > 30:
            n_ = len(luz_.query_ball_point((x, z), 24))
            if n_ >= 3 and all(math.dist((x, z), u) > 30 or math.dist((x, z), u) < 12 for u in mas):
                mas.append((x, z)); extra_sem.append((m, "cruce")); continue
            if n_ == 0 and len(ve_.query_ball_point((x, z), 40)) >= 6:
                continue          # hay fotos de sobra de este cruce y no sale ningún semáforo
        if hay_.query((x, z))[0] > 45 and len(ARB_C.query(Point(x, z), predicate="dwithin", distance=55)) >= 5:
            d_ = min((math.dist((x, z), u) for u in mas), default=9e9)          # los nudos de un mismo cruce van juntos; otro cruce, a más de 60 m
            if 30 < d_ < 60:
                continue
            if d_ > 30:
                mas.append((x, z))
            extra_sem.append((m, "cruce"))
    log("semáforos deducidos", len(extra_sem), "pasos con semáforo", sum(d == "paso" for _, _, d in D["semaforos"]))
    for q, m, di in D["semaforos"] + [(None, m, d) for m, d in extra_sem]:
        for i, k in por_nodo.get(m, []):
            v = vias[i]; p = v["p"]; cruce = grado[v["i"][k]] > 2
            if v["tunel"]:
                continue
            if cruce:       # el semáforo está en el propio cruce: una parada antes de llegar por cada ramal
                for s in ((-1,) if v["u"] else (-1, 1)):
                    j, l = k, 0.0; meta = radio[v["i"][k]] + 4
                    while 0 <= j + s < len(p) and l < meta:
                        l += math.dist(p[j], p[j + s]); j += s
                    if l >= meta * .8:
                        a, b = p[j], p[j - s]; f = (l - meta) / max(math.dist(a, b), .1); f = min(max(f, 0), 1); pon(v, (a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f), (b[0] - a[0], b[1] - a[1]), 0)
            else:
                # sentido: el de la vía si es única; si no, el que lleva al cruce más próximo
                s = 1
                if not v["u"]:
                    dd = {}
                    for e in (1, -1):
                        j, l = k, 0.0
                        while 0 <= j + e < len(p) and l < 60:
                            l += math.dist(p[j], p[j + e]); j += e
                            if grado[v["i"][j]] > 2:
                                dd[e] = l; break
                    s = -1 if di == "backward" else 1 if di == "forward" else min(dd, key=dd.get) if dd else 1
                if di == "paso" and not v["u"] and 0 < k < len(p) - 1:          # paso de peatones: manda en los dos sentidos
                    pon(v, p[k], (p[k - s][0] - p[k][0], p[k - s][1] - p[k][1]), 0)
                j = k + s if 0 <= k + s < len(p) else k - s; d = (p[j][0] - p[k][0], p[j][1] - p[k][1]); d = d if j == k + s else (-d[0], -d[1]); pon(v, p[k], d, 0)
    # agrupa por cruce (35 m) y da fase según el eje de llegada
    fin, grupos, nom_, cla_ = [], [], [], []
    for s in out:
        if any(math.dist(s[:2], f[:2]) < 7 and abs(s[6] - f[8]) < 4 and s[2] * f[2] + s[3] * f[3] > .7 for f in fin[-400:]):
            continue
        g = next((k for k, (x, z, _, _) in enumerate(grupos) if math.dist(s[:2], (x, z)) < 38), None)
        if g is None:
            grupos.append((s[0], s[1], s[2], s[3])); g = len(grupos) - 1
        fase = 0 if abs(s[2] * grupos[g][2] + s[3] * grupos[g][3]) > .7 else 1
        fin.append([round(s[0], 1), round(s[1], 1), round(s[2], 3), round(s[3], 3), round(s[4], 1), fase, g, 1 if s[5] else 0, round(s[6], 1)]); nom_.append(s[7]); cla_.append(s[8])
    log("semáforos", len(D["semaforos"]), "->", len(fin), "en", len(grupos), "cruces")
    fin, sobran_, seg_ = ondas.coordina(fin, nom_, cla_); m_ = ondas.medir(fin, seg_); log("semáforos coordinados: quitados a la salida del cruce", sobran_, "| encuentra verde el siguiente a menos de 250 m %.0f %% (%d) y a menos de 120 m %.0f %% (%d)" % (m_[0] * 100, m_[2], m_[1] * 100, m_[3])); return fin



def aprox(x, z):
    """Cota del terreno ya adaptado a las calles, igual que en la malla de `tesela`."""
    h = max(float(mdt([x], [z])[0]), 0.0); d, j = KD.query([x, z], k=12, distance_upper_bound=75); ok = np.isfinite(d)
    if not ok.any():
        return h
    e = d[ok] - mr[j[ok]]; w = 1 / np.maximum(e, .5) ** 4; f = min(max(1 - (e.min() - 15) / 40, 0), 1); f = f * f * (3 - 2 * f); return float((w * mz[j[ok]]).sum() / w.sum() * f + h * (1 - f))


SEM = semaforos()
# ---------------------------------------------------------------- llegadas: dónde se cede, dónde se para y qué señales lleva cada calle
# señal: 0 stop, 1 ceda, 2 límite, 3 prohibido el paso, 4 paso de peatones, 5 rotonda, 6 zona peatonal, 7 nombre de población, 8 sentido obligatorio, 9 camino
LLEG, SEN = [], []


def sobre(v, s):
    """Punto y sentido de una vía a `s` metros de su principio."""
    L = LineString(v["p"]); s = min(max(s, .5), L.length - .5); a, b, q = L.interpolate(s - .5), L.interpolate(s + .5), L.interpolate(s); d = math.hypot(b.x - a.x, b.y - a.y) or 1
    return (q.x, q.y), ((b.x - a.x) / d, (b.y - a.y) / d)


def senal(tipo, q, d, medio, val=0, lado=1, sep=.9, esc=1):
    """Poste a la derecha de quien circula según `d`, con la cara hacia él."""
    SEN.append((tipo, q[0] - d[1] * lado * (medio + sep), q[1] + d[0] * lado * (medio + sep), math.atan2(-d[0], -d[1]), val, esc))


def llega(i, k, sep):
    """Punto de la vía `i` a `sep` metros antes de su nodo extremo `k` (0 o -1), con el sentido de llegada."""
    v = vias[i]; L = lin[i].length
    if L < sep + 2:
        return None
    q, d = sobre(v, sep if k == 0 else L - sep); return q, (d if k else (-d[0], -d[1]))


ext = defaultdict(list); pasa = defaultdict(list)
for i, v in enumerate(vias):
    if v["k"] < 7 and not v["tunel"]:
        for k, m in enumerate(v["i"]):
            (ext if k in (0, len(v["i"]) - 1) else pasa)[m].append((i, 0 if k == 0 else -1))
ASEM = STRtree([Point(s[0], s[1]) for s in SEM] or [Point(9e9, 9e9)])
paradas_osm = [(Point(xz(q)), t) for t, _, q in D["senales"] if t in ("stop", "give_way")]; AST = STRtree([p for p, _ in paradas_osm] or [Point(9e9, 9e9)])
for m, l in ext.items():
    otros = {j for j, _ in l + pasa[m]}
    if len(l) + 2 * len(pasa[m]) < 3:
        continue
    rot = [j for j in otros if vias[j]["rot"]]
    for i, k in l:
        v = vias[i]
        if v["rot"] or v["puente"] or v["k"] == 0 or (v["u"] and k == 0):
            continue
        prin = [j for j in otros if j != i and vias[j]["k"] < v["k"]] if v["k"] >= 4 else []
        if not rot and not (prin and (min(vias[j]["k"] for j in prin) <= 3 or v["k"] >= 5 and len(pasa[m]) == 1)):
            continue
        r = llega(i, k, max(vias[j]["a"] for j in (rot or prin)) / 2 + 1.4)
        if r is None or len(ASEM.query(Point(r[0]), predicate="dwithin", distance=32)):
            continue
        cerca = AST.query(Point(r[0]), predicate="dwithin", distance=14); stop = any(paradas_osm[j][1] == "stop" for j in cerca)
        LLEG.append((*r[0], *r[1], v["a"] / 2, v["u"], 0 if stop else 1)); senal(0 if stop else 1, r[0], r[1], v["a"] / 2)
        if rot and lin[i].length > 40:
            q = llega(i, k, max(vias[j]["a"] for j in rot) / 2 + 22); senal(5, *q, v["a"] / 2) if q else None
    # calles de sentido único: prohibido el paso por su salida
    for i, k in l:
        v = vias[i]
        if v["u"] and k == -1 and not v["rot"] and v["k"] >= 2 and not rot and lin[i].length > 14 and len(otros) > 1:
            q = llega(i, k, max((vias[j]["a"] for j in otros if j != i), default=6) / 2 + 3.5)
            if q:
                for s in (1, -1):
                    senal(3, q[0], (-q[1][0], -q[1][1]), v["a"] / 2, 0, s)
# límites al empezar cada tramo largo, sin repetir el mismo valor cerca
puestos = defaultdict(list)
for i in sorted(range(len(vias)), key=lambda i: vias[i]["k"]):
    v = vias[i]; L = lin[i].length
    if not 1 <= v["k"] <= 5 or v["tunel"] or v["rot"] or L < (60 if v["k"] == 1 else 90) or v["v"] % 10 or not 20 <= v["v"] <= 120:
        continue
    for s, g in ((min(24, L * .2), 1), (L - min(24, L * .2), -1)):
        if g < 0 and v["u"]:
            continue
        q, d = sobre(v, s); c = (int(q[0] // 300), int(q[1] // 300), g, v["v"])
        if any(math.dist(q, u) < 260 for a in (-1, 0, 1) for b in (-1, 0, 1) for u in puestos[(c[0] + a, c[1] + b, g, c[3])]):
            continue
        puestos[c].append(q); senal(2, q, (d[0] * g, d[1] * g), v["a"] / 2, int(v["v"]), 1, 1.3 if v["k"] else 2.0)
# pueblos: su nombre en las carreteras de entrada
for n, tipo, q, hab in D["lugares"]:
    c = Point(xz(q)); R = 1500 if tipo == "city" else 850 if tipo == "town" or hab > 5000 else 420; anillo = c.buffer(R).exterior; k_ = 0
    for i in arbol_vias.query(anillo, predicate="intersects") if limite.contains(c) else ():
        v = vias[i]
        if 2 <= v["k"] <= 4 and not v["tunel"] and not v["puente"] and not v["u"] and k_ < 5:
            for p in shapely.get_parts(lin[i].intersection(anillo))[:1]:
                p = p.centroid; u, d = sobre(v, lin[i].project(p)); g = 1 if (c.x - u[0]) * d[0] + (c.y - u[1]) * d[1] > 0 else -1; senal(7, u, (d[0] * g, d[1] * g), v["a"] / 2, n, 1, 2.1); k_ += 1
# entradas a peatonales y carriles
for i, v in enumerate(vias):
    if v["k"] >= 7 and lin[i].length > 25:
        for k in (0, -1):
            if clase_n[v["i"][k]] < 7:
                q = llega(i, k, radio[v["i"][k]] + 3.0)
                if q:
                    senal(6 if v["k"] == 7 else 9, q[0], (-q[1][0], -q[1][1]), v["a"] / 2, 0, 1, .5)
# carriles con sentido pintado
FLE = []; GIR = {"through": 0, "left": 1, "right": 2, "slight_left": 1, "slight_right": 2, "sharp_left": 1, "sharp_right": 2, "through;right": 3, "left;through": 4, "through;left": 4, "right;through": 3, "through;slight_right": 3, "slight_left;through": 4, "through;slight_left": 4}
for i, v in enumerate(vias):
    if v["giros"] and v["u"] and not v["tunel"] and v["k"] >= 2:
        g = v["giros"].split("|"); L = lin[i].length; util = v["a"] - .5
        if len(g) == v["c"]:
            for s in (9.0, 34.0):
                if L > s + 6:
                    q, d = sobre(v, L - s)
                    for k, e in enumerate(g):
                        if GIR.get(e.strip()) is not None:
                            o = -util / 2 + util / v["c"] * (k + .5); FLE.append((GIR[e.strip()], q[0] - d[1] * o, q[1] + d[0] * o, math.atan2(d[0], d[1])))
# ---------------------------------------------------------------- señalización de autovía y señales de peligro, prohibición, obligación y servicios
# tipos del 10 en adelante: ficha de senales.png menos 9
CRUCE, PROT, PSEM, CURD, CURI, CURVAS, RESALTO, BAJA, SUBE_, ESTRECHO, PPEAT, NINOS, DOBLE, CIERVO, NOD, NOI, NOADEL, NOPARAR, NOEST, OBD, OBI, PASOD, UNICO, PARKING, HOSPITAL, GASOLINA, TAXI, SINSALIDA, AUTOVIA, FINAUT, FINPRO, CERRADA, BICI, CAMION, TUNEL, BUS = range(10, 46)
PAN = []                    # paneles con texto: (clase, x, z, giro, cota, medio ancho de la calzada, [líneas]); clase 0 lateral, 1 salida inmediata, 2 pórtico, 3 hito kilométrico, 4 dirección en carretera
ini0, fin0 = defaultdict(list), defaultdict(list)
for i, v in enumerate(vias):
    if v["k"] == 0:
        ini0[v["i"][0]].append(i); fin0[v["i"][-1]].append(i)
rumbo = lambda i, k: (lambda a, b: ((b[0] - a[0]) / (math.dist(a, b) or 1), (b[1] - a[1]) / (math.dist(a, b) or 1)))(*((vias[i]["p"][0], vias[i]["p"][1]) if k == 0 else (vias[i]["p"][-2], vias[i]["p"][-1])))
recta = lambda u, w: u[0] * w[0] + u[1] * w[1]
sigue = lambda i: max((j for j in ini0[vias[i]["i"][-1]] if j != i), key=lambda j: recta(rumbo(i, -1), rumbo(j, 0)), default=None)
viene = lambda i: max((j for j in fin0[vias[i]["i"][0]] if j != i), key=lambda j: recta(rumbo(j, -1), rumbo(i, 0)), default=None)


def por_autovia(i, s, d):
    """Punto de la autovía a `d` metros (negativo = antes) de la posición `s` de la vía `i`. None si se acaba."""
    s += d
    for _ in range(60):
        if s < 0:
            j = viene(i)
            if j is None:
                return None
            i = j; s += lin[i].length
        elif s > lin[i].length:
            s -= lin[i].length; j = sigue(i)
            if j is None:
                return None
            i = j
        else:
            return i, s
    return None


def en_via(tipo, i, s, val=0, lado=1, sep=1.9):
    v = vias[i]
    if not v["tunel"] and not v["puente"]:
        q, d = sobre(v, s); senal(tipo, q, d, v["a"] / 2, val, lado, sep, 1.5 if v["k"] == 0 else 1.25); return True
    return False


def corta_(u, n=30):
    """Recorta un rótulo por palabras enteras."""
    if len(u) <= n:
        return u
    k = u[:n + 1].rfind(" "); return (u[:k] if k > 8 else u[:n]).rstrip(" -,·")


def panel(clase, i, s, lineas_, lado=1, sep=3.4):
    v = vias[i]
    if v["tunel"] or v["puente"] or not lineas_:
        return False
    q, d = sobre(v, s); y = float(np.interp(s, ACU[i], v["y"])); m = v["a"] / 2
    if float(np.interp(s, ACU[i], v["s"])) > .8:
        return False
    o = 0.0 if clase == 2 else m + sep; PAN.append((clase, q[0] - d[1] * lado * o, q[1] + d[0] * lado * o, math.atan2(-d[0], -d[1]), y, m, [corta_(str(u)) for u in lineas_])); return True


pob_ = [(n, xz(q), hab, t) for n, t, q, hab in D["lugares"] if hab > 2500 or t != "village"]; KPO = cKDTree(np.array([q for _, q, _, _ in pob_]))
SAL_ = {m: (r_, n_) for _, m, r_, n_ in D["salidas"]}


def destino(i):
    """A dónde lleva un ramal: lo que diga el mapa; si no, la calle o el pueblo al que sale."""
    vis_, j = set(), i
    for _ in range(12):
        v = vias[j]; vis_.add(j)
        if v["dest"]:
            return ([v["dref"]] if v["dref"] else []) + v["dest"][:3], j
        o = [w for w, k in ext[v["i"][-1]] + pasa[v["i"][-1]] if w not in vis_]
        r_ = [w for w in o if vias[w]["k"] == 1 and vias[w]["i"][0] == v["i"][-1]]
        o = [w for w in o if vias[w]["k"] != 1]
        if o:
            w = min(o, key=lambda w: (vias[w]["rot"], vias[w]["k"])); n = vias[w]["nom"] if not vias[w]["rot"] else ""; ref = vias[w]["ref"]
            if not n:
                n = pob_[int(KPO.query(v["p"][-1])[1])][0]
            return ([ref] if ref and ref != n else []) + [n], j
        if not r_:
            break
        j = r_[0]
    return [pob_[int(KPO.query(vias[j]["p"][-1])[1])][0]], j


cu_ = defaultdict(int); limites0 = defaultdict(list)
def limite0(i, s):
    v = vias[i]; q, d = sobre(v, s); c = (int(q[0] // 400), int(q[1] // 400))
    if v["v"] % 10 or not 20 <= v["v"] <= 120 or any(math.dist(q, u) < 330 and recta(d, w) > .5 for a in (-1, 0, 1) for b in (-1, 0, 1) for u, w in limites0[(c[0] + a, c[1] + b)]):
        return
    if en_via(2, i, s, int(v["v"])):
        limites0[c].append((q, d)); cu_["límite"] += 1


for i, v in enumerate(vias):
    if v["k"] != 1 or not v["u"]:
        continue
    L = lin[i].length; m = v["i"][0]; dela = [j for j, _ in ext[m] + pasa[m] if vias[j]["k"] == 0 and j != i]
    if dela:
        # salida: preaviso a 500 m, pórtico a 220 m y panel en el propio ramal
        j = next((j for j in dela if m in vias[j]["i"] and vias[j]["i"].index(m) > 0), None); des, _ = destino(i); ref, nom = SAL_.get(v["n"][0], ("", "")); ref = ref or v["sref"]; tit = "Salida " + ref if ref else "Salida"
        if not (v["dest"] or des) and nom:
            des = [nom]
        if j is not None:
            s0 = float(ACU[j][vias[j]["i"].index(m)])
            for dist, clase in ((520, 0), (230, 2 if vias[j]["c"] > 1 else 0)):
                for ex_ in (0, 30, -30, 60, -60, 110):
                    p_ = por_autovia(j, s0, -dist - ex_)
                    if p_ and panel(clase, *p_, [tit, *des[:3], "500 m" if dist > 400 else "↗"]):
                        cu_["preaviso" if clase == 0 else "pórtico"] += 1; break
        if L > 30 and panel(1, i, min(14.0, L * .3), [tit, "↗"], -1, 1.6):
            cu_["salida"] += 1
        _, fin_ = destino(i)
        if not any(vias[w]["k"] == 0 for w, _ in ext[vias[fin_]["i"][-1]] + pasa[vias[fin_]["i"][-1]]):
            en_via(FINAUT, i, min(60.0, L * .7)) and cu_.__setitem__("fin de autovía", cu_["fin de autovía"] + 1)
        en_via(2, i, min(36.0, L * .45), int(v["v"]) if 20 <= v["v"] <= 120 else 60)
    elif any(vias[j]["k"] > 1 for j, _ in ext[m] + pasa[m]):
        # entrada: S-1a y panel con la autovía a la que lleva
        vis_, j = {i}, i; a0 = None
        for _ in range(10):
            sg = [w for w, k in ext[vias[j]["i"][-1]] + pasa[vias[j]["i"][-1]] if w not in vis_]; a0 = next((w for w in sg if vias[w]["k"] == 0), None); sg = [w for w in sg if vias[w]["k"] == 1 and vias[w]["i"][0] == vias[j]["i"][-1]]
            if a0 is not None or not sg:
                break
            j = sg[0]; vis_.add(j)
        if a0 is not None:
            en_via(AUTOVIA, i, min(16.0, L * .4)) and cu_.__setitem__("entrada", cu_["entrada"] + 1); des = v["dest"] or vias[a0]["dest"]
            panel(4, i, min(34.0, L * .7), [vias[a0]["ref"] or "Autovía", *des[:3]], 1, 2.6)
    m = v["i"][-1]
    for j in {j for j, _ in ext[m] + pasa[m] if vias[j]["k"] == 0}:
        # incorporación: ceda el paso, y recuerdo del límite nada más entrar
        if L > 40:
            en_via(1, i, L - 30, 0, 1, 1.4)
        p_ = por_autovia(j, float(ACU[j][vias[j]["i"].index(m)]), 130)
        if p_:
            limite0(*p_)
        break
for i, v in enumerate(vias):
    if v["k"] != 0:
        continue
    L = lin[i].length
    if viene(i) is None and L > 40 and not any(vias[j]["k"] == 1 for j, _ in ext[v["i"][0]]):
        en_via(AUTOVIA, i, 22) and cu_.__setitem__("entrada", cu_["entrada"] + 1); limite0(i, min(90.0, L * .8))
    if sigue(i) is None and L > 60 and any(vias[j]["k"] > 1 for j, _ in ext[v["i"][-1]] + pasa[v["i"][-1]]):
        en_via(FINAUT, i, L - 18) and cu_.__setitem__("fin de autovía", cu_["fin de autovía"] + 1)
    j = viene(i)
    if j is not None and vias[j]["v"] != v["v"]:
        limite0(i, min(12.0, L * .5))
# recuerdo del límite cada 1,5 km
vist_ = set()
for i in [i for i, v in enumerate(vias) if v["k"] == 0 and viene(i) is None] + [i for i, v in enumerate(vias) if v["k"] == 0]:
    ac_ = 700.0
    while i is not None and i not in vist_:
        vist_.add(i); L = lin[i].length; s_ = 1500 - ac_
        while s_ < L:
            limite0(i, s_); s_ += 1500
        ac_ = (ac_ + L) % 1500; i = sigue(i)
for q, km, ref in D["hitos_km"]:
    p = Point(xz(q)); j = int(arbol_vias.nearest(p)); v = vias[j]
    if v["k"] <= 4 and lin[j].distance(p) < 25:
        panel(3, j, lin[j].project(p), [ref.split(";")[0] or v["ref"], "km " + str(km).split(".")[0].split(" ")[0]], 1, 1.5) and cu_.__setitem__("kilómetro", cu_["kilómetro"] + 1)
log("autovía", dict(cu_), "paneles", len(PAN))

cu_ = defaultdict(int); sitio_ = defaultdict(list)


def suelta(tipo, i, s, g=1, lejos_=90.0, lado=1, sep=.8):
    """Señal en la vía `i` a `s` metros para quien va en el sentido `g`, si no hay otra igual cerca."""
    v = vias[i]
    if not 1 < s < lin[i].length - 1 or v["tunel"] or g < 0 and v["u"]:
        return False
    q, d = sobre(v, s); d = (d[0] * g, d[1] * g); c = (int(q[0] // 400), int(q[1] // 400))
    if any(t_ == tipo and math.dist(q, u) < lejos_ for a in (-1, 0, 1) for b in (-1, 0, 1) for t_, u in sitio_[(c[0] + a, c[1] + b)]):
        return False
    sitio_[c].append((tipo, q)); senal(tipo, q, d, v["a"] / 2, 0, lado, sep + (.5 if v["v"] >= 60 else 0)); cu_[tipo] += 1; return True


def curvas(i):
    """[(distancia, giro en grados)] donde la vía empieza a doblar de verdad."""
    L = lin[i]; out = []; s_ = 12.0
    while s_ < L.length - 12:
        a, b, c = L.interpolate(s_ - 12), L.interpolate(s_), L.interpolate(s_ + 12); u, w = (b.x - a.x, b.y - a.y), (c.x - b.x, c.y - b.y); g = math.degrees(math.atan2(u[0] * w[1] - u[1] * w[0], u[0] * w[0] + u[1] * w[1]))
        if abs(g) > 20:
            out.append((s_, g)); s_ += 30
        s_ += 4
    return out


for i, v in enumerate(vias):
    L = lin[i].length; k = v["k"]
    if k > 5 or k < 1 or v["tunel"] or v["rot"]:
        if v["tunel"] and k < 6 and L > 60:
            for q_ in (0, -1):
                for j, e_ in ext[v["i"][q_]]:
                    if j != i and vias[j]["k"] < 6 and lin[j].length > 30 and not vias[j]["tunel"]:
                        # se acerca al túnel por el extremo de la vía vecina que lo toca
                        suelta(TUNEL, j, lin[j].length - 25 if vias[j]["i"][-1] == v["i"][q_] else 25, 1 if vias[j]["i"][-1] == v["i"][q_] else -1, 60)
        continue
    if k > 1 and v["v"] >= 50 and L > 60:
        cs = curvas(i)
        for g, l_ in ((1, cs), (-1, [(L - s_, -a) for s_, a in cs[::-1]])):
            k_ = 0
            while k_ < len(l_):
                s_, a = l_[k_]; n_ = k_ + 1
                while n_ < len(l_) and l_[n_][0] - l_[n_ - 1][0] < 150:
                    n_ += 1
                if s_ > 30:
                    p_ = max(6.0, s_ - 75); t_ = CURVAS if n_ - k_ > 1 else CURD if a > 0 else CURI
                    if suelta(t_, i, p_ if g > 0 else L - p_, g, 160) and not v["u"] and v["v"] >= 60:
                        p_ += 26; suelta(NOADEL, i, p_ if g > 0 else L - p_, g, 400)
                k_ = n_
        if L > 170:
            for g in (1, -1):
                y = np.interp([20, 170] if g > 0 else [L - 20, L - 170], ACU[i], v["y"]); pe = (y[1] - y[0]) / 150
                if abs(pe) > .07:
                    suelta(SUBE_ if pe > 0 else BAJA, i, 14 if g > 0 else L - 14, g, 500)
    # vía lenta que llega a una rotonda o a un semáforo por carretera
    if v["v"] >= 60 and L > 130:
        for q_, g in ((-1, 1), (0, -1)):
            if any(vias[j]["rot"] for j, _ in ext[v["i"][q_]] + pasa[v["i"][q_]]):
                suelta(PROT, i, L - 110 if g > 0 else 110, g, 120)
    if k >= 4 and v["u"] and L > 45 and any(vias[j]["k"] <= 5 and j != i for j, _ in ext[v["i"][0]] + pasa[v["i"][0]]):
        suelta(UNICO, i, 7, 1, 70)
    if k in (3, 4, 5) and L > 70 and v["v"] <= 50:
        h_ = hash((round(v["p"][0][0]), round(v["p"][0][1]))) % 100
        if h_ < 34:
            suelta(NOEST if h_ > 9 else NOPARAR, i, min(22.0, L * .3), 1, 150)
        elif h_ < 50:
            suelta(NOEST, i, L - min(22.0, L * .3), -1, 150)
    for q_, g in ((0, 1), (-1, -1)):
        o_ = v["i"][-1 if q_ == 0 else 0]
        if k == 5 and not v["u"] and grado[o_] == 1 and grado[v["i"][q_]] > 2 and L > 25:
            suelta(SINSALIDA, i, 6 if g > 0 else L - 6, g, 40)
    # al salir a una calle de sentido único: dirección obligatoria
    for q_, g in ((-1, 1), (0, -1)):
        m = v["i"][q_]; pa = [j for j in {j for j, _ in pasa[m]} if vias[j]["u"] and not vias[j]["rot"]]
        if len(pa) == 1 and len(ext[m]) == 1 and L > 25 and k >= 3:
            w = vias[pa[0]]; n_ = w["i"].index(m); a, b = w["p"][n_], w["p"][min(n_ + 1, len(w["p"]) - 1)]; t_ = (b[0] - a[0], b[1] - a[1]); u = rumbo(i, -1) if g > 0 else tuple(-e for e in rumbo(i, 0)); cz = u[0] * t_[1] - u[1] * t_[0]
            suelta(OBD if cz > 0 else OBI, i, L - w["a"] / 2 - 4.5 if g > 0 else w["a"] / 2 + 4.5, g, 10, -1)
    if k in (2, 3, 4) and v["v"] >= 80 and L > 400 and hash((round(v["p"][0][0]), round(v["p"][-1][1]))) % 3 == 0:
        suelta(CIERVO, i, 60, 1, 4000); suelta(CIERVO, i, L - 60, -1, 4000)
# semáforo en carretera: avisado 90 m antes
for e in SEM:
    j = int(arbol_vias.nearest(Point(e[0], e[1]))); v = vias[j]
    if 1 < v["k"] < 4 and v["v"] >= 50:
        u = rumbo(j, 0); g = 1 if recta(u, (e[2], e[3])) > 0 else -1; s_ = lin[j].project(Point(e[0], e[1])) - 90 * g; suelta(PSEM, j, s_, g, 400)
# colegios, hospitales, aparcamientos, gasolineras, taxis y resaltos
for c_, q, n_ in D["sitios"]:
    p = Point(xz(q)); js = [int(j) for j in arbol_vias.query(p, predicate="dwithin", distance={"school": 90, "kindergarten": 60, "hospital": 220, "parking": 70, "fuel": 60, "taxi": 30}[c_]) if 1 < vias[j]["k"] < 6 and not vias[j]["tunel"] and not vias[j]["rot"]]
    for j in sorted(js, key=lambda j: lin[j].distance(p))[:{"school": 3, "hospital": 3}.get(c_, 1)]:
        s_ = lin[j].project(p); d_ = {"school": 45, "kindergarten": 35, "hospital": 40, "parking": 12, "fuel": 90, "taxi": 3}[c_]
        for g in (1, -1):
            suelta({"school": NINOS, "kindergarten": NINOS, "hospital": HOSPITAL, "parking": PARKING, "fuel": GASOLINA, "taxi": TAXI}[c_], j, min(max(s_ - d_ * g, 3.0), lin[j].length - 3), g, 110)


def resaltos():
    """Pasos de peatones elevados y badenes: [x, z, dx, dz, medio ancho, tipo, rampa, rojo, vía], con las medidas de la Orden FOM/3053/2008 (meseta de 4 m a 10 cm; rampa según el límite).
    Tipo 0 paso elevado, 1 meseta sin paso, 2 lomo de asno. Salen de lo que el mapa marca, de las señales de resalto vistas en las fotos junto a un paso y de los pasos pegados a un colegio."""
    out, alto, cu = [], {}, defaultdict(int); kp = cKDTree([q for q, _ in pasos] or [(9e9, 9e9)]); luz = cKDTree([s[:2] for s in SEM] or [(9e9, 9e9)]); dado = defaultdict(list)
    def pon(x, z, tipo, de, i=None):
        p = Point(x, z); js = [j for j in arbol_vias.query(p, predicate="dwithin", distance=4).tolist() if 1 < vias[j]["k"] < 7 and not vias[j]["tunel"] and not vias[j]["puente"] and not vias[j]["rot"]]
        if not js:
            return
        j = min(js, key=lambda j: (round(lin[j].distance(p), 1), vias[j]["k"])); v = vias[j]; L = lin[j].length; s_ = lin[j].project(p); rampa = 1.0 if v["v"] <= 30 else 1.5 if v["v"] <= 40 else 2.5; m = 2.3 + rampa
        if v["v"] > 60 or de != "mapa" and (v["k"] < 3 or v["v"] > 50) or L < 6 or max(v["s"]) > .05:
            return
        # la meseta no se mete en el cruce
        s_ = min(max(s_, m + 1.5 if grado[v["i"][0]] > 2 else 0), L - m - 1.5 if grado[v["i"][-1]] > 2 else L)
        if grado[v["i"][0]] > 2 and s_ < m + 1.4 or not 0 <= s_ <= L:
            return
        (x, z), d = sobre(v, min(max(s_, .6), L - .6)); c = (int(x // 60), int(z // 60))
        if any(math.dist((x, z), u) < (22 if de != "mapa" else 12) for a in (-1, 0, 1) for b in (-1, 0, 1) for u in dado[(c[0] + a, c[1] + b)]):
            return
        dado[c].append((x, z)); cu[de + " %d" % tipo] += 1; out.append([x, z, d[0], d[1], v["a"] / 2, tipo, rampa, int(hash((round(x), round(z))) % 100 < 55), j])
        if i is not None:
            alto[i] = len(out) - 1
        for g in (1, -1):
            suelta(RESALTO, j, min(max(s_ - 22 * g, 2.0), L - 2), g, 45)
    for q, t in D["resaltos"]:
        x, z = xz(q); d, i = kp.query((x, z))
        if d < 8:
            pon(*pasos[i][0], 0, "mapa", i)
        else:
            pon(x, z, 1 if t == "table" else 2, "mapa")
    if CALLE:
        for x, z, _ in CALLE.sitios("warning--road-bump", junta=6.0):
            for i in sorted(kp.query_ball_point((x, z), 50), key=lambda i: math.dist(pasos[i][0], (x, z)))[:1]:
                if i not in alto and luz.query(pasos[i][0])[0] > 15:
                    pon(*pasos[i][0], 0, "señal", i)
    for c_, q, _ in D["sitios"]:
        if c_ in ("school", "kindergarten"):
            x, z = xz(q); n = 0
            for i in sorted(kp.query_ball_point((x, z), 130), key=lambda i: math.dist(pasos[i][0], (x, z))):
                if n < 2 and i not in alto and luz.query(pasos[i][0])[0] > 25:
                    pon(*pasos[i][0], 0, "colegio", i); n += i in alto
    log("pasos elevados y badenes", len(out), dict(cu), "en la capital", sum(1 for o in out if abs(o[0]) < 9000 and abs(o[1]) < 9000)); return out, alto


RESAL, ALTO_P = resaltos(); ARB_RE = STRtree([Point(r[:2]) for r in RESAL] or [Point(9e9, 9e9)])
# las que el mapa trae con su código
COD = {"P1": CRUCE, "P3": PSEM, "P4": PROT, "P13A": CURD, "P13B": CURI, "P14A": CURVAS, "P14B": CURVAS, "P15A": RESALTO, "P15": RESALTO, "P16A": BAJA, "P16B": SUBE_, "P17": ESTRECHO, "P20": PPEAT, "P21": NINOS, "P24": CIERVO, "P25": DOBLE, "R100": CERRADA, "R101": 3, "R106": CAMION, "R302": NOD, "R303": NOI,
       "R305": NOADEL, "R307": NOPARAR, "R308": NOEST, "R400A": OBD, "R400B": OBI, "R401A": PASOD, "R402": 5, "R407A": BICI, "R500": FINPRO, "S1A": AUTOVIA, "S2A": FINAUT, "S5": TUNEL, "S11": UNICO, "S13": 4, "S15A": SINSALIDA, "S17": PARKING, "S18": TAXI, "S19": BUS, "S23": HOSPITAL, "S105": GASOLINA}
for cod, q, di, vm in D["codigos"]:
    for c_ in cod.replace(",", ";").split(";"):
        c_ = c_.split(":")[-1].split("[")[0].replace("-", "").replace(" ", "").replace("_", "").replace(".", "").upper(); t_ = COD.get(c_)
        if t_ is None:
            continue
        p = Point(xz(q)); j = int(arbol_vias.nearest(p)); v = vias[j]
        if v["k"] < 7 and lin[j].distance(p) < v["a"] / 2 + 5:
            s_ = lin[j].project(p); u, d = sobre(v, s_); lado_ = (p.x - u[0]) * -d[1] + (p.y - u[1]) * d[0]; g = 1 if v["u"] or lado_ >= 0 else -1; suelta(t_, j, s_, g, 12, 1 if lado_ * g >= 0 or abs(lado_) < .5 else -1)
ROT_ = {n: k for k, n in enumerate(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "rotulos.txt"), encoding="utf-8").read().split("\n")) if n}
TDA = [(Point(xz(q)), ROT_.get(c, ROT_["TIENDA"])) for c, q in D["tiendas"]]; TDA = [t for t in TDA if MARCO.contains(t[0])]
def locales_vistos(TDA):
    n_ = len(TDA); hay_ = cKDTree([(p.x, p.y) for p, _ in TDA] or [(9e9, 9e9)]); L_ = [q for q in CALLE.locales if hay_.query(q[:2])[0] > 4.5]; TDA += [(Point(x, z), ro) for x, z, ro, _ in L_]; a_ = cKDTree([(p.x, p.y) for p, _ in TDA] or [(9e9, 9e9)])
    R_ = [(x, z) for x, z, _ in CALLE.sitios("object--sign--store", junta=5.0) if a_.query((x, z))[0] > 5]; TDA += [(Point(x, z), CALLE.corriente(x, z)) for x, z in R_]; log("locales: del mapa", n_, "de las fotos", sum(t[1] < 96 for t in TDA[n_:]), "otros huecos", sum(t[1] >= 96 for t in TDA))
    return TDA


if CALLE:
    TDA = locales_vistos(TDA)
ARB_TD = STRtree([p for p, _ in TDA] or [Point(9e9, 9e9)])
FAR_R = [Point(xz(q)) for q in D["farolas"]]; FAR_R = [p for p in FAR_R if MARCO.contains(p)] + ([Point(x, z) for x, z, _ in CALLE.sitios("object--street-light", junta=7.0)] if CALLE else []); ARB_FR = STRtree(FAR_R or [Point(9e9, 9e9)])
log("otras señales", sum(cu_.values()), dict(cu_), "| comercios del mapa", len(TDA), "farolas del mapa", len(FAR_R))
ARB_PN = STRtree([Point(p[1], p[2]) for p in PAN] or [Point(9e9, 9e9)])
def senales_vistas(SEN):
    arb_ = STRtree([Point(s[1], s[2]) for s in SEN] or [Point(9e9, 9e9)]); quita_ = set(); pon_ = []; cu_ = defaultdict(int)
    for x, z, t_ in CALLE.sitios(("regulatory--", "warning--", "information--"), junta=1.5):
        k_ = calle_datos.senal_de(t_)
        if k_ is None:
            continue
        ti_ = globals()[k_[0]] if isinstance(k_[0], str) else k_[0]; p = Point(x, z); js = [j for j in arbol_vias.query(p, predicate="dwithin", distance=20).tolist() if vias[j]["k"] < 7 and not vias[j]["tunel"] and lin[j].length > 3]
        if not js:
            continue
        j = min(js, key=lambda j: lin[j].distance(p) - vias[j]["a"] / 2); v = vias[j]; u, d = sobre(v, lin[j].project(p)); lat = (x - u[0]) * -d[1] + (z - u[1]) * d[0]
        if not v["u"] and lat < 0:
            d = (-d[0], -d[1]); lat = -lat
        m_ = v["a"] / 2 + .55
        if abs(lat) < m_:      # el poste nunca en la calzada
            f_ = m_ + .2 if lat >= 0 else -m_ - .2; x, z = u[0] - d[1] * f_, u[1] + d[0] * f_
        gi = math.atan2(-d[0], -d[1]); val = k_[1]
        for q in arb_.query(Point(x, z), predicate="dwithin", distance=24).tolist():
            if SEN[q][0] == ti_ and abs((SEN[q][3] - gi + math.pi) % (2 * math.pi) - math.pi) < .8:
                quita_.add(q)
        pon_.append((ti_, x, z, gi, val, 1.5 if v["k"] == 0 else 1.25 if v["k"] == 1 else 1)); cu_[ti_] += 1
    SEN = [s for k, s in enumerate(SEN) if k not in quita_] + pon_; log("señales de las fotos", len(pon_), "en lugar de", len(quita_), dict(cu_))
    return SEN


if CALLE:
    SEN = senales_vistas(SEN)
ARB_SE, ARB_LL, ARB_FL = (STRtree(l or [Point(9e9, 9e9)]) for l in ([Point(s[1], s[2]) for s in SEN], [Point(l[0], l[1]) for l in LLEG], [Point(f[1], f[2]) for f in FLE]))
log("llegadas", len(LLEG), "señales", {k: sum(s[0] == k for s in SEN) for k in range(46)}, "flechas", len(FLE))
# ---------------------------------------------------------------- locales con portón: un hueco en la acera y en el edificio para entrar con el coche
NEG = {"t": [], "c": [], "g": []}
for c, q in D["negocios"]:
    p = xz(q)
    if limite.contains(Point(p)) and all(math.dist(p, o) > 60 for o in NEG[c]):
        NEG[c].append((round(p[0]), round(p[1])))
PORT = []; AHI = STRtree([h["g"] for h in HITOS if h["g"] is not None] + [c["q"] for c in CAMPOS])


def portal(t, x, z):
    p = Point(x, z); mejor = None
    for j in arbol_vias.query(p, predicate="dwithin", distance=110):
        v = vias[j]; L = lin[j]
        if not 2 <= v["k"] <= 6 or v["tunel"] or v["puente"] or v["rot"] or float(np.max(v["s"])) > .05 or L.length < 18:
            continue
        s0 = L.project(p)
        for ds in (0, 7, -7, 14, -14, 22, -22, 32, -32, 45, -45, 60, -60):
            s = s0 + ds
            if not 9 < s < L.length - 9:
                continue
            q, d = sobre(v, s); pref = 1 if (x - q[0]) * -d[1] + (z - q[1]) * d[0] >= 0 else -1
            for l in (pref, -pref):
                n = (-d[1] * l, d[0] * l); e = v["a"] / 2 + 2.9; f = lambda a, b: (q[0] + n[0] * a + d[0] * b, q[1] + n[1] * a + d[1] * b); c = f(e + 4.8, 0)
                nota = math.dist(c, (x, z)) + abs(ds) * .2 + (8 if l != pref else 0)
                if mejor and nota >= mejor[0]:
                    continue
                rect = Polygon([f(e, -4.3), f(e, 4.3), f(e + 9.6, 4.3), f(e + 9.6, -4.3)]); cor = Polygon([f(0, -2.7), f(0, 2.7), f(e + 8.8, 2.7), f(e + 8.8, -2.7)])
                if len(ARB_H.query(rect.buffer(.8), predicate="intersects")) or any(h != j for h in ARB_H.query(cor, predicate="intersects")) or len(AHI.query(rect, predicate="intersects")) or any(rect.distance(o["rect"]) < 3 for o in PORT):
                    continue
                if abs(float(mdt([c[0]], [c[1]])[0]) - aprox(*q)) > 3.5:
                    continue
                mejor = (nota, rect, cor, f(e, 0), math.atan2(n[0], n[1]), q, Polygon([f(v["a"] / 2 + .3, -4.3), f(v["a"] / 2 + .3, 4.3), f(e + 9.6, 4.3), f(e + 9.6, -4.3)]))
    return mejor


for t in "tc":
    for k, (x, z) in enumerate(NEG[t]):
        m = portal(t, x, z)
        if m:
            PORT.append({"t": t, "rect": m[1], "cor": m[2], "hueco": m[6]}); NEG[t][k] = (x, z, round(m[3][0], 2), round(m[3][1], 2), round(m[4], 4))
ARB_G = STRtree([p["rect"] for p in PORT] or [Point(9e9, 9e9)]); log("locales con portón", len(PORT), "de", len(NEG["t"]) + len(NEG["c"]))
# ---------------------------------------------------------------- monumentos con nombre de toda la provincia
pueblos = [(n, xz(q), {"city": 3.0, "town": 1.6}.get(t, 1.0 if hab > 500 else .4)) for n, t, q, hab in D["lugares"]]; MON, vis_, nuevos = [], defaultdict(list), defaultdict(int)
for n, tipo, q, ide, ed_, wd, linea in sorted(D["monumentos"], key=lambda e: (not e[5], not e[4])):
    x, z = xz(q); cl = n.lower().strip()
    if not limite.contains(Point(x, z)) or any(math.dist((x, z), u) < 400 for u in vis_[cl]) or len(n) < 4:
        continue
    vis_[cl].append((x, z)); pob = min(pueblos, key=lambda e: math.dist(e[1], (x, z)) / e[2])[0]; MON.append([n[:60], tipo, round(x), round(z), pob])
    if ide and ed_:
        SING.add(ide); continue
    if tipo not in ("dolmen", "castillo", "puerta", "acueducto", "cruz", "molino", "ruinas", "torre", "ermita") or any(math.dist((x, z), (h["x"], h["z"])) < (150 if tipo in ("castillo", "ruinas") else 45) for h in HITOS):
        continue
    if tipo == "acueducto" and linea and len(linea) > 1:
        l = LineString([xz(u) for u in linea]).simplify(1.0)
        if l.length > 25:
            HITOS.append({"id": "acueducto", "nombre": n, "x": round(x, 1), "z": round(z, 1), "y": 0, "giro": 0, "corto": 0, "largo": 0, "g": None, "linea": [[round(u[0], 1), round(aprox(*u), 1), round(u[1], 1)] for u in l.segmentize(9.0).coords][:60]}); nuevos["acueducto"] += 1
        continue
    r = {"castillo": 7, "dolmen": 7, "ruinas": 9, "puerta": 5, "ermita": 6, "molino": 5}.get(tipo, 2); p = Point(x, z); j = ARB_H.query_nearest(p, return_distance=True); g = 0.0
    if len(AC0.query(p, predicate="dwithin", distance=r * .5)):
        continue
    u = shapely.ops.nearest_points(lin[int(j[0][0])], p)[0]; d = math.dist((u.x, u.y), (x, z)) or 1; hueco = vias[int(j[0][0])]["a"] / 2 + r + 1.5
    if d < hueco:       # encima de la calle: se aparta a su borde
        x, z = (u.x + (x - u.x) / d * hueco, u.y + (z - u.y) / d * hueco) if d > .2 else (x + hueco, z)
        if len(ARB_H.query(Point(x, z).buffer(r * .7), predicate="intersects")) or len(AC0.query(Point(x, z), predicate="dwithin", distance=r * .6)):
            continue
    HITOS.append({"id": "m_" + tipo, "nombre": n, "x": round(x, 1), "z": round(z, 1), "y": round(aprox(x, z), 1), "giro": round(math.atan2(u.x - x, u.y - z), 2), "corto": 0, "largo": 0, "g": None}); nuevos[tipo] += 1
# lo que OpenStreetMap no marca como monumento pero sí conocen los hitos del juego o la lista de city-3d (Wikidata, CC0)
def clase_de(n):
    n = n.lower(); return next((c for k, c in (("dolmen", "dolmen"), ("tholos", "dolmen"), ("castillo", "castillo"), ("alcazaba", "castillo"), ("fortaleza", "castillo"), ("acueducto", "acueducto"), ("puente", "puente"), ("plaza de toros", "toros"), ("torre", "torre"), ("faro", "torre"), ("ermita", "ermita"), ("iglesia", "iglesia"), ("parroquia", "iglesia"), ("basilica", "iglesia"), ("basílica", "iglesia"), ("capilla", "iglesia"), ("colegiata", "iglesia"), ("convento", "iglesia"), ("museo", "museo"), ("teatro", "teatro"), ("puerta", "puerta"), ("arco ", "puerta"), ("ayuntamiento", "ayuntamiento"), ("villa romana", "ruinas"), ("necr", "ruinas"), ("yacimiento", "ruinas"), ("termas", "ruinas"), ("ciudad romana", "ruinas"), ("cerro", "ruinas")) if k in n), "monumento")


FAMA = [(h["nombre"] or "", h["x"], h["z"]) for h in HITOS if h.get("nombre") and h["id"] in ("puente_nuevo", "rosaleda", "faro", "torre_vigia", "plaza_toros", "alcazaba", "gibralfaro", "castillo")]
for e in json.load(open(f_)):
    if 36.2 < e[4] < 37.4 and -5.7 < e[5] < -3.7 and not any(k in e[2].lower() for k in ("terminal", "selwo", "banco")):
        x, z = xz((e[5], e[4])); FAMA.append((e[2], x, z))
palabras = lambda n: {w for w in "".join(c if c.isalnum() else " " for c in n.lower()).split() if len(w) > 4 and w not in ("málaga", "nuestra", "señora", "museo", "iglesia", "castillo", "torre", "santa", "palacio")}
for n, x, z in FAMA:
    if len(n) < 4 or not limite.contains(Point(x, z)) or any(math.dist((x, z), (m[2], m[3])) < (45 if not palabras(n) & palabras(m[0]) else 400) and (palabras(n) & palabras(m[0]) or n.lower() == m[0].lower()) for m in MON):
        continue
    MON.append([n[:60], clase_de(n), round(x), round(z), min(pueblos, key=lambda e: math.dist(e[1], (x, z)) / e[2])[0]]); nuevos["lista"] += 1
log("monumentos", len(MON), "con modelo nuevo", dict(nuevos))


ARB_K = {c: STRtree(l or [Point(9e9, 9e9)]) for c, l in capas.items()}
log("capas", {c: len(l) for c, l in capas.items()})
ends = None


def paralela(v, d):
    """Línea a `d` metros a la derecha del sentido; Z = altura propia si va alzada, SUELO si apoya en el terreno."""
    p = v["p"]; out = []
    for i in range(len(p)):
        a = p[max(i - 1, 0)]; b = p[min(i + 1, len(p) - 1)]
        u = (p[i][0] - a[0], p[i][1] - a[1]) if i else (b[0] - p[i][0], b[1] - p[i][1])
        w = (b[0] - p[i][0], b[1] - p[i][1]) if i < len(p) - 1 else u
        lu, lw = math.hypot(*u) or 1, math.hypot(*w) or 1
        n1, n2 = (-u[1] / lu, u[0] / lu), (-w[1] / lw, w[0] / lw)
        m = (n1[0] + n2[0], n1[1] + n2[1]); lm = math.hypot(*m)
        if lm < 0.5:
            m, k = n1, 1.0
        else:
            m = (m[0] / lm, m[1] / lm); k = min(1.6, 1 / max(0.3, m[0] * n1[0] + m[1] * n1[1]))
        out.append((p[i][0] + m[0] * d * k, p[i][1] + m[1] * d * k))
    return out


def trocear(p):
    """Un polígono con patios se corta por ellos: el juego solo dibuja contornos sin huecos."""
    p = shapely.geometry.polygon.orient(p, 1.0); hue = [h for h in p.interiors if Polygon(h).area > 9]
    if not hue:
        return [shapely.geometry.polygon.orient(Polygon(p.exterior), 1.0)]
    p = Polygon(p.exterior, hue); c = max(hue, key=lambda h: Polygon(h).area); q = Polygon(c).centroid; r = list(p.minimum_rotated_rectangle.exterior.coords); a, b = max(((r[0], r[1]), (r[1], r[2])), key=lambda e: math.dist(*e))
    d = math.dist(a, b) or 1; u = ((b[0] - a[0]) / d, (b[1] - a[1]) / d); L = 2000; out = []
    for s in (-1, 1):
        # medio plano a cada lado de una línea transversal que pasa por el patio
        w = Polygon([(q.x - u[1] * L, q.y + u[0] * L), (q.x + u[1] * L, q.y - u[0] * L), (q.x + u[1] * L + u[0] * L * s, q.y - u[0] * L + u[1] * L * s), (q.x - u[1] * L + u[0] * L * s, q.y + u[0] * L + u[1] * L * s)])
        for t in poligonos(shapely.make_valid(p.intersection(w))):
            if t.area > 6:
                out += trocear(t)
    return out


def empaquetar(d):
    """Saca del JSON lo que más pesa (alturas y mallas) y lo deja en enteros de 16 bits con diferencias, un plano por byte."""
    d = dict(d); sal_ = []; g = []; h = np.array(d.pop("h"), "i8").reshape(NG + 1, NG + 1); e = h.copy(); e[1:, 1:] = h[1:, 1:] - h[1:, :-1] - h[:-1, 1:] + h[:-1, :-1]; e[0, 1:] = h[0, 1:] - h[0, :-1]; e[1:, 0] = h[1:, 0] - h[:-1, 0]; e[0, 0] = 0; sal_.append(e.ravel())
    if "f" in d:
        q_, f_ = d.pop("f"); d["nf"] = len(q_); sal_ += [np.diff(np.array(q_, "i8"), prepend=0)] + [np.diff(np.array(w_, "i8"), prepend=0) for w_ in f_]
    for clave_, v, ix in [("v", d.pop("v", None), d.pop("i", None)), ("av", d.pop("av", None), d.pop("ai", None))] + [("fi%d" % q[0], q[1], q[2]) for q in d.pop("fi", [])] + [("fr%d" % q[0], q[1], q[2]) for q in d.pop("fr", [])]:
        if not v or not ix:
            continue
        p = np.rint(np.array(v) * 100).astype("i8").reshape(-1, 2); p = np.diff(p, axis=0, prepend=0); t = np.array(ix, "i8").reshape(-1, 3); k = t.argmin(1); r = np.arange(len(t)); t = np.stack([t[r, (k + j) % 3] for j in range(3)], 1); t = t[np.lexsort((t[:, 1], t[:, 0]))]
        g.append([clave_, len(p), len(t)]); sal_ += [p[:, 0], p[:, 1], np.diff(t[:, 0], prepend=0), t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]]
    w = np.concatenate(sal_)
    if np.abs(w).max() > 32767:
        raise ValueError("fuera de 16 bits")
    w = np.frombuffer(w.astype("<i2").tobytes(), "u1").reshape(-1, 2); d["h0"] = int(h[0, 0]); d["g"] = g; return json.dumps(d, separators=(",", ":")).encode(), w[:, 0].tobytes() + w[:, 1].tobytes()


def en_fino(H, n):
    """La malla de 10 m leída en los nudos de 2,5 m, con la misma diagonal que el juego."""
    nf = (n - 1) * SUB + 1; K = np.arange(nf); q = np.minimum(K // SUB, n - 2); t = (K - q * SUB) / SUB; j, i = np.meshgrid(q, q, indexing="ij"); w, u = np.meshgrid(t, t, indexing="ij")
    a, b, c, d = H[j, i], H[j, i + 1], H[j + 1, i], H[j + 1, i + 1]; return np.where(u >= w, a + (b - a) * u + (d - b) * w, a + (d - c) * u + (c - a) * w)


def afinar(H, gx, gz, n, idx, moja, amplia, cerca):
    """Terreno a 2,5 m junto a las calles: la calzada y su acera van llanas de lado a lado a la cota de su eje, con ribazos a los lados.
    Dos calles a distinta altura (las dos orillas de un arroyo) ya no se tuercen la una a la otra. Devuelve H, la malla fina y qué cuadros la usan."""
    g2 = G / SUB; nf = (n - 1) * SUB + 1; fx = gx[0] + np.arange(nf) * g2; fz = gz[0] + np.arange(nf) * g2; B = en_fino(H, n); R = 15.0
    num, den, emin, epav = np.zeros((nf, nf)), np.zeros((nf, nf)), np.full((nf, nf), 99.0), np.full((nf, nf), 99.0)
    lado_ = lambda a, b, o: (max(0, int(math.ceil((a - o) / g2))), min(nf, int(math.floor((b - o) / g2)) + 1))
    for i in idx:
        v = vias[i]
        if not v["apoya"]:
            continue
        p = np.array(v["p"]); z = v["z"] + np.minimum(v["s"], 1.0); m = v["a"] / 2; i0, i1 = lado_(p[:, 0].min() - m - R, p[:, 0].max() + m + R, gx[0]); j0, j1 = lado_(p[:, 1].min() - m - R, p[:, 1].max() + m + R, gz[0])
        if i1 <= i0 or j1 <= j0:
            continue
        D_, Z_ = np.full((j1 - j0, i1 - i0), 1e9), np.zeros((j1 - j0, i1 - i0))
        for k in range(len(p) - 1):
            (ax, az), (bx, bz) = p[k], p[k + 1]; a0, a1 = lado_(min(ax, bx) - m - R, max(ax, bx) + m + R, gx[0]); b0, b1 = lado_(min(az, bz) - m - R, max(az, bz) + m + R, gz[0])
            if a1 <= a0 or b1 <= b0:
                continue
            dx, dz = bx - ax, bz - az; X_, W_ = fx[a0:a1][None, :] - ax, fz[b0:b1][:, None] - az; t = np.clip((X_ * dx + W_ * dz) / max(dx * dx + dz * dz, 1e-9), 0, 1); d = np.hypot(X_ - t * dx, W_ - t * dz)
            sl = (slice(b0 - j0, b1 - j0), slice(a0 - i0, a1 - i0)); me = d < D_[sl]; D_[sl] = np.where(me, d, D_[sl]); Z_[sl] = np.where(me, z[k] + (z[k + 1] - z[k]) * t, Z_[sl])
        e = D_ - m; pr = .6 ** v["k"] * (.1 if v["k"] > 6 else 1.0); w = np.where(e > 0, 1 / (np.maximum(e, 0) + .35) ** 4, 66.6 * (3 - 2 * np.clip(D_ / m, 0, 1)) ** 4) * pr; w = np.where(e < R, w, 0)
        sl = (slice(j0, j1), slice(i0, i1)); num[sl] += w * Z_; den[sl] += w; emin[sl] = np.minimum(emin[sl], e + (1.8 if v["k"] == 8 else 0))
        if v["k"] < 8:
            epav[sl] = np.minimum(epav[sl], e)
    hay = den > 0; T = np.where(hay, num / np.maximum(den, 1e-30), B)
    # en los cruces, las rasantes se funden
    cru = [(XY[q][0], XY[q][1], radio[q] + 5) for q in {q for i in idx for q in vias[i]["i"]} if grado[q] > 2 and apoyado[q]]; M = np.zeros((nf, nf), bool)
    for x, z, rr in cru:
        i0, i1 = lado_(x - rr, x + rr, gx[0]); j0, j1 = lado_(z - rr, z + rr, gz[0])
        if i1 > i0 and j1 > j0:
            M[j0:j1, i0:i1] |= np.hypot(fx[i0:i1][None, :] - x, fz[j0:j1][:, None] - z) < rr
    fir = (hay & (emin < 3.7)).astype(float)
    for _ in range(3):
        c_ = ndimage.uniform_filter(fir, 3); S = ndimage.uniform_filter(T * fir, 3) / np.maximum(c_, 1e-9); T = np.where(M & (fir > 0) & (np.abs(S - T) < .7), S, T)
    FX, FZ = np.meshgrid(fx, fz); rit = np.where(np.hypot(FX - TAJO[0], FZ - TAJO[1]) < 230, 5.0, .8); lim = np.maximum(emin - 3.6, 0) * rit
    f = np.clip((emin - 11) / 4, 0, 1); F = np.where(hay & (emin < R), (T + np.clip(B - T, -lim, lim * 1.25)) * (1 - f) + B * f, B); tol = np.where(emin <= 3.7, np.where(epav <= 3.7, .07, .2), np.where(emin <= 9, .5, 1.4)); tol = np.where(ndimage.minimum_filter(emin, 33) < 40, tol, 1e9)

    def dentro_de(g, mar):
        x0, z0, x1, z1 = g.bounds; i0, i1 = lado_(x0 - mar, x1 + mar, gx[0]); j0, j1 = lado_(z0 - mar, z1 + mar, gz[0]); return (slice(j0, j1), slice(i0, i1)) if i1 > i0 and j1 > j0 else None
    # campos y piscinas llanos
    for i in ARB_F.query(amplia):
        c_ = CAMPOS[i]; g = ROSA["g"] if c_["est"] else c_["q"]; sl = dentro_de(g, 9)
        if sl:
            d = np.maximum(shapely.distance(g, shapely.points(FX[sl], FZ[sl])) - 2.0, 0); F[sl] = np.where(emin[sl] > 3.6, c_["y"] + np.clip(F[sl] - c_["y"], -d * .8, d * .8), F[sl]); tol[sl] = np.where(d <= 0, np.minimum(tol[sl], .12), np.minimum(tol[sl], .5))
    for i in ARB_PI.query(amplia):
        g = PISC[i]; sl = dentro_de(g, 5)
        if sl and cerca(g.centroid.x, g.centroid.y):
            d = np.maximum(shapely.distance(g, shapely.points(FX[sl], FZ[sl])) - 1.9, 0); q = F[sl][d <= 0]
            if len(q) and np.ptp(q) > .25 and emin[sl].min() > 0:
                y = float(np.median(q)); F[sl] = np.where(emin[sl] > 3.6, y + np.clip(F[sl] - y, -d * .9, d * .9), F[sl]); tol[sl] = np.where(d <= 0, np.minimum(tol[sl], .12), np.minimum(tol[sl], .5))
    # el agua, a su nivel hasta la misma orilla; el mar, a cero
    if moja.any():
        _, (jj, ii) = ndimage.distance_transform_edt(~moja, return_indices=True); lej = np.hypot(jj - np.arange(n)[:, None], ii - np.arange(n)[None, :]) > 2; N_ = en_fino(np.where(lej, H - .8, H[jj, ii]), n)
        for i in ARB_AG.query(amplia):
            g = AGUA_P[i]; sl = dentro_de(g, 0)
            if sl:
                shapely.prepare(g); d = shapely.contains_xy(g, FX[sl], FZ[sl]) & (emin[sl] > 2.6); F[sl] = np.where(d, np.minimum(F[sl], N_[sl]), F[sl]); tol[sl] = np.where(d & (tol[sl] < 1e8), np.minimum(tol[sl], .6), tol[sl])
    for i in ARB_K["w"].query(amplia):
        g = capas["w"][i]
        if g.area > 4e5:
            sl = dentro_de(g, 0)
            if sl:
                F[sl] = np.where(shapely.contains_xy(g, FX[sl], FZ[sl]) & (emin[sl] > 2.6) & (F[sl] < 1.5), 0.0, F[sl])
    F = np.round(F, 2); H = F[::SUB, ::SUB].copy(); L = en_fino(H, n); ra = np.abs(F - L) / tol; qm = np.zeros((n - 1, n - 1))
    for a in range(SUB + 1):
        for b in range(SUB + 1):
            qm = np.maximum(qm, ra[a:a + (n - 1) * SUB:SUB, b:b + (n - 1) * SUB:SUB])
    fq = qm > 1; K = np.arange(nf); q1, q0 = np.minimum(K // SUB, n - 2), np.maximum(K - 1, 0) // SUB
    libre_ = fq[np.ix_(q1, q1)] & fq[np.ix_(q1, q0)] & fq[np.ix_(q0, q1)] & fq[np.ix_(q0, q0)]; return H, np.where(libre_, F, L), fq, libre_


def tesela(tij):
    """Construye las celdas de una tesela de 2 x 2 km. Devuelve [(ci, cj, bytes)] y estadísticas."""
    ti, tj = tij; ox, oz = ti * TESELA * CELDA, tj * TESELA * CELDA; lado = TESELA * CELDA
    dentro = box(ox, oz, ox + lado, oz + lado); amplia = dentro.buffer(MARGEN, join_style="mitre")
    idx = sorted(int(i) for i in ARB_H.query(amplia, predicate="intersects"))
    rng = random.Random(ti * 7919 + tj); foto, copas = ORTO.get((ti, tj), (None, None))

    def cubierta(p):
        """Color medio del tejado visto desde el aire, o None."""
        if foto is None:
            return None
        x0, z0, x1, z1 = p.bounds; i0, i1 = max(0, int((x0 - ox) // 4)), min(500, int((x1 - ox) // 4) + 1); j0, j1 = max(0, int((z0 - oz) // 4)), min(500, int((z1 - oz) // 4) + 1)
        if i1 <= i0 or j1 <= j0:
            return None
        X_, Z_ = np.meshgrid(ox + (np.arange(i0, i1) + .5) * 4, oz + (np.arange(j0, j1) + .5) * 4); m_ = shapely.contains_xy(p.buffer(-1.5), X_, Z_)
        if not m_.any():
            m_ = shapely.contains_xy(p, X_, Z_)
        return tuple(float(u) for u in np.median(foto[j0:j1, i0:i1][m_], axis=0)) if m_.any() else None
    # ---------------- malla de alturas adaptada a las calles
    m = int(MARGEN / G) + 1; n = TESELA * NG + 2 * m + 1
    gx = ox + (np.arange(n) - m) * G; gz = oz + (np.arange(n) - m) * G; X, Z = np.meshgrid(gx, gz)
    H = np.maximum(mdt(X, Z), 0.0)
    agua = np.zeros_like(H, bool)
    for i in ARB_K["w"].query(amplia):
        q = capas["w"][i]
        if q.area > 4e5:
            agua |= shapely.contains_xy(q, X, Z)
    if idx:
        d, j = KD.query(np.column_stack([X.ravel(), Z.ravel()]), k=12, distance_upper_bound=75)
        ok = np.isfinite(d); j = np.where(ok, j, 0); e = np.where(ok, d - mr[j], 1e9)
        # pesos muy dominados por la calle más próxima, para fundir dos rasantes vecinas sin escalón
        w = np.where(ok, 1 / np.maximum(e, 0.5) ** 4, 0); sw = w.sum(1); zc = np.where(sw > 0, (w * mz[j]).sum(1) / np.maximum(sw, 1e-12), 0)
        f = np.clip(1 - (e.min(1) - 15) / 40, 0, 1); f = f * f * (3 - 2 * f)
        H = np.where(f.reshape(H.shape) > 0, zc.reshape(H.shape) * f.reshape(H.shape) + H * (1 - f.reshape(H.shape)), H)
    # campos llanos, salvo donde mandan las calles
    lejos_ = e.min(1).reshape(H.shape) > 15 if idx else np.ones_like(H, bool)
    for i in ARB_F.query(amplia):
        f_ = CAMPOS[i]; H[lejos_ & shapely.contains_xy((ROSA["g"] if f_["est"] else f_["q"]).buffer(9), X, Z)] = f_["y"]
    if math.dist((TAJO[0], TAJO[1]), (ox + lado / 2, oz + lado / 2)) < lado * 1.5:
        a_, b_ = (X - TAJO[0]) * TAJO[2] + (Z - TAJO[1]) * TAJO[3], np.abs((X - TAJO[0]) * -TAJO[3] + (Z - TAJO[1]) * TAJO[2])
        # paredes casi verticales: 22 m a cada lado del eje del río y labio en 12 m más
        corte = np.clip((np.abs(a_) - 20) / 11, 0, 1); corte = corte * corte * (3 - 2 * corte); hondo = TAJO[4] - 92 + np.clip(b_ - 60, 0, None) * .12; f = np.clip((150 - b_) / 50, 0, 1)
        # las calles con tráfico pegadas al borde conservan su suelo; debajo del propio puente, el corte entero
        firmes_ = [LineString(vs_["p"]).buffer(vs_["a"] / 2) for vs_ in (vias[i] for i in idx) if vs_["k"] < 6 and not vs_["puente"] and math.dist(vs_["p"][0], TAJO[:2]) < 700]
        if firmes_:
            r_ = np.clip((shapely.distance(unary_union(firmes_), shapely.points(X, Z)) - 4) / 9, 0, 1); f = f * np.where(b_ < 13, 1, r_ * r_ * (3 - 2 * r_))
        H = np.where((np.abs(a_) < 31) & (b_ < 150), H * (1 - f) + np.minimum(H, hondo + (H - hondo) * corte) * f, H)
    # cauces: el relieve de 25 m los deja a ras de las calles
    PT = shapely.points(X, Z); firmes_ = [huellas[i] for i in idx if not vias[i]["puente"] and not vias[i]["tunel"]] + [rlin[j].buffer(2.5) for j in ARB_RV.query(amplia) if RV and not RV[j]["puente"] and not RV[j]["tunel"]]; FU = unary_union(firmes_) if firmes_ else None
    hondo_ = np.zeros_like(H)
    for i in ARB_CU.query(amplia):
        a_, k_, c_ = CURSOS[i]; d_ = shapely.distance(c_, PT); hondo_ = np.maximum(hondo_, {"river": 3.6, "canal": 2.2, "stream": 2.0}.get(k_, 1.0) * np.clip(1 - (d_ - a_ / 2) / (9 if k_ == "river" else 7), 0, 1))
    for i in ARB_AG.query(amplia):
        g_ = AGUA_P[i]; rio_ = g_.area < 4e6 and len(ARB_CU.query(g_, predicate="intersects")) > 0 and any(CURSOS[c_][1] in ("river", "canal") for c_ in ARB_CU.query(g_, predicate="intersects")); hondo_ = np.maximum(hondo_, (3.6 if rio_ else 1.0) * np.clip(1 - shapely.distance(g_, PT) / 9, 0, 1))
    e_, j_ = KB.query(np.column_stack([X.ravel(), Z.ravel()]), k=8, distance_upper_bound=42); ok_ = np.isfinite(e_); j_ = np.where(ok_, j_, 0); cap_ = np.where(ok_, bajo_p[j_, 2] - bajo_p[j_, 3] + np.maximum(0, e_ - bajo_p[j_, 4] - 5) * .45, 1e9).min(1).reshape(H.shape)
    toca_ = (hondo_ > 0) | (cap_ < H)
    if toca_.any():
        # ni las calles apoyadas ni los edificios pierden su suelo
        r_ = np.ones_like(H)
        if FU is not None:
            r_[toca_] = np.clip((shapely.distance(FU, PT[toca_]) - 1.0) / 8, 0, 1)
        cs_ = [casas[i][0] for i in ARB_C.query(amplia)]
        if cs_:
            r_[toca_] *= np.clip(shapely.distance(unary_union(cs_), PT[toca_]) / 5, 0, 1)
        r_ = r_ * r_ * (3 - 2 * r_); M_ = np.minimum(H - hondo_ * (H > 0), cap_); H = np.where(toca_, np.minimum(H, H + (M_ - H) * r_), H); H = np.where(toca_ & (hondo_ > 0), np.maximum(H, 0.0), H)
    # la lámina de agua va llana de orilla a orilla y baja poco a poco con el río
    moja = np.zeros_like(H, bool)
    for i in ARB_AG.query(amplia):
        moja |= shapely.contains_xy(AGUA_P[i], X, Z)
    if moja.any():
        mn_ = ndimage.minimum_filter(np.where(moja, H, 1e6), size=5); pe_ = ndimage.uniform_filter(moja.astype(float), size=7); H = np.where(moja, ndimage.uniform_filter(np.where(moja, mn_, 0.0), size=7) / np.maximum(pe_, 1e-6), H)
    H[agua & (H < 1.5)] = 0.0
    if not idx and H.max() <= 0.01:
        return [], None
    emin_ = e.min(1).reshape(H.shape) if idx else np.full_like(H, 1e9)
    H, HF, FQ, LIB = afinar(H, gx, gz, n, idx, moja, amplia, lambda x, z: emin_[int(np.clip((z - gz[0]) / G, 0, n - 1)), int(np.clip((x - gx[0]) / G, 0, n - 1))] < 75)

    def alt(x, z):
        """Altura exacta sobre la malla triangulada (diagonal de (0,0) a (1,1)). Igual que en el juego."""
        u, w = (x - gx[0]) / G, (z - gz[0]) / G; i, j = int(min(max(u, 0), n - 2)), int(min(max(w, 0), n - 2)); u -= i; w -= j
        if FQ[j, i]:
            u = min(max(u, 0), 1) * SUB; w = min(max(w, 0), 1) * SUB; i2, j2 = min(int(u), SUB - 1), min(int(w), SUB - 1); u -= i2; w -= j2; i2 += i * SUB; j2 += j * SUB; a, b, c, d_ = HF[j2, i2], HF[j2, i2 + 1], HF[j2 + 1, i2], HF[j2 + 1, i2 + 1]
            return a + (b - a) * u + (d_ - b) * w if u >= w else a + (d_ - c) * u + (c - a) * w
        a, b, c, d_ = H[j, i], H[j, i + 1], H[j + 1, i], H[j + 1, i + 1]
        return a + (b - a) * u + (d_ - b) * w if u >= w else a + (d_ - c) * u + (c - a) * w

    vs = {i: vias[i] for i in idx}
    off = {}
    for i, v in vs.items():
        q = [y - alt(*p) if amplia.contains(Point(p)) else 0.0 for y, p in zip(v["y"], v["p"])]
        # la calle que aun así queda por encima del terreno (otra más baja al lado) lleva su propio talud
        off[i] = [0.0 if abs(o) < 0.35 or (v["apoya"] and s < 0.05 and (-1.3 < o < .45 or v["k"] > 6)) else float(o) for o, s in zip(q, v["s"])]
        if v["puente"]:
            # un puente siempre lleva tablero, aunque el terreno quede a ras
            off[i] = [max(o, 0.06) if 0 < k < len(q) - 1 or not apoyado[v["i"][k]] else max(o, 0.0) for k, o in enumerate(off[i])]
    # ---------------- calzada
    hoy_ = [LineString(v["p"][k:k + 2]).buffer(v["a"] / 2 + .2, cap_style="flat") for i, v in vs.items() for k in range(len(v["p"]) - 1) if min(off[i][k], off[i][k + 1]) < -.4]; hoy_ = unary_union(hoy_) if hoy_ else None
    sin_hoyo = lambda g: g if hoy_ is None or not hoy_.intersects(g) else shapely.make_valid(g.difference(hoy_))      # los remates y las esquinas no tapan la bajada a un paso inferior
    suelo, urbana, todas, pv = [], [], [], {0: [], 7: [], 8: [], 9: []}
    for i, v in vs.items():
        tramo, piezas, o = [], [], off[i]
        for k in range(len(v["p"])):
            tramo.append(v["p"][k])
            if k + 1 < len(v["p"]) and (o[k] != 0 or o[k + 1] != 0):
                if len(tramo) > 1:
                    piezas.append(tramo)
                tramo = []
        if len(tramo) > 1:
            piezas.append(tramo)
        for t in piezas:
            b = LineString(t).buffer(v["a"] / 2, cap_style="flat", quad_segs=4)
            suelo.append(b); pv[v["k"] if v["k"] > 6 else 0].append(b)
            if 1 < v["k"] < 7:
                urbana.append(b)
        for k in (0, -1):
            if o[k] == 0 and grado[v["i"][k]] > 1:
                suelo.append(sin_hoyo(Point(v["p"][k]).buffer(v["a"] / 2, quad_segs=4))); pv[v["k"] if v["k"] > 6 else 0].append(suelo[-1])
        todas.append(huellas[i])
    mios_g = [PORT[i] for i in ARB_G.query(amplia)]
    for g in mios_g:
        suelo.append(g["cor"]); pv[9].append(g["cor"]); todas += [g["cor"], g["rect"]]
    calzada = shapely.make_valid(unary_union(suelo)) if suelo else Polygon()
    extra = []
    if suelo:
        # esquinas con radio de 5 m; lo que no sea una esquina (medianas, plazoletas) solo se cierra si es estrecho
        e5_ = [p for p in poligonos(calzada.buffer(5.0, quad_segs=4).buffer(-5.0, quad_segs=4).difference(calzada)) if p.area < 13]
        ex = unary_union([calzada.buffer(3.5, quad_segs=4).buffer(-3.5, quad_segs=4).difference(calzada)] + e5_); cs_ = [casas[i][0].buffer(.9) for i in ARB_C.query(amplia)]
        if cs_:
            ex = ex.difference(unary_union(cs_))
        cru = {}
        for i, v in vs.items():
            for q, m_, o in zip(v["i"], v["p"], off[i]):
                if grado[q] > 2 and o == 0:
                    cru[q] = Point(m_).buffer(radio[q] * 1.6 + 5)
        ac = STRtree(list(cru.values()) or [Point(9e9, 9e9)])
        extra = [p for p in poligonos(ex) if p.area > 0.2 and len(ac.query(p, predicate="intersects"))]
        extra = [q for p in extra for q in poligonos(sin_hoyo(p)) if q.area > .2]
        calzada = unary_union([calzada] + extra).simplify(0.06); pv[0] += extra
    # la calzada se reparte por firmes: asfalto, losa de las peatonales, tierra de los carriles y hormigón de las entradas
    asf = shapely.make_valid(unary_union(pv[0])).intersection(calzada.buffer(0)) if pv[0] else Polygon(); otros_ = {}; ya = asf
    for c_, f_ in ((7, 0), (9, 7), (8, 2)):
        if pv[c_]:
            g = shapely.make_valid(unary_union(pv[c_])).difference(ya.buffer(.01)); g = unary_union([p for p in poligonos(g) if p.area > .05])
            if not g.is_empty:
                otros_[f_] = g; ya = unary_union([ya, g])
    huella = unary_union(todas + extra) if todas else Polygon()
    trozos = []
    for p in poligonos(huella):
        if p.area < 4000:
            trozos.append(p)
        else:
            for i in range(TESELA + 2):
                for j in range(TESELA + 2):
                    a, b = ox + (i - 1) * CELDA, oz + (j - 1) * CELDA; trozos += poligonos(recortar(p, a, b, a + CELDA, b + CELDA))
    ah = STRtree(trozos or [Point(9e9, 9e9)])
    # tableros con hueco debajo y bocas de túnel
    tab = [LineString(v["p"][k:k + 2]).buffer(v["a"] / 2 + 0.5, cap_style="square") for i, v in vs.items() for k in range(len(v["p"]) - 1) if min(off[i][k], off[i][k + 1]) > 1.5]
    rvs = [int(j) for j in ARB_RV.query(amplia)] if RV else []; roff = {}
    for j in rvs:
        v = RV[j]
        if v["alza"] and not v["tunel"]:
            roff[j] = [y - alt(*p) if amplia.contains(Point(p)) else 0.0 for y, p in zip(v["y"], v["p"])]
            tab += [LineString(v["p"][k:k + 2]).buffer(2.6, cap_style="square") for k in range(len(v["p"]) - 1) if min(roff[j][k], roff[j][k + 1]) > 1.5]
    pas_ = [int(j) for j in ARB_PA.query(amplia)] if PASA else []
    tab += [PASA[j]["l"].buffer(PASA[j]["a"] / 2 + .4) for j in pas_]
    altos = unary_union(tab) if tab else None
    if altos is not None:
        shapely.prepare(altos)
    tun = [LineString(v["p"][k:k + 2]).buffer(v["a"] / 2 + 1.2, cap_style="flat") for i, v in vs.items() for k in range(len(v["p"]) - 1) if min(off[i][k], off[i][k + 1]) < -0.4 and max(off[i][k], off[i][k + 1]) > -5.0]
    boca = unary_union(tun) if tun else None
    boca2 = unary_union([LineString(v["p"][k:k + 2]).buffer(v["a"] / 2 + .3, cap_style="flat") for i, v in vs.items() for k in range(len(v["p"]) - 1) if min(off[i][k], off[i][k + 1]) < -0.4]) if tun else None

    def libre(x, z, margen):
        p = Point(x, z)
        if altos is not None and altos.dwithin(p, 4.5):
            return False
        if len(ARB_G.query(p, predicate="dwithin", distance=.6)):
            return False
        return not trozos or len(ah.query(p, predicate="dwithin", distance=margen)) == 0

    pav = STRtree([huellas[i] for i in idx if vias[i]["k"] < 8] or [Point(9e9, 9e9)]); tie_ = STRtree([huellas[i] for i in idx if vias[i]["k"] == 8] or [Point(9e9, 9e9)])

    # ---------------- edificios
    edif = []
    def cotas(q):
        """Cota del portal: la media de las esquinas que dan a la calle (o de todas si ninguna da)."""
        l = list(q.exterior.coords)[:-1]
        if trozos:
            d = np.unique(ah.query(shapely.points([u[:2] for u in l]), predicate="dwithin", distance=13.0)[0]); l = [l[k] for k in d] or l
        return max(sum(alt(*u[:2]) for u in l) / len(l), min(alt(*u[:2]) for u in l)) - 0.05

    n0_, sing_ = 0, False; est_r = defaultdict(int)
    for i in [*ARB_C.query(amplia), -1]:
        if sing_:
            for e in edif[n0_:]:
                e["foco"] = True
        if i < 0:
            break
        p, h, ide, t, k0 = casas[i]; n0_, sing_ = len(edif), ide in SING
        if p.area < 14 or any(not vias[j]["tunel"] and vias[j]["k"] < 7 and lin[j].intersection(p).length > 2.0 for j in arbol_vias.query(p, predicate="intersects")):
            continue
        # la esquina que pisa la calzada se recorta
        pisa_ = [huellas[j].buffer(.35) for j in ARB_H.query(p, predicate="intersects") if not vias[j]["tunel"] and not vias[j]["puente"] and vias[j]["k"] < 7]
        if pisa_ and ide not in SING:
            q_ = max(poligonos(shapely.make_valid(p.difference(unary_union(pisa_)))), key=lambda u: u.area, default=None)
            if q_ is not None and q_.area > .55 * p.area:
                p = Polygon(q_.exterior, q_.interiors).simplify(.15)
        r = random.Random(ide); sem = r.randrange(1, 60); cen = p.representative_point(); zn = zona_de(cen.x, cen.y); pueblo = zn not in ("capital", "costa") or (zn == "costa" and 0 < h < 11)
        viejo = math.dist((cen.x, cen.y), (60, -380)) < 720; sacro = t.get("building") in ("church", "cathedral", "chapel", "basilica", "monastery") or t.get("amenity") == "place_of_worship"
        col = color(t.get("building:colour"))
        if col < 0 and (pueblo and r.random() < .78 or not pueblo and r.random() < .12):
            v = r.randrange(222, 244); col = (v << 16) | ((v - r.randrange(2, 7)) << 8) | (v - r.randrange(8, 20))      # encalado
        if k0 in con_partes:
            y0 = cotas(p)
            for j, k in quien.items():
                if k == k0:
                    q, b, c, ide2, t2 = partes[j]; f = t2.get("roof:shape", "flat"); tipo = {"gabled": 7, "half-hipped": 7, "gambrel": 7, "hipped": 8, "mansard": 8, "pyramidal": 6, "cone": 6, "spire": 6, "dome": 5, "onion": 5, "round": 7}.get(f, 0)
                    ancho_ = min(math.dist(a, b_) for a, b_ in zip(*(lambda e: (e, e[1:]))(list(q.minimum_rotated_rectangle.exterior.coords)))); sube = min(num(t2.get("roof:height"), num(t2.get("roof:levels"), 0) * PISO or {5: ancho_ / 2, 6: ancho_ * .6, 7: ancho_ * .3, 8: ancho_ * .3}.get(tipo, 0)), (c - b) * .8) if tipo else 0
                    c2 = color(t2.get("building:colour")); ct = color(t2.get("roof:colour"))
                    for q2 in trocear(q.simplify(.2)):
                        edif.append({"p": q2, "h": c - b - sube, "b": b, "sem": sem, "tipo": tipo if len(q.interiors) == 0 else 0, "sube": sube, "col": c2 if c2 >= 0 else 0xcfc0a2 if sacro or t.get("historic") else col, "teja": ct, "ciego": bool(sacro or c - b < 2.6 or q.area < 30 or t.get("historic") in ("castle", "monument", "tower")), "foco": bool(sacro or t.get("historic")), "y0": y0, "parte": True})
            continue
        cerca = ah.query(p, predicate="dwithin", distance=1.2) if trozos else []
        p = p.simplify(0.35)
        if len(cerca):
            qs = [q_.simplify(0.35) for q_ in poligonos(p.difference(unary_union([trozos[j] for j in cerca]).buffer(1.2, quad_segs=2)))]; qs = [q_ for q_ in qs if q_.geom_type == "Polygon" and q_.area >= 14]
            if not qs:
                continue
            p = max(qs, key=lambda q_: q_.area)
        if p.is_empty or p.geom_type != "Polygon" or p.area < 14:
            continue
        if h <= 0:
            cap = zn in ("capital", "costa"); h = 3.2 * ((r.choice([4, 5, 5, 6, 7]) if cap else r.choice([2, 2, 3, 3, 4])) if p.area > 90 else r.choice([1, 2, 2, 3]))
            if p.area < 75 and len(ARB_C.query(p, predicate="dwithin", distance=1.5)) < 2:
                h = 3.2          # quiosco, caseta o aseo suelto en la acera: una planta
        h = min(h, 110.0); y0 = cotas(p); ar = p.area; dado = r.random(); f = t.get("roof:shape")
        if sacro and ar > 110 and t.get("religion", "christian") == "christian":
            # iglesia: nave a dos aguas y campanario en la esquina que da a la calle
            rec = list(p.minimum_rotated_rectangle.exterior.coords); a, b = rec[0], rec[1]; c = rec[2]; ab, bc = math.dist(a, b), math.dist(b, c); corto = min(ab, bc)
            hn = max(6.5, min(15.0, h if h > 6 else 4 + corto * .45)); piedra = col if col >= 0 else r.choice([0xe9e2d2, 0xd9c49a, 0xcdb48a, 0xefe9dc])
            for q2 in trocear(p):
                edif.append({"p": q2, "h": hn, "b": 0.0, "sem": sem, "tipo": 1 if len(q2.exterior.coords) <= 7 else 2, "sube": min(5.0, corto * .24), "col": piedra, "teja": -1, "ciego": True, "foco": True, "y0": y0, "parte": True})
            lt = max(3.4, min(7.5, math.sqrt(ar) * .2)); ux, uz = (b[0] - a[0]) / ab, (b[1] - a[1]) / ab; vx, vz = (c[0] - b[0]) / bc, (c[1] - b[1]) / bc
            cand = [(a[0], a[1], 1, 1), (b[0], b[1], -1, 1), (c[0], c[1], -1, -1), (rec[3][0], rec[3][1], 1, -1)]
            cand.sort(key=lambda e: ah.query_nearest(Point(e[0], e[1]), return_distance=True)[1][0]) if trozos else None
            ex, ez, su, sv = cand[0]; e = [(ex + ux * su * i_ * lt + vx * sv * j_ * lt, ez + uz * su * i_ * lt + vz * sv * j_ * lt) for i_, j_ in ((-.06, -.06), (1, -.06), (1, 1), (-.06, 1))]
            ht = min(46.0, hn * 1.35 + lt * 1.6 + 3); edif.append({"p": shapely.geometry.polygon.orient(Polygon(e), 1.0), "h": ht, "b": 0.0, "sem": sem, "tipo": 6, "sube": lt * .75, "col": piedra, "teja": -1, "ciego": True, "foco": True, "y0": y0, "parte": True, "torre": True})
            continue
        pl = max(1, round((h - .4) / 3.2)); teja = color(t.get("roof:colour"))
        if f in ("gabled", "half-hipped", "hipped", "pyramidal", "mansard", "gambrel"):
            tipo = 1
        elif f == "flat":
            tipo = 4 if ar > 180 else 0
        elif t.get("building") in ("industrial", "warehouse", "retail", "supermarket", "garage", "garages", "hangar", "roof", "service", "carport"):
            tipo = 0
        elif ar < 900 and pl <= 4 and dado < (.86 if pueblo else .8 if viejo else .6 if pl <= 2 else .22):
            tipo = 1
        elif pl >= 4 and 140 < ar < 1500 and dado > .56:
            tipo = 3
        else:
            tipo = 4 if ar > 150 and pl >= 3 else 0
        vi_ = CALLE.edificio(p) if CALLE else None
        if vi_:
            est_r["con_foto"] += 1
            if vi_["col"] >= 0 and color(t.get("building:colour")) < 0:
                col = vi_["col"]; est_r["con_color"] += 1; est_r["ladrillo"] += vi_["ladrillo"]
            if vi_["est"] == 4 and p.area < 400:
                vi_["est"] = -1          # naves, solo las grandes
            est_r["con_tipo"] += vi_["est"] >= 0; est_r["con_toldo"] += 0 < vi_["tol"] < 15
        if CALLE and (not vi_ or vi_["col"] < 0) and color(t.get("building:colour")) < 0 and r.random() < .85:
            c_ = CALLE.entorno(cen.x, cen.y, r.random())
            if c_ >= 0:
                col = c_; est_r["color_del_barrio"] += 1
        ep_ = epoca_uso(p); est_r["con_epoca"] += ep_[0] > 0; cu_ = cubierta(p)
        if cu_:
            # lo que se ve desde el aire manda: tejado de teja o azotea, y de qué tono
            roja = cu_[0] > 1.12 * cu_[1] and cu_[0] - cu_[2] > 26 and sum(cu_) > 150; est_r["teja" if roja else "azotea"] += 1
            if f is None and t.get("building") not in ("industrial", "warehouse", "retail", "supermarket", "hangar"):
                tipo = 1 if roja and ar < 1100 and pl <= 6 else tipo if tipo == 3 and not roja else 4 if ar > 150 and pl >= 3 else 0
            if teja < 0:
                k_ = min(1.0, 205 / max(cu_)); teja = (int(cu_[0] * k_) << 16) | (int(cu_[1] * k_) << 8) | int(cu_[2] * k_)
        for q2 in trocear(p):
            tp = tipo
            if tp == 1 and len(q2.exterior.coords) not in (5, 7):
                tp = 2
            edif.append({"p": q2, "h": h, "b": 0.0, "sem": sem, "tipo": tp, "sube": 0.0, "col": col, "teja": teja, "ciego": False, "foco": False, "y0": y0, "parte": False, "ep": ep_, "vi": vi_})
    # hueco de los locales con portón
    if mios_g:
        hg = STRtree([g["hueco"] for g in mios_g]); nuevos_ = []
        for e in edif:
            js = hg.query(e["p"], predicate="intersects")
            if not len(js):
                nuevos_.append(e); continue
            for q in poligonos(e["p"].difference(unary_union([mios_g[j]["hueco"].buffer(.35, join_style="mitre") for j in js]))):
                if q.area > 8:
                    nuevos_ += [{**e, "p": w} for w in trocear(q)]
            if e["b"] < 1 and e["h"] > 8.2 and e["tipo"] != 6:
                for q in poligonos(e["p"].intersection(unary_union([mios_g[j]["hueco"].buffer(.35, join_style="mitre") for j in js]))):
                    if q.area > 8:
                        nuevos_ += [{**e, "p": w, "b": 5.2, "h": e["h"] - 5.2, "parte": True} for w in trocear(q)]
        edif = nuevos_
    # medianeras: qué tiene al lado cada pared (metros de vecino por encima de la base propia)
    ae = STRtree([e["p"] for e in edif] or [Point(9e9, 9e9)])

    for k, e in enumerate(edif):
        l = list(e["p"].exterior.coords)[:-1]; v = []
        for a, b in zip(l, l[1:] + l[:1]):
            d = math.dist(a, b); alto_v = 0.0
            if d > .6:
                # hacia fuera: el contorno gira en sentido antihorario con z hacia el sur
                nx_, nz_ = (b[1] - a[1]) / d, -(b[0] - a[0]) / d; m_ = [Point(a[0] + (b[0] - a[0]) * f_ + nx_ * .4, a[1] + (b[1] - a[1]) * f_ + nz_ * .4) for f_ in (.2, .5, .8)]
                tops = []
                for q in m_:
                    c_ = [edif[j]["y0"] + edif[j]["b"] + edif[j]["h"] - e["y0"] - e["b"] for j in ae.query(q, predicate="intersects") if j != k and edif[j]["y0"] + edif[j]["b"] < e["y0"] + e["b"] + 2.5]
                    tops.append(max(c_, default=0.0))
                alto_v = max(0.0, min(tops))
            v.append(round(alto_v, 1))
        e["v"] = v

    def en_casa(x, z, margen=0.0):
        return bool(edif) and len(ae.query(Point(x, z), predicate="dwithin", distance=margen + 0.01)) > 0

    cel = defaultdict(lambda: {"m": [], "r": [], "e": [], "b": [], "t": [], "l": [], "c": [], "p": [], "q": [], "bb": [], "po": [], "fo": [], "mu": [], "ob": [], "pi": [], "se": [], "de": [], "pp": [], "es": [], "pn": [], "ti": [], "bl": [], "rs": []}); est_ = defaultdict(float); est_.update(est_r)

    def clave(x, z):
        return (math.floor(x / CELDA), math.floor(z / CELDA))

    def mio(c):
        return ti * TESELA <= c[0] < (ti + 1) * TESELA and tj * TESELA <= c[1] < (tj + 1) * TESELA

    def repartir(l, poner):
        a, b, c, d = l.bounds
        for i in range(math.floor(a / CELDA), math.floor(c / CELDA) + 1):
            for j in range(math.floor(b / CELDA), math.floor(d / CELDA) + 1):
                if mio((i, j)):
                    cj = box(i * CELDA, j * CELDA, (i + 1) * CELDA, (j + 1) * CELDA)
                    for t in lineas(l if cj.contains(l) else l.intersection(cj)):
                        if t.length > 0.4:
                            poner((i, j), t)

    def embocadura(i, cabo):
        """Tablero de una calle alzada donde se une a otra que sigue de largo: empieza en el borde de esa otra y a su misma cota, sin meterse en sus carriles.
        Devuelve (metros que sustituye, filas [s, cota, borde izquierdo, borde derecho]) o None."""
        v = vias[i]; nd = v["i"][cabo]; n = len(v["p"]); l = ACU[i]; total = float(l[-1]); rev = cabo != 0
        brazos = []
        for j in ARB_H.query(Point(v["p"][cabo]), predicate="dwithin", distance=.5):
            w = vias[j]
            if j == i or j not in off or w["k"] > 6 or w["tunel"] or nd not in w["i"]:
                continue
            q = w["i"].index(nd)
            for e_ in (1, -1):
                if 0 <= q + e_ < len(w["p"]):
                    a_, b_ = w["p"][q], w["p"][q + e_]; t_ = math.dist(a_, b_) or 1; brazos.append((j, ((b_[0] - a_[0]) / t_, (b_[1] - a_[1]) / t_)))
        a_, b_ = (v["p"][-1], v["p"][-2]) if rev else (v["p"][0], v["p"][1]); t_ = math.dist(a_, b_) or 1; u = ((b_[0] - a_[0]) / t_, (b_[1] - a_[1]) / t_)
        pares = [(x, y) for x in brazos for y in brazos if x is not y and x[1][0] * y[1][0] + x[1][1] * y[1][1] < -.85 and abs(u[0] * x[1][1] - u[1] * x[1][0]) > .1 and min(vias[x[0]]["a"], vias[y[0]]["a"]) >= v["a"] * .7]
        if not pares or total < 6:
            return None
        js = sorted({pares[0][0][0], pares[0][1][0]}); M = unary_union([huellas[j] for j in js] + [Point(v["p"][cabo]).buffer(min(vias[j]["a"] for j in js) / 2 - .05)]); h_ = v["a"] / 2 + .3; eje = lin[i]
        def manda(p):
            j = min(js, key=lambda j: lin[j].distance(Point(p))); t_ = lin[j].project(Point(p)); return float(alt(p[0], p[1]) if abs(float(np.interp(t_, ACU[j], off[j]))) < .02 else np.interp(t_, ACU[j], vias[j]["y"]))
        def fila(t):
            s_ = total - t if rev else t; c = eje.interpolate(s_); a, b = eje.interpolate(max(0.0, s_ - .6)), eje.interpolate(min(total, s_ + .6)); d = math.hypot(b.x - a.x, b.y - a.y) or 1; nx, nz = -(b.y - a.y) / d, (b.x - a.x) / d
            x, y = (c.x - nx * h_, c.y - nz * h_), (c.x + nx * h_, c.y + nz * h_); g = [q for q in lineas(LineString([x, y]).difference(M)) if q.length > .02]; yo_ = float(np.interp(s_, l, v["y"]))
            if not g:
                return None
            g = max(g, key=lambda q: q.length); e0, e1 = g.coords[0], g.coords[-1]
            return s_, yo_, e0, e1, g.length < 2 * h_ - .05, ((e1 if math.dist(e0, x) < .05 else e0) if g.length < 2 * h_ - .05 else None)
        def entera(t):
            s_ = total - t if rev else t; c = eje.interpolate(s_); a, b = eje.interpolate(max(0.0, s_ - .6)), eje.interpolate(min(total, s_ + .6)); d = math.hypot(b.x - a.x, b.y - a.y) or 1; nx, nz = -(b.y - a.y) / d, (b.x - a.x) / d
            return (c.x - nx * h_, c.y - nz * h_), (c.x + nx * h_, c.y + nz * h_), (c.x, c.y)
        filas, t, tope_ = [], .5, min(total * .6, 55.0)
        while t < tope_ and fila(t) is None:
            t += .5
        if t >= tope_ or t < 1:
            return None
        a, b = t - .5, t
        for _ in range(6):
            m = (a + b) / 2; a, b = (m, b) if fila(m) is None else (a, m)
        t = b; suelta = None; dy = 0.0; e_ = entera(max(.3, t - 3.0)); solera = [[manda(e_[2]) - .07, e_[0], e_[1]]]
        while t < tope_:
            f_ = fila(t)
            if f_ is None:
                return None
            if f_[4] and suelta is None:
                dy = manda(f_[5]) - f_[1]; y = f_[1] + dy
            else:
                if suelta is None:
                    suelta = t; dy = dy if filas else manda(f_[2]) - f_[1]
                y = f_[1] + dy * max(0.0, 1 - (t - suelta) / 18)
            if abs(y - f_[1]) > 1.9:
                return None
            filas.append([f_[0], y, f_[2], f_[3]])
            if f_[4] or suelta == t:
                e_ = entera(t); solera.append([y - .07, e_[0], e_[1]])
            if suelta is not None and t - suelta >= 18:
                break
            t += 2.0
        if len(filas) < 3 or suelta is None:
            return None
        SOL.setdefault(i, []).append(solera)          # por debajo de la unión, para que no quede ninguna cuña abierta
        return filas

    EMB, SOL = {}, {}
    for i, v in vs.items():
        o = off[i]
        if v["k"] < 7 and not v["tunel"] and any(o) and min(o) > -.4:
            for cabo, otro in ((0, 1), (-1, -2)):
                if grado[v["i"][cabo]] > 2 and (o[cabo] != 0 or o[otro] != 0):
                    em = embocadura(i, cabo)
                    if em:
                        EMB.setdefault(i, []).append((cabo, em))

    def cor(i, s_):
        """Lo que se ha movido la rasante junto a una embocadura."""
        v = vias[i]
        for cabo, em in EMB.get(i, ()):
            q = em if cabo == 0 else em[::-1]; x = [f_[0] for f_ in q]
            if cabo == 0 and s_ <= x[-1] or cabo != 0 and s_ >= x[0]:
                return float(np.interp(s_, x, [f_[1] - float(np.interp(f_[0], ACU[i], v["y"])) for f_ in q]))
        return 0.0

    def linea_y(i, d, fina=False):
        """Paralela con su altura: SUELO donde apoya, cota absoluta donde va alzada o bajo tierra."""
        v = vias[i]; q = [(p[0], p[1], SUELO if o == 0 else round(float(y) + cor(i, s_), 2)) for p, o, y, s_ in zip(paralela(v, d), off[i], v["y"], ACU[i])]
        if not fina or i not in EMB:
            return q
        q = [(float(s_),) + p for s_, p in zip(ACU[i], q)]
        for cabo, em in EMB[i]:
            for s_, y, _, _ in em:
                if min(abs(s_ - e_[0]) for e_ in q) > .7:
                    c, a, b = lin[i].interpolate(s_), lin[i].interpolate(max(0.0, s_ - .6)), lin[i].interpolate(s_ + .6); t_ = math.hypot(b.x - a.x, b.y - a.y) or 1; q.append((s_, c.x - (b.y - a.y) / t_ * d, c.y + (b.x - a.x) / t_ * d, round(y, 2)))
        return [e_[1:] for e_ in sorted(q)]

    def por_tipo(q):
        """Separa la línea en tramos de suelo y tramos con altura propia (los de unión van con la altura)."""
        out, act = [], [q[0]]
        for a, b in zip(q, q[1:]):
            s = a[2] == SUELO and b[2] == SUELO
            s0 = len(act) < 2 or (act[-2][2] == SUELO and act[-1][2] == SUELO)
            if len(act) > 1 and s != s0:
                out.append(act); act = [a]
            act.append(b)
        out.append(act)
        res = []
        for t in out:
            if len(t) < 2:
                continue
            if all(p[2] == SUELO for p in t):
                res.append((True, LineString([(p[0], p[1]) for p in t])))
            else:
                res.append((False, LineString([(p[0], p[1], alt(p[0], p[1]) if p[2] == SUELO else p[2]) for p in t])))
        return res

    def plano(t, c, h):
        r = []
        for q in t.coords:
            r += [round(q[0] - c[0] * CELDA, 2), round(q[1] - c[1] * CELDA, 2), round(q[2], 2) if h else SUELO]
        return r

    def recorte(i, margen):
        v = vias[i]; out = []; s = set(v["i"])
        for j in ARB_H.query(huellas[i], predicate="intersects"):
            if j == i or j not in off:
                continue
            w = vias[j]; comun = s & set(w["i"])
            if comun and all(grado[n_] == 2 for n_ in comun):
                continue
            if not comun and (w["tunel"] or v["tunel"] or abs(max(off[i], key=abs) - max(off[j], key=abs)) > 3):
                continue
            out.append(huellas[j].buffer(margen) if margen else huellas[j])
        return unary_union(out) if out else None

    def vecina(i, j):
        """Los dos pasan a la misma altura donde están más cerca."""
        a_, b_ = shapely.ops.nearest_points(lin[i], lin[j]); return abs(float(np.interp(lin[i].project(a_), ACU[i], vias[i]["y"])) - float(np.interp(lin[j].project(b_), ACU[j], vias[j]["y"]))) < 1.2

    for i, v in vs.items():
        L = lin[i]
        if L.length < 1:
            continue
        corta = recorte(i, 0.0); s = v["a"] / 2; nc = v["c"]; util = v["a"] - (1.0 if v["k"] == 0 else 0.5); tipos = []; o = off[i]
        if v["k"] <= 5 and v["a"] > 3.3:
            bd = 0.7 if v["k"] == 0 else 0.25; tipos += [(0, -s + bd), (0, s - bd)]
            for q in range(1, nc):
                d = -util / 2 + util * q / nc; tipos.append((2 if not v["u"] and q == nc // 2 else 1, d))
        for tipo, d in tipos:
            for sobre, l in por_tipo(linea_y(i, d, True)):
                if corta is not None:
                    l = l.difference(corta)
                for t in lineas(l):
                    if t.length > 1.0:
                        repartir(t, lambda c, q: cel[c]["m"].append([tipo, round(L.project(Point(q.coords[0][:2])), 1)] + plano(q, c, not sobre)))
        alto = [v["k"] == 0 or x > 0.6 or v["puente"] for x in o]
        bajo = altos is not None and v["k"] > 0 and max(o) == 0 and L.distance(altos) < 9
        if any(alto) or bajo:
            c2 = recorte(i, 2.0)
            if v["puente"] or v["k"] > 0:
                # entre calzadas contiguas no hay valla: los huecos de menos de 4,7 m los cierra el tablero
                ot_ = [huellas[j].buffer(4.7) for j in ARB_H.query(huellas[i], predicate="dwithin", distance=5.0) if j != i and j in off and not vias[j]["tunel"] and vecina(i, j)]
                if ot_:
                    c2 = unary_union(ot_ + ([c2] if c2 is not None else []))
            for ld in (-1, 1):
                q = linea_y(i, ld * (s + 0.25 if not bajo else s + 0.45)); tr, gr = [], []
                for k in range(len(q)):
                    if (alto[k] or bajo) and o[k] > -0.3:
                        tr.append(q[k])
                    elif tr:
                        gr.append(tr); tr = []
                gr.append(tr)
                for g in gr:
                    if len(g) < 2:
                        continue
                    for sobre, l in por_tipo(g):
                        if bajo:
                            l = l.intersection(altos.buffer(9))
                        if c2 is not None:
                            l = l.difference(c2)
                        for t in lineas(l):
                            if t.length > (9 if v["puente"] and L.length > 14 else 3):
                                repartir(t, lambda c, q: cel[c]["r"].append(plano(q, c, not sobre)))
        # tableros (0 talud, 1 puente, 2 túnel): cotas absolutas
        if any(o):
            iz, de = paralela(v, -s - 0.3), paralela(v, s + 0.3); ac = 0.0
            if v["puente"] or min(o) < -.4:
                # puentes gemelos (y trincheras contiguas): la junta entre dos tableros se cierra, medio hueco cada uno
                ve_ = [huellas[j] for j in ARB_H.query(huellas[i], predicate="dwithin", distance=5.0) if j != i and (vias[j]["puente"] if v["puente"] else j in off and min(off[j]) < -.4) and vecina(i, j)]
                if ve_:
                    ve_ = unary_union(ve_)
                    for l_ in (iz, de):
                        for k_ in range(len(l_)):
                            h_ = ve_.distance(Point(l_[k_])); p_ = v["p"][k_]
                            if .1 < h_ < 4.6:
                                f_ = 1 + (h_ / 2 + .1) / (s + .3); q_ = (p_[0] + (l_[k_][0] - p_[0]) * f_, p_[1] + (l_[k_][1] - p_[1]) * f_)
                                if ve_.distance(Point(q_)) < h_:
                                    l_[k_] = q_
            FI = [[float(ACU[i][q]), alt(*v["p"][q]) if o[q] == 0 else float(v["y"][q]), iz[q], de[q], float(o[q])] for q in range(len(iz))]; quita = []
            for cabo, em in EMB.get(i, ()):
                ult = em[-1][0]; quita.append((0.0, ult) if cabo == 0 else (ult, float(ACU[i][-1]))); est_["embocaduras"] += 1
                FI = [f_ for f_ in FI if not quita[-1][0] - .01 <= f_[0] <= quita[-1][1] + .01] + [f_[:4] + [float(np.interp(f_[0], ACU[i], o)) or .01] for f_ in em]; FI.sort(key=lambda f_: f_[0])
            for q in SOL.get(i, ()):
                for (y0_, a0_, b0_), (y1_, a1_, b1_) in zip(q, q[1:]):
                    c = clave((a0_[0] + b1_[0]) / 2, (a0_[1] + b1_[1]) / 2)
                    if mio(c):
                        cel[c]["e"].append([1, round(y0_, 2), round(y1_, 2)] + [round(w_, 2) for p_ in (a0_, b0_, a1_, b1_) for w_ in (p_[0] - c[0] * CELDA, p_[1] - c[1] * CELDA)])
            base_ = not quita
            for k in range(len(FI) - 1):
                if base_ and o[k] == 0 and o[k + 1] == 0 or not base_ and FI[k][4] == 0 and FI[k + 1][4] == 0:
                    continue
                y = [FI[k][1], FI[k + 1][1]]
                k0 = k if base_ else min(max(int(np.searchsorted(ACU[i], (FI[k][0] + FI[k + 1][0]) / 2)) - 1, 0), len(v["p"]) - 2)
                c = clave((FI[k][2][0] + FI[k + 1][3][0]) / 2, (FI[k][2][1] + FI[k + 1][3][1]) / 2)
                if not mio(c):
                    continue
                t = 2 if min(FI[k][4], FI[k + 1][4]) < -0.4 else 1 if v["puente"] or min(FI[k][4], FI[k + 1][4]) > 4 else 0
                if t == 2:
                    # 3 = con otra calle justo encima: las paredes no pueden asomar por su calzada
                    seg_ = LineString(v["p"][k0:k0 + 2]).buffer(s + .4, cap_style="flat"); mios_ = set(v["i"])
                    if any(j_ != i and not vias[j_]["tunel"] and vias[j_]["k"] < 7 and not mios_ & set(vias[j_]["i"]) for j_ in ARB_H.query(seg_, predicate="intersects")):
                        t = 3
                if t == 0 and v["k"] < 8 and pasa_debajo(i, k0, min(y)):
                    t = 1; est_["rellenos abiertos"] += 1
                f = lambda q: [round(q[0] - c[0] * CELDA, 2), round(q[1] - c[1] * CELDA, 2)]
                sin_ = 0
                if t >= 2:
                    # trincheras contiguas: sin pared entre ellas
                    for b_, l_ in ((1, 2), (2, 3)):
                        m_ = Point((FI[k][l_][0] + FI[k + 1][l_][0]) / 2, (FI[k][l_][1] + FI[k + 1][l_][1]) / 2)
                        if any(j_ != i and j_ in off and min(off[j_]) < -.4 and vecina(i, j_) for j_ in ARB_H.query(m_, predicate="dwithin", distance=.5)):
                            sin_ |= b_
                cel[c]["e"].append([t, round(y[0], 2), round(y[1], 2)] + f(FI[k][2]) + f(FI[k][3]) + f(FI[k + 1][2]) + f(FI[k + 1][3]) + ([sin_] if sin_ else []))
            if v["puente"]:
                # la boca del puente se solapa unos metros con la calle que llega, para que no quede hueco en la orilla
                for cabo in (0, -1):
                    nd_ = v["i"][cabo]
                    for j in ARB_H.query(Point(v["p"][cabo]), predicate="dwithin", distance=1.0):
                        w_ = vias[j]
                        if j == i or w_["puente"] or w_["tunel"] or w_["k"] > 7 or nd_ not in w_["i"]:
                            continue
                        q0 = w_["i"].index(nd_)
                        for e_ in (1, -1):
                            k_, l_ = q0, 0.0; pp, yy = [w_["p"][q0]], [float(w_["y"][q0])]
                            while 0 <= k_ + e_ < len(w_["p"]) and l_ < 7.0:
                                a_, b_ = w_["p"][k_], w_["p"][k_ + e_]; t_ = math.dist(a_, b_) or .01; f_ = min(1.0, (7.0 - l_) / t_)
                                pp.append((a_[0] + (b_[0] - a_[0]) * f_, a_[1] + (b_[1] - a_[1]) * f_)); yy.append(float(w_["y"][k_] + (w_["y"][k_ + e_] - w_["y"][k_]) * f_)); l_ += t_ * f_; k_ += e_
                            if len(pp) < 2 or any(off.get(j, [0.0] * len(w_["p"]))[q_] > .3 for q_ in range(min(q0, k_), max(q0, k_) + 1)):
                                continue
                            i_, d_ = paralela({"p": pp}, -w_["a"] / 2 - .2), paralela({"p": pp}, w_["a"] / 2 + .2)
                            for q_ in range(len(pp) - 1):
                                c = clave((pp[q_][0] + pp[q_ + 1][0]) / 2, (pp[q_][1] + pp[q_ + 1][1]) / 2)
                                if mio(c):
                                    f = lambda q: [round(q[0] - c[0] * CELDA, 2), round(q[1] - c[1] * CELDA, 2)]
                                    cel[c]["e"].append([1, round(yy[q_] - .04, 2), round(yy[q_ + 1] - .04, 2)] + f(i_[q_]) + f(d_[q_]) + f(i_[q_ + 1]) + f(d_[q_ + 1])); est_["bocas"] += 1
            if max(o) > 3.5:
                acu = np.concatenate([[0], np.cumsum(L_v(i))]); q = 6.0
                while q < L.length:
                    p = L.interpolate(q); h = float(np.interp(q, acu, o))
                    if h > 3.5 and calzada.distance(p) > 1.2 and not any(j_ != i and vias[j_]["k"] < 8 and not vias[j_]["puente"] for j_ in ARB_H.query(p, predicate="dwithin", distance=1.2)) and math.dist((p.x, p.y), TAJO[:2]) > 50:
                        c = clave(p.x, p.y)
                        if mio(c):
                            cel[c]["p"].append([round(p.x - c[0] * CELDA, 2), round(p.y - c[1] * CELDA, 2), round(float(np.interp(q, acu, v["y"])), 2)])
                        q += 20
                    q += 4
    def en_calle(g, d):
        """También sobre los tableros y los caminos: ahí no va ningún pilar ni torre."""
        return any(not vias[i]["tunel"] for i in ARB_H.query(g, predicate="dwithin", distance=d))

    # ---------------- tableros de tren (0 talud, 1 puente) y pasarelas (2), con sus pilares y escaleras
    def tablero(tipo, p, y, semi, poste):
        iz, de = paralela({"p": p}, -semi), paralela({"p": p}, semi); ac = 0.0
        for k in range(len(p) - 1):
            c = clave((p[k][0] + p[k + 1][0]) / 2, (p[k][1] + p[k + 1][1]) / 2); ac += math.dist(p[k], p[k + 1])
            if mio(c):
                g = lambda q: [round(q[0] - c[0] * CELDA, 2), round(q[1] - c[1] * CELDA, 2)]
                cel[c]["pp"].append([tipo[k], round(y[k], 2), round(y[k + 1], 2)] + g(iz[k]) + g(de[k]) + g(iz[k + 1]) + g(de[k + 1]))
            if poste and ac > poste:
                x, z = p[k + 1]
                if y[k + 1] - alt(x, z) > 3 and not en_calle(Point(x, z), 1.0) and k + 2 < len(p):
                    ac = 0.0; c = clave(x, z)
                    if mio(c):
                        cel[c]["p"].append([round(x - c[0] * CELDA, 2), round(z - c[1] * CELDA, 2), round(y[k + 1] - (0 if tipo[k] < 2 else -.5), 2)])

    for j, o in roff.items():
        v = RV[j]; t = []; n_ = len(v["p"]); a0 = 0
        for k in range(n_):
            usa = k + 1 < n_ and (v["puente"] or max(v["s"][k], v["s"][k + 1]) > .3)
            if usa:
                t.append(1 if v["puente"] else 0)
            if not usa or k + 2 == n_:
                if t:
                    tablero(t, v["p"][a0:a0 + len(t) + 1], [max(float(v["y"][q]), alt(*v["p"][q]) + .05) for q in range(a0, a0 + len(t) + 1)], 2.3, 24 if v["puente"] else 0)
                t = []; a0 = k + 1
    for j in pas_:
        q = PASA[j]; y = q["y"]; tablero([2] * (len(q["p"]) - 1), q["p"], y, q["a"] / 2, 17)
        for cabo, sig, hay in ((0, 1, q["esc"][0]), (-1, -2, q["esc"][1])):
            (x, z), (x1, z1) = q["p"][cabo], q["p"][sig]; d = math.dist((x, z), (x1, z1)) or 1; u = ((x - x1) / d, (z - z1) / d); h = y[cabo] - alt(x, z)
            if not hay or h < .6:
                continue
            # la escalera baja hacia donde quepa: a los lados o de frente; si no cabe, una torre
            mejor = (0.0, 0.0)
            for w in ((-u[1], u[0]), (u[1], -u[0]), u):
                l = LineString([(x + u[0] * 1.1 + w[0] * 1.2, z + u[1] * 1.1 + w[1] * 1.2), (x + u[0] * 1.1 + w[0] * (1.2 + h * 1.75), z + u[1] * 1.1 + w[1] * (1.2 + h * 1.75))])
                if not en_calle(l, 1.1) and not (edif and len(ae.query(l, predicate="dwithin", distance=1.2))):
                    mejor = w; break
            c = clave(x, z)
            if mio(c) and not (mejor == (0.0, 0.0) and en_calle(Point(x + u[0] * 1.1, z + u[1] * 1.1), 1.7)):
                cel[c]["es"].append([round(x + u[0] * 1.1 - c[0] * CELDA, 2), round(z + u[1] * 1.1 - c[1] * CELDA, 2), round(mejor[0], 3), round(mejor[1], 3), q["a"], round(y[cabo], 2)])
                est_["escaleras"] += 1

    def en_suelo(x, z):
        """La calzada pasa por aquí apoyada en el terreno (ni puente ni túnel)."""
        return altos is None or not altos.dwithin(Point(x, z), 1.0)

    dadas = defaultdict(list)

    def poner_senal(tipo, x, z, giro, val, esc=1):
        c = clave(x, z)
        if mio(c) and libre(x, z, .35) and not en_casa(x, z, .15) and all(math.dist((x, z), u) > 1.1 for u in dadas[c]) and len(dadas[c]) < 90:
            dadas[c].append((x, z)); est_["senales"] += 1; cel[c]["se"].append([tipo, round(x - c[0] * CELDA, 2), round(z - c[1] * CELDA, 2), round(giro, 3), val] + ([esc] if esc != 1 else []))

    # ---------------- pasos de cebra
    for i in ARB_P.query(dentro):
        q, ide = pasos[i]; p = Point(q); j = int(arbol_vias.nearest(p)); v = vias[j]
        if v["k"] > 6:
            js = [j_ for j_ in arbol_vias.query(p, predicate="dwithin", distance=.6) if 1 < vias[j_]["k"] < 7]
            if not js:
                continue
            j = int(js[0]); v = vias[j]
        if j not in off or lin[j].distance(p) > 0.6 or v["k"] < 2 or any(off[j]):
            continue
        s = lin[j].project(p)
        if s < 3 or s > lin[j].length - 3:
            continue
        a, b = lin[j].interpolate(s - 1), lin[j].interpolate(s + 1); d = ((b.x - a.x) / 2, (b.y - a.y) / 2); nn = (-d[1], d[0]); x = -v["a"] / 2 + 0.7
        while x < v["a"] / 2 - 0.4 and i not in ALTO_P:      # en los elevados la cebra va sobre la meseta
            c0 = (q[0] + nn[0] * x, q[1] + nn[1] * x); c = clave(*c0)
            if mio(c):
                cel[c]["m"].append([3, 0] + [w for e in (-1.6, 1.6) for w in (round(c0[0] + d[0] * e - c[0] * CELDA, 2), round(c0[1] + d[1] * e - c[1] * CELDA, 2), SUELO)])
            x += 1.0
        if not len(ASEM.query(p, predicate="dwithin", distance=18)):
            for g_ in (1,) if v["u"] else (1, -1):
                dd = (d[0] * g_, d[1] * g_); poner_senal(4, q[0] - dd[0] * 2.2 - dd[1] * (v["a"] / 2 + .8), q[1] - dd[1] * 2.2 + dd[0] * (v["a"] / 2 + .8), math.atan2(-dd[0], -dd[1]), 0)
    for i in ARB_RE.query(dentro):
        x, z, dx, dz, semi, t_, rampa, rojo, j = RESAL[i]; c = clave(x, z)
        if mio(c) and j in off and not any(off[j]):
            cel[c]["rs"].append([round(x - c[0] * CELDA, 2), round(z - c[1] * CELDA, 2), round(dx, 4), round(dz, 4), round(semi, 2), t_, rampa, rojo]); est_["resaltos"] += 1
    for i in ARB_SE.query(dentro):
        poner_senal(*SEN[i])
    for i in ARB_PN.query(dentro):
        cl_, x, z, g_, y_, m_, tx_ = PAN[i]; c = clave(x, z)
        if mio(c) and abs(alt(x, z) - y_) < (1.6 if cl_ == 2 else 3.0) and (cl_ == 2 or libre(x, z, .4) and not en_casa(x, z, 1.2)):
            cel[c]["pn"].append([cl_, round(x - c[0] * CELDA, 2), round(z - c[1] * CELDA, 2), round(g_, 3), round(m_, 1), *tx_]); est_["paneles"] += 1
    # líneas de detención, ceda el paso, texto y flechas
    for (x, z, dx, dz, semi, uni, tipo) in [LLEG[i] for i in ARB_LL.query(dentro)] + [(s[0], s[1], s[2], s[3], s[4], s[7], 2) for s in (SEM[i] for i in ASEM.query(dentro))]:
        if not en_suelo(x, z):
            continue
        c = clave(x, z); a = -semi + .35 if uni else .15; f = lambda l, t: (round(x - dz * l + dx * t - c[0] * CELDA, 2), round(z + dx * l + dz * t - c[1] * CELDA, 2))
        if mio(c):
            cel[c]["m"].append([4 if tipo != 1 else 5, 0, *f(a, .2), SUELO, *f(semi - .35, .2), SUELO])
            if tipo < 2:
                for k_ in range(max(1, round((semi - a) / 3.4))):
                    o = a + (semi - a) / max(1, round((semi - a) / 3.4)) * (k_ + .5); cel[c]["de"].append([6 if tipo == 0 else 5, *f(o, -4.2), round(math.atan2(dx, dz), 3)])
    for i in ARB_FL.query(dentro):
        t, x, z, g = FLE[i]; c = clave(x, z)
        if mio(c) and en_suelo(x, z):
            cel[c]["de"].append([t, round(x - c[0] * CELDA, 2), round(z - c[1] * CELDA, 2), round(g, 3)])
    # ---------------- farolas
    puestas = defaultdict(list); faro = []

    def lejos(x, z, d):
        c = (int(x // 20), int(z // 20))
        return all(math.dist((x, z), q) > d for i in (-1, 0, 1) for j in (-1, 0, 1) for q in puestas[(c[0] + i, c[1] + j)])

    for i in ARB_FR.query(amplia):
        x, z = FAR_R[i].x, FAR_R[i].y; js = [j for j in arbol_vias.query(FAR_R[i], predicate="dwithin", distance=22) if not vias[j]["tunel"]]
        if js and libre(x, z, MARGEN_FAROLA) and not en_casa(x, z, .3) and lejos(x, z, 6):
            q = lin[min(js, key=lambda j: lin[j].distance(FAR_R[i]))]; q = q.interpolate(q.project(FAR_R[i])); d = math.dist((q.x, q.y), (x, z)) or 1; nn = ((q.x - x) / d, (q.y - z) / d); puestas[(int(x // 20), int(z // 20))].append((x, z)); faro.append((x, z, *nn)); c = clave(x, z)
            if mio(c):
                cel[c]["l"].append([round(x - c[0] * CELDA, 2), round(z - c[1] * CELDA, 2), round(nn[0], 3), round(nn[1], 3), 0]); est_["farolas_mapa"] += 1
    for i in sorted(vs, key=lambda i: (vias[i]["k"], i)):
        v, L = vias[i], lin[i]
        if v["tunel"] or v["k"] == 8:
            continue
        paso = 46 if v["k"] == 0 else 24 if v["k"] < 5 else 28; s, ld = 9.0, 1
        while s < L.length - 2:
            p = L.interpolate(s)
            if amplia.contains(p) and (v["k"] <= 1 or en_casa(p.x, p.y, 45)) and not len(ARB_FR.query(p, predicate="dwithin", distance=34)):
                q = L.interpolate(min(s + 0.5, L.length)); d = math.dist(p.coords[0], q.coords[0]) or 1; t = ((q.x - p.x) / d, (q.y - p.y) / d)
                k = int(np.argmin([math.dist(u, (p.x, p.y)) for u in v["p"]]))
                if off[i][k] == 0:
                    for l in (ld, -ld):
                        nn = (-t[1] * l, t[0] * l); e = v["a"] / 2 + (1.0 if v["k"] != 7 else .78); x, z = p.x + nn[0] * e, p.y + nn[1] * e
                        if libre(x, z, MARGEN_FAROLA) and not en_casa(x, z, 0.35) and lejos(x, z, 15):
                            puestas[(int(x // 20), int(z // 20))].append((x, z)); faro.append((x, z, -nn[0], -nn[1])); c = clave(x, z)
                            if mio(c):
                                cel[c]["l"].append([round(x - c[0] * CELDA, 2), round(z - c[1] * CELDA, 2), round(-nn[0], 3), round(-nn[1], 3), 1 if v["k"] < 3 else 0])
                            break
            s += paso; ld = -ld

    # calles peatonales: farolas cada 22 m
    for i in ARB_PE.query(amplia):
        L, s, ld = PEAT[i], 6.0, 1
        while s < L.length - 2:
            p, q = L.interpolate(s), L.interpolate(s + .5); d = math.dist(p.coords[0], q.coords[0]) or 1; t = ((q.x - p.x) / d, (q.y - p.y) / d)
            if amplia.contains(p):
                for l, e in ((ld, 2.6), (-ld, 2.6), (ld, 1.7), (-ld, 1.7)):
                    nn = (-t[1] * l, t[0] * l); x, z = p.x + nn[0] * e, p.y + nn[1] * e
                    if libre(x, z, MARGEN_FAROLA) and not en_casa(x, z, .3) and lejos(x, z, 14):
                        puestas[(int(x // 20), int(z // 20))].append((x, z)); faro.append((x, z, -nn[0], -nn[1])); c = clave(x, z)
                        if mio(c):
                            cel[c]["l"].append([round(x - c[0] * CELDA, 2), round(z - c[1] * CELDA, 2), round(-nn[0], 3), round(-nn[1], 3), 0]); est_["farolas_peat"] += 1
                        break
            s += 22; ld = -ld
    # ---------------- vegetación
    def planta(x, z, tipo, esc):
        c = clave(x, z)
        if mio(c) and len(cel[c]["t"]) < (100 if foto is not None else 60) and not len(ARB_F.query(Point(x, z), predicate="dwithin", distance=1.6)) and not ROSA["g"].contains(Point(x, z)):
            cel[c]["t"].append([round(x - c[0] * CELDA, 2), round(z - c[1] * CELDA, 2), tipo, round(esc, 2)]); puestas[(int(x // 20), int(z // 20))].append((x, z))

    for i in ARB_A.query(dentro):
        (x, z), ide, e_ = arboles[i]
        if libre(x, z, MARGEN_ARBOL) and not en_casa(x, z, 0.4) and lejos(x, z, 1.5):
            r = random.Random(ide); planta(x, z, e_ if e_ in (0, 1) else 0 if e_ == 2 else r.choice([0, 0, 0, 0, 1]), r.uniform(0.8, 1.3))
    if copas is not None and len(copas) and trozos:
        # las copas que se ven en la foto aérea, primero las más cercanas a la calle
        pt_ = shapely.points(copas[:, 0], copas[:, 1]); (ia_, _), dd_ = ah.query_nearest(pt_, max_distance=90.0, return_distance=True, all_matches=False)
        for q_ in np.argsort(dd_):
            x, z, r_ = (float(u) for u in copas[ia_[q_]])
            if dd_[q_] > .9 and libre(x, z, MARGEN_ARBOL) and not en_casa(x, z, .6) and lejos(x, z, max(2.6, r_)):
                planta(x, z, 0, min(max(r_ / 3.0, .5), 1.5)); est_["copas"] += 1
    for capa, dens in (("g", 170), ("b", 150), ("o", 120)) if foto is None else ():
        for i in ARB_K[capa].query(dentro):
            g = capas[capa][i].intersection(dentro)
            if g.is_empty:
                continue
            a, b, c_, d_ = g.bounds; shapely.prepare(g)
            for _ in range(int(min((c_ - a) * (d_ - b) / dens, 9000))):
                x, z = rng.uniform(a, c_), rng.uniform(b, d_)
                # solo cerca de una calle: lo demás no se ve desde el coche
                if (not trozos or ah.query_nearest(Point(x, z), return_distance=True)[1][0] < 110) and g.contains(Point(x, z)) and libre(x, z, 2.0) and not en_casa(x, z, 1.5):
                    planta(x, z, 0 if capa != "g" else rng.choice([0, 0, 0, 1]), rng.uniform(0.55, 0.85) if capa == "o" else rng.uniform(0.8, 1.4))
    for i, v in vs.items():
        if "Marítimo" in v["nom"]:
            L, s = lin[i], 6.0
            while s < L.length:
                p, q = L.interpolate(s), L.interpolate(min(s + 0.5, L.length)); d = math.dist(p.coords[0], q.coords[0]) or 1
                for l in (-1, 1):
                    x, z = p.x - (q.y - p.y) / d * l * (v["a"] / 2 + 1.7), p.y + (q.x - p.x) / d * l * (v["a"] / 2 + 1.7)
                    if libre(x, z, MARGEN_ARBOL) and not en_casa(x, z, 0.5) and lejos(x, z, 2.5):
                        planta(x, z, 1, rng.uniform(0.95, 1.3))
                s += 11
    # ---------------- objetos
    lleno = defaultdict(int)

    def pon_ob(tipo, x, z, giro, esc, tope=70):
        c = clave(x, z)
        if mio(c) and lleno[c] < tope:
            lleno[c] += 1; est_[tipo] += 1; cel[c]["ob"].append([OB.index(tipo), round(x - c[0] * CELDA, 1), round(z - c[1] * CELDA, 1), round(giro, 2), round(esc, 2)])

    def a_calle(x, z):
        """Distancia a la calzada y rumbo hacia ella."""
        if not trozos:
            return 9e9, 0.0
        j, d = ah.query_nearest(Point(x, z), return_distance=True); q = shapely.ops.nearest_points(trozos[j[0]], Point(x, z))[0]; return float(d[0]), math.atan2(q.x - x, q.y - z)

    for i in ARB_OB.query(dentro):
        tipo, (x, z), t = OBJ[i]; grande = 14 < OB.index(tipo) < 21; d, g = a_calle(x, z)
        if d > (900 if grande else 110) or not libre(x, z, 1.6 if tipo in ("marquesina", "kiosco") else .8) or (not grande and en_casa(x, z, .3)):
            continue
        if tipo == "banco" and t.get("direction", "").isdigit():
            a = math.radians(int(t["direction"])); g = math.atan2(math.sin(a), -math.cos(a))
        pon_ob(tipo, x, z, g, min(max(num(t.get("height"), ALTO_OB[tipo]) / ALTO_OB[tipo], .3), 2.5) if tipo in ALTO_OB else 1.0, 200)
    # coches aparcados: filas de plazas de 2,6 x 5 m con calles de 6 m
    for i in ARB_AP.query(dentro):
        g = APAR[i]; r = g.minimum_rotated_rectangle
        if r.geom_type != "Polygon" or a_calle(g.centroid.x, g.centroid.y)[0] > 140:
            continue
        e = list(r.exterior.coords); a, b = (e[1][0] - e[0][0], e[1][1] - e[0][1]), (e[2][0] - e[1][0], e[2][1] - e[1][1]); a, b = (a, b) if math.hypot(*a) > math.hypot(*b) else (b, a)
        L, W = math.hypot(*a), math.hypot(*b); a, b = (a[0] / L, a[1] / L), (b[0] / W, b[1] / W); c = r.centroid; hueco = g.buffer(-1.6); shapely.prepare(hueco); f = 2.6
        while f < W - 1.5:
            s = 2.0
            while s < L - 1.5:
                x, z = c.x + a[0] * (s - L / 2) + b[0] * (f - W / 2), c.y + a[1] * (s - L / 2) + b[1] * (f - W / 2); q = random.Random(int(x * 13) * 7919 + int(z * 13))
                if q.random() < .34 and dentro.contains(Point(x, z)) and hueco.contains(Point(x, z)) and libre(x, z, 1.8) and not en_casa(x, z, 1.4):
                    pon_ob("coche_aparcado", x, z, math.atan2(b[0], b[1]) + (math.pi if q.random() < .5 else 0), 1.0, 45)
                s += 2.6
            f += 11.0 if round((f - 2.6) / 16 % 1, 2) == 0 else 5.0
    # barcos amarrados a los pantalanes
    agua_ = [capas["w"][i] for i in ARB_K["w"].query(dentro)]
    for i in ARB_MU.query(dentro) if agua_ else ():
        g = MUELLE[i]
        for q in poligonos(g):
            l = q.exterior; s = 3.0
            while s < l.length:
                p, u = l.interpolate(s), l.interpolate((s + .4) % l.length); d = math.dist(p.coords[0], u.coords[0]) or 1; t = ((u.x - p.x) / d, (u.y - p.y) / d); rr = random.Random(int(p.x * 11) * 7919 + int(p.y * 11)); s += 5.4
                for n_ in ((t[1], -t[0]), (-t[1], t[0])):
                    x, z = p.x + n_[0] * 5.6, p.y + n_[1] * 5.6; k = Point(x, z)
                    if rr.random() < .72 and dentro.contains(k) and not q.contains(k) and lejos(x, z, 4.2) and any(w.contains(k) for w in agua_) and all(MUELLE[j].distance(k) > 3.2 for j in ARB_MU.query(k.buffer(4))) and libre(x, z, 4):
                        puestas[(int(x // 20), int(z // 20))].append((x, z)); pon_ob("velero" if rr.random() < .55 else "lancha", x, z, math.atan2(n_[0], n_[1]), rr.uniform(.75, 1.2), 90); break
    # muros, vallas, setos y raíles
    orilla = calzada.buffer(1.4, quad_segs=2) if not calzada.is_empty else None; orilla = unary_union([g for g in (orilla, boca) if g is not None]) if boca is not None else orilla; cerca_ = huella.simplify(3).buffer(85, quad_segs=2) if not huella.is_empty else None

    def lineal(l, tipo, h):
        l = l.intersection(dentro)
        if cerca_ is None:
            return
        l = l.intersection(cerca_).difference(orilla) if orilla is not None else l.intersection(cerca_)
        if tipo < 3 and not l.is_empty and edif:
            # pegado a una fachada sobra: taparía portales y escaparates
            js = ae.query(l, predicate="dwithin", distance=3.2)
            if len(js):
                l = l.difference(unary_union([edif[j]["p"].buffer(3.2, quad_segs=1) for j in js]))
        for t in lineas(l):
            if t.length > 1.2:
                repartir(t, lambda c, q: cel[c]["mu"].append([tipo, round(h, 1)] + [w for a in q.coords for w in (round(a[0] - c[0] * CELDA, 1), round(a[1] - c[1] * CELDA, 1))]))

    for i in ARB_LI.query(dentro):
        tipo, h, l = MUROS[i]; lineal(l, tipo, min(h, 9.0) if h > .2 else (1.7, 1.6, 1.3, 0, 6.0)[tipo])
    for i in ARB_TR.query(dentro):
        lineal(TREN[i].simplify(.1), 3, 0.0)
    # piscinas: vaso llano, a la cota de su esquina más alta
    for i in ARB_PI.query(dentro):
        q = PISC[i]; c_ = q.representative_point(); c = clave(c_.x, c_.y)
        if mio(c) and cerca_ is not None and cerca_.contains(c_) and not en_casa(c_.x, c_.y, .1) and (orilla is None or orilla.distance(q) > 0):
            l = list(shapely.geometry.polygon.orient(Polygon(q.exterior), 1.0).exterior.coords)[:-1]
            if 3 <= len(l) <= 40 and len(cel[c]["pi"]) < 60:
                cc = np.array(l); ix = [int(e) for e in mapbox_earcut.triangulate_float64(cc, np.array([len(cc)], dtype=np.uint32))]; est_["piscinas"] += 1
                cel[c]["pi"].append([round(max(float(alt(*u)) for u in l) + .1, 2), [w for u in l for w in (round(u[0] - c[0] * CELDA, 1), round(u[1] - c[1] * CELDA, 1))], ix])
    # ---------------- porterías y focos de los campos
    for i in ARB_F.query(dentro):
        f_ = CAMPOS[i]; (cx, cz), (ux, uz), L, W = f_["c"], f_["u"], f_["L"], f_["W"]; c = clave(cx, cz)
        if not mio(c):
            continue
        est_["campos"] += 1; esc = 1.0 if L > 80 else .68 if L > 48 else .42
        dep = f_["dep"]
        if dep in (2, 3):
            n_ = max(1, int(W // (15 if dep == 2 else 10)))
            for k_ in range(n_):
                w_ = (k_ - (n_ - 1) / 2) * W / n_; x, z = cx - uz * w_, cz + ux * w_
                if libre(x, z, 4.0):
                    pon_ob("red_tenis" if dep == 2 else "jaula_padel", x, z, math.atan2(ux, uz), 1.0)
        for s in (-1, 1) if dep == 1 else ():
            e_ = min(L / 2 - .4, 14.0) + .3; x, z = cx + ux * s * e_, cz + uz * s * e_
            if libre(x, z, .5):
                pon_ob("canasta", x, z, math.atan2(-ux * s, -uz * s), 1.0)
        for s in (-1, 1) if dep == 0 else ():
            x, z = cx + ux * s * (L / 2 - .6), cz + uz * s * (L / 2 - .6)
            if libre(x, z, .5):
                cel[c]["po"].append([round(x - c[0] * CELDA, 2), round(z - c[1] * CELDA, 2), round(float(alt(x, z)), 2), round(math.atan2(-ux * s, -uz * s), 3), esc])
        if f_["luz"] and not f_["est"] and (dep < 4 and L * W > 160):
            for a, b in ((-.3, -1), (.3, -1), (-.3, 1), (.3, 1)) if L > 34 else ((0, -1), (0, 1)):
                m_ = W / 2 + (3.0 if L > 80 else 1.3); x, z = cx + ux * a * L - uz * b * m_, cz + uz * a * L + ux * b * m_
                if libre(x, z, 1.0) and not en_casa(x, z, .5) and not len(ARB_F.query(Point(x, z), predicate="dwithin", distance=.5)):
                    cel[c]["fo"].append([round(x - c[0] * CELDA, 2), round(z - c[1] * CELDA, 2), round(float(alt(x, z)), 2), round(math.atan2(uz * b, -ux * b), 3), 1.0 if L > 80 else .62])
    # ---------------- chevrones
    for i, v in vs.items():
        L = lin[i]
        if v["k"] > 4 or L.length < 30 or v["tunel"]:
            continue
        s, ult = 12.0, -99
        while s < L.length - 12:
            b = L.interpolate(s)
            if dentro.contains(b):
                a, c = L.interpolate(s - 12), L.interpolate(s + 12); u, w = (b.x - a.x, b.y - a.y), (c.x - b.x, c.y - b.y)
                g = math.degrees(math.atan2(u[0] * w[1] - u[1] * w[0], u[0] * w[0] + u[1] * w[1]))
                if 24 < abs(g) < 110 and s - ult > 5.5:
                    t = (c.x - a.x, c.y - a.y); d = math.hypot(*t) or 1; l = -1 if g > 0 else 1
                    x, z = b.x - t[1] / d * l * (v["a"] / 2 + 0.9), b.y + t[0] / d * l * (v["a"] / 2 + 0.9)
                    k = int(np.argmin([math.dist(q, (b.x, b.y)) for q in v["p"]])); c_ = clave(x, z)
                    if off[i][k] == 0 and mio(c_) and libre(x, z, 0.6) and not en_casa(x, z, 0.3):
                        cel[c_]["c"].append([round(x - c_[0] * CELDA, 2), round(z - c_[1] * CELDA, 2), round(t[0] / d, 3), round(t[1] / d, 3), 1 if g > 0 else -1]); ult = s
            s += 2.0
    tda_ = defaultdict(list)
    for i in sorted(ARB_TD.query(amplia).tolist(), key=lambda i: (TDA[i][1] >= 96, i)) if edif else ():      # primero las tiendas
        p, ro = TDA[i]; js = ae.query_nearest(p, max_distance=9.0, all_matches=False)
        if not len(js) or edif[js[0]]["b"] > 1 or edif[js[0]]["ciego"]:
            continue
        e = edif[js[0]]; l = list(e["p"].exterior.coords)[:-1]; mej = None
        for k, (a, b) in enumerate(zip(l, l[1:] + l[:1])):
            d = math.dist(a, b)
            if d < 2.2 or e["v"][k] > 2.6:
                continue
            m_ = Point((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); ca = ah.query_nearest(m_, return_distance=True)[1][0] if trozos else 99; nota = LineString([a, b]).distance(p) + (0 if ca < 16 else 25)
            if mej is None or nota < mej[0]:
                mej = (nota, k, d, ((p.x - a[0]) * (b[0] - a[0]) + (p.y - a[1]) * (b[1] - a[1])) / d)
        if mej and mej[0] < 25:
            n_ = max(1, math.floor(mej[2] / 3.0 + .5)); h_ = min(max(int(mej[3] / mej[2] * n_), 0), n_ - 1); ya_ = {(k_, w_) for k_, w_, _ in tda_[js[0]]}
            for w_ in sorted(range(n_), key=lambda w_: abs(w_ - h_)):
                if ro >= 96 and w_ != h_:
                    break          # puertas, ventanas y persianas: en su hueco o en ninguno
                if (mej[1], w_) not in ya_:
                    tda_[js[0]].append((mej[1], w_, ro)); break
    for ie, e in enumerate(edif):
        p = e["p"]; q = p.representative_point(); c = clave(q.x, q.y)
        if mio(c):
            calle = 1 if trozos and len(ah.query(p, predicate="dwithin", distance=28)) else 0
            l = list(p.exterior.coords)[:-1]; vi_ = e.get("vi"); vi_ = (vi_["est"] + 1, vi_["tol"]) if vi_ else None
            for k_, w_, ro in tda_.get(ie, ()):
                cel[c]["ti"].append([len(cel[c]["bb"]), k_, w_, ro]); est_["comercios" if ro < 96 else "otros_bajos"] += 1
            cel[c]["bb"].append([round(e["b"], 1), round(e["h"], 1), round(e["y0"], 2), e["sem"], calle | (2 if e["ciego"] else 0) | (4 if e["foco"] else 0) | (8 if e["parte"] else 0) | (16 if e.get("torre") else 0) | (e["ep"][0] << 5 | e["ep"][1] << 8 if "ep" in e else 0) | (vi_[0] << 10 | vi_[1] << 14 if vi_ else 0), e["tipo"], round(e["sube"], 1), e["col"], e["teja"]]
                                + [round(w, 1) for a, v_ in zip(l, e["v"]) for w in (a[0] - c[0] * CELDA, a[1] - c[1] * CELDA, v_)])
    # ---------------- borde de la calzada: por aquí no se sale el coche (x, z, cota o SUELO)
    if not calzada.is_empty:
        rampas = [LineString(v["p"][k:k + 2]).buffer(v["a"] / 2 + 0.6, cap_style="flat") for i, v in vs.items() for k in range(len(v["p"]) - 1)
                  if (off[i][k] != 0 or off[i][k + 1] != 0) and min(abs(off[i][k]), abs(off[i][k + 1])) < 1.5 and v["p"][k] != v["p"][k + 1]]
        # donde un tablero se une a la calle con algo de ángulo quedaría una cuña de borde cruzada en el carril
        rampas += [Point(v["p"][q]).buffer(max(0.5, v["a"] / 2 - 0.3)) for i, v in vs.items() for k in range(len(v["p"]) - 1)
                   if (off[i][k] != 0 or off[i][k + 1] != 0) and min(abs(off[i][k]), abs(off[i][k + 1])) < 1.5 for q in (k, k + 1) if abs(off[i][q]) < 1.5]
        bq = calzada.simplify(0.12).boundary
        if rampas:
            bq = bq.difference(unary_union(rampas))
        for t in lineas(bq):
            repartir(t, lambda c, q: cel[c]["q"].append([w for a in q.coords for w in (round(a[0] - c[0] * CELDA, 2), round(a[1] - c[1] * CELDA, 2), SUELO)]))
    for i, v in vs.items():
        if any(off[i]) and not v["tunel"] and min(off[i]) > -0.4:
            corta = recorte(i, 0.3)
            for ld in (-1, 1):
                for sobre, l in por_tipo(linea_y(i, ld * (v["a"] / 2 + 0.05), True)):
                    if sobre:
                        continue
                    l = l.difference(corta) if corta is not None else l
                    for t in lineas(l):
                        if t.length > 0.6:
                            repartir(t, lambda c, q: cel[c]["q"].append(plano(q, c, True)))
    # última criba: nada sobre la calzada
    for c in cel:
        cel[c]["l"] = [l for l in cel[c]["l"] if libre(l[0] + c[0] * CELDA, l[1] + c[1] * CELDA, MARGEN_FAROLA - .02)]
        cel[c]["t"] = [t for t in cel[c]["t"] if libre(t[0] + c[0] * CELDA, t[1] + c[1] * CELDA, MARGEN_ARBOL - .02)]
    # ---------------- escritura
    acera = unary_union(urbana).buffer(2.4, quad_segs=3).difference(huella.buffer(0.01)).simplify(0.08) if urbana else Polygon()
    if edif and not acera.is_empty:
        # aceras solo en zona edificada; en carretera abierta queda el arcén de tierra
        pob = unary_union([e["p"].buffer(45, quad_segs=1) for e in edif]).simplify(4)
        acera = unary_union([p for p in poligonos(acera.intersection(pob.buffer(6))) if p.area > 6])
    elif not edif:
        acera = Polygon()
    bord = unary_union([LineString(r.coords) for p in poligonos(acera) for r in [p.exterior, *p.interiors]]) if not acera.is_empty else None
    firme = calzada.buffer(3.0, quad_segs=2) if not calzada.is_empty else None
    af = STRtree([Point(f[0], f[1]) for f in faro] or [Point(9e9, 9e9)])
    # triángulos de la malla de una celda, para cortar la calzada exactamente por las aristas del terreno
    tri = []
    for j in range(NG):
        for i in range(NG):
            a, b = i * G, j * G; tri += [[(a, b), (a + G, b), (a + G, b + G)], [(a, b), (a + G, b + G), (a, b + G)]]
    TRI = np.array(tri, float); TRF = (TRI.reshape(NG, NG, 2, 3, 2)[:SUB, :SUB] / SUB).reshape(-1, 3, 2); tc = {}

    def triangulos(r):
        """Triángulos de una celda con su número: 0..799 los de 10 m y 800 + 32 b + k los del cuadro fino b."""
        if r not in tc:
            i0, j0 = round((r[0] - gx[0]) / G), round((r[1] - gz[0]) / G); fq = FQ[j0:j0 + NG, i0:i0 + NG].ravel(); q = np.nonzero(fq)[0]; gr = np.nonzero(~np.repeat(fq, 2))[0]; t = [TRI[gr]]; d = [gr]
            if len(q):
                t.append((TRF[None] + np.stack([q % NG, q // NG], 1)[:, None, None, :] * G).reshape(-1, 3, 2)); d.append(800 + np.arange(len(q) * 2 * SUB * SUB))
            tc.clear(); tc[r] = (shapely.polygons(np.concatenate(t) + np.array([r[0], r[1]])), np.concatenate(d), q)
        return tc[r]

    def triangular(g, r, dec=2):
        g = recortar(g, *r)
        if g.is_empty:
            return [], []
        t = triangulos(r)[0]; shapely.prepare(g); v, ix = {}, []
        t = t[shapely.intersects(g, t)]; llena = shapely.contains_properly(g, t)
        res = list(t[llena]) + [q for q in shapely.intersection(g, t[~llena])]
        for q in res:
            for p in poligonos(q):
                if p.area < 0.01:
                    continue
                an = [np.array(a.coords)[:-1, :2] for a in [p.exterior, *p.interiors]]; an = [a for a in an if len(a) > 2]
                cc = np.concatenate(an); k = [v.setdefault((round(a[0] - r[0], dec), round(a[1] - r[1], dec)), len(v)) for a in cc]
                if len(cc) == 3:
                    ix += k
                else:
                    ix += [k[e] for e in mapbox_earcut.triangulate_float64(cc, np.cumsum([len(a) for a in an]).astype(np.uint32))]
        return [w for q in v for w in q], ix

    def textura(ci, cj):
        x0, z0 = ci * CELDA, cj * CELDA; cj_ = box(x0 - 4, z0 - 4, x0 + CELDA + 4, z0 + CELDA + 4); f = lambda r: [((a[0] - x0) / CELDA * (TEX - 1), (a[1] - z0) / CELDA * (TEX - 1)) for a in r.coords]

        def pinta(gs, val=255, base=None, inter=True):
            im = base or Image.new("L", (TEX, TEX)); dr = ImageDraw.Draw(im)
            for g in gs:
                for p in poligonos(g):
                    dr.polygon(f(p.exterior), fill=val)
                    if inter:
                        for r in p.interiors:
                            dr.polygon(f(r), fill=0)
            return im

        capa = lambda c: [capas[c][i].intersection(cj_) for i in ARB_K[c].query(cj_)]
        # campo: todo lo que queda a más de 22 m de un edificio
        urb = np.zeros((TEX, TEX), bool); m = 26
        ce = [edif[i]["p"] for i in ae.query(cj_.buffer(m))] if edif else []
        if ce:
            urb = np.asarray(pinta([unary_union([e.buffer(24, quad_segs=2) for e in ce])], inter=False)) > 0
        verde = np.where(urb, 0, 205).astype("u1"); parque = np.asarray(pinta(capa("g") + capa("b")))
        if foto is not None:
            # lo verde de verdad: céspedes, jardines y descampados secos según la foto aérea
            a_, b_ = int((x0 - ox) // 4), int((z0 - oz) // 4); q_ = foto[b_:b_ + 50, a_:a_ + 50].astype("f4")
            if q_.shape[:2] == (50, 50):
                ex_ = (2 * q_[..., 1] - q_[..., 0] - q_[..., 2]) / np.maximum(q_.sum(2), 1); ex_ = np.clip((ndimage.gaussian_filter(ex_, .9) - .012) / .055, 0, 1); ex_ = ndimage.zoom(ex_, TEX / 50, order=1, grid_mode=True, mode="nearest"); verde = np.where(urb, ex_ * 215, 105 + ex_ * 130).astype("u1")
        verde = np.maximum(verde, parque)
        arena = np.maximum(np.asarray(pinta(capa("a"))), np.asarray(pinta(capa("s"), 150))); w = pinta(capa("w"))
        if firme is not None:
            w = pinta(poligonos(recortar(firme, *cj_.bounds)), 0, w, False)
        e = np.linspace(0, CELDA, TEX); X, Z = np.meshgrid(e + x0, e + z0); luz = np.zeros((TEX, TEX))
        for i in af.query(box(x0 - 20, z0 - 20, x0 + CELDA + 20, z0 + CELDA + 20)):
            fx, fz, dx, dz = faro[i]; d = np.hypot(X - fx - dx * 1.6, Z - fz - dz * 1.6) / 19; luz += np.where(d < 1, (1 - d) ** 2, 0) * 0.95
        return np.dstack([(np.clip(luz, 0, 1) * 255).astype("u1"), verde, arena, np.asarray(w)])

    # ---------------- superficies: cada una respeta a las que mandan más
    fir_ = {}
    if cerca_ is not None:
        ocup = [calzada, acera] + [CAMPOS[i]["q"] for i in ARB_F.query(dentro)]; ocup = unary_union([g for g in ocup if not g.is_empty]); por = defaultdict(list)
        for i in ARB_FI.query(dentro):
            por[FIR[i][1]].append(FIR[i][0])
        for tp in (6, 4, 3, 0, 1, 7, 9, 8, 2):
            if por[tp]:
                g = shapely.make_valid(unary_union(por[tp])).intersection(dentro).intersection(cerca_ if tp != 2 else huella.simplify(3).buffer(38, quad_segs=2)).difference(ocup.buffer(0)); g = unary_union([p for p in poligonos(g.simplify(.2)) if p.area > 1.5])
                if not g.is_empty:
                    fir_[tp] = g if g.is_valid else g.buffer(0); ocup = unary_union([ocup, fir_[tp]])
    sal = []; est = est_
    for i in range(TESELA):
        for j in range(TESELA):
            c = (ti * TESELA + i, tj * TESELA + j); r = (c[0] * CELDA, c[1] * CELDA, (c[0] + 1) * CELDA, (c[1] + 1) * CELDA); q = box(*r)
            if not trozos or (pav.query_nearest(q, return_distance=True)[1][0] > 260 and tie_.query_nearest(q, return_distance=True)[1][0] > 40) or not MARCO.intersects(q):
                if c not in cel:
                    continue
            d = dict(cel[c]); d["v"], d["i"] = triangular(asf, r) if not asf.is_empty else ([], []); d["fr"] = []; d["fo2"] = 1 if foto is not None else 0
            for f_, g_ in otros_.items():
                v_, ix_ = triangular(g_, r)
                if ix_:
                    d["fr"].append([f_, v_, ix_])
            d["av"], d["ai"] = triangular(acera, r) if not acera.is_empty else ([], [])
            d["bo"] = [[round(w, 2) for a in l.coords for w in (a[0] - r[0], a[1] - r[1])] for l in lineas(recortar(bord, *r)) if l.length > 0.05] if bord is not None else []
            i0, j0 = round((r[0] - gx[0]) / G), round((r[1] - gz[0]) / G); h = H[j0:j0 + NG + 1, i0:i0 + NG + 1]
            d["h"] = (h * 100).round().astype(int).ravel().tolist()
            qf = triangulos(r)[2]
            if len(qf):
                # cada cuadro fino: 25 alturas como diferencia con la malla de 10 m
                h_ = en_fino((h * 100).round(), NG + 1); f_ = HF[j0 * SUB:(j0 + NG) * SUB + 1, i0 * SUB:(i0 + NG) * SUB + 1] * 100; l_ = LIB[j0 * SUB:(j0 + NG) * SUB + 1, i0 * SUB:(i0 + NG) * SUB + 1]; dif = np.where(l_, np.rint(f_ - h_), 0).astype(int)
                d["f"] = [qf.tolist(), [[int(w_) for w_ in dif[(qf // NG) * SUB + a_, (qf % NG) * SUB + b_]] for a_ in range(SUB + 1) for b_ in range(SUB + 1)]]; est_["cuadros_finos"] += len(qf)
            if boca is not None and boca.intersects(q):
                t, nt_, _ = triangulos(r); qx_ = np.nonzero(shapely.intersects(boca, t))[0]; d["x"] = nt_[qx_].tolist()
                # lo que queda de cada triángulo quitado, hasta la pared de la trinchera
                v_, ix_ = [], []
                for k_ in qx_:
                    g_ = shapely.make_valid(t[k_].difference(boca2))
                    for p_ in poligonos(g_):
                        if p_.area > .05:
                            a_, b_ = triangular(p_, r)
                            if b_:
                                n_ = len(v_) // 2; v_ += a_; ix_ += [n_ + w_ for w_ in b_]
                if ix_:
                    d["xr"] = [[round(w_, 2) for w_ in v_], [int(w_) for w_ in ix_]]
            cp = []
            for k_ in ARB_F.query(q, predicate="intersects"):
                f_ = CAMPOS[k_]; g_ = f_["q"].difference(calzada) if not calzada.is_empty else f_["q"]; v_, ix_ = triangular(g_, r) if not g_.is_empty else ([], [])
                if ix_:
                    cp.append([round(f_["c"][0] - r[0], 2), round(f_["c"][1] - r[1], 2), round(f_["u"][0], 4), round(f_["u"][1], 4), round(f_["L"], 1), round(f_["W"], 1), f_["tipo"], 1 if f_["luz"] else 0, v_, ix_, f_["dep"]])
            d["cp"] = cp; d["fi"] = []
            for tp, g_ in fir_.items():
                v_, ix_ = triangular(g_, r, 1)
                if ix_:
                    d["fi"].append([tp, v_, ix_]); est_["triangulos_firme"] += len(ix_) // 3
            d = {k_: v_ for k_, v_ in d.items() if v_}
            tx = textura(*c); tx[:, :, 0] = np.minimum((tx[:, :, 0].astype(int) + 3) // 6 * 6, 255); tx[:, :, 1:] = np.minimum((tx[:, :, 1:].astype(int) + 16) // 32 * 32, 255)
            js, bi = empaquetar(d); a = zlib.compress(js, 9); z_ = zlib.compress(bi, 9); b = zlib.compress(tx.tobytes(), 9)
            sal.append((c[0], c[1], struct.pack("<IIIII", len(js), len(a), len(bi), len(z_), tx.size) + a + z_ + b)); est["bin"] += len(z_)
            est["celdas"] += 1; est["json"] += len(a); est["tex"] += len(b); est["casas"] += len(d.get("bb", [])); est["farolas"] += len(d.get("l", [])); est["arboles"] += len(d.get("t", []))
    # comprobación de despeje
    est["mal"] = sum(not libre(l[0] + c[0] * CELDA, l[1] + c[1] * CELDA, MARGEN_FAROLA - .02) for c in cel for l in cel[c]["l"]) + sum(not libre(t[0] + c[0] * CELDA, t[1] + c[1] * CELDA, MARGEN_ARBOL - .02) for c in cel for t in cel[c]["t"])
    return sal, dict(est)


def segura(t):
    try:
        return t, tesela(t)
    except Exception as e:
        import traceback
        return t, ([], {"error": repr(e) + traceback.format_exc()[-700:]})


def grafo():
    """Grafo dirigible, simplificado, repartido por zonas. Los nodos llevan identificador global para unir zonas contiguas."""
    Gd = nx.DiGraph()
    for v in vias:
        for a, b in zip(v["i"], v["i"][1:]):
            if a != b:
                Gd.add_edge(a, b)
                if not v["u"]:
                    Gd.add_edge(b, a)
    bueno = max(nx.strongly_connected_components(Gd), key=len); log("grafo", len(Gd), "nodos, conectados", len(bueno))
    zg = {z: {"id": {}, "gid": [], "xyz": [], "ar": [], "nom": {}} for z in ZONAS}
    for v in vias:
        i = v["i"]; p = np.column_stack([np.array(v["p"]), v["y"] * 1.0]); fijo = [grado[q] != 2 or k in (0, len(i) - 1) for k, q in enumerate(i)]
        a = 0
        while a < len(i) - 1:
            b = a + 1
            # une tramos casi rectos (tolerancia 0,35 m en planta y 0,3 m en alzado), sin saltarse cruces
            while b < len(i) - 1 and not fijo[b] and np.hypot(*(p[b + 1, :2] - p[a, :2])) < 90:
                t = p[a:b + 2]; d = t[-1] - t[0]; l2 = max(d[0] ** 2 + d[1] ** 2, 1e-6); s = np.clip(((t[:, 0] - t[0, 0]) * d[0] + (t[:, 1] - t[0, 1]) * d[1]) / l2, 0, 1); e = t - (t[0] + s[:, None] * d)
                if np.hypot(e[:, 0], e[:, 1]).max() > 0.35 or np.abs(e[:, 2]).max() > 0.3:
                    break
                b += 1
            if i[a] in bueno and i[b] in bueno and i[a] != i[b]:
                m = (p[a] + p[b]) / 2; z = zg[zona_de(m[0], m[1])]; q = []
                for n in (a, b):
                    if i[n] not in z["id"]:
                        z["id"][i[n]] = len(z["gid"]); z["gid"].append(i[n]); z["xyz"].append((p[n, 0], p[n, 2], p[n, 1]))
                    q.append(z["id"][i[n]])
                z["ar"].append((q[0], q[1], v["k"], v["c"], 1 if v["u"] else 0, int(v["v"]), round(v["a"] * 10), z["nom"].setdefault(v["nom"], len(z["nom"]))))
            a = b
    out = {}
    for n, z in zg.items():
        ar = np.array(z["ar"], "<i4").reshape(-1, 8); nom = json.dumps(list(z["nom"]), ensure_ascii=False).encode()
        out[n] = zlib.compress(struct.pack("<III", len(z["gid"]), len(ar), len(nom)) + np.array(z["gid"], "<i4").tobytes() + np.array(z["xyz"], "<f4").tobytes() + ar.T.tobytes() + nom, 9)
        log("  grafo", n, len(z["gid"]), "nodos", len(ar), "aristas", len(out[n]) // 1024, "KB")
    return out


def memoria():
    q = {l.split(":")[0]: int(l.split()[1]) // 1024 for l in open("/proc/meminfo")}; log("memoria libre", q["MemAvailable"], "MB; intercambio libre", q["SwapFree"], "MB")


def fronteras(paq):
    """Por dónde salen las calles de cada zona: ahí el juego pone una valla si la zona vecina no está descargada ("" = fin de la provincia)."""
    hay = {(c[0], c[1]): z for z, cs in paq.items() for c in cs}; sale = {z: [] for z in ZONAS}

    def zona(x, z):
        c = (math.floor(x / CELDA), math.floor(z / CELDA)); q = (c[0] + .5) * CELDA, (c[1] + .5) * CELDA
        return hay[c] if c in hay else zona_de(*q) if SOLO and limite.contains(Point(q)) else ""
    for v in vias:
        p = np.array(v["p"], float); l = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
        if l[-1] < 2:
            continue
        en = lambda s: (float(np.interp(s, l, p[:, 0])), float(np.interp(s, l, p[:, 1])), float(np.interp(s, l, v["y"])))
        t = np.append(np.arange(0, l[-1], 4.0), l[-1]); zs = [zona(*en(s)[:2]) for s in t]; q = []
        for k in range(1, len(t)):
            if zs[k] != zs[k - 1]:
                q += [(zs[k - 1], zs[k], max(t[k - 1] - 14, .5), 1), (zs[k], zs[k - 1], min(t[k] + 14, l[-1] - .5), -1)]
        for n, s, w in ((0, 0.0, -1), (-1, l[-1], 1)):
            # la carretera que se corta en el límite de la provincia
            if grado[v["i"][n]] == 1 and v["k"] < 7 and limite.boundary.distance(Point(p[n])) < 60:
                q.append((zs[n], "", s - w * min(12, l[-1] * .5), w))
        for de, a_, s, w in q:
            if de:
                x, z, y = en(s); g = np.subtract(en(min(s + 2, l[-1]))[:2], en(max(s - 2, 0))[:2]) * w; g = g / max(np.hypot(*g), 1e-6)
                sale[de].append([round(x, 1), round(y, 2), round(z, 1), round(float(g[0]), 3), round(float(g[1]), 3), round(v["a"], 1), a_])
    log("salidas de zona", {z: len(l) for z, l in sale.items()}); return sale


if __name__ == "__main__":
    os.makedirs(SALIDA, exist_ok=True)
    grafos = grafo()
    b = MARCO.bounds; lado = TESELA * CELDA
    tareas = []
    for i in range(math.floor(b[0] / lado), math.floor(b[2] / lado) + 1):
        for j in range(math.floor(b[1] / lado), math.floor(b[3] / lado) + 1):
            q = box(i * lado, j * lado, (i + 1) * lado, (j + 1) * lado)
            if MARCO.intersects(q) and len(ARB_H.query(q.buffer(300), predicate="intersects")) and (not SOLO or zona_de(q.centroid.x, q.centroid.y) == SOLO):
                tareas.append((i, j))
    log(len(tareas), "teselas")
    tareas.sort(key=lambda t: -len(ARB_C.query(box(t[0] * lado, t[1] * lado, (t[0] + 1) * lado, (t[1] + 1) * lado))))
    paq = {z: [] for z in ZONAS}; tot = defaultdict(float); fallos = 0
    # memoria: fuera lo que ya no hace falta, y cada proceso se renueva cada pocas teselas para no copiar la tabla entera de objetos
    for k_ in [k_ for k_ in D if k_ not in ("lugares",)]:
        del D[k_]
    for n_ in ("REG", "AR", "G_", "O_", "AO", "falta", "M", "_C", "CAT"):
        if n_ in globals() and n_ not in ("CAT",):
            globals()[n_] = []
    gc.collect(); gc.freeze(); memoria()
    with Pool(os.cpu_count(), maxtasksperchild=8) as pool:
        for n, (t, (cs, e)) in enumerate(pool.imap_unordered(segura, tareas)):
            if e and "error" in e:
                fallos += 1; log("ERROR", t, e["error"])
                if fallos > 6:
                    pool.terminate(); sys.exit("demasiados errores")
                continue
            for c in cs:
                paq[zona_de((c[0] + .5) * CELDA, (c[1] + .5) * CELDA)].append(c)
            for k_, v_ in (e or {}).items():
                tot[k_] += v_
            if n % 120 == 0:
                memoria()
            if n % 60 == 0:
                log(n, "teselas", {k_: int(v_) for k_, v_ in tot.items()})
    log("total", {k_: int(v_) for k_, v_ in tot.items()}, "fallos", fallos)
    zonas = []; fro = fronteras(paq)
    for z, nombre in ZONAS.items():
        cs = sorted(paq[z])
        if not cs:
            continue
        cuerpo, ind = [grafos[z]], []; o = len(grafos[z])
        for ci, cj, d in cs:
            ind += [ci, cj, o, len(d)]; cuerpo.append(d); o += len(d)
        cab = json.dumps({"zona": z, "grafo": [0, len(grafos[z])], "celdas": ind, "fr": fro[z]}, separators=(",", ":")).encode(); crudo = len(cab); cab = zlib.compress(cab, 9)
        dat = b"MLG3" + struct.pack("<II", crudo, len(cab)) + cab + b"".join(cuerpo); f = f"malaga_{z}.mlg"; open(os.path.join(SALIDA, f), "wb").write(dat)
        x = [c[0] for c in cs]; y = [c[1] for c in cs]
        zonas.append({"id": z, "nombre": nombre, "archivo": f, "bytes": len(dat), "sha256": hashlib.sha256(dat).hexdigest(), "celdas": len(cs), "caja": [min(x) * 200, min(y) * 200, max(x) * 200 + 200, max(y) * 200 + 200]})
        log(z, len(cs), "celdas", round(len(dat) / 1e6, 1), "MB")
    # destinos: poblaciones principales de cada zona
    lug = []
    for n, tipo, q, hab in D["lugares"]:
        x, z = xz(q)
        if limite.contains(Point(x, z)) and (tipo != "village" or hab > 1500):
            lug.append([n, zona_de(x, z), round(x), round(z), hab])
    lug.sort(key=lambda q: -q[4])
    json.dump({"version": 2, "zonas": zonas, "lugares": lug}, open(os.path.join(SALIDA, "zonas.json"), "w"), ensure_ascii=False, separators=(",", ":"))
    # lugares de interés para el juego
    neg = NEG
    log("negocios", {c: len(l) for c, l in neg.items()})
    json.dump({"talleres": neg["t"], "concesionarios": neg["c"], "gasolineras": neg["g"], "semaforos": SEM, "monumentos": MON, "hitos": [{k: v for k, v in h.items() if k != "g"} for h in HITOS]},
              open(os.path.join(SALIDA, "extras.json"), "w"), separators=(",", ":"))
    import horarios
    ll = horarios.trenes(RV, RP, RY + RSUBE, MARCO, xz, log) if RV else []; ll += horarios.autobuses(vias, lin, arbol_vias, ACU, xz, suelo_en, log)
    log("horarios", horarios.escribir(os.path.join(SALIDA, "horarios.bin"), ll) // 1024, "KB")
    # terreno lejano para el horizonte: un punto cada 200 m
    a, c, e, g = (math.floor(b[0] / 200), math.floor(b[1] / 200), math.ceil(b[2] / 200), math.ceil(b[3] / 200))
    X, Z = np.meshgrid(np.arange(a, e + 1) * 200.0, np.arange(c, g + 1) * 200.0); h = np.maximum(ndimage.maximum_filter(mdt(X, Z), 1), 0).round().astype("<i2")
    open(os.path.join(SALIDA, "horizonte.bin"), "wb").write(struct.pack("<iiii", a, c, h.shape[1], h.shape[0]) + zlib.compress(h.tobytes(), 9))
    log("horizonte", h.shape, h.max())
    if fallos or tot["mal"] > 0:
        sys.exit(f"{fallos} teselas con error; {int(tot['mal'])} objetos sobre la calzada")
