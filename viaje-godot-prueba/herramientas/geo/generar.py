"""Genera las celdas de Málaga (centro, litoral y circunvalación) a partir de OpenStreetMap.

Uso: python generar.py cache.json.gz salida/
Necesita shapely, numpy, networkx, pillow y mapbox_earcut (se instalan en GitHub Actions).
Coordenadas: metros, x = este, z = sur, origen en la Alameda. Celdas de 200 m.
"""
import gzip, heapq, json, math, os, random, struct, sys, time, urllib.parse, urllib.request, zlib
from collections import defaultdict

import mapbox_earcut, networkx as nx, numpy as np, shapely
from PIL import Image, ImageDraw
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import polygonize, unary_union

SUR, OESTE, NORTE, ESTE = 36.680, -4.485, 36.757, -4.365
LAT0, LON0 = 36.7180, -4.4215
CELDA, TEX = 200.0, 128
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 110540
SERVIDORES = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter",
              "https://maps.mail.ru/osm/tools/overpass/api/interpreter"]
CLASES = {"motorway": 0, "motorway_link": 1, "trunk": 0, "trunk_link": 1, "primary": 2, "primary_link": 2, "secondary": 3,
          "secondary_link": 3, "tertiary": 4, "tertiary_link": 4, "unclassified": 5, "residential": 5, "living_street": 6}
VEL = {0: 100, 1: 60, 2: 50, 3: 50, 4: 50, 5: 30, 6: 20}
CARRILES = {0: 2, 1: 1, 2: 2, 3: 2, 4: 2, 5: 2, 6: 1}
MARGEN_FAROLA, MARGEN_ARBOL = 0.7, 1.0      # metros libres entre el objeto y la calzada
ALTO_PUENTE, RAMPA = 5.8, 0.055
rng = random.Random(7)


def log(*a):
    print(f"[{time.process_time():6.1f}s]", *a, flush=True)


# ---------------------------------------------------------------- descarga
def pedir(q):
    for intento in range(12):
        url = SERVIDORES[intento % len(SERVIDORES)]
        try:
            r = urllib.request.Request(url, data=urllib.parse.urlencode({"data": q}).encode(),
                                       headers={"User-Agent": "viaje-peninsula-malaga"})
            return json.load(urllib.request.urlopen(r, timeout=200))["elements"]
        except Exception as e:
            print(url, e, file=sys.stderr, flush=True)
            time.sleep(12)
    sys.exit("No se pudo descargar OpenStreetMap")


def descargar(ruta):
    if os.path.exists(ruta):
        return json.load(gzip.open(ruta, "rt"))
    todo = {}
    n = 3
    for i in range(n):
        for j in range(n):
            c = "(%f,%f,%f,%f)" % (SUR + (NORTE - SUR) * i / n, OESTE + (ESTE - OESTE) * j / n,
                                   SUR + (NORTE - SUR) * (i + 1) / n, OESTE + (ESTE - OESTE) * (j + 1) / n)
            q = (f'[out:json][timeout:180];(way["highway"]["highway"~"^({"|".join(CLASES)})$"]{c};way["building"]{c};'
                 f'node["natural"="tree"]{c};node["highway"="crossing"]{c};way["natural"~"^(coastline|beach|water|wood|scrub)$"]{c};'
                 f'way["waterway"="riverbank"]{c};way["leisure"~"^(park|garden|pitch)$"]{c};way["landuse"~"^(grass|forest)$"]{c};);out body geom;')
            for e in pedir(q):
                todo[(e["type"], e["id"])] = e
            log("tesela", i, j, len(todo))
            time.sleep(4)
    datos = list(todo.values())
    json.dump(datos, gzip.open(ruta, "wt"))
    return datos


def xz(g):
    return ((g["lon"] - LON0) * KX, (LAT0 - g["lat"]) * KZ)


def num(t, d):
    try:
        return float(str(t).split(";")[0].replace("m", "").strip())
    except (TypeError, ValueError):
        return d


def poligonos(g):
    if g.is_empty:
        return []
    if g.geom_type == "Polygon":
        return [g]
    return [p for h in getattr(g, "geoms", []) for p in poligonos(h)]


def lineas(g):
    if g.is_empty:
        return []
    if g.geom_type in ("LineString", "LinearRing"):
        return [g]
    return [p for h in getattr(g, "geoms", []) for p in lineas(h)]


