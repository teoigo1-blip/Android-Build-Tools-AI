"""Reagrupa el .glb de Sculta en los nodos del contrato del coche.

Uso: python contrato.py entrada.glb salida.glb eje_delantero eje_trasero radio via
Salida: Body_Mesh, Glass, Trim_Mesh, Headlight, Taillight, Wheel_FL/FR/RL/RR, Caliper_*,
        Exhaust_L/R, Headlight_L/R, Taillight_L/R, Neon_Anchor, Spoiler_Socket. +Z = morro, +Y = arriba.
"""
import json, struct, sys
import numpy as np

ent, sal = sys.argv[1:3]; ED, ET, R, VIA = map(float, sys.argv[3:7])
b = open(ent, "rb").read(); n = struct.unpack("<I", b[12:16])[0]
g = json.loads(b[20:20 + n]); datos = b[28 + n:]
TIPO = {5126: ("<f4", 4), 5125: ("<u4", 4), 5123: ("<u2", 2)}; ANCHO = {"SCALAR": 1, "VEC3": 3, "VEC2": 2}


def leer(i):
    a = g["accessors"][i]; v = g["bufferViews"][a["bufferView"]]; t, k = TIPO[a["componentType"]]; w = ANCHO[a["type"]]
    o = v.get("byteOffset", 0) + a.get("byteOffset", 0)
    assert v.get("byteStride", k * w) == k * w
    r = np.frombuffer(datos, t, a["count"] * w, o)
    return r.reshape(-1, w) if w > 1 else r


piezas = {}
for nodo in g["nodes"]:
    if "mesh" not in nodo:
        continue
    out = []
    for p in g["meshes"][nodo["mesh"]]["primitives"]:
        pos = leer(p["attributes"]["POSITION"]); nor = leer(p["attributes"]["NORMAL"])
        idx = leer(p["indices"]) if "indices" in p else np.arange(len(pos))
        out.append((p["material"], pos.astype("f4"), nor.astype("f4"), idx.astype("u4")))
    piezas[nodo["name"]] = out
GRUPOS = {"Body_Mesh": ["carroceria", "techo", "espejos", "aletines", "faldon_alto"], "Glass": ["cristal"],
          "Trim_Mesh": ["pasos", "banda", "junta", "fondo", "lamas", "faldon", "labio", "difusor", "soportes", "escapes", "matricula", "capo", "ranuras", "toma", "toma_boca", "toma_techo", "canards", "intercooler", "huecos", "parrilla", "barras"],
          "Headlight": ["faros", "nucleos"], "Taillight": ["pilotos"]}
nodos, mallas, acc, vistas, bufs = [], [], [], [], []


def vista(a, destino, tipo, comp):
    d = a.tobytes(); o = sum(len(x) for x in bufs); bufs.append(d + b"\0" * (-len(d) % 4))
    vistas.append({"buffer": 0, "byteOffset": o, "byteLength": len(d), "target": destino})
    q = {"bufferView": len(vistas) - 1, "componentType": comp, "count": len(a), "type": tipo}
    if tipo == "VEC3":
        q["min"], q["max"] = a.min(0).tolist(), a.max(0).tolist()
    acc.append(q); return len(acc) - 1


def malla(nombre, ps, espejo=False):
    por = {}
    for m, p, no, i in ps:
        por.setdefault(m, []).append((p, no, i))
    prims = []
    for m, l in por.items():
        P, N, I, k = [], [], [], 0
        for p, no, i in l:
            if espejo:          # media vuelta en Y: la cara exterior mira a -X
                p, no = p * [-1, 1, -1], no * [-1, 1, -1]
            P.append(p); N.append(no); I.append(i + k); k += len(p)
        P, N, I = np.concatenate(P).astype("<f4"), np.concatenate(N).astype("<f4"), np.concatenate(I).astype("<u4")
        prims.append({"attributes": {"POSITION": vista(P, 34962, "VEC3", 5126), "NORMAL": vista(N, 34962, "VEC3", 5126)},
                      "indices": vista(I, 34963, "SCALAR", 5125), "material": m})
    mallas.append({"name": nombre, "primitives": prims}); return len(mallas) - 1


tris = 0
for nombre, ps in GRUPOS.items():
    l = [q for p in ps for q in piezas.get(p, [])]
    if l:
        nodos.append({"name": nombre, "mesh": malla(nombre, l)}); tris += sum(len(q[3]) for q in l) // 3
rueda = [q for p in ("rueda_goma", "rueda_llanta", "rueda_labio", "rueda_disco") for q in piezas.get(p, [])]
# con +Z al frente y +Y arriba, la izquierda del coche es +X
izq, der = malla("Wheel_L", rueda), malla("Wheel_R", rueda, True); tris += 4 * sum(len(q[3]) for q in rueda) // 3
for c, z in (("F", ED), ("R", ET)):
    for l, x, m in (("L", VIA, izq), ("R", -VIA, der)):
        nodos.append({"name": f"Wheel_{c}{l}", "mesh": m, "translation": [x, R, z]})
if "pinza" in piezas:
    pi, pd = malla("Caliper_L", piezas["pinza"]), malla("Caliper_R", piezas["pinza"], True)
    for c, z in (("F", ED), ("R", ET)):
        for l, x, m in (("L", VIA, pi), ("R", -VIA, pd)):
            nodos.append({"name": f"Caliper_{c}{l}", "mesh": m, "translation": [x, R, z]})


def centro(p, lado):
    v = np.concatenate([q[1] for q in piezas[p]]); v = v[v[:, 0] * lado > 0]
    return ((v.min(0) + v.max(0)) / 2).round(3).tolist(), v
for l, s in (("L", 1), ("R", -1)):
    for nombre, p, borde in (("Exhaust", "escapes", "min"), ("Headlight", "nucleos", "max"), ("Taillight", "pilotos", "min")):
        c, v = centro(p, s); c[2] = round(float(getattr(v[:, 2], borde)()), 3)
        nodos.append({"name": f"{nombre}_{l}", "translation": c})
nodos.append({"name": "Neon_Anchor", "translation": [0, 0.12, round((ED + ET) / 2, 3)]})
t = np.concatenate([q[1] for q in piezas["carroceria"]]); a = t[(t[:, 2] < ET - .3)]
nodos.append({"name": "Spoiler_Socket", "translation": [0, round(float(a[:, 1].max()), 3), round(float(t[:, 2].min()) + .12, 3)]})
mats = [{k: v for k, v in m.items() if k != "extras"} for m in g["materials"]]
blob = b"".join(bufs)
out = {"asset": {"version": "2.0", "generator": "sculta + contrato.py"}, "scene": 0, "scenes": [{"nodes": list(range(len(nodos)))}],
       "nodes": nodos, "meshes": mallas, "materials": mats, "accessors": acc, "bufferViews": vistas, "buffers": [{"byteLength": len(blob)}]}
j = json.dumps(out, separators=(",", ":")).encode(); j += b" " * (-len(j) % 4)
open(sal, "wb").write(struct.pack("<4sII", b"glTF", 2, 28 + len(j) + len(blob)) + struct.pack("<I4s", len(j), b"JSON") + j + struct.pack("<I4s", len(blob), b"BIN\0") + blob)
print(sal, tris, "triángulos;", ", ".join(q["name"] for q in nodos))
