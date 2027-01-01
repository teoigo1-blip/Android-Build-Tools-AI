"""Une todas las piezas de un .glb de Sculta en una sola malla con el color en COLOR_0 (un solo dibujo por objeto).

Uso: python fundir.py entrada.glb salida.glb [eje_del eje_tras radio via]   (con ejes, coloca las cuatro ruedas)
El alfa indica el material: 1 mate, 0.9 pintura, 0.7 cristal, 0.5 cromo, 0.3 faro, 0.1 piloto, 0 luz.
"""
import json, struct, sys
import numpy as np

CLASE = {"paint": .9, "glass": .7, "lens": .7, "chrome": .5, "rim": .5, "disc": .5, "head": .3, "led": .42, "vidriera": .35, "vidriera_r": .35, "vidriera_a": .35, "vidriera_v": .35, "vidriera_i": .35, "vidriera_d": .35, "tail": .1, "luz": 0.0, "luz_r": 0.0, "luz_a": 0.0, "luz_v": 0.0, "luz_i": 0.0, "luz_d": 0.0}
b = open(sys.argv[1], "rb").read(); n = struct.unpack("<I", b[12:16])[0]; g = json.loads(b[20:20 + n]); datos = b[28 + n:]


def leer(i):
    a = g["accessors"][i]; v = g["bufferViews"][a["bufferView"]]; w = {"SCALAR": 1, "VEC3": 3}[a["type"]]
    r = np.frombuffer(datos, {5126: "<f4", 5125: "<u4", 5123: "<u2"}[a["componentType"]], a["count"] * w, v.get("byteOffset", 0) + a.get("byteOffset", 0))
    return r.reshape(-1, w) if w > 1 else r


P, N, C, I, k = [], [], [], [], 0


def giro(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


ejes = [float(x) for x in sys.argv[3:7]]
for nodo in g["nodes"]:
    if "mesh" not in nodo:
        continue
    for p in g["meshes"][nodo["mesh"]]["primitives"]:
        m = g["materials"][p["material"]]; c = m["pbrMetallicRoughness"].get("baseColorFactor", [1, 1, 1, 1])[:3]
        pos, nor, idx = leer(p["attributes"]["POSITION"]), leer(p["attributes"]["NORMAL"]), leer(p["indices"]).astype("u4")
        if "matrix" in nodo:
            M = np.array(nodo["matrix"]).reshape(4, 4).T; pos, nor = pos @ M[:3, :3].T + M[:3, 3], nor @ M[:3, :3].T
        else:
            G = giro(nodo.get("rotation", [0, 0, 0, 1])); pos, nor = (pos * nodo.get("scale", [1, 1, 1])) @ G.T + nodo.get("translation", [0, 0, 0]), nor @ G.T
        copias = [(1, 0, 0, 0)]
        if ejes and nodo["name"].startswith(("rueda", "pinza")):
            copias = [(l, l * ejes[3], ejes[2], z) for l in (1, -1) for z in ejes[:2]]
        for l, dx, dy, dz in copias:
            P.append(pos * [l, 1, l] + [dx, dy, dz]); N.append(nor * [l, 1, l]); C.append(np.tile(np.array(c + [CLASE.get(m["name"], 1.0)]), (len(pos), 1))); I.append(idx + k); k += len(pos)
P, N, C, I = (np.concatenate(x) for x in (P, N, C, I))
partes = [P.astype("<f4").tobytes(), N.astype("<f4").tobytes(), C.astype("<f4").tobytes(), I.astype("<u4").tobytes()]
vistas, o = [], 0
for i, d in enumerate(partes):
    vistas.append({"buffer": 0, "byteOffset": o, "byteLength": len(d), "target": 34963 if i == 3 else 34962}); o += len(d)
acc = [{"bufferView": 0, "componentType": 5126, "count": k, "type": "VEC3", "min": P.min(0).tolist(), "max": P.max(0).tolist()},
       {"bufferView": 1, "componentType": 5126, "count": k, "type": "VEC3"}, {"bufferView": 2, "componentType": 5126, "count": k, "type": "VEC4"},
       {"bufferView": 3, "componentType": 5125, "count": len(I), "type": "SCALAR"}]
out = {"asset": {"version": "2.0", "generator": "sculta + fundir.py"}, "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [{"name": "Malla", "mesh": 0}],
       "meshes": [{"primitives": [{"attributes": {"POSITION": 0, "NORMAL": 1, "COLOR_0": 2}, "indices": 3}]}], "accessors": acc, "bufferViews": vistas, "buffers": [{"byteLength": o}]}
j = json.dumps(out, separators=(",", ":")).encode(); j += b" " * (-len(j) % 4); blob = b"".join(partes)
open(sys.argv[2], "wb").write(struct.pack("<4sII", b"glTF", 2, 28 + len(j) + o) + struct.pack("<I4s", len(j), b"JSON") + j + struct.pack("<I4s", o, b"BIN\0") + blob)
print(sys.argv[2], len(I) // 3, "triángulos")