# ---------------------------------------------------------------- lectura
crudo = descargar(sys.argv[1])
SALIDA = sys.argv[2]
vias, casas, arboles, pasos, costa = [], [], [], [], []
verde, arena, agua = [], [], []
for e in crudo:
    t = e.get("tags", {})
    if e["type"] == "node":
        (arboles if t.get("natural") == "tree" else pasos).append((xz(e), e["id"]))
        continue
    geo = e.get("geometry", [])
    pts = [xz(g) for g in geo if g]
    if len(pts) < 2:
        continue
    if "building" in t:
        if len(pts) > 3:
            casas.append((pts, num(t.get("height"), num(t.get("building:levels"), 0) * 3.2), e["id"]))
    elif t.get("highway") in CLASES:
        k = CLASES[t["highway"]]
        n = int(num(t.get("lanes"), CARRILES[k])) or 1
        uni = t.get("oneway") == "yes" or k == 0 or t.get("junction") == "roundabout"
        if t.get("oneway") == "-1":
            pts.reverse(); e["nodes"].reverse(); uni = True
        if uni and "lanes" not in t and k >= 4:
            n = 1
        ancho = max(3.6 if n == 1 else n * 3.1, min(num(t.get("width"), n * 3.3), n * 4.0))
        if k == 0:
            ancho = n * 3.5 + 1.6
        vias.append({"p": pts, "n": list(e["nodes"]), "a": ancho, "c": n, "u": uni, "k": k,
                     "v": num(t.get("maxspeed"), VEL[k]), "nom": t.get("name") or t.get("ref") or "",
                     "puente": t.get("bridge") not in (None, "no"), "capa": int(num(t.get("layer"), 0)),
                     "tunel": t.get("tunnel") not in (None, "no")})
    elif t.get("natural") == "coastline":
        costa.append(LineString(pts))
    elif len(pts) > 3:
        p = Polygon(pts).buffer(0)
        if t.get("natural") == "beach":
            arena.append(p)
        elif t.get("natural") == "water" or "waterway" in t:
            agua.append(p)
        else:
            verde.append(p)
log(len(vias), "vías", len(casas), "edificios", len(arboles), "árboles", len(costa), "tramos de costa")

# mar: trozos del recuadro cortados por la costa; el agua queda a la derecha del sentido de la línea
x0, z0 = xz({"lon": OESTE, "lat": NORTE}); x1, z1 = xz({"lon": ESTE, "lat": SUR})
MARCO = box(x0, z0, x1, z1)
mar = []
if costa:
    union = unary_union(costa)
    trozos = list(polygonize(unary_union([union, MARCO.exterior])))
    largas = STRtree(costa)
    for trozo in trozos:
        p = trozo.representative_point()
        l = costa[largas.nearest(p)]
        s = l.project(p)
        a, b = l.interpolate(max(0, s - 1)), l.interpolate(min(l.length, s + 1))
        q = l.interpolate(s)
        # z crece hacia el sur: la derecha del avance es cruz positiva
        if (b.x - a.x) * (p.y - q.y) - (b.y - a.y) * (p.x - q.x) > 0:
            mar.append(trozo)
log("mar", len(mar), round(sum(m.area for m in mar) / 1e6, 1), "km2")

# ---------------------------------------------------------------- alturas de los pasos elevados
lin = [LineString(v["p"]) for v in vias]
arbol_vias = STRtree(lin)
elevadas = []
for i, v in enumerate(vias):
    if not v["puente"] and v["capa"] <= 0:
        continue
    for j in arbol_vias.query(lin[i], predicate="intersects"):
        w = vias[j]
        if j != i and w["capa"] < max(v["capa"], 1) and not set(w["n"]) & set(v["n"]):
            elevadas.append(i)
            break
log("pasos elevados", len(elevadas))
zonas = unary_union([lin[i].buffer(170) for i in elevadas]) if elevadas else Polygon()
shapely.prepare(zonas)
nuevo = -1
for v in vias:
    if not zonas.intersects(LineString(v["p"])):
        continue
    p, n = [v["p"][0]], [v["n"][0]]
    for (a, b), nb in zip(zip(v["p"], v["p"][1:]), v["n"][1:]):
        d = math.dist(a, b)
        m = max(1, math.ceil(d / 14))
        for k in range(1, m):
            p.append((a[0] + (b[0] - a[0]) * k / m, a[1] + (b[1] - a[1]) * k / m)); n.append(nuevo); nuevo -= 1
        p.append(b); n.append(nb)
    v["p"], v["n"] = p, n
