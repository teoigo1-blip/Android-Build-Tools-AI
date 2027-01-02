"""Lee el extracto de OpenStreetMap y el MDT del IGN y guarda lo que necesita provincia.py.

Uso: python extraer.py zona.osm.pbf limites.osm.pbf salida.pkl
"""
import io, math, os, pickle, sys, time, urllib.request
import numpy as np, osmium, rasterio, shapely
from shapely import wkb

SUR, OESTE, NORTE, ESTE = 36.28, -5.65, 37.32, -3.74
CLASES = {"motorway": 0, "motorway_link": 1, "trunk": 0, "trunk_link": 1, "primary": 2, "primary_link": 2, "secondary": 3,
          "secondary_link": 3, "tertiary": 4, "tertiary_link": 4, "unclassified": 5, "residential": 5, "living_street": 6}
UTIL = {"destination", "destination:ref", "destination:street", "junction:ref", "surface", "lit", "overtaking", "turn:lanes", "turn:lanes:forward", "name", "ref", "lanes", "width", "oneway", "junction", "maxspeed", "bridge", "tunnel", "layer", "building:levels", "height"}
# para dar volumen, tejado y color a cada edificio (OpenStreetMap, «Simple 3D Buildings»)
CASA = UTIL | {"building", "building:part", "building:colour", "building:material", "min_height", "building:min_level", "roof:shape", "roof:height", "roof:levels", "roof:colour", "amenity", "historic", "religion", "tourism", "man_made", "leisure"}
AREAS = {("natural", "beach"): "a", ("natural", "water"): "w", ("waterway", "riverbank"): "w", ("landuse", "reservoir"): "w",
         ("natural", "wood"): "b", ("landuse", "forest"): "b", ("landuse", "orchard"): "o", ("landuse", "olive_grove"): "o",
         ("leisure", "park"): "g", ("leisure", "garden"): "g", ("landuse", "grass"): "g", ("natural", "scrub"): "g"}
# talleres (t), concesionarios (c) y gasolineras (g) para el juego: solo se guarda la posición, no el nombre del negocio
NEGOCIOS = {("shop", "car_repair"): "t", ("shop", "tyres"): "t", ("shop", "car"): "c", ("amenity", "fuel"): "g"}
HITOS = ("Catedral de", "Alcazaba", "Gibralfaro", "La Farola", "Farola de", "La Malagueta", "Plaza de Toros", "Plaza de toros", "Teatro Romano", "María Zambrano", "La Rosaleda", "Castillo Sohail", "Castillo de Sohail")
# comercios y servicios de la calle: solo el ramo (para rotular de forma genérica), no el nombre del negocio
RAMOS = {"bar": "BAR", "pub": "BAR", "restaurant": "RESTAURANTE", "cafe": "CAFETERÍA", "fast_food": "HAMBURGUESERÍA", "ice_cream": "HELADOS", "pharmacy": "FARMACIA", "bank": "BANCO", "dentist": "CLÍNICA DENTAL", "clinic": "CLÍNICA", "doctors": "CLÍNICA",
         "veterinary": "VETERINARIA", "driving_school": "AUTOESCUELA", "post_office": "CORREOS", "language_school": "ACADEMIA", "theatre": "TEATRO", "cinema": "CINE", "library": "BIBLIOTECA", "school": "COLEGIO", "kindergarten": "GUARDERÍA", "police": "POLICÍA",
         "townhall": "AYUNTAMIENTO", "nightclub": "DISCOTECA", "marketplace": "MERCADO"}
