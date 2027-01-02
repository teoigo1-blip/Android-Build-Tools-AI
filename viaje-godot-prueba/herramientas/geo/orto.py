"""Foto aérea del PNOA (© Instituto Geográfico Nacional de España, CC BY 4.0) reducida a lo que usa el juego: de qué color es cada suelo y cada cubierta y dónde hay árboles.

Uso: python orto.py provincia.pkl salida.pkl
No se guarda ni se publica la foto: solo promedios por cuadro de 4 m (color) y la posición de las copas.
Salida: {"lado": 2000, "teselas": {(i, j): (rgb 500 x 500 x 3 uint8, copas [(x, z, radio)])}} en las coordenadas del juego.
"""
import io, math, pickle, sys, time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import numpy as np, requests
from PIL import Image
from scipy import ndimage

Image.MAX_IMAGE_PIXELS = None
LAT0, LON0 = 36.7180, -4.4215
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 110540
LADO, PASO = 2000, 1.0
URL = "https://www.ign.es/wms-inspire/pnoa-ma"
D = pickle.load(open(sys.argv[1], "rb")); xz = lambda q: ((q[0] - LON0) * KX, (LAT0 - q[1]) * KZ)
casas = Counter((int(x // LADO), int(z // LADO)) for x, z in (xz(c[0][0]) for c in D["casas"])); calles = Counter((int(x // LADO), int(z // LADO)) for v in D["vias"] if v[0] < 7 for x, z in map(xz, v[1]))
todas = sorted(set(k for k, n in casas.items() if n > 25) | set(k for k, n in calles.items() if n > 60)); print(len(todas), "teselas de 2 km", flush=True)
S = requests.Session(); S.mount("https://", requests.adapters.HTTPAdapter(pool_maxsize=8, max_retries=3)); mal = []


def pide(i, j):
    a, b = LON0 + i * LADO / KX, LON0 + (i + 1) * LADO / KX; n, s = LAT0 - j * LADO / KZ, LAT0 - (j + 1) * LADO / KZ; px = int(LADO / PASO)
    for k in range(6):
        try:
            r = S.get(URL, params={"SERVICE": "WMS", "VERSION": "1.3.0", "REQUEST": "GetMap", "LAYERS": "OI.OrthoimageCoverage", "STYLES": "", "CRS": "EPSG:4326", "BBOX": f"{s:.7f},{a:.7f},{n:.7f},{b:.7f}", "WIDTH": px, "HEIGHT": px, "FORMAT": "image/jpeg"}, timeout=120); r.raise_for_status()
            if r.headers.get("content-type", "").startswith("image"):
                return np.asarray(Image.open(io.BytesIO(r.content)).convert("RGB"))
            raise ValueError(r.text[:200])
        except Exception as e:
            err = e; time.sleep(4 * (k + 1))
    mal.append(((i, j), repr(err)[:160])); return None


def una(t):
    i, j = t; im = pide(i, j)
    if im is None:
        return t, None
    f = im.astype("f4"); h, w, _ = im.shape; q = int(4 / PASO); rgb = f[:h // q * q, :w // q * q].reshape(h // q, q, w // q, q, 3).mean((1, 3)).round().astype("u1")
    # copas: manchas verdes oscuras y redondeadas de 3 a 12 m
    R, G, B = f[..., 0], f[..., 1], f[..., 2]; br = (R + G + B) / 3; exv = (2 * G - R - B) / np.maximum(R + G + B, 1); verde = (exv > .035) & (br < 118) & (G >= R * .97)
    verde = ndimage.binary_opening(verde, np.ones((3, 3))); d = ndimage.distance_transform_edt(verde); d = ndimage.gaussian_filter(d, .8); m = (d == ndimage.maximum_filter(d, 7)) & (d > 1.15); z, x = np.nonzero(m); r = d[z, x] * PASO
    return t, (rgb, np.column_stack([x * PASO + i * LADO, z * PASO + j * LADO, np.minimum(r, 9)]).astype("f4"))


sal = {}; t0 = time.time()
with ThreadPoolExecutor(6) as ex:
    for k, (t, v) in enumerate(ex.map(una, todas)):
        if v is not None:
            sal[t] = v
        if k % 50 == 0:
            print(k, "copas", sum(len(v[1]) for v in sal.values()), round(time.time() - t0), "s, fallos", len(mal), mal[-1:] if mal else "", flush=True)
print("teselas", len(sal), "de", len(todas), "fallos", len(mal), mal[:3], "copas", sum(len(v[1]) for v in sal.values()), flush=True)
if len(sal) < .7 * len(todas):
    sys.exit("La foto aérea no responde")
pickle.dump({"lado": LADO, "teselas": sal}, open(sys.argv[2], "wb"), 4)