pos, vec = {}, defaultdict(list)
for v in vias:
    for q, n in zip(v["p"], v["n"]):
        pos[n] = q
    for a, b in zip(v["n"], v["n"][1:]):
        d = math.dist(pos[a], pos[b]); vec[a].append((b, d)); vec[b].append((a, d))
falta, cola = {}, []
for i in elevadas:
    h = ALTO_PUENTE * max(1, min(2, vias[i]["capa"]))
    for n in vias[i]["n"]:
        if h > falta.get(n, 0):
            falta[n] = h; heapq.heappush(cola, (-h, n))
while cola:
    h, n = heapq.heappop(cola); h = -h
    if h < falta[n]:
        continue
    for m, d in vec[n]:
        hm = h - d * RAMPA
        if hm > falta.get(m, 0.0):
            falta[m] = hm; heapq.heappush(cola, (-hm, m))


def altura(n):
    h = falta.get(n, 0.0)
    if h <= 0:
        return 0.0
    f = min(1.0, h / ALTO_PUENTE)
    return round((f * f * (3 - 2 * f)) * ALTO_PUENTE + max(0.0, h - ALTO_PUENTE), 2)


for v in vias:
    v["h"] = [altura(n) for n in v["n"]]

# ---------------------------------------------------------------- calzada
grado = defaultdict(int); radio = defaultdict(float)
for v in vias:
    for i, n in enumerate(v["n"]):
        grado[n] += 1 if i in (0, len(v["n"]) - 1) else 2
        radio[n] = max(radio[n], v["a"] / 2)
suelo, urbana, todas, huellas = [], [], [], []
for v in vias:
    tramo = []
    piezas = []
    for i in range(len(v["p"])):
        tramo.append(v["p"][i])
        if i + 1 < len(v["p"]) and (v["h"][i] > 0 or v["h"][i + 1] > 0):
            if len(tramo) > 1:
                piezas.append(tramo)
            tramo = []
    if len(tramo) > 1:
        piezas.append(tramo)
    for t in piezas:
        b = LineString(t).buffer(v["a"] / 2, cap_style="flat", quad_segs=5)
        suelo.append(b)
        if v["k"] > 1:
            urbana.append(b)
    for i in (0, -1):
        if v["h"][i] == 0 and grado[v["n"][i]] > 1:
            b = Point(v["p"][i]).buffer(v["a"] / 2, quad_segs=5)
            suelo.append(b)
    h = LineString(v["p"]).buffer(v["a"] / 2, cap_style="flat", quad_segs=4)
    huellas.append(h); todas.append(h)
calzada = unary_union(suelo)
# esquinas redondeadas solo en los cruces, para no rellenar las medianas
extra = calzada.buffer(3.5, quad_segs=5).buffer(-3.5, quad_segs=5).difference(calzada)
cruces = [Point(pos[n]).buffer(radio[n] * 1.6 + 5) for n in grado if grado[n] > 2 and altura(n) == 0]
arbol_cruces = STRtree(cruces)
extra = [p for p in poligonos(extra) if p.area > 0.2 and len(arbol_cruces.query(p, predicate="intersects"))]
calzada = unary_union([calzada] + extra).simplify(0.06)
huella = unary_union(todas + extra)
trozos_huella = []


def partir(g, caja, n):
    """Divide un polígono enorme en trozos para consultas rápidas."""
    g = shapely.clip_by_rect(g, *caja.bounds)
    if g.is_empty:
        return
    if n == 0:
        trozos_huella.extend(poligonos(g)); return
    a, b, c, d = caja.bounds; mx, mz = (a + c) / 2, (b + d) / 2
    for q in (box(a, b, mx, mz), box(mx, b, c, mz), box(a, mz, mx, d), box(mx, mz, c, d)):
        partir(g, q, n - 1)


partir(huella.buffer(0), MARCO, 6)
arbol_huella = STRtree(trozos_huella)


def libre(x, z, margen):
    p = Point(x, z)
    if tableros and altos.dwithin(p, 4.5):       # nada de copas ni postes atravesando un paso elevado
        return False
    i = arbol_huella.nearest(p)
    return trozos_huella[i].distance(p) >= margen


log("calzada lista")

