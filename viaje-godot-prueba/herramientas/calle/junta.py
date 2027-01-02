"""Une los resultados de fotos.py. Uso: python junta.py salida.pkl parte.pkl..."""
import pickle, sys
from collections import Counter
t = {"paredes": [], "puntos": [], "autores": Counter()}
for f in sys.argv[2:]:
    d = pickle.load(open(f, "rb")); t["paredes"] += d["paredes"]; t["puntos"] += d["puntos"]; t["autores"].update(d["autores"])
t["autores"] = dict(t["autores"]); pickle.dump(t, open(sys.argv[1], "wb"), 4)
v = [q for _, l in t["paredes"] for q in l]
print(len(sys.argv) - 2, "partes:", len(t["paredes"]), "paredes con", len(v), "vistas;", len(t["puntos"]), "elementos;", len(t["autores"]), "autores,", sum(t["autores"].values()), "fotos miradas")
print("tipos", Counter(q[3]["alto"][0] for q in v if "alto" in q[3]).most_common()); print("bajos", Counter(b[1] for q in v for b in q[3]["bajo"]).most_common()); print("ramos", Counter(b[3] for q in v for b in q[3]["bajo"] if b[1] in ("tienda", "bar") and b[4] > .5).most_common(40)); print("elementos", Counter(p[2] for p in t["puntos"]).most_common(160))
