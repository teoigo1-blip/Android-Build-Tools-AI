"""Cuántas calles del mapa tienen fotos en Mapillary. Solo cuenta posiciones y fechas: no descarga ninguna foto.

Uso: MAPILLARY_TOKEN=... python cobertura.py zona.mlg...
"""
import json, math, os, struct, sys, time, zlib
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import numpy as np

LAT0, LON0 = 36.7180, -4.4215
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 110540
Z, CERCA = 14, 15.0        # una calle tiene foto si hay una a menos de 15 m
TOPE = 20000               # teselas como mucho (el límite de Mapillary son 50.000 al día)


def muestras(ruta):
    """Un punto cada 10 m de calle: x, z, clase."""
    with open(ruta, "rb") as f:
        _, _, tam = struct.unpack("<4sII", f.read(12)); d = json.loads(zlib.decompress(f.read(tam))); f.seek(12 + tam + d["grafo"][0]); z = zlib.decompress(f.read(d["grafo"][1]))
    n, m, _ = struct.unpack("<III", z[:12]); xyz = np.frombuffer(z, "<f4", n * 3, 12 + 4 * n).reshape(-1, 3); col = np.frombuffer(z, "<i4", m * 3, 12 + 16 * n).reshape(3, m); out = []
    for a, b, c in col.T:
        p, q = xyz[a][[0, 2]], xyz[b][[0, 2]]; k = max(1, int(round(float(np.hypot(*(q - p))) / 10))); t = (np.arange(k) + .5)[:, None] / k
        out.append(np.column_stack([p + (q - p) * t, np.full(k, c)]))
    return np.vstack(out)


def tesela(x, z):
    lon, lat = LON0 + x / KX, LAT0 - z / KZ; n = 2 ** Z
    return np.floor((lon + 180) / 360 * n).astype(int), np.floor((1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n).astype(int)


def baja(t):
    import mapbox_vector_tile, requests
    for k in range(5):
        try:
            r = requests.get(f"https://tiles.mapillary.com/maps/vtp/mly1_public/2/{Z}/{t[0]}/{t[1]}", params={"access_token": CLAVE}, timeout=60)
        except requests.RequestException:
            time.sleep(3 * (k + 1)); continue
        if r.status_code in (400, 401, 403):
            return r.status_code      # clave mala: sin imprimir la dirección, que la lleva dentro
        if r.status_code in (204, 404):
            return []
        if r.ok:
            break
        time.sleep(3 * (k + 1))
    else:
        return None
    n = 2 ** Z; out = []
    c = mapbox_vector_tile.decode(r.content, default_options={"y_coord_down": True}).get("image") if r.content else None
    for f in (c or {"features": []})["features"]:
        a, b = f["geometry"]["coordinates"]; e = c["extent"]; pr = f["properties"]
        lon = (t[0] + a / e) / n * 360 - 180; lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (t[1] + b / e) / n))))
        out.append(((lon - LON0) * KX, (LAT0 - lat) * KZ, time.gmtime(pr.get("captured_at", 0) / 1000).tm_year, bool(pr.get("is_pano"))))
    return out


if __name__ == "__main__":
    CLAVE = os.environ.get("MAPILLARY_TOKEN", "").strip()
    if not CLAVE:
        sys.exit("Falta el secreto MAPILLARY_TOKEN")
    from scipy.spatial import cKDTree
    zonas = {os.path.basename(r)[7:-4]: muestras(r) for r in sys.argv[1:]}
    T = set()
    for q in zonas.values():
        T |= set(zip(*[v.tolist() for v in tesela(q[:, 0], q[:, 1])]))
    T = sorted(T); print(len(T), "teselas", flush=True)
    if len(T) > TOPE:
        sys.exit("demasiadas teselas")
    if isinstance(baja(T[0]), int):
        sys.exit("Mapillary no acepta la clave")
    with ThreadPoolExecutor(8) as ex:
        R = list(ex.map(baja, T))
    print("teselas sin respuesta:", sum(r is None or isinstance(r, int) for r in R)); F = [f for r in R if isinstance(r, list) for f in r]
    print(len(F), "fotos;", sum(f[3] for f in F), "panorámicas; por año", sorted(Counter(f[2] for f in F).items()))
    if F:
        a = cKDTree([f[:2] for f in F])
        for z, q in zonas.items():
            si = a.query(q[:, :2], distance_upper_bound=CERCA)[0] < CERCA; u = (q[:, 2] >= 1) & (q[:, 2] <= 6)
            print(f"{z}: {len(q) / 100:.0f} km de calle, con foto {si.mean() * 100:.1f} %; por clase", {int(c): f"{si[q[:, 2] == c].mean() * 100:.0f} % de {(q[:, 2] == c).sum() / 100:.0f} km" for c in np.unique(q[:, 2])})