# ---------------------------------------------------------------- edificios: nunca invaden la calzada
edificios = []
quitados = recortados = 0
for pts, h, ide in casas:
    p = Polygon(pts)
    if not p.is_valid:
        p = p.buffer(0)
    ps = poligonos(p)
    if not ps:
        continue
    p = max(ps, key=lambda q: q.area).simplify(0.35)
    if p.area < 12 or p.is_empty or p.geom_type != "Polygon":
        continue
    if any(lin[i].intersection(p).length > 2.0 for i in arbol_vias.query(p, predicate="intersects")):
        quitados += 1
        continue
    cerca = arbol_huella.query(p, predicate="dwithin", distance=1.2)
    if len(cerca):
        q = p.difference(unary_union([trozos_huella[i] for i in cerca]).buffer(1.2, quad_segs=2))
        qs = [r.simplify(0.35) for r in poligonos(q)]
        if not qs:
            quitados += 1; continue
        q = max(qs, key=lambda r: r.area)
        if q.area < 12 or q.geom_type != "Polygon":
            quitados += 1; continue
        recortados += 1; p = q
    r = random.Random(ide)
    if h <= 0:
        h = 3.2 * (r.choice([4, 5, 5, 6, 7]) if p.area > 90 else r.choice([1, 2, 2, 3]))
    edificios.append((shapely.geometry.polygon.orient(p, 1.0), round(min(h, 90), 1), r.randrange(1, 60)))
arbol_casas = STRtree([e[0] for e in edificios])
log("edificios", len(edificios), "recortados", recortados, "quitados", quitados)


def en_casa(x, z, margen=0.0):
    return len(arbol_casas.query(Point(x, z).buffer(margen + 0.01), predicate="intersects")) > 0


# ---------------------------------------------------------------- desplazamientos paralelos
def paralela(v, d):
    """Línea a `d` metros a la derecha del sentido, con la altura en Z."""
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
        out.append((p[i][0] + m[0] * d * k, p[i][1] + m[1] * d * k, v["h"][i]))
    return out


celdas = defaultdict(lambda: {"m": [], "r": [], "e": [], "b": [], "t": [], "l": [], "c": [], "p": []})


def clave(x, z):
    return (math.floor(x / CELDA), math.floor(z / CELDA))


def repartir(l, poner):
    a, b, c, d = l.bounds
    for i in range(math.floor(a / CELDA), math.floor(c / CELDA) + 1):
        for j in range(math.floor(b / CELDA), math.floor(d / CELDA) + 1):
            caja = box(i * CELDA, j * CELDA, (i + 1) * CELDA, (j + 1) * CELDA)
            for t in lineas(l if caja.contains(l) else l.intersection(caja)):
                if t.length > 0.4:
                    poner((i, j), t)


def plano(t, c, h=True):
    return [round(k, 2) for q in t.coords for k in ((q[0] - c[0] * CELDA, q[1] - c[1] * CELDA) + (((q[2] if len(q) > 2 else 0.0),) if h else ()))]


arbol_h2 = STRtree(huellas)
ends = [set((v["n"][0], v["n"][-1])) for v in vias]


def recorte(i, margen):
    """Calzadas ajenas que cortan las líneas de la vía i (no cuenta la que simplemente continúa ni la que pasa por otro nivel)."""
    v = vias[i]; out = []
    for j in arbol_h2.query(huellas[i], predicate="intersects"):
        if j == i:
            continue
        w = vias[j]; comun = set(v["n"]) & set(w["n"])
        if comun and all(grado[n] == 2 for n in comun):
            continue
        if not comun and abs(max(v["h"]) - max(w["h"])) > 3:
            continue
        out.append(huellas[j].buffer(margen) if margen else huellas[j])
    return unary_union(out) if out else None


# huella de los tableros con hueco debajo
tableros = [LineString(v["p"][k:k + 2]).buffer(v["a"] / 2 + 0.5, cap_style="square") for v in vias for k in range(len(v["p"]) - 1) if min(v["h"][k], v["h"][k + 1]) > 1.5]
altos = unary_union(tableros) if tableros else Polygon()
shapely.prepare(altos)

