"""Sonda: qué trae cada foto de Mapillary y qué elementos hay ya situados, en un trozo del centro de Málaga."""
import json, math, os, sys, time
from collections import Counter
import mapbox_vector_tile, requests
K = os.environ["MAPILLARY_TOKEN"].strip(); G = "https://graph.mapillary.com"; S = requests.Session(); S.headers["Authorization"] = "OAuth " + K


def pide(u, **p):
    for k in range(4):
        t = time.time(); r = S.get(u, params=p, timeout=90)
        if r.ok:
            return r, time.time() - t
        print(r.status_code, r.text[:300], flush=True); time.sleep(3)
    return None, 0


lon, lat = -4.4265, 36.7160; n = 2 ** 14; x = int((lon + 180) / 360 * n); y = int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
for c in ("mly_map_feature_point", "mly_map_feature_traffic_sign"):
    r, t = pide(f"https://tiles.mapillary.com/maps/vtp/{c}/2/14/{x}/{y}", access_token=K)
    if r:
        for nombre, capa in mapbox_vector_tile.decode(r.content).items():
            f = capa["features"]; print(c, nombre, len(f), f[0]["properties"] if f else "", Counter(q["properties"].get("value") for q in f).most_common(60), flush=True)
b = f"{lon - .0009},{lat - .0007},{lon + .0009},{lat + .0007}"
r, t = pide(G + "/images", bbox=b, fields="id,captured_at,computed_geometry,computed_rotation,computed_altitude,computed_compass_angle,camera_type,camera_parameters,width,height,is_pano,quality_score,thumb_256_url,thumb_1024_url,atomic_scale,merge_cc", limit=200)
d = r.json()["data"]; print(len(d), "fotos en", round(t, 2), "s"); q = {k: v for k, v in d[0].items() if "url" not in k}; print(json.dumps(q)); print(Counter((i.get("camera_type"), i.get("width"), i.get("height")) for i in d).most_common(12)); print("sin postura", sum("computed_rotation" not in i for i in d), Counter(time.gmtime(i["captured_at"] / 1000).tm_year for i in d))
V = Counter()
for i in d[:12]:
    r, t = pide(f"{G}/{i['id']}/detections", fields="value,geometry"); e = r.json().get("data", []); V.update(z["value"] for z in e); print(i["id"], len(e), round(t, 2), "s", len(r.content))
print(V.most_common(80))
r, t = pide(G + "/images", bbox=b, fields="id,detections.value,detections.geometry", limit=20); print("en bloque", round(t, 2), len(r.content) if r else None)
r, t = pide(G + "/map_features", bbox=b, fields="id,object_value,object_type,geometry,aligned_direction", limit=5); print(r.text[:900] if r else None)
r, t = pide(d[0]["thumb_256_url"]); print("miniatura", len(r.content), r.headers.get("content-type"), round(t, 2)); r, t = pide(d[0]["thumb_1024_url"]); print("1024", len(r.content), round(t, 2))
