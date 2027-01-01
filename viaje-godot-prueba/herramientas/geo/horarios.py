"""Líneas y horarios reales de autobús (EMT Málaga) y tren (Renfe) sobre las calles y vías del juego.

Datos abiertos en formato GTFS, los dos con licencia CC BY 4.0: Ayuntamiento de Málaga / EMT y Renfe Operadora.
Salida: lista de recorridos {t: 0 bus | 1 tren, n: línea, c: color, d: destino, p: [x, z, y en dm, en diferencias], s: [m de cada parada],
pf: perfiles [llegada, salida... en s desde el inicio], v: {L|S|D: [[salida en s, perfil]...]}, oc: [[m, m]...] bajo tierra}.
"""
import csv, datetime, heapq, io, json, math, time, urllib.request, zipfile, zlib
from collections import Counter, defaultdict

import networkx as nx, numpy as np
from scipy import sparse
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Point

EMT = "https://datosabiertos.malaga.eu/recursos/transporte/EMT/lineasYHorarios/google_transit_txt.zip"
CERCANIAS = "https://ssl.renfe.com/ftransit/Fichero_CER_FOMENTO/fomento_transit.zip"
LARGA = "https://ssl.renfe.com/gtransit/Fichero_AV_LD/google_transit.zip"


def baja(url):
    for k in range(6):
        try:
            z = zipfile.ZipFile(io.BytesIO(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=180).read())); break
        except Exception as e:
            print("   reintento", url, repr(e), flush=True); time.sleep(15 * (k + 1))
    else:
        return None

    def tabla(n, filtro=None):
        f = next((m for m in z.namelist() if m.endswith(n + ".txt")), None)
        if not f:
            return []
        r = csv.reader(io.TextIOWrapper(z.open(f), "utf-8-sig", errors="replace")); cab = [c.strip() for c in next(r, [])]; out = []
        for l in r:
            d = {c: v.strip() for c, v in zip(cab, l)}
            if filtro is None or filtro(d):
                out.append(d)
        return out
    return tabla


def seg(t):
    h, m, s = t.split(":"); return int(h) * 3600 + int(m) * 60 + int(s)


def activos(cal, cald, f):
    """Servicios que circulan el día f."""
    k, w = f.strftime("%Y%m%d"), ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")[f.weekday()]
    s = {c["service_id"] for c in cal if c["start_date"] <= k <= c["end_date"] and c[w] == "1"}
    for c in cald:
        if c["date"] == k:
            (s.add if c["exception_type"] == "1" else s.discard)(c["service_id"])
    return s


def dias(cal, cald, trips):
    """Un laborable, un sábado y un domingo normales: los que más viajes tienen de cada tipo en las próximas semanas."""
    n = Counter(t["service_id"] for t in trips); hoy = datetime.date.today(); mejor = {}
    for k in range(35):
        f = hoy + datetime.timedelta(k); c = {2: "L", 3: "L", 1: "L", 5: "S", 6: "D"}.get(f.weekday())
        if c:
            a = activos(cal, cald, f) & n.keys(); v = sum(n[x] for x in a)
            if v and v > mejor.get(c, (0,))[0]:
                mejor[c] = (v, f, a)
    return mejor


def viajes(tabla, trips, rutas):
    """{(ruta, paradas): {clase de día: [(salida, perfil)]}}"""
    cal, cald = tabla("calendar"), tabla("calendar_dates"); di = dias(cal, cald, trips); print("   días", {c: (str(v[1]), v[0]) for c, v in di.items()}, flush=True)
    usa = {s for v in di.values() for s in v[2]}; tr = {t["trip_id"]: t for t in trips if t["service_id"] in usa}; st = defaultdict(list)
    for s in tabla("stop_times", lambda d: d["trip_id"] in tr):
        st[s["trip_id"]].append((int(s["stop_sequence"]), s["stop_id"], seg(s["arrival_time"] or s["departure_time"]), seg(s["departure_time"] or s["arrival_time"])))
    g = {}
    for i, l in st.items():
        l.sort(); t = tr[i]
        if len(l) > 1:
            k = (t["route_id"], tuple(q[1] for q in l)); e = g.setdefault(k, {"v": defaultdict(list), "forma": Counter(), "dest": Counter()}); t0 = l[0][3]; e["forma"][t.get("shape_id", "")] += 1; e["dest"][t.get("trip_headsign", "")] += 1
            for c, v in di.items():
                if t["service_id"] in v[2]:
                    e["v"][c].append((t0, tuple(x for q in l for x in (q[2] - t0, q[3] - t0))))
    return g