for i, v in enumerate(vias):
    L = LineString(v["p"])
    if L.length < 1:
        continue
    corta = recorte(i, 0.0)
    s = v["a"] / 2; n = v["c"]; util = v["a"] - (1.0 if v["k"] == 0 else 0.5)
    tipos = []
    if v["k"] <= 5 and v["a"] > 3.3:
        borde = 0.7 if v["k"] == 0 else 0.25
        tipos += [(0, -s + borde), (0, s - borde)]
        for q in range(1, n):
            d = -util / 2 + util * q / n
            central = not v["u"] and q == n // 2
            tipos.append((2 if central else 1, d))
    for tipo, d in tipos:
        l = LineString(paralela(v, d))
        if corta is not None:
            l = l.difference(corta)
        for t in lineas(l):
            if t.length > 1.0:
                repartir(t, lambda c, q: celdas[c]["m"].append([tipo, round(L.project(Point(q.coords[0])), 1)] + plano(q, c)))
    # guardarraíles: autovía y pasos elevados
    corta2 = recorte(i, 2.0) if (v["k"] == 0 or max(v["h"]) > 0) else None
    for lado in (-1, 1):
        q = paralela(v, lado * (s + 0.25)); tr = []
        grupos = []
        for k in range(len(q)):
            alto = v["k"] == 0 or v["h"][k] > 0.6
            if alto:
                tr.append(q[k])
            if (not alto or k == len(q) - 1) and tr:
                if len(tr) > 1:
                    grupos.append(tr)
                tr = []
        for g in grupos:
            l = LineString(g)
            if corta2 is not None:
                l = l.difference(corta2)
            for t in lineas(l):
                if t.length > 2:
                    repartir(t, lambda c, q: celdas[c]["r"].append(plano(q, c)))
    # bajo un paso elevado, la calle a nivel lleva barrera: evita acabar entre pilares, árboles y farolas de la mediana
    if v["k"] > 0 and max(v["h"]) == 0 and len(altos) and L.distance(altos) < 9:
        c3 = recorte(i, 1.5)
        for lado in (-1, 1):
            l = LineString(paralela(v, lado * (s + 0.45))).intersection(altos.buffer(9))
            if c3 is not None:
                l = l.difference(c3)
            for t in lineas(l):
                if t.length > 4:
                    repartir(t, lambda c, q: celdas[c]["r"].append(plano(q, c)))
    # tablero de los tramos con altura
    if max(v["h"]) > 0:
        iz, de = paralela(v, -s - 0.3), paralela(v, s + 0.3)
        for k in range(len(iz) - 1):
            if v["h"][k] == 0 and v["h"][k + 1] == 0:
                continue
            c = clave((iz[k][0] + de[k + 1][0]) / 2, (iz[k][1] + de[k + 1][1]) / 2)
            puente = 1 if v["puente"] or min(v["h"][k], v["h"][k + 1]) > 4.0 else 0
            f = lambda q: [round(q[0] - c[0] * CELDA, 2), round(q[1] - c[1] * CELDA, 2)]
            celdas[c]["e"].append([puente, v["h"][k], v["h"][k + 1]] + f(iz[k]) + f(de[k]) + f(iz[k + 1]) + f(de[k + 1]))
# pilares de los tableros, fuera de las calzadas de abajo
npil = 0
for v, L in zip(vias, lin):
    if max(v["h"]) < 3.5:
        continue
    ac = np.cumsum([0] + [math.dist(a, b) for a, b in zip(v["p"], v["p"][1:])]); s = 6.0
    while s < L.length:
        h = float(np.interp(s, ac, v["h"])); p = L.interpolate(s)
        if h > 3.5 and calzada.distance(p) > 1.2:
            c = clave(p.x, p.y); celdas[c]["p"].append([round(p.x - c[0] * CELDA, 2), round(p.y - c[1] * CELDA, 2), round(h, 2)]); npil += 1; s += 16
        s += 4
log("marcas y guardarraíles; pilares", npil)

# pasos de cebra
for (q, ide) in pasos:
    p = Point(q); i = arbol_vias.nearest(p)
    if lin[i].distance(p) > 0.6 or vias[i]["k"] < 2 or altura(ide) > 0:
        continue
    v = vias[i]; s = lin[i].project(p)
    if s < 3 or s > lin[i].length - 3:
        continue
    a, b = lin[i].interpolate(s - 1), lin[i].interpolate(s + 1)
    d = ((b.x - a.x) / 2, (b.y - a.y) / 2); nn = (-d[1], d[0]); x = -v["a"] / 2 + 0.7
    while x < v["a"] / 2 - 0.4:
        c0 = (q[0] + nn[0] * x, q[1] + nn[1] * x); c = clave(*c0)
        celdas[c]["m"].append([3, 0] + [round(k, 2) for e in (-1.6, 1.6) for k in (c0[0] + d[0] * e - c[0] * CELDA, c0[1] + d[1] * e - c[1] * CELDA, 0.0)])
        x += 1.0

