"""Lo que se ve en la calle según Mapillary (© colaboradores de Mapillary, CC BY-SA 4.0): color y rasgos de cada fachada y elementos ya situados.

Uso: MAPILLARY_TOKEN=... python fotos.py provincia.pkl alturas.pkl salida.pkl x0,z0,x1,z1 [carpeta de muestras]

Las fotos se miran y se tiran: en la salida solo quedan números (color, tipo de fachada, posiciones).
"""
import base64, io, math, os, pickle, sys, time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import mapbox_vector_tile, numpy as np, requests, shapely
from PIL import Image, ImageDraw
from shapely import STRtree
from shapely.geometry import Polygon

LAT0, LON0 = 36.7180, -4.4215
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 110540
CLAVE = os.environ["MAPILLARY_TOKEN"].strip(); API = "https://graph.mapillary.com"; PM = 24      # píxeles por metro de la fachada enderezada
VALE = int(os.environ.get("VISTAS", "3")); CAMARA = 1.9
S = requests.Session(); S.mount("https://", requests.adapters.HTTPAdapter(pool_connections=48, pool_maxsize=48)); T0 = time.time()
xz = lambda q: ((q[0] - LON0) * KX, (LAT0 - q[1]) * KZ)


def log(*a):
    print(f"[{time.time() - T0:6.0f}s]", *a, flush=True)


def pide(u, aut=True, **p):
    for k in range(6):
        try:
            r = S.get(u, params=p, timeout=60, headers={"Authorization": "OAuth " + CLAVE} if aut else {})
            if r.ok:
                return r
            if r.status_code in (400, 404, 410):
                return None
        except requests.RequestException:
            pass
        time.sleep(1.5 * 2 ** k)
    return None


def teselas(caja):
    n = 2 ** 14; f = lambda x, z: ((LON0 + x / KX + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(LAT0 - z / KZ))) / math.pi) / 2 * n)
    a, b = f(caja[0], caja[1]), f(caja[2], caja[3]); return [(i, j) for i in range(int(a[0]), int(b[0]) + 1) for j in range(int(a[1]), int(b[1]) + 1)]


def capa(nombre, t):
    """Elementos de una tesela: [(x, z, propiedades)]."""
    r = pide(f"https://tiles.mapillary.com/maps/vtp/{nombre}/2/14/{t[0]}/{t[1]}", False, access_token=CLAVE); out = []
    if r is None or not r.content:
        return out
    n = 2 ** 14
    for c, q in mapbox_vector_tile.decode(r.content, default_options={"y_coord_down": True}).items():
        if c in ("sequence", "overview"):
            continue
        for f in q["features"]:
            if f["geometry"]["type"] == "Point":
                a, b = f["geometry"]["coordinates"]; e = q["extent"]
                out.append((*xz(((t[0] + a / e) / n * 360 - 180, math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (t[1] + b / e) / n)))))), f["properties"]))
    return out


def giro(v):
    a = np.linalg.norm(v)
    if a < 1e-9:
        return np.eye(3)
    k = np.array(v) / a; K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]]); return np.eye(3) + math.sin(a) * K + (1 - math.cos(a)) * K @ K


def proyecta(m, P, w, h):
    """Puntos del mundo (este, norte, altura sobre la calle) a píxeles de la foto; nan si quedan detrás."""
    c = np.array([m["x"], -m["z"], CAMARA]); q = (P - c) @ m["R"].T; X, Y, Z = q.T; k = m["cam"]; L = max(w, h)
    if m["tipo"] in ("spherical", "equirectangular"):
        return np.column_stack([(np.arctan2(X, Z) / (2 * math.pi) + .5) * w, (.5 + np.arctan2(Y, np.hypot(X, Z)) / math.pi) * h])
    f, k1, k2 = (list(k) + [0, 0, 0])[:3]; Zs = np.where(Z > .3, Z, np.nan)
    if m["tipo"] == "fisheye":
        r = np.hypot(X, Y); t = np.arctan2(r, Z); d = f * t * (1 + t * t * (k1 + t * t * k2)) / np.maximum(r, 1e-6); u, v = d * X, d * Y
        u = np.where(Z > .05, u, np.nan)
    else:
        x, y = X / Zs, Y / Zs; r2 = x * x + y * y; d = f * (1 + r2 * (k1 + k2 * r2)); u, v = d * x, d * y; u = np.where((1 + 3 * k1 * r2 + 5 * k2 * r2 * r2 > .25) & (r2 < 2.6), u, np.nan)
    return np.column_stack([u * L + w / 2, v * L + h / 2])