def paradas_en(l, pts):
    """Distancia a lo largo de la línea de cada parada, sin retroceder."""
    out, a = [], 0.0; n = np.arange(0, l.length + 5, 10.0); P = np.array([l.interpolate(s).coords[0] for s in n])
    for k, q in enumerate(pts):
        d = np.hypot(P[:, 0] - q[0], P[:, 1] - q[1]); d[n < a - 5] = 1e9
        # entre las cercanas, la primera: en los recorridos que pasan dos veces por el mismo sitio no se adelanta
        m = d.min(); j = int(np.nonzero(d < max(m * 1.15, m + 12))[0][0]); j = j + int(np.argmin(d[j:j + 12])); a = float(n[j]); out.append(a)
    return out


def salida(t, n, c, d, P, s, e, oculto=()):
    pf, v = {}, {}
    for k, l in e["v"].items():
        v[k] = sorted({(t0, pf.setdefault(p, len(pf))) for t0, p in l})
    q = np.rint(np.array(P) * 10).astype(int); q = np.diff(q, axis=0, prepend=0)
    return {"t": t, "n": n, "c": c, "d": d, "p": q.ravel().tolist(), "s": [round(x) for x in s], "pf": [list(p) for p in pf], "v": {k: [x for w in l for x in w] for k, l in v.items()}, "oc": [[round(a), round(b)] for a, b in oculto]}


