"""Provincia de Málaga: celdas de 200 m agrupadas en paquetes por zona, con relieve del IGN y calles de OpenStreetMap.

Uso: python provincia.py datos.pkl salida/ [zona]
Coordenadas: metros, x = este, z = sur, origen en la Alameda de Málaga; y = metros sobre el mar.
Todo lo que toca el suelo sigue una malla de alturas H de 10 m adaptada a las calles; los puentes y túneles llevan altura propia.
"""
import hashlib, heapq, json, math, os, pickle, random, struct, sys, time, zlib
from collections import defaultdict
from multiprocessing import Pool

import mapbox_earcut, networkx as nx, numpy as np, shapely
from PIL import Image, ImageDraw
from scipy import ndimage, sparse
from scipy.sparse.linalg import cg
from scipy.spatial import cKDTree
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import polygonize, transform, unary_union

LAT0, LON0 = 36.7180, -4.4215
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 110540
CELDA, TEX, G = 200.0, 128, 10.0            # celda, textura y paso de la malla de alturas
NG = int(CELDA / G)
TESELA = 10                                 # celdas por lado en cada tarea
MARGEN = 70.0
VEL = {0: 100, 1: 60, 2: 80, 3: 60, 4: 50, 5: 30, 6: 20}
CARRILES = {0: 2, 1: 1, 2: 2, 3: 2, 4: 2, 5: 2, 6: 1}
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


limite = transform(lambda x, y: ((np.asarray(x) - LON0) * KX, (LAT0 - np.asarray(y)) * KZ), D["limite"]).buffer(0)
if SOLO:
    # recorte rápido para pruebas
    pass
MARCO = limite.buffer(1200).simplify(100); shapely.prepare(MARCO)
vias = []
for k, p, n, t in D["vias"]:
    p = [xz(q) for q in p]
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
    if k == 0:
        a = c * 3.5 + 1.6
    q = [(p[0], n[0])]
    for u, m in zip(p[1:], n[1:]):
        if math.dist(u, q[-1][0]) > 0.3:
            q.append((u, m))
    if len(q) < 2:
        continue
    vias.append({"p": [u for u, _ in q], "n": [m for _, m in q], "a": a, "c": c, "u": uni, "k": k, "v": num(t.get("maxspeed"), VEL[k]), "nom": t.get("name") or t.get("ref") or "",
                 "puente": t.get("bridge") not in (None, "no"), "tunel": t.get("tunnel") not in (None, "no", "building_passage"), "capa": int(num(t.get("layer"), 0))})
log(len(vias), "vías")
# puntos cada 25 m como mucho, para que la rasante siga el terreno
nuevo = -1; pos = {}
for v in vias:
    p, n = [v["p"][0]], [v["n"][0]]
    for a, b, nb in zip(v["p"], v["p"][1:], v["n"][1:]):
        m = max(1, math.ceil(math.dist(a, b) / 25))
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
    s = 90.0 if v["k"] == 0 else 45.0 if v["k"] <= 3 else 28.0
    for a, b in zip(i, i[1:]):
        A.append(a); B.append(b); L_.append(max(1.0, math.dist(XY[a], XY[b]))); S_.append(s)
A, B, L_, S_ = map(np.array, (A, B, L_, S_)); N = len(ids)
# rasante suave: minimiza la distancia al terreno y la pendiente; puentes y túneles solo interpolan entre sus extremos
fid = np.zeros(N); np.add.at(fid, A, L_ / 2); np.add.at(fid, B, L_ / 2)
fid[libre_n & ~apoyado] *= 1e-5
k = S_ ** 2 / L_
M = sparse.csr_matrix((np.concatenate([-k, -k, k, k]), (np.concatenate([A, B, A, B]), np.concatenate([B, A, A, B]))), (N, N)) + sparse.diags(fid)
Z0 = np.maximum(mdt(XY[:, 0], XY[:, 1]), 0.6)
ZR, info = cg(M, fid * Z0, x0=Z0, rtol=1e-7, maxiter=4000, M=sparse.diags(1 / M.diagonal()))
pend = np.abs(ZR[A] - ZR[B]) / L_
log(N, "nodos; rasante", info, "pendiente p99 %.2f máx %.2f" % (np.percentile(pend, 99), pend.max()))