def endereza(m, im, a, b, alto):
    """La pared de `a` a `b` (x, z) vista de frente: imagen de PM píxeles por metro y máscara de lo que cae dentro de la foto."""
    l = math.dist(a, b); nx, ny = max(8, int(l * PM)), max(8, int(alto * PM)); t = (np.arange(nx) + .5) / nx; y = alto - (np.arange(ny) + .5) / PM
    gx = a[0] + (b[0] - a[0]) * t; gz = a[1] + (b[1] - a[1]) * t; P = np.stack([np.tile(gx, ny), -np.tile(gz, ny), np.repeat(y, nx)], 1)
    q = proyecta(m, P, im.shape[1], im.shape[0]); ok = np.isfinite(q).all(1) & (q[:, 0] >= 0) & (q[:, 1] >= 0) & (q[:, 0] < im.shape[1] - 1) & (q[:, 1] < im.shape[0] - 1); i = np.where(ok[:, None], q, 0).astype(int)
    return im[i[:, 1], i[:, 0]].reshape(ny, nx, 3), ok.reshape(ny, nx)


def trozo(w, m):
    """De las paredes largas, el trozo que queda enfrente de la foto."""
    a, b = (w[1], w[2]), (w[3], w[4])
    if w[7] > 26:
        t = np.clip(((m["x"] - a[0]) * (b[0] - a[0]) + (m["z"] - a[1]) * (b[1] - a[1])) / w[7] ** 2, 13 / w[7], 1 - 13 / w[7]); u = np.array([b[0] - a[0], b[1] - a[1]]); k = 13 / w[7]; a, b = (a[0] + u[0] * (t - k), a[1] + u[1] * (t - k)), (a[0] + u[0] * (t + k), a[1] + u[1] * (t + k))
    return a, b


SUELO = {"construction--flat--road": 1, "construction--flat--sidewalk": 2, "construction--barrier--curb": 3, "construction--barrier--fence": 4, "construction--barrier--wall": 5, "construction--barrier--guard-rail": 6, "construction--flat--parking": 1, "construction--flat--bike-lane": 1, "construction--flat--service-lane": 1, "marking--": 1, "nature--terrain": 7, "object--vehicle": 8, "human": 8}
_u = np.arange(-15, 15.01, .25); MALLA = np.stack(np.meshgrid(_u, _u), -1).reshape(-1, 2); _r = np.hypot(*MALLA.T); MALLA = MALLA[(_r > 2) & (_r < 15)]


def suelo(m, cl):
    """Bordes de la calzada (1) y pies de vallas (4), muros (5) y quitamiedos (6) alrededor de la foto: [x, z, qué]."""
    h, w = cl.shape
    def mira(p):
        q = proyecta(m, np.column_stack([p[:, 0], -p[:, 1], np.zeros(len(p))]), w, h); ok = np.isfinite(q).all(1) & (q[:, 0] >= 0) & (q[:, 1] >= 0) & (q[:, 0] < w) & (q[:, 1] < h); i = np.where(ok[:, None], q, 0).astype(int); return np.where(ok, cl[i[:, 1], i[:, 0]], 0)
    yo = np.array([m["x"], m["z"]]); p = MALLA + yo; d = MALLA / np.hypot(*MALLA.T)[:, None]; a, b = mira(p), mira(p - d * .5); out = []
    for que, ok in ((1, (b == 1) & ((a == 3) | (a == 2))), (4, (a == 4) & np.isin(b, (1, 2, 3, 7))), (5, (a == 5) & np.isin(b, (1, 2, 3, 7))), (6, (a == 6) & np.isin(b, (1, 2, 3, 7)))):
        q = p[ok]
        if len(q) > 40:
            q = q[np.random.default_rng(1).permutation(len(q))[:40]]
        out += [(float(x), float(z), que) for x, z in q]
    return out


QUITA = ("human", "object--vehicle", "nature--vegetation", "nature--sky", "object--support", "object--traffic", "object--street-light", "object--wire", "object--bus-stop")


def posturas(l):
    """Postura de muchas fotos de una vez."""
    r = pide(f"{API}/images", image_ids=",".join(str(i) for i in l), fields="id,computed_geometry,computed_rotation,camera_type,camera_parameters,width,height,quality_score"); out = {}
    for d in (r.json().get("data", []) if r is not None else []):
        if d.get("computed_rotation") and d.get("computed_geometry"):
            x, z = xz(d["computed_geometry"]["coordinates"]); out[int(d["id"])] = {"x": x, "z": z, "R": giro(d["computed_rotation"]), "tipo": d.get("camera_type", "perspective"), "cam": d.get("camera_parameters") or [.85, 0, 0], "w": d.get("width") or 1024, "h": d.get("height") or 768, "q": d.get("quality_score") or .5}
    return out