def autobuses(vias, lin, arbol, acu, xz, suelo, log):
    T = baja(EMT)
    if not T:
        log("EMT: no se pudo descargar"); return []
    rut = {r["route_id"]: r for r in T("routes")}; par = {s["stop_id"]: xz((float(s["stop_lon"]), float(s["stop_lat"]))) for s in T("stops")}; fo = defaultdict(list)
    for s in T("shapes"):
        fo[s["shape_id"]].append((int(s["shape_pt_sequence"]), float(s["shape_pt_lon"]), float(s["shape_pt_lat"])))
    g = viajes(T, T("trips"), rut); out, lejos, hecho = [], 0, {}

    def ajusta(l):
        """Lleva el trazado al carril derecho de la calle del juego."""
        nonlocal lejos
        n = max(2, int(l.length / 12)); r = []; ant = None
        for k in range(n + 1):
            q = l.interpolate(k / n, normalized=True); a, b = l.interpolate(max(0, k / n - 8 / l.length), normalized=True), l.interpolate(min(1, k / n + 8 / l.length), normalized=True); d = math.hypot(b.x - a.x, b.y - a.y) or 1; u = ((b.x - a.x) / d, (b.y - a.y) / d); mejor = None
            for j in arbol.query(q, predicate="dwithin", distance=24):
                v = vias[j]
                if v["k"] > 7:
                    continue
                s = lin[j].project(q); e, f = lin[j].interpolate(max(0, s - 2)), lin[j].interpolate(min(lin[j].length, s + 2)); m = math.hypot(f.x - e.x, f.y - e.y) or 1; w = ((f.x - e.x) / m, (f.y - e.y) / m); c = u[0] * w[0] + u[1] * w[1]
                x = lin[j].distance(q) + 22 * (1 - abs(c)) + (9 if v["u"] and c < 0 else 0) + (0 if j == ant else 1.5) + (4 if v["k"] == 7 else 0)
                if mejor is None or x < mejor[0]:
                    mejor = (x, j, s, w, c)
            if mejor is None or mejor[0] > 30:
                lejos += 1; r.append((q.x, q.y, suelo(q.x, q.y))); ant = None; continue
            _, j, s, w, c = mejor; ant = j; v = vias[j]; p = lin[j].interpolate(s); sg = 1 if c >= 0 else -1; o = max(0.0, v["a"] / 2 - 1.75) * (0.0 if v["c"] == 1 and v["u"] else 1.0)
            r.append((p.x - w[1] * sg * o, p.y + w[0] * sg * o, float(np.interp(s, acu[j], v["y"]))))
        r = np.array(r); s = r.copy()
        for _ in range(3):
            s[1:-1] = (s[:-2] + 2 * s[1:-1] + s[2:]) / 4
        return s
    for (ru, ids), e in g.items():
        f = e["forma"].most_common(1)[0][0]
        if f not in hecho:
            p = [xz((q[1], q[2])) for q in sorted(fo[f])]; p = [p[0]] + [b for a, b in zip(p, p[1:]) if math.dist(a, b) > .5] if p else []
            hecho[f] = ajusta(LineString(p)) if len(p) > 1 and LineString(p).length > 200 else None
        P = hecho[f]
        if P is None or sum(len(l) for l in e["v"].values()) < 3:
            continue
        r = rut[ru]; out.append(salida(0, r["route_short_name"], r["route_color"] or "1E5AA8", e["dest"].most_common(1)[0][0], P, paradas_en(LineString(P[:, :2]), [par[i] for i in ids]), e))
    log("EMT:", len({o["n"] for o in out}), "líneas,", len(out), "recorridos,", sum(len(l) // 2 for o in out for l in o["v"].values()), "viajes, puntos fuera de calle", lejos); return out


def trenes(RV, P, Y, marco, xz, log):
    G = nx.Graph(); de_via = defaultdict(list)
    for iv, v in enumerate(RV):
        for a in v["i"]:
            de_via[a].append(iv)
        f = 3.0 if v["servicio"] else 1.0
        for a, b in zip(v["i"], v["i"][1:]):
            l = math.dist(P[a], P[b]); G.add_edge(a, b, w=l * f, l=l, t=bool(v["tunel"]))
    if not len(G):
        return []
    ids = list(G); num = {n: k for k, n in enumerate(ids)}; u_ = [(num[a], num[b], max(d["w"], .01)) for a, b, d in G.edges(data=True)]; M = sparse.csr_matrix(([e[2] for e in u_] * 2, ([e[0] for e in u_] + [e[1] for e in u_], [e[1] for e in u_] + [e[0] for e in u_])), (len(ids), len(ids))); K = cKDTree(P[ids]); borde = [n for n in ids if G.degree(n) == 1 and not marco.contains(Point(P[n]))]; out = []
    for url, tipo in ((CERCANIAS, "C"), (LARGA, "L")):
        T = baja(url)
        if not T:
            log("Renfe: no se pudo descargar", url); continue
        rut = {r["route_id"]: r for r in T("routes")}; par = {s["stop_id"]: xz((float(s["stop_lon"]), float(s["stop_lat"]))) for s in T("stops")}; den = {i for i, q in par.items() if marco.contains(Point(q)) and K.query(q)[0] < 400}; tr = T("trips", (lambda d: d["route_id"].startswith("32")) if tipo == "C" else None)
        if tipo == "L":
            con = {s["trip_id"] for s in T("stop_times", lambda d: d["stop_id"] in den)}; tr = [t for t in tr if t["trip_id"] in con]
        g = viajes(T, tr, rut); dj = {}

        def desde(n):
            if n not in dj:
                dj[n] = dijkstra(M, indices=num[n], return_predecessors=True)
            return dj[n]

        def camino(d, o):
            """Nodos desde o hasta d."""
            pr = desde(d)[1]; k = num[o]; p = [o]
            while k != num[d]:
                k = pr[k]; p.append(ids[k])
            return p
        junto = defaultdict(lambda: None); antes = len(out)
        for (ru, st), e in g.items():
            i = [k for k, s in enumerate(st) if s in den]
            if not i:
                continue
            a, b = i[0], i[-1]; cand = []
            for k in range(a, b + 1):
                if st[k] in den:
                    # el punto más cercano de cada vía: en las estaciones hay andenes en superficie y bajo tierra
                    c_ = {}
                    for x, q in zip(*K.query(par[st[k]], k=400, distance_upper_bound=max(170.0, K.query(par[st[k]])[0] + 40))):
                        if np.isfinite(x):
                            for w in de_via[ids[q]]:
                                c_.setdefault(w, (ids[q], float(x)))
                    cand.append((k, list(dict(c_.values()).items())))
            # entrada y salida de la provincia: la vía que lleva hacia la parada de fuera
            fuera = []
            for lado, k0, k1 in ((0, a, a - 1), (1, b, b + 1)):
                if 0 <= k1 < len(st) and borde:
                    fuera.append((lado, k1, [(n, math.dist(P[n], par[st[k1]]) * 1.15) for n in borde]))
            et = [("f", *f[1:]) for f in fuera if f[0] == 0] + [("p", k, c) for k, c in cand] + [("f", *f[1:]) for f in fuera if f[0] == 1]
            if len(et) < 2:
                continue
            # programación dinámica: los andenes que dan el recorrido más corto
            co = [{n: (x if et[0][0] == "f" else x * 2, None) for n, x in et[0][2]}]
            for q in et[1:]:
                ac = {}
                for n, x in q[2]:
                    m = None
                    for o, (c, _) in co[-1].items():
                        dd = float(desde(n)[0][num[o]])
                        if dd < 1e9 and (m is None or c + dd < m[0]):
                            m = (c + dd, o)
                    if m:
                        ac[n] = (m[0] + (x if q[0] == "f" else x * 2), m[1])
                co.append(ac)
            if not co[-1]:
                log("   sin vía para", ru, st[:3]); continue
            n = min(co[-1], key=lambda k: co[-1][k][0]); ca = [n]
            for c in co[:0:-1]:
                n = c[n][1]; ca.append(n)
            ca = ca[::-1]; cam, marca = [ca[0]], [0.0]; s = 0.0; oc = []
            for o, d in zip(ca, ca[1:]):
                p = camino(d, o)
                for u, w in zip(p, p[1:]):
                    l = G[u][w]["l"]
                    if G[u][w]["t"]:
                        if oc and s - oc[-1][1] < 30:
                            oc[-1][1] = s + l
                        else:
                            oc.append([s, s + l])
                    s += l; cam.append(w)
                marca.append(s)
            # tiempos solo en lo que se ve; en el borde, proporcionales a la distancia
            e2 = {"v": defaultdict(list)}
            for c, l in e["v"].items():
                for t0, pf in l:
                    h = []
                    for z, q in enumerate(et):
                        ll, sa = t0 + pf[2 * q[1]], t0 + pf[2 * q[1] + 1]
                        if q[0] == "f":
                            v = 1 if z == 0 else -2; k = et[1][1] if z == 0 else et[-2][1]; t1 = t0 + (pf[2 * k] if z == 0 else pf[2 * k + 1]); dv = abs(marca[1] - marca[0]) if z == 0 else marca[-1] - marca[-2]; fu = math.dist(P[ca[z]], par[st[q[1]]]) * 1.15; t2 = sa if z == 0 else ll; ll = sa = round(t1 + (t2 - t1) * dv / max(dv + fu, 1))
                        h += [ll, sa]
                    e2["v"][c].append((h[1], tuple(x - h[1] for x in h)))
            pts = np.column_stack([P[cam], Y[cam]]); ac = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pts[:, :2], axis=0).T))]); sm = np.arange(0, ac[-1] + 19, 20.0).clip(0, ac[-1]); Q = np.column_stack([np.interp(sm, ac, pts[:, k]) for k in range(3)]); Q2 = Q.copy()
            for _ in range(2):
                Q2[1:-1] = (Q2[:-2] + 2 * Q2[1:-1] + Q2[2:]) / 4
            r = rut[ru]; nom = r["route_short_name"] or "Tren"; clave = (nom, tuple(ca))
            out.append(salida(1, nom, r.get("route_color") or "7A1F5C", "", Q2, marca, e2, [o for o in oc if o[1] - o[0] > 25]))
        log("Renfe", tipo, len(out) - antes, "recorridos", dict(Counter(o["n"] for o in out[antes:])), sum(len(l) // 2 for o in out[antes:] for l in o["v"].values()), "viajes")
    return out


def escribir(ruta, lineas):
    f = {"fecha": datetime.date.today().isoformat(), "lineas": lineas}; b = json.dumps(f, separators=(",", ":"), ensure_ascii=False).encode(); z = zlib.compress(b, 9)
    with open(ruta, "wb") as h:
        h.write(len(b).to_bytes(4, "little") + z)
    return len(z)