lin = [LineString(v["p"]) for v in vias]; arbol_vias = STRtree(lin)
# gálibo de los pasos elevados sobre otras calles
vec = defaultdict(list)
for a, b, l in zip(A.tolist(), B.tolist(), L_.tolist()):
    vec[a].append((b, l)); vec[b].append((a, l))
falta, cola, ncruces = {}, [], 0


def z_en(i, p):
    v = vias[i]; ac = np.concatenate([[0], np.cumsum(L_v(i))])
    return float(np.interp(lin[i].project(p), ac, ZR[v["i"]]))


def L_v(i):
    p = np.array(vias[i]["p"]); return np.hypot(*np.diff(p, axis=0).T)


for i, v in enumerate(vias):
    if not v["puente"] and v["capa"] <= 0 or v["tunel"]:
        continue
    s = set(v["n"])
    for j in arbol_vias.query(lin[i], predicate="intersects"):
        w = vias[j]
        if j == i or w["capa"] >= max(v["capa"], 1) or s & set(w["n"]) or w["tunel"]:
            continue
        for q in shapely.get_parts(lin[i].intersection(lin[j])):
            q = q.centroid; h = GALIBO - (z_en(i, q) - z_en(j, q)); ncruces += 1
            if h > 0.05:
                p = np.array(v["p"]); m = v["i"][int(np.argmin(np.hypot(p[:, 0] - q.x, p[:, 1] - q.y)))]
                # todo el tablero sube lo mismo; las rampas arrancan en sus extremos
                for m in v["i"]:
                    if h > falta.get(m, 0):
                        falta[m] = h; heapq.heappush(cola, (-h, m))
while cola:
    h, n = heapq.heappop(cola); h = -h
    if h < falta[n]:
        continue
    for m, d in vec[n]:
        hm = h - d * RAMPA
        if hm > falta.get(m, 0.0):
            falta[m] = hm; heapq.heappush(cola, (-hm, m))
SUBE = np.zeros(N)
for n, h in falta.items():
    f = min(1.0, h / GALIBO); SUBE[n] = f * f * (3 - 2 * f) * GALIBO + max(0.0, h - GALIBO)
log("cruces a distinto nivel", ncruces, "nodos alzados", len(falta))
for v in vias:
    i = v["i"]; v["z"] = ZR[i]; v["s"] = SUBE[i]; v["y"] = ZR[i] + SUBE[i]
    v["apoya"] = not (v["tunel"] or v["puente"])
huellas = [LineString(v["p"]).buffer(v["a"] / 2, cap_style="flat", quad_segs=4) for v in vias]
ARB_H = STRtree(huellas)
# muestras de rasante para adaptar el terreno
mx, mz, mr = [], [], []
for i, v in enumerate(vias):
    if not v["apoya"]:
        continue
    p = np.array(v["p"]); l = np.concatenate([[0], np.cumsum(L_v(i))]); s = np.arange(0, l[-1] + 5, 5.0).clip(0, l[-1])
    mx.append(np.column_stack([np.interp(s, l, p[:, 0]), np.interp(s, l, p[:, 1])])); mz.append(np.interp(s, l, v["z"])); mr.append(np.full(len(s), v["a"] / 2))
mx, mz, mr = np.concatenate(mx), np.concatenate(mz), np.concatenate(mr); KD = cKDTree(mx)
log(len(mz), "muestras de rasante")

casas = []
for p, t, ide in D["casas"]:
    q = xz(p[0])
    if MARCO.contains(Point(q)):
        casas.append((Polygon([xz(u) for u in p]), num(t.get("height"), num(t.get("building:levels"), 0) * 3.2), ide))