def siluetas(det, w, h):
    """Dos planos del tamaño de la foto: lo que tapa la fachada y la clase del suelo."""
    tapa = Image.new("L", (w, h)); p = ImageDraw.Draw(tapa); cl = Image.new("L", (w, h)); pc = ImageDraw.Draw(cl)
    for e in det:
        tp = e["value"].startswith(QUITA); su = next((v for k, v in SUELO.items() if e["value"].startswith(k)), 0)
        if tp or su:
            for c in mapbox_vector_tile.decode(base64.b64decode(e["geometry"]), default_options={"y_coord_down": True}).values():
                for f in c["features"]:
                    g = f["geometry"]; pol = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"] if g["type"] == "MultiPolygon" else []
                    for q in pol:
                        if q and len(q[0]) > 2:
                            l = [(a / c["extent"] * w, b / c["extent"] * h) for a, b in q[0]]
                            if tp:
                                p.polygon(l, fill=255)
                            if su:
                                pc.polygon(l, fill=su)
    return np.asarray(tapa) > 0, np.asarray(cl)


def rasante(m, i):
    """Lo mismo que `suelo`, de una foto que mira a lo largo de la calle: solo se piden las siluetas, no la imagen."""
    r = pide(f"{API}/{i}/detections", fields="value,geometry"); det = r.json().get("data", []) if r is not None else []
    if len(det) < 40:
        return []
    w = 1024; h = max(64, int(1024 * m["h"] / m["w"])); return [(*q, float(m["n"])) for q in suelo(m, siluetas(det, w, h)[1])]


def foto(i):
    """Baja una foto con su postura y las siluetas que la tapan."""
    r = pide(f"{API}/{i}", fields="computed_geometry,computed_rotation,camera_type,camera_parameters,thumb_1024_url,captured_at,quality_score,creator,detections.value,detections.geometry")
    if r is None:
        return None
    d = r.json()
    if not d.get("computed_rotation") or not d.get("computed_geometry") or not d.get("thumb_1024_url"):
        return None
    j = pide(d["thumb_1024_url"], False)
    if j is None:
        return None
    try:
        im = np.asarray(Image.open(io.BytesIO(j.content)).convert("RGB"))
    except Exception:
        return None
    x, z = xz(d["computed_geometry"]["coordinates"]); h, w = im.shape[:2]; det = (d.get("detections") or {}).get("data", [])
    tapa, cl = siluetas(det, w, h)
    gris = im.mean(2); return {"id": i, "x": x, "z": z, "R": giro(d["computed_rotation"]), "tipo": d.get("camera_type", "perspective"), "cam": d.get("camera_parameters") or [.85, 0, 0], "im": im, "cl": cl, "tapa": tapa, "blanco": max(60., float(np.percentile(gris, 96))),
                              "medio": im.reshape(-1, 3).mean(0), "t": d.get("captured_at", 0), "segm": len(det), "autor": (d.get("creator") or {}).get("username", "")}


def a_lab(c):
    c = np.asarray(c, float) / 255; c = np.where(c > .04045, ((c + .055) / 1.055) ** 2.4, c / 12.92) @ np.array([[.4124, .2126, .0193], [.3576, .7152, .1192], [.1805, .0722, .9505]]); c = c / np.array([.9505, 1, 1.089]); c = np.where(c > .008856, np.cbrt(c), 7.787 * c + 16 / 116)
    return np.stack([116 * c[..., 1] - 16, 500 * (c[..., 0] - c[..., 1]), 200 * (c[..., 1] - c[..., 2])], -1)


