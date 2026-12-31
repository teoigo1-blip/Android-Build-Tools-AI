"""Plantas reales de los edificios según el catastro, a través de EUBUCCO v0.1 (ODbL), leyendo solo las teselas de la provincia.

Uso: python alturas.py salida.pkl      -> lista de (anillo exterior [(lon, lat)...], altura en metros)
La idea y la dirección del archivo vienen de city-3d, de Dani Marín (MIT).
"""
import functools, math, pickle, sys, time, zlib, gzip
from concurrent.futures import ThreadPoolExecutor
import mapbox_vector_tile, requests
from pmtiles.reader import Reader

URL = "https://s3.us-west-2.amazonaws.com/us-west-2.opendata.source.coop/abry-tudelft/eubucco/pmtiles/all_countries.pmtiles"
SUR, OESTE, NORTE, ESTE = 36.28, -5.65, 37.32, -3.74
Z = 14; n = 2 ** Z
S = requests.Session(); S.mount("https://", requests.adapters.HTTPAdapter(pool_maxsize=24, max_retries=5))


def pide(o, l):
    for k in range(6):
        try:
            r = S.get(URL, headers={"Range": f"bytes={o}-{o + l - 1}"}, timeout=60); r.raise_for_status(); return r.content
        except Exception as e:
            err = e; time.sleep(3 * (k + 1))
    raise err


# la cabecera y los índices se repiten en cada consulta: se guardan
trozos = functools.lru_cache(maxsize=4000)(pide)
R = Reader(trozos)
fila = lambda lat: (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
X = range(int((OESTE + 180) / 360 * n), int((ESTE + 180) / 360 * n) + 1); Y = range(int(fila(NORTE)), int(fila(SUR)) + 1)
zmax = R.header()["max_zoom"]; print("zoom máximo", zmax, "teselas", len(X) * len(Y), flush=True); assert zmax >= Z


def una(t):
    x, y = t; d = R.get(Z, x, y)
    if not d:
        return []
    if d[:2] == b"\x1f\x8b":
        d = gzip.decompress(d)
    out = []
    for capa in mapbox_vector_tile.decode(d, default_options={"y_coord_down": True}).values():
        e = capa["extent"]
        for f in capa["features"]:
            h = f["properties"].get("height"); g = f["geometry"]
            if not h or not 2 <= float(h) < 200 or "Polygon" not in g["type"]:
                continue
            for p in ([g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]):
                r = [((x + a / e) / n * 360 - 180, math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (y + b / e) / n))))) for a, b in p[0]]
                if len(r) > 3:
                    out.append((r, float(h)))
    return out


t0 = time.time(); todo = []
with ThreadPoolExecutor(20) as ex:
    for k, l in enumerate(ex.map(una, [(x, y) for x in X for y in Y])):
        todo += l
        if k % 500 == 0:
            print(k, len(todo), round(time.time() - t0), "s", flush=True)
print("edificios con altura", len(todo), "enteras de 2,5 m:", sum(h % 2.5 == 0 for _, h in todo), flush=True)
pickle.dump(todo, open(sys.argv[1], "wb"), 4)
