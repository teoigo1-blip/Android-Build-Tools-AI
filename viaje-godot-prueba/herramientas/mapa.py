"""Descarga de OpenStreetMap la zona de la prueba (Alameda Principal y Paseo del Parque, Málaga)."""
import json, math, os, sys, time, urllib.parse, urllib.request

CAJA = "(36.7160,-4.4265,36.7200,-4.4165)"
LAT0, LON0 = 36.7180, -4.4215
SERVIDORES = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter",
              "https://maps.mail.ru/osm/tools/overpass/api/interpreter"]
Q = f'[out:json][timeout:60];(way["highway"]{CAJA};way["building"]{CAJA};node["natural"="tree"]{CAJA};);out tags geom;'


def pedir():
    for intento in range(9):
        url = SERVIDORES[intento % len(SERVIDORES)]
        try:
            r = urllib.request.Request(url, data=urllib.parse.urlencode({"data": Q}).encode(),
                                       headers={"User-Agent": "viaje-peninsula-prueba"})
            return json.load(urllib.request.urlopen(r, timeout=90))
        except Exception as e:
            print(url, e, file=sys.stderr)
            time.sleep(10)
    sys.exit("No se pudo descargar el mapa")


def xz(lat, lon):
    return [round((lon - LON0) * 111320 * math.cos(math.radians(LAT0)), 1), round((LAT0 - lat) * 110540, 1)]


def numero(t, por_defecto):
    try:
        return float(str(t).split(";")[0].replace("m", "").strip())
    except ValueError:
        return por_defecto


calles, casas, arboles = [], [], []
for e in pedir()["elements"]:
    t = e.get("tags", {})
    if e["type"] == "node":
        arboles.append(xz(e["lat"], e["lon"]))
        continue
    p = [xz(g["lat"], g["lon"]) for g in e.get("geometry", [])]
    if len(p) < 2 or t.get("tunnel") == "yes":
        continue
    if "building" in t:
        h = numero(t.get("height"), numero(t.get("building:levels"), 4) * 3.2)
        casas.append({"p": p, "h": round(h, 1)})
    elif t.get("highway") in ("motorway", "trunk", "primary", "secondary", "tertiary", "residential", "unclassified", "living_street", "service"):
        carriles = int(numero(t.get("lanes"), 1 if t.get("highway") in ("service", "living_street") else 2))
        calles.append({"p": p, "a": round(numero(t.get("width"), carriles * 3.2), 1), "c": carriles,
                       "u": t.get("oneway") == "yes", "n": t.get("name", "")})

os.makedirs(os.path.dirname(sys.argv[1]), exist_ok=True)
json.dump({"calles": calles, "casas": casas, "arboles": arboles}, open(sys.argv[1], "w"), separators=(",", ":"), ensure_ascii=False)
print(len(calles), "calles", len(casas), "edificios", len(arboles), "árboles")
