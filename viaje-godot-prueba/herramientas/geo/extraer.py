"""Lee el extracto de OpenStreetMap y el MDT del IGN y guarda lo que necesita provincia.py.

Uso: python extraer.py zona.osm.pbf limites.osm.pbf salida.pkl
"""
import io, math, os, pickle, sys, time, urllib.request
import numpy as np, osmium, rasterio, shapely
from shapely import wkb

SUR, OESTE, NORTE, ESTE = 36.28, -5.65, 37.32, -3.74
CLASES = {"motorway": 0, "motorway_link": 1, "trunk": 0, "trunk_link": 1, "primary": 2, "primary_link": 2, "secondary": 3,
          "secondary_link": 3, "tertiary": 4, "tertiary_link": 4, "unclassified": 5, "residential": 5, "living_street": 6}
UTIL = {"name", "ref", "lanes", "width", "oneway", "junction", "maxspeed", "bridge", "tunnel", "layer", "building:levels", "height"}
# para dar volumen, tejado y color a cada edificio (OpenStreetMap, «Simple 3D Buildings»)
CASA = UTIL | {"building", "building:part", "building:colour", "building:material", "min_height", "building:min_level", "roof:shape", "roof:height", "roof:levels", "roof:colour", "amenity", "historic", "religion", "tourism", "man_made", "leisure"}
AREAS = {("natural", "beach"): "a", ("natural", "water"): "w", ("waterway", "riverbank"): "w", ("landuse", "reservoir"): "w",
         ("natural", "wood"): "b", ("landuse", "forest"): "b", ("landuse", "orchard"): "o", ("landuse", "olive_grove"): "o",
         ("leisure", "park"): "g", ("leisure", "garden"): "g", ("leisure", "pitch"): "g", ("landuse", "grass"): "g", ("natural", "scrub"): "g"}
# talleres (t), concesionarios (c) y gasolineras (g) para el juego: solo se guarda la posición, no el nombre del negocio
NEGOCIOS = {("shop", "car_repair"): "t", ("shop", "tyres"): "t", ("shop", "car"): "c", ("amenity", "fuel"): "g"}
HITOS = ("Catedral de", "Alcazaba", "Gibralfaro", "La Farola", "Farola de", "La Malagueta", "Plaza de Toros", "Plaza de toros", "Teatro Romano", "María Zambrano", "La Rosaleda", "Castillo Sohail", "Castillo de Sohail")
d = {"campos": [], "partes": [], "castillos": [], "semaforos": [], "negocios": [], "hitos": [], "vias": [], "casas": [], "arboles": [], "pasos": [], "costa": [], "areas": [], "lugares": []}


class Limite(osmium.SimpleHandler):
    def __init__(self):
        super().__init__(); self.p = None; self.f = osmium.geom.WKBFactory()

    def area(self, a):
        if a.tags.get("admin_level") == "6" and a.tags.get("name") in ("Málaga", "Provincia de Málaga"):
            self.p = wkb.loads(self.f.create_multipolygon(a), hex=True)