TIENDAS = {"supermarket": "SUPERMERCADO", "convenience": "ALIMENTACIÓN", "bakery": "PANADERÍA", "pastry": "PASTELERÍA", "confectionery": "PASTELERÍA", "butcher": "CARNICERÍA", "seafood": "PESCADERÍA", "greengrocer": "FRUTERÍA", "clothes": "MODA", "boutique": "MODA", "shoes": "CALZADOS",
           "optician": "ÓPTICA", "hairdresser": "PELUQUERÍA", "beauty": "ESTÉTICA", "cosmetics": "PERFUMERÍA", "perfumery": "PERFUMERÍA", "books": "LIBRERÍA", "stationery": "PAPELERÍA", "hardware": "FERRETERÍA", "doityourself": "FERRETERÍA", "variety_store": "BAZAR", "florist": "FLORES",
           "jewelry": "JOYERÍA", "mobile_phone": "MÓVILES", "electronics": "ELECTRÓNICA", "computer": "ELECTRÓNICA", "furniture": "MUEBLES", "toys": "JUGUETES", "sports": "DEPORTES", "bicycle": "BICICLETAS", "travel_agency": "VIAJES", "laundry": "LAVANDERÍA", "dry_cleaning": "TINTORERÍA",
           "gift": "REGALOS", "copyshop": "COPISTERÍA", "photo": "FOTOGRAFÍA", "pet": "MASCOTAS", "herbalist": "HERBOLARIO", "tobacco": "ESTANCO", "lottery": "LOTERÍA", "wine": "VINOS", "alcohol": "VINOS", "music": "MÚSICA", "locksmith": "CERRAJERÍA", "curtain": "CORTINAS",
           "lighting": "ILUMINACIÓN", "watches": "RELOJERÍA", "pottery": "CERÁMICA", "estate_agent": "INMOBILIARIA", "car_repair": "TALLER", "kiosk": "QUIOSCO", "mall": "CENTRO COMERCIAL", "department_store": "GRANDES ALMACENES", "frozen_food": "CONGELADOS", "deli": "ALIMENTACIÓN"}


def ramo(t):
    if t.get("shop"):
        return TIENDAS.get(t["shop"], "TIENDA")
    if t.get("amenity") in RAMOS:
        return RAMOS[t["amenity"]]
    return {"estate_agent": "INMOBILIARIA", "lawyer": "ABOGADOS", "travel_agent": "VIAJES", "insurance": "SEGUROS"}.get(t.get("office")) or ("HOTEL" if t.get("tourism") in ("hotel", "hostel", "guest_house") else "GIMNASIO" if t.get("leisure") == "fitness_centre" else None)


# elementos sueltos (puntos o contornos pequeños, que se reducen a su centro)
OBJETOS = {("amenity", "bench"): "banco", ("amenity", "recycling"): "contenedor", ("amenity", "waste_disposal"): "contenedor", ("amenity", "fountain"): "fuente", ("highway", "bus_stop"): "marquesina",
           ("power", "tower"): "torre_electrica", ("man_made", "mast"): "antena", ("man_made", "communications_tower"): "antena", ("man_made", "water_tower"): "deposito", ("man_made", "chimney"): "chimenea",
           ("man_made", "crane"): "grua", ("historic", "monument"): "estatua", ("historic", "memorial"): "estatua", ("tourism", "artwork"): "estatua", ("leisure", "playground"): "juegos",
           ("advertising", "billboard"): "valla_publi", ("shop", "kiosk"): "kiosco", ("amenity", "kiosk"): "kiosco", ("man_made", "flagpole"): "bandera", ("man_made", "lighthouse"): "faro", ("historic", "tower"): "torre_vigia", ("tower:type", "defensive"): "torre_vigia", ("tower:type", "watchtower"): "torre_vigia"}
# superficies: tipo de firme
FIRMES = {("highway", "pedestrian"): 0, ("place", "square"): 0, ("amenity", "parking"): 1, ("aeroway", "runway"): 1, ("aeroway", "taxiway"): 1, ("aeroway", "apron"): 7, ("aeroway", "helipad"): 7,
          ("leisure", "swimming_pool"): 5, ("leisure", "playground"): 6, ("leisure", "track"): 6, ("man_made", "pier"): 7, ("man_made", "breakwater"): 7, ("man_made", "groyne"): 7, ("man_made", "quay"): 7,
          ("golf", "fairway"): 8, ("golf", "green"): 8, ("golf", "tee"): 8, ("golf", "bunker"): 9}
# caminos que no se conducen: (firme, ancho por defecto)
SENDAS = {"pedestrian": (0, 8.0), "footway": (0, 2.0), "steps": (0, 2.2), "cycleway": (3, 2.2), "path": (2, 1.4), "track": (2, 2.6), "service": (1, 4.2), "bridleway": (2, 1.6)}
LINEAS = {("barrier", "wall"): "muro", ("barrier", "retaining_wall"): "muro", ("barrier", "city_wall"): "muralla", ("barrier", "fence"): "valla", ("barrier", "hedge"): "seto"}
DEPORTE = {"basketball": 1, "tennis": 2, "padel": 3, "paddle_tennis": 3}
# además de las calles se conduce por peatonales (7), carriles del campo (8) y vías de servicio abiertas (6)
EXTRA = {"pedestrian": 7, "track": 8, "service": 6}