# farolas, con la cabeza hacia la calzada
puestas = defaultdict(list); farolas = []


def lejos_de_otras(x, z, d):
    c = (int(x // 20), int(z // 20))
    return all(math.dist((x, z), q) > d for i in (-1, 0, 1) for j in (-1, 0, 1) for q in puestas[(c[0] + i, c[1] + j)])


descartadas = 0
for i in sorted(range(len(vias)), key=lambda i: vias[i]["k"]):
    v, L = vias[i], lin[i]
    paso = 34 if v["k"] == 0 else 24 if v["k"] < 5 else 28
    s, lado = 9.0, 1
    while s < L.length - 2:
        p, q = L.interpolate(s), L.interpolate(min(s + 0.5, L.length)); d = math.dist(p.coords[0], q.coords[0]) or 1
        t = ((q.x - p.x) / d, (q.y - p.y) / d)
        frac = L.project(p); h = float(np.interp(frac, np.cumsum([0] + [math.dist(a, b) for a, b in zip(v["p"], v["p"][1:])]), v["h"]))
        for l in (lado, -lado):
            nn = (-t[1] * l, t[0] * l); e = v["a"] / 2 + 1.0
            x, z = p.x + nn[0] * e, p.y + nn[1] * e
            if h < 0.2 and libre(x, z, MARGEN_FAROLA) and not en_casa(x, z, 0.35) and lejos_de_otras(x, z, 15):
                puestas[(int(x // 20), int(z // 20))].append((x, z)); farolas.append((x, z, -nn[0], -nn[1], v["k"]))
                c = clave(x, z)
                celdas[c]["l"].append([round(x - c[0] * CELDA, 2), round(z - c[1] * CELDA, 2), round(-nn[0], 3), round(-nn[1], 3), 1 if v["k"] < 3 else 0])
                break
        else:
            descartadas += 1
        s += paso; lado = -lado
log("farolas", len(farolas), "descartadas", descartadas)

# árboles de OSM (se apartan o se descartan si invaden la calzada) y alineaciones en parques
quit_a = 0
for (x, z), ide in arboles:
    if not libre(x, z, MARGEN_ARBOL):
        p = Point(x, z); i = arbol_huella.nearest(p)
        borde = trozos_huella[i].exterior; q = borde.interpolate(borde.project(p))
        d = math.dist((x, z), (q.x, q.y)) or 1; k = -1 if trozos_huella[i].contains(p) else 1
        x, z = q.x + (x - q.x) / d * k * (MARGEN_ARBOL + 0.15), q.y + (z - q.y) / d * k * (MARGEN_ARBOL + 0.15)
    if not libre(x, z, MARGEN_ARBOL) or en_casa(x, z, 0.4) or not lejos_de_otras(x, z, 1.5):
        quit_a += 1; continue
    r = random.Random(ide); c = clave(x, z)
    celdas[c]["t"].append([round(x - c[0] * CELDA, 2), round(z - c[1] * CELDA, 2), r.choice([0, 0, 1]), round(r.uniform(0.8, 1.3), 2)])
rr = random.Random(3)
for g in unary_union(verde).geoms if verde else []:
    a, b, c_, d_ = g.bounds
    for _ in range(int(min(g.area / 160, 500))):
        x, z = rr.uniform(a, c_), rr.uniform(b, d_)
        if g.contains(Point(x, z)) and libre(x, z, 2.0) and not en_casa(x, z, 1.5):
            c = clave(x, z)
            celdas[c]["t"].append([round(x - c[0] * CELDA, 2), round(z - c[1] * CELDA, 2), rr.choice([0, 0, 0, 1]), round(rr.uniform(0.8, 1.4), 2)])
# palmeras en el litoral: a lo largo de los paseos marítimos
for v, L in zip(vias, lin):
    if "Marítimo" in v["nom"]:
        s = 6.0
        while s < L.length:
            p, q = L.interpolate(s), L.interpolate(min(s + 0.5, L.length)); d = math.dist(p.coords[0], q.coords[0]) or 1
            for l in (-1, 1):
                x, z = p.x - (q.y - p.y) / d * l * (v["a"] / 2 + 1.7), p.y + (q.x - p.x) / d * l * (v["a"] / 2 + 1.7)
                if libre(x, z, MARGEN_ARBOL) and not en_casa(x, z, 0.5) and lejos_de_otras(x, z, 2.5):
                    c = clave(x, z)
                    celdas[c]["t"].append([round(x - c[0] * CELDA, 2), round(z - c[1] * CELDA, 2), 1, round(rr.uniform(0.95, 1.3), 2)])
            s += 11
log("árboles descartados", quit_a)

# chevrones en el exterior de las curvas cerradas
nchev = 0
for v, L in zip(vias, lin):
    if v["k"] > 4 or L.length < 30:
        continue
    s, ultimo = 12.0, -99
    while s < L.length - 12:
        a, b, c = L.interpolate(s - 12), L.interpolate(s), L.interpolate(s + 12)
        u, w = (b.x - a.x, b.y - a.y), (c.x - b.x, c.y - b.y)
        g = math.degrees(math.atan2(u[0] * w[1] - u[1] * w[0], u[0] * w[0] + u[1] * w[1]))
        if 24 < abs(g) < 110 and s - ultimo > 5.5:
            t = (c.x - a.x, c.y - a.y); d = math.hypot(*t) or 1; l = -1 if g > 0 else 1
            x, z = b.x - t[1] / d * l * (v["a"] / 2 + 0.9), b.y + t[0] / d * l * (v["a"] / 2 + 0.9)
            i = int(np.argmin([math.dist(q, (b.x, b.y)) for q in v["p"]]))
            if v["h"][i] == 0 and libre(x, z, 0.6) and not en_casa(x, z, 0.3):
                k = clave(x, z)
                # dirección de avance y sentido de la flecha (1 = giro a la derecha)
                celdas[k]["c"].append([round(x - k[0] * CELDA, 2), round(z - k[1] * CELDA, 2), round(t[0] / d, 3), round(t[1] / d, 3), 1 if g > 0 else -1])
                nchev += 1; ultimo = s
        s += 2.0
log("chevrones", nchev)

for p, h, sem in edificios:
    q = p.representative_point(); c = clave(q.x, q.y)
    cerca = arbol_huella.query(p, predicate="dwithin", distance=28)
    celdas[c]["b"].append([h, sem, 1 if len(cerca) else 0] + [round(k, 1) for a in list(p.exterior.coords)[:-1] for k in (a[0] - c[0] * CELDA, a[1] - c[1] * CELDA)])

# ---------------------------------------------------------------- escritura de celdas
acera = unary_union(urbana).buffer(2.4, quad_segs=3, join_style="round").difference(huella.buffer(0.01)).simplify(0.08)
acera = shapely.set_precision(acera, 0.01) if False else acera
borde = unary_union([LineString(r.coords) for p in poligonos(acera) for r in [p.exterior, *p.interiors]])
log("aceras")
S = {"g": STRtree(verde or [Point(9e9, 9e9)]), "a": STRtree(arena or [Point(9e9, 9e9)]), "w": STRtree((agua + mar) or [Point(9e9, 9e9)])}
capas = {"g": verde, "a": arena, "w": agua + mar}
arbol_f = STRtree([Point(f[0], f[1]) for f in farolas])


def triangular(g):
    v, idx = [], []
    for p in poligonos(g):
        if p.area < 0.02:
            continue
        an = [np.array(r.coords)[:-1, :2] for r in [p.exterior, *p.interiors]]
        an = [a for a in an if len(a) > 2]
        t = np.concatenate(an); f = np.cumsum([len(a) for a in an]).astype(np.uint32)
        i = mapbox_earcut.triangulate_float64(t, f)
        idx += [int(k) + len(v) for k in i]; v += t.tolist()
    return v, idx


firme = calzada.buffer(3.0, quad_segs=2)


def textura(ci, cj):
    ox, oz = ci * CELDA, cj * CELDA; caja = box(ox - 4, oz - 4, ox + CELDA + 4, oz + CELDA + 4)
    can = []
    for k in ("g", "a", "w"):
        im = Image.new("L", (TEX, TEX)); dr = ImageDraw.Draw(im)
        for i in S[k].query(caja):
            for p in poligonos(capas[k][i].intersection(caja)) if capas[k] else []:
                f = lambda r: [((a[0] - ox) / CELDA * (TEX - 1), (a[1] - oz) / CELDA * (TEX - 1)) for a in r.coords]
                dr.polygon(f(p.exterior), fill=255)
                for r in p.interiors:
                    dr.polygon(f(r), fill=0)
        if k == "w":        # las calles a nivel cruzan ríos y acequias: ahí no hay agua
            for p in poligonos(shapely.clip_by_rect(firme, *caja.bounds)):
                dr.polygon([((a[0] - ox) / CELDA * (TEX - 1), (a[1] - oz) / CELDA * (TEX - 1)) for a in p.exterior.coords], fill=0)
        can.append(np.asarray(im))
    e = np.linspace(0, CELDA, TEX); X, Z = np.meshgrid(e + ox, e + oz); luz = np.zeros((TEX, TEX))
    for i in arbol_f.query(box(ox - 20, oz - 20, ox + CELDA + 20, oz + CELDA + 20)):
        fx, fz, dx, dz, _ = farolas[i]
        d = np.hypot(X - fx - dx * 1.6, Z - fz - dz * 1.6) / 19
        luz += np.where(d < 1, (1 - d) ** 2, 0) * 0.95
    return np.dstack([(np.clip(luz, 0, 1) * 255).astype(np.uint8)] + can)


os.makedirs(SALIDA, exist_ok=True)
for f in os.listdir(SALIDA):
    os.remove(os.path.join(SALIDA, f))
tierra = box(x0, z0, x1, z1)
total, lista = 0, []
for ci in range(math.floor(x0 / CELDA), math.floor(x1 / CELDA) + 1):
    for cj in range(math.floor(z0 / CELDA), math.floor(z1 / CELDA) + 1):
        c = (ci, cj); r = (ci * CELDA, cj * CELDA, (ci + 1) * CELDA, (cj + 1) * CELDA)
        tx = textura(ci, cj)
        if tx[:, :, 3].min() == 255 and c not in celdas:
            continue
        d = dict(celdas[c]); f = lambda v: [round(k, 2) for q in v for k in (q[0] - r[0], q[1] - r[1])]
        v, i = triangular(shapely.clip_by_rect(calzada, *r)); d["v"], d["i"] = f(v), i
        v, i = triangular(shapely.clip_by_rect(acera, *r)); d["av"], d["ai"] = f(v), i
        d["bo"] = [plano(l, c, False) for l in lineas(shapely.clip_by_rect(borde, *r)) if l.length > 0.05]
        j = zlib.compress(json.dumps(d, separators=(",", ":")).encode(), 9); t = zlib.compress(tx.tobytes(), 9)
        crudo_j = len(json.dumps(d, separators=(",", ":")).encode())
        with open(os.path.join(SALIDA, f"{ci}_{cj}.cel"), "wb") as s:
            s.write(struct.pack("<III", crudo_j, len(j), tx.size)); s.write(j); s.write(t)
        total += len(j) + len(t) + 12; lista.append([ci, cj])
log("celdas", len(lista), round(total / 1e6, 1), "MB")

# ---------------------------------------------------------------- grafo de carriles
G = nx.DiGraph()
for i, v in enumerate(vias):
    for a, b in zip(v["n"], v["n"][1:]):
        if a != b:
            G.add_edge(a, b)
            if not v["u"]:
                G.add_edge(b, a)
bueno = max(nx.strongly_connected_components(G), key=len)
ids, nodos, aristas, nombres = {}, [], [], {}
for i, v in enumerate(vias):
    nom = nombres.setdefault(v["nom"], len(nombres))
    for k, (a, b) in enumerate(zip(v["n"], v["n"][1:])):
        if a == b or a not in bueno or b not in bueno:
            continue
        for n in (a, b):
            if n not in ids:
                ids[n] = len(nodos) // 3; nodos += [round(pos[n][0], 1), round(pos[n][1], 1), altura(n)]
        aristas += [ids[a], ids[b], v["k"], v["c"], 1 if v["u"] else 0, int(v["v"]), round(v["a"], 1), nom]
json.dump({"celda": CELDA, "celdas": lista, "nodos": nodos, "aristas": aristas, "nombres": list(nombres)},
          open(os.path.join(SALIDA, "grafo.json"), "w"), separators=(",", ":"), ensure_ascii=False)
log("grafo", len(nodos) // 3, "nodos", len(aristas) // 8, "aristas; fuera del componente principal", len(G) - len(bueno))
# comprobación de despeje
malas = sum(not libre(f[0], f[1], MARGEN_FAROLA - 0.01) for f in farolas)
malos = sum(not libre(t[0] + c[0] * CELDA, t[1] + c[1] * CELDA, MARGEN_ARBOL - 0.02) for c in celdas for t in celdas[c]["t"])
log("invaden la calzada: farolas", malas, "árboles", malos)
assert malas == 0 and malos == 0