l = Limite(); l.apply_file(sys.argv[2]); assert l.p is not None, "sin límite provincial"
d["limite"] = l.p
print("provincia", l.p.bounds, flush=True)
fp = osmium.FileProcessor(sys.argv[1]).with_locations().with_areas(osmium.filter.KeyFilter("building", "building:part", "historic")).with_filter(osmium.filter.KeyFilter("building:part", "highway", "building", "natural", "waterway", "leisure", "landuse", "place", "shop", "amenity", "historic", "tourism", "man_made"))
for o in fp:
    t = o.tags
    n_ = t.get("name", "")
    if o.is_area():
        # solo las relaciones: los contornos simples ya llegan como vías
        if not o.from_way():
            tg = {k.k: k.v for k in t if k.k in CASA}
            for a in o.outer_rings():
                p = [(q.lon, q.lat) for q in a]; hue = [[(q.lon, q.lat) for q in b] for b in o.inner_rings(a)]
                if "building:part" in t:
                    d["partes"].append((p, tg, -o.id, hue))
                elif "building" in t:
                    d["casas"].append((p, tg, -o.id, hue))
                elif t.get("historic") in ("castle", "fort", "citywalls", "city_wall"):
                    d["castillos"].append((n_, p))
        continue
    if o.is_node():
        q = (o.location.lon, o.location.lat)
        for k, c in NEGOCIOS.items():
            if t.get(k[0]) == k[1]:
                d["negocios"].append((c, q))
        if t.get("highway") == "traffic_signals":
            d["semaforos"].append((q, o.id, t.get("traffic_signals:direction") or t.get("direction") or ""))
        if any(h in n_ for h in HITOS):
            d["hitos"].append((n_, [q], {k.k: k.v for k in t}))
        if t.get("natural") == "tree":
            d["arboles"].append((q, o.id))
        elif t.get("highway") == "crossing":
            d["pasos"].append((q, o.id))
        elif t.get("place") in ("city", "town", "village") and t.get("name"):
            d["lugares"].append((t["name"], t["place"], q, int(t.get("population", "0").replace(".", "")) if t.get("population", "0").replace(".", "").isdigit() else 0))
        continue
    if not o.is_way():
        continue
    try:
        p = [(n.lon, n.lat) for n in o.nodes]
    except osmium.InvalidLocationError:
        continue
    if len(p) < 2:
        continue
    for k, c in NEGOCIOS.items():
        if t.get(k[0]) == k[1]:
            d["negocios"].append((c, (sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p))))
    if any(h in n_ for h in HITOS) and "highway" not in t:
        d["hitos"].append((n_, p, {k.k: k.v for k in t}))
    if t.get("historic") in ("castle", "fort") and "building" not in t and len(p) > 4 and p[0] == p[-1]:
        d["castillos"].append((n_, p))
    if t.get("leisure") == "pitch" and len(p) > 3 and any(k in t.get("sport", "") for k in ("soccer", "futsal", "football", "futbol")):
        d["campos"].append((p, {k.k: k.v for k in t if k.k in ("sport", "surface", "lit", "covered", "indoor", "layer")})); continue
    if "building:part" in t and "building" not in t and len(p) > 3:
        d["partes"].append((p, {k.k: k.v for k in t if k.k in CASA}, o.id, [])); continue
    if t.get("highway") in CLASES:
        d["vias"].append((CLASES[t["highway"]], p, [n.ref for n in o.nodes], {k.k: k.v for k in t if k.k in UTIL}))
    elif "building" in t and len(p) > 3:
        d["casas"].append((p, {k.k: k.v for k in t if k.k in CASA}, o.id, []))
    elif t.get("natural") == "coastline":
        d["costa"].append(p)
    elif len(p) > 3:
        for k, c in AREAS.items():
            if t.get(k[0]) == k[1]:
                d["areas"].append((c, p)); break
print({k: len(v) for k, v in d.items() if isinstance(v, list)}, flush=True)

# MDT25 del IGN por teselas de 0,25 grados
P = 0.000225; W, H = round((ESTE - OESTE) / P), round((NORTE - SUR) / P); alt = np.zeros((H, W), "f4")
B = "https://servicios.idee.es/wcs-inspire/mdt?service=WCS&version=2.0.1&request=GetCoverage&coverageId=Elevacion4258_25&format=image/tiff"
paso = 0.25; n = 0
for i in range(math.ceil((NORTE - SUR) / paso)):
    for j in range(math.ceil((ESTE - OESTE) / paso)):
        a, b = SUR + i * paso, OESTE + j * paso; a2, b2 = min(NORTE, a + paso), min(ESTE, b + paso)
        for intento in range(8):
            try:
                r = urllib.request.urlopen(f"{B}&subset=Lat({a - .002:.5f},{a2 + .002:.5f})&subset=Long({b - .002:.5f},{b2 + .002:.5f})", timeout=180).read()
                with rasterio.open(io.BytesIO(r)) as s:
                    z = s.read(1).astype("f4"); T = s.transform; nd = s.nodata
                break
            except Exception as e:
                print("mdt", i, j, e, flush=True); time.sleep(10)
        else:
            sys.exit("El servicio de alturas del IGN no responde")
        z[~np.isfinite(z) | (z < -50) | (z > 4000)] = 0
        if nd is not None:
            z[z == nd] = 0
        # remuestreo al ráster común (fila 0 = sur)
        r0, r1 = round((a - SUR) / P), min(H, round((a2 - SUR) / P)); c0, c1 = round((b - OESTE) / P), min(W, round((b2 - OESTE) / P))
        la, lo = SUR + (np.arange(r0, r1) + .5) * P, OESTE + (np.arange(c0, c1) + .5) * P
        fi = np.clip((la - T.f) / T.e - .5, 0, z.shape[0] - 1).round().astype(int); co = np.clip((lo - T.c) / T.a - .5, 0, z.shape[1] - 1).round().astype(int)
        alt[r0:r1, c0:c1] = z[np.ix_(fi, co)]; n += 1
d["mdt"] = (SUR, OESTE, P, alt)
print("MDT", alt.shape, n, "teselas; máxima", alt.max(), flush=True)
pickle.dump(d, open(sys.argv[3], "wb"), 4)