def color(m, im, ok):
    """Color de la pared en una vista enderezada: el tono claro que más superficie ocupa. Devuelve (Lab, parte de la pared que explica)."""
    q = im[ok].reshape(-1, 3).astype(float)
    if len(q) < 400:
        return None
    if len(q) > 6000:
        q = q[:: len(q) // 6000]
    q = np.clip(q * 242 / m["blanco"], 0, 255); g = m["medio"]; q = np.clip(q * (1 + .35 * (g.mean() / np.maximum(g, 1) - 1)), 0, 255); l = a_lab(q); k = np.round(l / [7, 6, 6]).astype(int); u, inv, n = np.unique(k, axis=0, return_inverse=True, return_counts=True); inv = inv.ravel()
    c = np.array([l[inv == j].mean(0) for j in np.argsort(-n)[:24]]); p = np.sort(n)[::-1][:24] / len(l); peso = p * np.clip((c[:, 0] - 22) / 30, .05, 1)
    j = int(np.argmax([sum(peso[np.linalg.norm((c - c[a]) * [.6, 1, 1], axis=1) < 11]) for a in range(len(c))])); cer = np.linalg.norm((c - c[j]) * [.6, 1, 1], axis=1) < 11
    return (c[cer] * peso[cer, None]).sum(0) / peso[cer].sum(), float(p[cer].sum())


if __name__ == "__main__":
    D = pickle.load(open(sys.argv[1], "rb")); REG = pickle.load(open(sys.argv[2], "rb")); caja = [float(v) for v in sys.argv[4].split(",")]; VER = sys.argv[5] if len(sys.argv) > 5 else None; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    marco = shapely.box(caja[0] - 60, caja[1] - 60, caja[2] + 60, caja[3] + 60); E = []
    for p, t, *_ in D["casas"]:
        if len(p[0] if isinstance(p[0][0], (list, tuple)) else p) > 3:
            r = [xz(u) for u in (p[0] if isinstance(p[0][0], (list, tuple)) else p)]
            if caja[0] - 200 < r[0][0] < caja[2] + 200 and caja[1] - 200 < r[0][1] < caja[3] + 200:
                g = Polygon(r); g = g if g.is_valid else g.buffer(0)
                if g.geom_type == "Polygon" and g.area > 12:
                    E.append((g, 0.0))
    R_ = []
    for r, h in REG:
        q = xz(r[0])
        if caja[0] - 200 < q[0] < caja[2] + 200 and caja[1] - 200 < q[1] < caja[3] + 200:
            g = Polygon([xz(u) for u in r]); g = g if g.is_valid else g.buffer(0)
            if g.geom_type == "Polygon":
                R_.append((g, h))
    del REG; ar = STRtree([g for g, _ in R_]); ao = STRtree([g for g, _ in E] or [marco]); sol = []
    for k, (g, _) in enumerate(E):
        js = ar.query(g, predicate="intersects"); s = [(R_[j][0].intersection(g).area, R_[j][1]) for j in js]; E[k] = (g, max(s)[1] if s and max(s)[0] > 6 else 7.5)
    sol = [(g, h) for g, h in R_ if g.area > 25 and sum(E[j][0].intersection(g).area for j in ao.query(g, predicate="intersects")) < .15 * g.area] if E else R_
    log(len(E), "edificios de OSM y", len(sol), "del catastro"); E += sol; arb = STRtree([g for g, _ in E])
    # paredes que dan a la calle
    W = []
    for k, (g, h) in enumerate(E):
        if not marco.intersects(g):
            continue
        r = list(shapely.geometry.polygon.orient(g.simplify(.35), 1).exterior.coords)
        for a, b in zip(r, r[1:]):
            l = math.dist(a, b)
            if l >= 2.6:
                n = ((b[1] - a[1]) / l, -(b[0] - a[0]) / l); W.append((k, a[0], a[1], b[0], b[1], n[0], n[1], l, min(max(h, 3.4), 40.)))
    W = np.array(W); M = (W[:, 1:3] + W[:, 3:5]) / 2; f = shapely.points(M + W[:, 5:7] * .8); libre = np.ones(len(W), bool); libre[np.unique(arb.query(f, predicate="intersects")[0])] = False; W, M = W[libre], M[libre]; log(len(W), "paredes a la vista")
    T = teselas(caja)
    with ThreadPoolExecutor(8) as ex:
        F = [q for l in ex.map(lambda t: capa("mly1_public", t), T) for q in l if marco.contains(shapely.Point(q[:2]))]
        PT = [q for c in ("mly_map_feature_point", "mly_map_feature_traffic_sign") for l in ex.map(lambda t: capa(c, t), T) for q in l if caja[0] <= q[0] < caja[2] and caja[1] <= q[1] < caja[3]]
    log(len(F), "fotos,", len(PT), "elementos situados"); puntos = [(round(x, 2), round(z, 2), p["value"], int(p.get("last_seen_at", 0) / 1000)) for x, z, p in PT]
    from scipy.spatial import cKDTree
    FP = np.array([q[:2] for q in F]); rum = np.radians([q[2].get("compass_angle") or 0 for q in F]); pano = np.array([bool(q[2].get("is_pano")) for q in F]); anio = np.array([1970 + q[2].get("captured_at", 0) / 3.15576e10 for q in F]); FD = np.column_stack([np.sin(rum), -np.cos(rum)]); ids = [q[2]["id"] for q in F]
    pares = cKDTree(M).query_ball_tree(cKDTree(FP), 30); I = np.repeat(np.arange(len(M)), [len(p) for p in pares]); J = np.fromiter((j for p in pares for j in p), int); v = FP[J] - M[I]; d = np.hypot(*v.T); dp = (v * W[I, 5:7]).sum(1); inc = dp / np.maximum(d, .1); mira = -(v * FD[J]).sum(1) / np.maximum(d, .1)
    ok = (dp > 3.5) & (inc > .42) & (pano[J] | (mira > .72)); I, J, d, inc, mira = I[ok], J[ok], d[ok], inc[ok], mira[ok]; nota = np.clip(2026.9 - anio[J], 0, 9) * 1.1 + np.abs(d - 12) * .35 + (1 - inc) * 14 + np.where(pano[J], 0, (1 - mira) * 30)
    o = np.lexsort((nota, I)); I, J, nota = I[o], J[o], nota[o]; log(len(I), "parejas pared y foto")
    # hasta doce candidatas por pared; de las que ven la pared sin nada delante se pide la postura exacta y se mide cuánta pared sale
    pos = np.arange(len(I)) - np.concatenate([[0], np.flatnonzero(np.diff(I)) + 1])[np.cumsum(np.concatenate([[0], np.diff(I) > 0]))] if len(I) else np.array([], int); c = pos < 12; I, J, nota = I[c], J[c], nota[c]
    lin = shapely.linestrings(np.stack([FP[J], M[I] + W[I, 5:7] * .4], 1)); mal = np.zeros(len(I), bool); mal[np.unique(arb.query(lin, predicate="intersects")[0])] = True; I, J, nota = I[~mal], J[~mal], nota[~mal]
    u = sorted(set(J.tolist())); PO = {}
    with ThreadPoolExecutor(12) as ex:
        for q in ex.map(lambda l: posturas([ids[j] for j in l]), [u[k:k + 50] for k in range(0, len(u), 50)]):
            PO.update(q)
    log(len(PO), "posturas de", len(u)); usa = defaultdict(list); n_ = defaultdict(int); cand = defaultdict(list)
    for i, j, t in zip(I.tolist(), J.tolist(), nota.tolist()):
        m = PO.get(int(ids[j]))
        if m:
            w = W[i]; c_ = M[i] if w[7] <= 26 else np.mean(trozo(w, m), 0); v_ = np.array([m["x"], m["z"]]) - c_; dp_ = float(v_ @ w[5:7])
            if dp_ < 3 or dp_ / max(np.hypot(*v_), .1) < .45:
                continue
            a, b = trozo(w, m); al = min(w[8], 18.); g = np.array([(a[0] + (b[0] - a[0]) * p, -(a[1] + (b[1] - a[1]) * p), al * q) for p in (.08, .29, .5, .71, .92) for q in (.12, .3, .5, .7)]); q = proyecta(m, g, m["w"], m["h"])
            v = (np.isfinite(q).all(1) & (q[:, 0] > 0) & (q[:, 1] > 0) & (q[:, 0] < m["w"]) & (q[:, 1] < m["h"])).mean()
            if v >= .4:
                cand[i].append((t - v * 9 - m["q"] * 2, j))
    for i, l in cand.items():
        for _, j in sorted(l)[:VALE]:
            n_[i] += 1; usa[j].append(i)
    GS = []; log(len(n_), "paredes con vista,", len(usa), "fotos que mirar"); V = defaultdict(list); autores = defaultdict(int)

    def trabaja(j):
        m = foto(ids[j]); out = []
        if m is None:
            return None
        for i in usa[j]:
            w = W[i]; alto = w[8]; a, b = trozo(w, m)
            e, dentro = endereza(m, m["im"], b, a, min(alto, 18.)); tp, _ = endereza(m, np.repeat(m["tapa"][..., None], 3, 2), b, a, min(alto, 18.)); libre_ = dentro & ~tp[..., 0]
            alt = min(alto, 18.); f0 = int((alt - min(alt - .4, max(alt * .75, 0) if alt < 4.5 else alt)) * PM); z_ = libre_.copy(); z_[int((alt - (3.3 if alt > 4.5 else .6)) * PM):] = False; z_[:int((.35 if m['segm'] > 40 else .12 * alt + .35) * PM)] = False
            c = color(m, e, z_) if z_.sum() > .1 * z_.size else None
            rec = recortes(e, libre_, alt, math.dist(a, b), max(0., math.dist((w[1], w[2]), a))) if CL else None
            out.append((i, c, float(dentro.mean()), float(libre_.mean()), e if VER else None, rec, m["segm"], m["t"]))
        return out, m["autor"], [(*q, -1.0) for q in suelo(m, m["cl"])] if m["segm"] > 40 else []
    # fotos recientes a lo largo de la calle: una cada pocos metros
    hueco = {}
    for j in np.argsort(-anio):
        if anio[j] < 2022.5:
            break
        x, z = FP[j]
        if caja[0] <= x < caja[2] and caja[1] <= z < caja[3]:
            hueco.setdefault((int(x // 9), int(z // 9)), int(j))
    with ThreadPoolExecutor(24) as ex:
        PR = {}
        u = list(hueco.values())
        for q in ex.map(lambda l: posturas([ids[j] for j in l]), [u[k:k + 50] for k in range(0, len(u), 50)]):
            PR.update(q)
        for n, m in enumerate(PR.values()):
            m["n"] = n
        for q in ex.map(lambda q: rasante(q[1], q[0]), list(PR.items())):
            GS += q
    log(len(hueco), "fotos a lo largo de la calle;", len(GS), "puntos de suelo")
    from clasifica import Clasifica, recortes; CL = Clasifica(); log("clasificador listo")
    with ThreadPoolExecutor(24) as ex:
        for k, r in enumerate(ex.map(trabaja, list(usa))):
            if r:
                autores[r[1]] += 1; GS += r[2]
                for q in r[0]:
                    V[q[0]].append(list(q[1:])); CL.mete(V[q[0]][-1], 4)
            if k % 500 == 0:
                log("  fotos", k)
    CL.acaba(); log(len(V), "paredes vistas; con color", sum(any(q[0] for q in l) for l in V.values()))
    if VER:
        os.makedirs(VER, exist_ok=True); rng = np.random.default_rng(5); cual = [i for i in V if W[i, 7] > 5]; cual = rng.permutation(cual)[:60]; H = []
        for i in cual:
            for c, den, li, e, mk, sg, t in V[i][:2]:
                q = Image.fromarray(e); q.thumbnail((330, 230)); r = Image.new("RGB", (340, 262), (30, 30, 30)); r.paste(q, (4, 4)); p = ImageDraw.Draw(r)
                if c:
                    L, A, B = c[0]; y = (L + 16) / 116; X = np.array([y + A / 500, y, y - B / 200]); X = np.where(X > .2069, X ** 3, (X - 16 / 116) / 7.787) * [.9505, 1, 1.089]; rgb = X @ np.array([[3.2406, -.9689, .0557], [-1.5372, 1.8758, -.2040], [-.4986, .0415, 1.0570]]); rgb = np.where(rgb > .0031308, 1.055 * np.clip(rgb, 0, None) ** (1 / 2.4) - .055, 12.92 * rgb); p.rectangle([240, 200, 336, 258], fill=tuple((np.clip(rgb, 0, 1) * 255).astype(int).tolist()))
                p.text((6, 240), f"{i} {W[i, 7]:.0f}x{W[i, 8]:.0f} {time.gmtime(t / 1000).tm_year} s{sg} {li:.2f}" + (f" {c[1]:.2f}" if c else ""), fill=(255, 255, 255)); p.multiline_text((150, 6), CL.texto(mk), fill=(255, 255, 0), stroke_width=1, stroke_fill=(0, 0, 0), spacing=1, font_size=10); H.append(r)
        for n in range(0, min(len(H), 120), 40):
            g = Image.new("RGB", (1700, 262 * 8))
            for k, r in enumerate(H[n:n + 40]):
                g.paste(r, (k % 5 * 340, k // 5 * 262))
            g.save(f"{VER}/muestra{n // 40}.jpg", quality=80)
    pickle.dump({"paredes": [(W[i].tolist(), [(q[0], q[1], q[2], q[4], q[5], q[6]) for q in l]) for i, l in V.items()], "puntos": puntos, "camaras": [(m["n"], m["x"], m["z"], m["R"][2].tolist(), m["q"]) for m in PR.values()], "suelo": np.array(GS, "f4").reshape(-1, 4), "autores": dict(autores)}, open(sys.argv[3], "wb"), 4); log("hecho")