ARB_C = STRtree([c[0] for c in casas]); log(len(casas), "edificios")
arboles = [(xz(q), i) for q, i in D["arboles"]]; pasos = [(xz(q), i) for q, i in D["pasos"]]
ARB_A = STRtree([Point(q) for q, _ in arboles]); ARB_P = STRtree([Point(q) for q, _ in pasos])
capas = {c: [] for c in "awbog"}
for c, p in D["areas"]:
    q = Polygon([xz(u) for u in p])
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
    return out


HITOS = hitos()
quita = [h["g"].buffer(1.0) if h["g"] is not None else Point(h["x"], h["z"]).buffer(9 if h["id"] == "farola" else 24) for h in HITOS if h["id"] in ("catedral", "farola", "plaza_toros")]
casas = [c for c in casas if not any(q.contains(c[0].centroid) for q in quita)]; ARB_C = STRtree([c[0] for c in casas])


def semaforos():
    """[x, z, dx, dz, medio ancho, fase, grupo]: (dx, dz) es el sentido de marcha al que manda; (x, z) la línea de parada en el eje."""
    por_nodo = defaultdict(list)
    for i, v in enumerate(vias):
        for k, m in enumerate(v["n"]):
            if m > 0:
                por_nodo[m].append((i, k))
    out = []
    def pon(v, p, d, l):
        n = math.hypot(*d) or 1; out.append([p[0], p[1], d[0] / n, d[1] / n, v["a"] / 2, v["u"]])
    for q, m, di in D["semaforos"]:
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
                j = k + s if 0 <= k + s < len(p) else k - s; d = (p[j][0] - p[k][0], p[j][1] - p[k][1]); d = d if j == k + s else (-d[0], -d[1]); pon(v, p[k], d, 0)
    # agrupa por cruce (35 m) y da fase según el eje de llegada
    fin, grupos = [], []
    for s in out:
        if any(math.dist(s[:2], f[:2]) < 7 and s[2] * f[2] + s[3] * f[3] > .7 for f in fin[-400:]):
            continue
        g = next((k for k, (x, z, _, _) in enumerate(grupos) if math.dist(s[:2], (x, z)) < 38), None)
        if g is None:
            grupos.append((s[0], s[1], s[2], s[3])); g = len(grupos) - 1
        fase = 0 if abs(s[2] * grupos[g][2] + s[3] * grupos[g][3]) > .7 else 1
        fin.append([round(s[0], 1), round(s[1], 1), round(s[2], 3), round(s[3], 3), round(s[4], 1), fase, g])
    log("semáforos", len(D["semaforos"]), "->", len(fin), "en", len(grupos), "cruces"); return fin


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