def conducible(t, p):
    h = t.get("highway")
    if h not in EXTRA or t.get("area") == "yes" or (len(p) > 3 and p[0] == p[-1] and h == "pedestrian") or t.get("covered") == "yes" or t.get("indoor") == "yes":
        return None
    if t.get("access") in ("private", "no") or t.get("layer", "0").startswith("-") or h == "service" and t.get("service") not in (None, "", "alley"):
        return None
    return EXTRA[h]


def monumento(t, n, q, ide, edificio, linea=None):
    """Monumentos y lugares con nombre: (nombre, tipo, posición, identificador, si es un edificio)."""
    if not n:
        return
    h, o, a, w = t.get("historic", ""), t.get("tourism", ""), t.get("amenity", ""), t.get("wikidata") or t.get("wikipedia") or t.get("heritage"); m = n.lower()
    c = ("dolmen" if "dolmen" in m or "megalith_type" in t else "monumento" if h in ("castle", "manor", "palace") and m.startswith(("palacio", "hacienda", "cortijo", "casa")) else "castillo" if h in ("castle", "fort") or h and m.startswith(("castillo", "alcazaba", "fortaleza")) else "puerta" if h == "city_gate" or h and m.startswith(("puerta", "arco")) else
         "acueducto" if (h == "aqueduct" or "acueducto" in m) and not m.startswith("parque") and not t.get("leisure") else "cruz" if h == "wayside_cross" else "molino" if t.get("man_made") == "windmill" else "noria" if t.get("man_made") == "watermill" or m.startswith("noria") else "torre" if h == "tower" or t.get("man_made") == "tower" and "torre" in m and h else
         "puente" if h == "bridge" or t.get("bridge") not in (None, "no") and (h or w) else "ermita" if "ermita" in m else "iglesia" if a == "place_of_worship" or h in ("church", "monastery", "chapel") else
         "toros" if "plaza de toros" in m else "museo" if o == "museum" else "ayuntamiento" if a == "townhall" else "teatro" if a == "theatre" and w else "ruinas" if h in ("archaeological_site", "ruins", "city_wall", "citywalls") else
         "monumento" if h in ("monument", "manor", "palace", "building", "heritage") or h == "memorial" and w or o == "attraction" and (w or edificio) else None)
    if c and t.get("highway") is None and t.get("shop") is None:
        d["monumentos"].append((n, c, q, ide, edificio, bool(w), linea if c == "acueducto" else None))


num_ = lambda s, d: float(s.split()[0].replace(",", ".")) if s and s.split()[0].replace(",", ".").replace(".", "", 1).isdigit() else d


def mas_elementos(t, p, cerrado):
    """Lo que no es calle ni edificio: superficies, caminos, vías de tren, muros y objetos."""
    if t.get("tunnel") not in (None, "no") or t.get("location") == "underground" or t.get("indoor") == "yes" or t.get("layer", "0").startswith("-"):
        return
    h = t.get("highway")
    if len(p) > 1 and t.get("railway") in ("rail", "light_rail", "narrow_gauge", "subway", "tram") and t.get("bridge") in (None, "no"):
        d["vias_tren"].append(p); return
    for k, c in LINEAS.items():
        if t.get(k[0]) == k[1] and len(p) > 1:
            d["lineas"].append((c, num_(t.get("height"), 0.0), p)); break
    if cerrado:
        for k, c in OBJETOS.items():
            if t.get(k[0]) == k[1] and ("building" not in t or c in ("faro", "torre_vigia")):
                d["objetos"].append((c, (sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p)), {k_.k: k_.v for k_ in t if k_.k in ("height", "direction", "name", "shelter")})); break
        for k, c in FIRMES.items():
            if t.get(k[0]) == k[1] and "building" not in t and not (k[1] == "parking" and t.get("parking") in ("underground", "multi-storey", "rooftop")):
                if h == "pedestrian" and t.get("area") != "yes":
                    break
                d["firmes"].append((c, k[1], p)); return
        if t.get("leisure") == "pitch":
            d["pistas"].append((next((v for k, v in DEPORTE.items() if k in t.get("sport", "")), 0), t.get("surface", ""), p)); return
    if h in SENDAS and conducible(t, p) is None and len(p) > 1 and t.get("bridge") in (None, "no") and t.get("footway") not in ("sidewalk", "crossing", "traffic_island") and t.get("area") != "yes" and t.get("covered") != "yes":
        f, a = SENDAS[h]; s = t.get("service", "")
        if s == "driveway" and t.get("access") == "private" and len(p) < 3:
            return
        f = 2 if t.get("surface", "") in ("unpaved", "dirt", "ground", "gravel", "fine_gravel", "compacted", "earth", "sand") else f
        d["sendas"].append((f, min(num_(t.get("width"), 3.0 if s == "driveway" else 5.0 if s == "parking_aisle" else a), 14.0), h, p))
    elif t.get("man_made") in ("pier", "breakwater", "groyne") and len(p) > 1:
        d["sendas"].append((7, num_(t.get("width"), 2.4 if t.get("man_made") == "pier" else 6.0), t.get("man_made"), p))
    elif t.get("aeroway") in ("runway", "taxiway") and len(p) > 1:
        d["sendas"].append((1, num_(t.get("width"), 45.0 if t.get("aeroway") == "runway" else 18.0), t.get("aeroway"), p))


