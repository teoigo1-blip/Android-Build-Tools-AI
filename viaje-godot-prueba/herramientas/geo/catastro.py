"""Año de construcción y uso de cada edificio de la provincia según el Catastro (INSPIRE, © Dirección General del Catastro).

Uso: python catastro.py salida.pkl   -> matriz [lon, lat, año, uso, superficie]; uso: 0 vivienda, 1 oficina o comercio, 2 industrial, 3 público, 4 agrario
"""
import io, pickle, re, sys, time, zipfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np, requests
from rasterio.warp import transform

S = requests.Session(); S.headers["User-Agent"] = "malaga-speed (datos abiertos INSPIRE)"
RAICES = ["https://www.catastro.hacienda.gob.es/INSPIRE/buildings/ES.SDGC.BU.atom.xml", "http://www.catastro.hacienda.gob.es/INSPIRE/buildings/ES.SDGC.BU.atom.xml", "http://www.catastro.minhap.es/INSPIRE/buildings/ES.SDGC.BU.atom.xml"]
USO = {"1_residential": 0, "2_agriculture": 4, "3_industrial": 2, "4_1_office": 1, "4_2_retail": 1, "4_3_publicServices": 3}


def pide(u, k=5):
    for i in range(k):
        try:
            r = S.get(u, timeout=180); r.raise_for_status(); return r.content
        except Exception as e:
            err = e; time.sleep(5 * (i + 1))
    raise err


def provincia():
    for u in RAICES:
        try:
            t = pide(u, 2).decode("utf8", "replace"); l = re.findall(r'href="([^"]*/29/[^"]*\.xml)"', t); print(u, len(t), l[:2], flush=True)
            if l:
                return l[0]
        except Exception as e:
            print(u, repr(e)[:200], flush=True)
    sys.exit("El Catastro no responde")


t = pide(provincia()).decode("utf8", "replace"); zips = sorted(set(re.findall(r'href="([^"]*\.zip)"', t))); print(len(zips), "municipios", zips[:2], flush=True)


def municipio(u):
    try:
        z = zipfile.ZipFile(io.BytesIO(pide(u.replace(" ", "%20"))))
    except Exception as e:
        print("MAL", u, repr(e)[:120], flush=True); return []
    out = []
    for n in z.namelist():
        if not n.endswith("building.gml"):
            continue
        g = z.read(n).decode("utf8", "replace"); epsg = re.search(r"EPSG(?:/0/|::|:)(258\d\d)", g); epsg = int(epsg.group(1)) if epsg else 25830; f = []
        for b in re.split(r"<bu-ext2d:Building[ >]", g)[1:]:
            a = re.search(r"<bu-core2d:beginning>(-?\d+)", b); c = re.search(r"currentUse[^>]*>([^<]+)<", b); p = re.search(r"<gml:posList[^>]*>([^<]+)<", b)
            if not p:
                continue
            q = np.array(p.group(1).split(), float).reshape(-1, 2); o = q[0]; x, y = (q - o).T; w = x[:-1] * y[1:] - x[1:] * y[:-1]; s = w.sum() / 2
            if abs(s) < 8:
                continue
            f.append((o[0] + ((x[:-1] + x[1:]) * w).sum() / (6 * s), o[1] + ((y[:-1] + y[1:]) * w).sum() / (6 * s), int(a.group(1)) if a else 0, USO.get(c.group(1).strip(), 0) if c else 0, abs(s)))
        if f:
            f = np.array(f); lon, lat = transform(f"EPSG:{epsg}", "EPSG:4326", f[:, 0], f[:, 1]); f[:, 0], f[:, 1] = lon, lat; out.append(f)
    return out


todo = []
with ThreadPoolExecutor(4) as ex:
    for l in ex.map(municipio, zips):
        todo += l
if not todo:
    sys.exit("sin edificios")
T = np.vstack(todo); print(len(T), "edificios; con año", int((T[:, 2] > 1500).sum()), "; por época", np.histogram(T[:, 2], [1500, 1940, 1960, 1980, 2000, 2030])[0].tolist(), "; usos", np.bincount(T[:, 3].astype(int)).tolist(), flush=True)
pickle.dump(T, open(sys.argv[1], "wb"), 4)