def tesela(tij):
    """Construye las celdas de una tesela de 2 x 2 km. Devuelve [(ci, cj, bytes)] y estadísticas."""
    ti, tj = tij; ox, oz = ti * TESELA * CELDA, tj * TESELA * CELDA; lado = TESELA * CELDA
    dentro = box(ox, oz, ox + lado, oz + lado); amplia = dentro.buffer(MARGEN, join_style="mitre")
    idx = sorted(int(i) for i in ARB_H.query(amplia, predicate="intersects"))
    rng = random.Random(ti * 7919 + tj)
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
    H[agua & (H < 1.5)] = 0.0
    if not idx and H.max() <= 0.01:
        return [], None

    def alt(x, z):
        """Altura exacta sobre la malla triangulada (diagonal de (0,0) a (1,1)). Igual que en el juego."""
        u, w = (x - gx[0]) / G, (z - gz[0]) / G; i, j = int(min(max(u, 0), n - 2)), int(min(max(w, 0), n - 2)); u -= i; w -= j
        a, b, c, d_ = H[j, i], H[j, i + 1], H[j + 1, i], H[j + 1, i + 1]
        return a + (b - a) * u + (d_ - b) * w if u >= w else a + (d_ - c) * u + (c - a) * w

    vs = {i: vias[i] for i in idx}
    off = {}
    for i, v in vs.items():
        q = [y - alt(*p) if amplia.contains(Point(p)) else 0.0 for y, p in zip(v["y"], v["p"])]
        off[i] = [0.0 if abs(o) < 0.35 or (v["apoya"] and s < 0.05) else float(o) for o, s in zip(q, v["s"])]
    # ---------------- calzada
    suelo, urbana, todas = [], [], []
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
            suelo.append(b)
            if v["k"] > 1:
                urbana.append(b)
        for k in (0, -1):
            if o[k] == 0 and grado[v["i"][k]] > 1:
                suelo.append(Point(v["p"][k]).buffer(v["a"] / 2, quad_segs=4))
        todas.append(huellas[i])
    calzada = shapely.make_valid(unary_union(suelo)) if suelo else Polygon()
    extra = []
    if suelo:
        ex = calzada.buffer(3.5, quad_segs=4).buffer(-3.5, quad_segs=4).difference(calzada)
        cru = {}
        for i, v in vs.items():
            for q, m_, o in zip(v["i"], v["p"], off[i]):
                if grado[q] > 2 and o == 0:
                    cru[q] = Point(m_).buffer(radio[q] * 1.6 + 5)
        ac = STRtree(list(cru.values()) or [Point(9e9, 9e9)])
        extra = [p for p in poligonos(ex) if p.area > 0.2 and len(ac.query(p, predicate="intersects"))]
        calzada = unary_union([calzada] + extra).simplify(0.06)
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
    altos = unary_union(tab) if tab else None
    if altos is not None:
        shapely.prepare(altos)
    tun = [LineString(v["p"][k:k + 2]).buffer(v["a"] / 2 + 1.2, cap_style="flat") for i, v in vs.items() for k in range(len(v["p"]) - 1) if min(off[i][k], off[i][k + 1]) < -0.4 and max(off[i][k], off[i][k + 1]) > -7.5]
    boca = unary_union(tun) if tun else None

    def libre(x, z, margen):
        p = Point(x, z)
        if altos is not None and altos.dwithin(p, 4.5):
            return False
        return not trozos or len(ah.query(p, predicate="dwithin", distance=margen)) == 0

    # ---------------- edificios
    edif = []
    for i in ARB_C.query(amplia):
        p, h, ide = casas[i]
        if not p.is_valid:
            p = p.buffer(0)
        ps = poligonos(p)
        if not ps:
            continue
        p = max(ps, key=lambda q: q.area).simplify(0.35)
        if p.is_empty or p.geom_type != "Polygon" or p.area < 14:
            continue
        if any(not vias[j]["tunel"] and lin[j].intersection(p).length > 2.0 for j in arbol_vias.query(p, predicate="intersects")):
            continue
        cerca = ah.query(p, predicate="dwithin", distance=1.2) if trozos else []
        if len(cerca):
            qs = [r.simplify(0.35) for r in poligonos(p.difference(unary_union([trozos[j] for j in cerca]).buffer(1.2, quad_segs=2)))]
            qs = [r for r in qs if r.geom_type == "Polygon" and r.area >= 14]
            if not qs:
                continue
            p = max(qs, key=lambda r: r.area)
        r = random.Random(ide)
        if h <= 0:
            q = p.representative_point(); cap = zona_de(q.x, q.y) in ("capital", "costa")
            h = 3.2 * ((r.choice([4, 5, 5, 6, 7]) if cap else r.choice([2, 2, 3, 3, 4])) if p.area > 90 else r.choice([1, 2, 2, 3]))
        edif.append((shapely.geometry.polygon.orient(p, 1.0), round(min(h, 90), 1), r.randrange(1, 60)))
    ae = STRtree([e[0] for e in edif] or [Point(9e9, 9e9)])

    def en_casa(x, z, margen=0.0):
        return bool(edif) and len(ae.query(Point(x, z), predicate="dwithin", distance=margen + 0.01)) > 0

    cel = defaultdict(lambda: {"m": [], "r": [], "e": [], "b": [], "t": [], "l": [], "c": [], "p": [], "q": [], "pe": []})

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

    def linea_y(i, d):
        """Paralela con su altura: SUELO donde apoya, cota absoluta donde va alzada o bajo tierra."""
        v = vias[i]; return [(p[0], p[1], SUELO if o == 0 else round(float(y), 2)) for p, o, y in zip(paralela(v, d), off[i], v["y"])]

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
            for sobre, l in por_tipo(linea_y(i, d)):
                if corta is not None:
                    l = l.difference(corta)
                for t in lineas(l):
                    if t.length > 1.0:
                        repartir(t, lambda c, q: cel[c]["m"].append([tipo, round(L.project(Point(q.coords[0][:2])), 1)] + plano(q, c, not sobre)))
        alto = [v["k"] == 0 or x > 0.6 for x in o]
        bajo = altos is not None and v["k"] > 0 and max(o) == 0 and L.distance(altos) < 9
        if any(alto) or bajo:
            c2 = recorte(i, 2.0)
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
                            if t.length > 3:
                                repartir(t, lambda c, q: cel[c]["r"].append(plano(q, c, not sobre)))
        # tableros (0 talud, 1 puente, 2 túnel): cotas absolutas
        if any(o):
            iz, de = paralela(v, -s - 0.3), paralela(v, s + 0.3); ac = 0.0
            for k in range(len(iz) - 1):
                if o[k] == 0 and o[k + 1] == 0:
                    continue
                y = [alt(*v["p"][q]) if o[q] == 0 else float(v["y"][q]) for q in (k, k + 1)]
                c = clave((iz[k][0] + de[k + 1][0]) / 2, (iz[k][1] + de[k + 1][1]) / 2)
                if not mio(c):
                    continue
                t = 2 if min(o[k], o[k + 1]) < -0.4 else 1 if v["puente"] or min(o[k], o[k + 1]) > 4 else 0
                f = lambda q: [round(q[0] - c[0] * CELDA, 2), round(q[1] - c[1] * CELDA, 2)]
                cel[c]["e"].append([t, round(y[0], 2), round(y[1], 2)] + f(iz[k]) + f(de[k]) + f(iz[k + 1]) + f(de[k + 1]))
            if max(o) > 3.5:
                acu = np.concatenate([[0], np.cumsum(L_v(i))]); q = 6.0
                while q < L.length:
                    p = L.interpolate(q); h = float(np.interp(q, acu, o))
                    if h > 3.5 and calzada.distance(p) > 1.2:
                        c = clave(p.x, p.y)
                        if mio(c):
                            cel[c]["p"].append([round(p.x - c[0] * CELDA, 2), round(p.y - c[1] * CELDA, 2), round(float(np.interp(q, acu, v["y"])), 2)])
                        q += 20
                    q += 4
    # ---------------- pasos de cebra
    for i in ARB_P.query(dentro):
        q, ide = pasos[i]; p = Point(q); j = int(arbol_vias.nearest(p)); v = vias[j]
        if j not in off or lin[j].distance(p) > 0.6 or v["k"] < 2 or any(off[j]):
            continue
        s = lin[j].project(p)
        if s < 3 or s > lin[j].length - 3:
            continue
        a, b = lin[j].interpolate(s - 1), lin[j].interpolate(s + 1); d = ((b.x - a.x) / 2, (b.y - a.y) / 2); nn = (-d[1], d[0]); x = -v["a"] / 2 + 0.7
        while x < v["a"] / 2 - 0.4:
            c0 = (q[0] + nn[0] * x, q[1] + nn[1] * x); c = clave(*c0)
            if mio(c):
                cel[c]["m"].append([3, 0] + [w for e in (-1.6, 1.6) for w in (round(c0[0] + d[0] * e - c[0] * CELDA, 2), round(c0[1] + d[1] * e - c[1] * CELDA, 2), SUELO)])
            x += 1.0
    # ---------------- farolas
    puestas = defaultdict(list); faro = []

    def lejos(x, z, d):
        c = (int(x // 20), int(z // 20))
        return all(math.dist((x, z), q) > d for i in (-1, 0, 1) for j in (-1, 0, 1) for q in puestas[(c[0] + i, c[1] + j)])

    for i in sorted(vs, key=lambda i: (vias[i]["k"], i)):
        v, L = vias[i], lin[i]
        if v["tunel"]:
            continue
        paso = 46 if v["k"] == 0 else 24 if v["k"] < 5 else 28; s, ld = 9.0, 1
        while s < L.length - 2:
            p = L.interpolate(s)
            if amplia.contains(p) and (v["k"] <= 1 or en_casa(p.x, p.y, 45)):
                q = L.interpolate(min(s + 0.5, L.length)); d = math.dist(p.coords[0], q.coords[0]) or 1; t = ((q.x - p.x) / d, (q.y - p.y) / d)
                k = int(np.argmin([math.dist(u, (p.x, p.y)) for u in v["p"]]))
                if off[i][k] == 0:
                    for l in (ld, -ld):
                        nn = (-t[1] * l, t[0] * l); e = v["a"] / 2 + 1.0; x, z = p.x + nn[0] * e, p.y + nn[1] * e
                        if libre(x, z, MARGEN_FAROLA) and not en_casa(x, z, 0.35) and lejos(x, z, 15):
                            puestas[(int(x // 20), int(z // 20))].append((x, z)); faro.append((x, z, -nn[0], -nn[1])); c = clave(x, z)
                            if mio(c):
                                cel[c]["l"].append([round(x - c[0] * CELDA, 2), round(z - c[1] * CELDA, 2), round(-nn[0], 3), round(-nn[1], 3), 1 if v["k"] < 3 else 0])
                            break
            s += paso; ld = -ld

    # ---------------- vegetación
    def planta(x, z, tipo, esc):
        c = clave(x, z)
        if mio(c) and len(cel[c]["t"]) < 60:
            cel[c]["t"].append([round(x - c[0] * CELDA, 2), round(z - c[1] * CELDA, 2), tipo, round(esc, 2)]); puestas[(int(x // 20), int(z // 20))].append((x, z))

    for i in ARB_A.query(dentro):
        (x, z), ide = arboles[i]
        if libre(x, z, MARGEN_ARBOL) and not en_casa(x, z, 0.4) and lejos(x, z, 1.5):
            r = random.Random(ide); planta(x, z, r.choice([0, 0, 1]), r.uniform(0.8, 1.3))
    for capa, dens in (("g", 170), ("b", 150), ("o", 120)):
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
    for p, h, sem in edif:
        q = p.representative_point(); c = clave(q.x, q.y)
        if mio(c):
            calle = 1 if trozos and len(ah.query(p, predicate="dwithin", distance=28)) else 0
            cel[c]["b"].append([h, sem, calle] + [round(w, 1) for a in list(p.exterior.coords)[:-1] for w in (a[0] - c[0] * CELDA, a[1] - c[1] * CELDA)])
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
                for sobre, l in por_tipo(linea_y(i, ld * (v["a"] / 2 + 0.05))):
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
        pob = unary_union([e[0].buffer(45, quad_segs=1) for e in edif]).simplify(4)
        acera = unary_union([p for p in poligonos(acera.intersection(pob.buffer(6))) if p.area > 6])
    elif not edif:
        acera = Polygon()
    bord = unary_union([LineString(r.coords) for p in poligonos(acera) for r in [p.exterior, *p.interiors]]) if not acera.is_empty else None
    # paseo de los peatones: por el centro de la acera
    if not acera.is_empty:
        for t in lineas(huella.buffer(1.35, quad_segs=3).simplify(0.1).boundary.intersection(acera.buffer(-0.45))):
            repartir(t, lambda c, q: cel[c]["pe"].append([round(w, 1) for a in q.coords for w in (a[0] - c[0] * CELDA, a[1] - c[1] * CELDA)]) if q.length > 14 else None)
    firme = calzada.buffer(3.0, quad_segs=2) if not calzada.is_empty else None
    af = STRtree([Point(f[0], f[1]) for f in faro] or [Point(9e9, 9e9)])
    # triángulos de la malla de una celda, para cortar la calzada exactamente por las aristas del terreno
    tri = []
    for j in range(NG):
        for i in range(NG):
            a, b = i * G, j * G; tri += [[(a, b), (a + G, b), (a + G, b + G)], [(a, b), (a + G, b + G), (a, b + G)]]
    TRI = np.array(tri)

    def triangular(g, r):
        g = recortar(g, *r)
        if g.is_empty:
            return [], []
        t = shapely.polygons(TRI + np.array([r[0], r[1]])); shapely.prepare(g); v, ix = {}, []
        t = t[shapely.intersects(g, t)]; llena = shapely.contains_properly(g, t)
        res = list(t[llena]) + [q for q in shapely.intersection(g, t[~llena])]
        for q in res:
            for p in poligonos(q):
                if p.area < 0.01:
                    continue
                an = [np.array(a.coords)[:-1, :2] for a in [p.exterior, *p.interiors]]; an = [a for a in an if len(a) > 2]
                cc = np.concatenate(an); k = [v.setdefault((round(a[0] - r[0], 2), round(a[1] - r[1], 2)), len(v)) for a in cc]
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
        ce = [edif[i][0] for i in ae.query(cj_.buffer(m))] if edif else []
        if ce:
            urb = np.asarray(pinta([unary_union([e.buffer(24, quad_segs=2) for e in ce])], inter=False)) > 0
        verde = np.where(urb, 0, 205).astype("u1"); parque = np.asarray(pinta(capa("g") + capa("b"))); verde = np.maximum(verde, parque)
        arena = np.asarray(pinta(capa("a"))); w = pinta(capa("w"))
        if firme is not None:
            w = pinta(poligonos(recortar(firme, *cj_.bounds)), 0, w, False)
        e = np.linspace(0, CELDA, TEX); X, Z = np.meshgrid(e + x0, e + z0); luz = np.zeros((TEX, TEX))
        for i in af.query(box(x0 - 20, z0 - 20, x0 + CELDA + 20, z0 + CELDA + 20)):
            fx, fz, dx, dz = faro[i]; d = np.hypot(X - fx - dx * 1.6, Z - fz - dz * 1.6) / 19; luz += np.where(d < 1, (1 - d) ** 2, 0) * 0.95
        return np.dstack([(np.clip(luz, 0, 1) * 255).astype("u1"), verde, arena, np.asarray(w)])

    sal = []; est = defaultdict(float)
    for i in range(TESELA):
        for j in range(TESELA):
            c = (ti * TESELA + i, tj * TESELA + j); r = (c[0] * CELDA, c[1] * CELDA, (c[0] + 1) * CELDA, (c[1] + 1) * CELDA); q = box(*r)
            if not trozos or ah.query_nearest(q, return_distance=True)[1][0] > 260 or not MARCO.intersects(q):
                if c not in cel:
                    continue
            d = dict(cel[c]); d["v"], d["i"] = triangular(calzada, r) if not calzada.is_empty else ([], []); d["av"], d["ai"] = triangular(acera, r) if not acera.is_empty else ([], [])
            d["bo"] = [[round(w, 2) for a in l.coords for w in (a[0] - r[0], a[1] - r[1])] for l in lineas(recortar(bord, *r)) if l.length > 0.05] if bord is not None else []
            i0, j0 = round((r[0] - gx[0]) / G), round((r[1] - gz[0]) / G); h = H[j0:j0 + NG + 1, i0:i0 + NG + 1]
            d["h"] = (h * 100).round().astype(int).ravel().tolist()
            if boca is not None and boca.intersects(q):
                t = shapely.polygons(TRI + np.array([r[0], r[1]])); d["x"] = np.nonzero(shapely.intersects(boca, t))[0].tolist()
            d = {k_: v_ for k_, v_ in d.items() if v_}
            tx = textura(*c); js = json.dumps(d, separators=(",", ":")).encode(); a = zlib.compress(js, 9); b = zlib.compress(tx.tobytes(), 9)
            sal.append((c[0], c[1], struct.pack("<III", len(js), len(a), tx.size) + a + b))
            est["celdas"] += 1; est["json"] += len(a); est["tex"] += len(b); est["casas"] += len(d.get("b", [])); est["farolas"] += len(d.get("l", [])); est["arboles"] += len(d.get("t", []))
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
            # une tramos casi rectos (tolerancia 0,8 m en planta y 0,4 m en alzado), sin saltarse cruces
            while b < len(i) - 1 and not fijo[b] and np.hypot(*(p[b + 1, :2] - p[a, :2])) < 90:
                t = p[a:b + 2]; d = t[-1] - t[0]; l2 = max(d[0] ** 2 + d[1] ** 2, 1e-6); s = np.clip(((t[:, 0] - t[0, 0]) * d[0] + (t[:, 1] - t[0, 1]) * d[1]) / l2, 0, 1); e = t - (t[0] + s[:, None] * d)
                if np.hypot(e[:, 0], e[:, 1]).max() > 0.8 or np.abs(e[:, 2]).max() > 0.4:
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
    with Pool(os.cpu_count()) as pool:
        for n, (t, (cs, e)) in enumerate(pool.imap_unordered(segura, tareas)):
            if e and "error" in e:
                fallos += 1; log("ERROR", t, e["error"]); continue
            for c in cs:
                paq[zona_de((c[0] + .5) * CELDA, (c[1] + .5) * CELDA)].append(c)
            for k_, v_ in (e or {}).items():
                tot[k_] += v_
            if n % 60 == 0:
                log(n, "teselas", {k_: int(v_) for k_, v_ in tot.items()})
    log("total", {k_: int(v_) for k_, v_ in tot.items()}, "fallos", fallos)
    zonas = []
    for z, nombre in ZONAS.items():
        cs = sorted(paq[z])
        if not cs:
            continue
        cuerpo, ind = [grafos[z]], []; o = len(grafos[z])
        for ci, cj, d in cs:
            ind += [ci, cj, o, len(d)]; cuerpo.append(d); o += len(d)
        cab = zlib.compress(json.dumps({"zona": z, "grafo": [0, len(grafos[z])], "celdas": ind}, separators=(",", ":")).encode(), 9); crudo = len(json.dumps({"zona": z, "grafo": [0, len(grafos[z])], "celdas": ind}, separators=(",", ":")).encode())
        dat = b"MLG2" + struct.pack("<II", crudo, len(cab)) + cab + b"".join(cuerpo); f = f"malaga_{z}.mlg"; open(os.path.join(SALIDA, f), "wb").write(dat)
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
    neg = {"t": [], "c": [], "g": []}
    for c, q in D["negocios"]:
        p = xz(q)
        if limite.contains(Point(p)) and all(math.dist(p, o) > 60 for o in neg[c]):
            neg[c].append((round(p[0]), round(p[1])))
    log("negocios", {c: len(l) for c, l in neg.items()})
    json.dump({"talleres": neg["t"], "concesionarios": neg["c"], "gasolineras": neg["g"], "semaforos": semaforos(), "hitos": [{k: v for k, v in h.items() if k != "g"} for h in HITOS]},
              open(os.path.join(SALIDA, "extras.json"), "w"), separators=(",", ":"))
    # terreno lejano para el horizonte: un punto cada 200 m
    a, c, e, g = (math.floor(b[0] / 200), math.floor(b[1] / 200), math.ceil(b[2] / 200), math.ceil(b[3] / 200))
    X, Z = np.meshgrid(np.arange(a, e + 1) * 200.0, np.arange(c, g + 1) * 200.0); h = np.maximum(ndimage.maximum_filter(mdt(X, Z), 1), 0).round().astype("<i2")
    open(os.path.join(SALIDA, "horizonte.bin"), "wb").write(struct.pack("<iiii", a, c, h.shape[1], h.shape[0]) + zlib.compress(h.tobytes(), 9))
    log("horizonte", h.shape, h.max())
    if fallos or tot["mal"] > 0:
        sys.exit(f"{fallos} teselas con error; {int(tot['mal'])} objetos sobre la calzada")