d = {"monumentos": [], "senales": [], "vias_tren": [], "lineas": [], "objetos": [], "firmes": [], "pistas": [], "sendas": [], "campos": [], "partes": [], "castillos": [], "semaforos": [], "negocios": [], "hitos": [], "vias": [], "casas": [], "arboles": [], "pasos": [], "costa": [], "areas": [], "lugares": []}

# red de tren completa (con puentes y túneles), cursos de agua y pasarelas
d |= {"rail": [], "cursos": [], "pasarelas": []}
# señalización y mobiliario tal como están en el mapa; los arroyos que solo llevan agua cuando llueve, aparte
d |= {"salidas": [], "hitos_km": [], "codigos": [], "tiendas": [], "farolas": [], "bolardos": [], "papeleras": [], "hileras": [], "resaltos": [], "sitios": [], "secos": []}
SECO = lambda t: t.get("intermittent") == "yes" or t.get("seasonal") not in (None, "no") or t.get("water") in ("wadi",) or t.get("waterway") in ("wadi", "stream", "drain", "ditch")


def puntuales(t, q, n_, superficie=0.0):
    """Lo mismo vale para un punto que para el centro de un contorno."""
    c = ramo(t)
    if c:
        d["tiendas"].append((c, q))
    a = t.get("amenity")
    if a in ("school", "kindergarten", "hospital", "taxi", "fuel") or a == "parking" and t.get("access") not in ("private", "no") and (superficie > 400 or t.get("parking") in ("underground", "multi-storey")):
        d["sitios"].append((a, q, n_))


class Limite(osmium.SimpleHandler):
    def __init__(self):
        super().__init__(); self.p = None; self.f = osmium.geom.WKBFactory()

    def area(self, a):
        if a.tags.get("admin_level") == "6" and a.tags.get("name") in ("Málaga", "Provincia de Málaga"):
            self.p = wkb.loads(self.f.create_multipolygon(a), hex=True)


