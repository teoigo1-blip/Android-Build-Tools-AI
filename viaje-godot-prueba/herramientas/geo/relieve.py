"""Relieve MDT05 del IGN (LiDAR, paso de 5 m, CC BY 4.0) recortado a las calles y las vías: de ahí sale la rasante.

Uso: python relieve.py provincia.pkl salida.pkl
Salida: [(oeste, norte, paso_lon, paso_lat, filas, columnas, zlib)] por tesela. Dentro, uint16 en pasos de 4 cm (+1), con 0 donde no hace falta o no hay dato,
en diferencias por filas. El MDT de 25 m que usa el resto del terreno redondea desmontes y terraplenes y ponía lomas donde la calle va recta.
"""
import io, math, pickle, re, sys, time, urllib.request, zlib
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import numpy as np, rasterio
from scipy import ndimage

D = pickle.load(open(sys.argv[1], "rb")); T = 0.05; B = "https://servicios.idee.es/wcs-inspire/mdt?service=WCS&version=2.0.1"


def baja(u, n=7, t=180):
    for k in range(n):
        try:
            return urllib.request.urlopen(u, timeout=t).read()
        except Exception as e:
            err = e; time.sleep(5 * (k + 1))
    raise err


ids = re.findall(r"<(?:\w+:)?CoverageId>([^<]+)<", baja(B + "&request=GetCapabilities").decode("utf8", "replace")); print("coberturas", ids, flush=True)
COB = next(c for c in ids if "4258" in c and re.search(r"(?<!\d)0?5$", c)); print("se usa", COB, flush=True)
# puntos de calle cada 5 m, por tesela
cel = defaultdict(list)
for p in [v[1] for v in D["vias"]] + [v[0] for v in D["rail"]]:
    p = np.array(p, float)
    for a, b in zip(p, p[1:]):
        n = max(1, int(np.hypot((b[0] - a[0]) * 89000, (b[1] - a[1]) * 110540) / 8)); q = a + (b - a) * (np.arange(n + 1) / n)[:, None]
        i, j = np.floor(q[:, 0] / T).astype(int), np.floor(q[:, 1] / T).astype(int)
        for k in set(zip(i.tolist(), j.tolist())):
            cel[k].append(q[(i == k[0]) & (j == k[1])])
print(len(cel), "teselas", flush=True); mal = []


def una(k):
    x0, y0 = k[0] * T, k[1] * T; m = .0006; err = None
    for _ in range(4):
        try:
            with rasterio.open(io.BytesIO(baja(f"{B}&request=GetCoverage&coverageId={COB}&format=image/tiff&subset=Lat({y0 - m:.5f},{y0 + T + m:.5f})&subset=Long({x0 - m:.5f},{x0 + T + m:.5f})"))) as s:
                z = s.read(1).astype("f4"); t = s.transform; nd = s.nodata
            break
        except Exception as e:
            err = e; time.sleep(8)
    else:
        mal.append((k, repr(err)[:160])); return None
    ok = np.isfinite(z) & (z > -20) & (z < 2500)
    if nd is not None:
        ok &= z != nd
    q = np.concatenate(cel[k]); c, f = ((q[:, 0] - t.c) / t.a).astype(int), ((q[:, 1] - t.f) / t.e).astype(int); v = np.zeros(z.shape, bool); e = (f >= 0) & (c >= 0) & (f < z.shape[0]) & (c < z.shape[1]); v[f[e], c[e]] = True
    ok &= ndimage.binary_dilation(v, iterations=4); u = np.where(ok, np.clip(np.round(z / .04), 0, 65000) + 1, 0).astype("<u2")
    return (t.c, t.f, t.a, t.e, *u.shape, zlib.compress(np.diff(u, axis=1, prepend=np.zeros((u.shape[0], 1), "<u2")).astype("<u2").tobytes(), 6))


with ThreadPoolExecutor(6) as ex:
    out = []
    for n, r in enumerate(ex.map(una, sorted(cel))):
        if r:
            out.append(r)
        if n % 60 == 0:
            print(n, "de", len(cel), "MB", round(sum(len(u[-1]) for u in out) / 1e6, 1), flush=True)
print("teselas", len(out), "fallidas", len(mal), mal[:5], "paso", out[0][2:4] if out else None)
if len(mal) > len(cel) * .03:
    sys.exit("demasiadas teselas sin relieve")
pickle.dump(out, open(sys.argv[2], "wb"), 4)