l = Limite(); l.apply_file(sys.argv[2]); assert l.p is not None, "sin límite provincial"
d["limite"] = l.p
print("provincia", l.p.bounds, flush=True)
fp = osmium.FileProcessor(sys.argv[1]).with_locations().with_areas(osmium.filter.KeyFilter("building", "building:part", "historic", "amenity", "leisure", "man_made", "place", "highway", "aeroway", "natural", "landuse", "waterway")).with_filter(osmium.filter.KeyFilter("building:part", "highway", "building", "natural", "waterway", "leisure", "landuse", "place", "shop", "amenity", "historic", "tourism", "man_made", "power", "barrier", "railway", "aeroway", "golf", "advertising", "traffic_sign", "bridge"))
for o in fp:
    t = o.tags
    n_ = t.get("name", "")
    if o.is_area():
        # solo las relaciones: los contornos simples ya llegan como vías
        if not o.from_way():
            tg = {k.k: k.v for k in t if k.k in CASA}
            for a in o.outer_rings():
                p = [(q.lon, q.lat) for q in a]; hue = [[(q.lon, q.lat) for q in b] for b in o.inner_rings(a)]
                monumento(t, n_, (sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p)), -o.id, "building" in t)
                if "building:part" in t:
                    d["partes"].append((p, tg, -o.id, hue))
                elif "building" in t:
                    d["casas"].append((p, tg, -o.id, hue))
                elif t.get("historic") in ("castle", "fort", "citywalls", "city_wall"):
                    d["castillos"].append((n_, p))
                else:
                    # parques, bosques, ríos y embalses dibujados como relación
                    for k, c in AREAS.items():
                        if t.get(k[0]) == k[1]:
                            d["areas"].append((c, p, hue)); break
                    if t.get("natural") == "water" and (n_.startswith("Arroyo") or t.get("intermittent") == "yes" or t.get("water") in ("stream", "wadi")):
                        d["secos"].append(p)
                    for k, c in FIRMES.items():
                        if t.get(k[0]) == k[1] and k[1] not in ("track", "swimming_pool") and t.get("parking") not in ("underground", "multi-storey", "rooftop") and t.get("tunnel") in (None, "no"):
                            d["firmes"].append((c, k[1], p, hue)); break
        continue
    if o.is_node():
        q = (o.location.lon, o.location.lat)
        for k, c in NEGOCIOS.items():
            if t.get(k[0]) == k[1]:
                d["negocios"].append((c, q))
        monumento(t, n_, q, 0, False)
        puntuales(t, q, n_)
        h_ = t.get("highway")
        if h_ == "motorway_junction":
            d["salidas"].append((q, o.id, t.get("ref", ""), n_ or t.get("exit_to", "")))
        elif h_ == "milestone" and t.get("distance"):
            d["hitos_km"].append((q, t["distance"], t.get("ref", "")))
        elif h_ == "street_lamp":
            d["farolas"].append(q)
        if t.get("traffic_calming") in ("bump", "hump", "table", "cushion"):
            d["resaltos"].append((q, t["traffic_calming"]))
        if t.get("barrier") == "bollard":
            d["bolardos"].append(q)
        if t.get("amenity") == "waste_basket":
            d["papeleras"].append(q)
        if t.get("traffic_sign"):
            d["codigos"].append((t["traffic_sign"], q, t.get("direction", ""), t.get("maxspeed", "")))
        sg = t.get("traffic_sign", "")
        if t.get("highway") in ("stop", "give_way"):
            d["senales"].append((t["highway"], 0, q))
        elif "301" in sg or sg == "maxspeed" and t.get("maxspeed", "").isdigit():
            v_ = t.get("maxspeed") or sg.split("[")[-1].rstrip("]")
            if v_.isdigit():
                d["senales"].append(("maxspeed", int(v_), q))
        if t.get("highway") == "traffic_signals":
            d["semaforos"].append((q, o.id, t.get("traffic_signals:direction") or t.get("direction") or ""))
        if any(h in n_ for h in HITOS):
            d["hitos"].append((n_, [q], {k.k: k.v for k in t}))
        for k, c in OBJETOS.items():
            if t.get(k[0]) == k[1]:
                d["objetos"].append((c, q, {k_.k: k_.v for k_ in t if k_.k in ("height", "direction", "name", "shelter")})); break
        if t.get("power") == "generator" and t.get("generator:source") == "wind":
            d["objetos"].append(("aerogenerador", q, {}))
        if t.get("natural") == "tree":
            e_ = (t.get("species", "") + " " + t.get("genus", "") + " " + t.get("species:es", "") + " " + t.get("taxon", "") + " " + t.get("leaf_type", "")).lower()
            d["arboles"].append((q, o.id, 1 if any(k_ in e_ for k_ in ("phoenix", "washingtonia", "syagrus", "chamaerops", "trachycarpus", "palm", "arecaceae", "livistona", "roystonea")) else 2 if any(k_ in e_ for k_ in ("cupress", "needle", "pinus", "ciprés")) else 0 if e_.strip() else -1))
        elif t.get("highway") == "crossing":
            d["pasos"].append((q, o.id))
            if t.get("crossing") == "traffic_signals" or t.get("crossing:signals") == "yes":
                d["semaforos"].append((q, o.id, "paso"))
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
    monumento(t, n_, (sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p)), o.id, "building" in t, p)
    si = lambda k: t.get(k) not in (None, "no")
    if t.get("railway") in ("rail", "light_rail", "narrow_gauge", "subway"):
        d["rail"].append((p, [n.ref for n in o.nodes], {"clase": t["railway"], "puente": si("bridge"), "tunel": si("tunnel") or t.get("location") == "underground", "capa": num_(t.get("layer"), 0), "servicio": t.get("service", "")}))
    if t.get("waterway") in ("river", "stream", "canal", "drain", "ditch") and not si("tunnel"):
        d["cursos"].append((t["waterway"], num_(t.get("width"), 0.0), p, SECO(t)))
    if t.get("highway") in SENDAS and si("bridge") and t.get("area") != "yes" and conducible(t, p) is None:
        d["pasarelas"].append((t["highway"], num_(t.get("width"), 0.0), num_(t.get("layer"), 1), p, [n.ref for n in o.nodes]))
    if t.get("natural") == "tree_row":
        d["hileras"].append(p)
    if len(p) > 3 and p[0] == p[-1] and "highway" not in t:
        cx_, cy_ = sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p)
        puntuales(t, (cx_, cy_), n_, abs(sum((a[0] - cx_) * (b[1] - cy_) - (b[0] - cx_) * (a[1] - cy_) for a, b in zip(p, p[1:]))) / 2 * 89200 * 110540)
    for k, c in NEGOCIOS.items():
        if t.get(k[0]) == k[1]:
            d["negocios"].append((c, (sum(q[0] for q in p) / len(p), sum(q[1] for q in p) / len(p))))
    if any(h in n_ for h in HITOS) and "highway" not in t:
        d["hitos"].append((n_, p, {k.k: k.v for k in t}))
    if t.get("historic") in ("castle", "fort") and "building" not in t and len(p) > 4 and p[0] == p[-1]:
        d["castillos"].append((n_, p))
    if t.get("leisure") == "pitch" and len(p) > 3 and any(k in t.get("sport", "") for k in ("soccer", "futsal", "football", "futbol")):
        d["campos"].append((p, {k.k: k.v for k in t if k.k in ("sport", "surface", "lit", "covered", "indoor", "layer")})); continue
    mas_elementos(t, p, len(p) > 3 and p[0] == p[-1])
    if "building:part" in t and "building" not in t and len(p) > 3:
        d["partes"].append((p, {k.k: k.v for k in t if k.k in CASA}, o.id, [])); continue
    if t.get("highway") in CLASES:
        d["vias"].append((CLASES[t["highway"]], p, [n.ref for n in o.nodes], {k.k: k.v for k in t if k.k in UTIL}))
    elif conducible(t, p) is not None:
        d["vias"].append((conducible(t, p), p, [n.ref for n in o.nodes], {k.k: k.v for k in t if k.k in UTIL}))
    elif "building" in t and len(p) > 3:
        d["casas"].append((p, {k.k: k.v for k in t if k.k in CASA}, o.id, []))
    elif t.get("natural") == "coastline":
        d["costa"].append(p)
    elif len(p) > 3:
        for k, c in AREAS.items():
            if t.get(k[0]) == k[1]:
                d["areas"].append((c, p)); break
        if (t.get("natural") == "water" or t.get("waterway") == "riverbank") and (n_.startswith("Arroyo") or t.get("intermittent") == "yes" or t.get("water") in ("stream", "wadi")):
            d["secos"].append(p)
print({k: len(v) for k, v in d.items() if isinstance(v, list)}, flush=True)
from collections import Counter
print("códigos", Counter(o[0] for o in d["codigos"]).most_common(60), "\ntiendas", Counter(o[0] for o in d["tiendas"]).most_common(), "\nsitios", Counter(o[0] for o in d["sitios"]).most_common(), flush=True)
print("monumentos", Counter(o[1] for o in d["monumentos"]).most_common(), "\nseñales", Counter(o[0] for o in d["senales"]).most_common(), "\nvías por clase", Counter(o[0] for o in d["vias"]).most_common(), flush=True)
print("objetos", Counter(o[0] for o in d["objetos"]).most_common(), "\nfirmes", Counter(o[1] for o in d["firmes"]).most_common(), "\nsendas", Counter(o[2] for o in d["sendas"]).most_common(), "\nlineas", Counter(o[0] for o in d["lineas"]).most_common(), "pistas", Counter(o[0] for o in d["pistas"]).most_common(), flush=True)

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
