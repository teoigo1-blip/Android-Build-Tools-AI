"""Lo visto en la calle (calle.pkl, de herramientas/calle/fotos.py, imágenes © colaboradores de Mapillary, CC BY-SA 4.0), listo para el generador del mapa."""
import math, pickle
from collections import defaultdict
import numpy as np, shapely
from scipy.spatial import cKDTree
from shapely import STRtree

ESTILO = {"lisa": 0, "balconera": 1, "mirador": 1, "oficina": 5, "terraza": 6, "moderna": 7, "nave": 4}
# hueco de la planta baja que no es tienda: va detrás de los 96 rótulos
HUECO = {"persiana": 96, "garaje": 97, "portal": 98, "ventana": 99, "pared": 100}
NOMBRE = {"ZAPATERÍA": "CALZADOS", "FLORISTERÍA": "FLORES", "DENTISTA": "CLÍNICA DENTAL", "HELADERÍA": "HELADOS"}
CORRIENTES = ["BAR", "CAFETERÍA", "MODA", "PELUQUERÍA", "ALIMENTACIÓN", "REGALOS", "RESTAURANTE", "ESTÉTICA", "PAPELERÍA", "SEGUROS", "BAZAR", "DECORACIÓN", "TAPAS", "INMOBILIARIA", "ÓPTICA", "VIAJES"]
# lonas: el índice más uno es lo que viaja al juego, que tiene la misma lista
LONA = [(58, 96, 66), (36, 62, 120), (150, 40, 38), (206, 110, 48), (222, 180, 84), (226, 214, 186), (120, 76, 52), (118, 140, 84), (92, 92, 96), (70, 130, 140), (176, 82, 60), (196, 160, 120)]
OBJETO = {"object--trash-can": "papelera", "object--fire-hydrant": "hidrante", "object--mailbox": "buzon", "object--junction-box": "armario", "object--bike-rack": "aparcabici", "object--bench": "banco"}


def a_rgb(c):
    L, A, B = c; y = (L + 16) / 116; X = np.array([y + A / 500, y, y - B / 200]); X = np.where(X > .2069, X ** 3, (X - 16 / 116) / 7.787) * [.9505, 1, 1.089]
    return np.clip(X @ np.array([[3.2406, -.9689, .0557], [-1.5372, 1.8758, -.2040], [-.4986, .0415, 1.0570]]), 0, 1)


def hexa(l):
    l = np.where(l > .0031308, 1.055 * np.maximum(l, 0) ** (1 / 2.4) - .055, 12.92 * l); r, g, b = (np.clip(l, 0, 1) * 255).round().astype(int).tolist(); return r << 16 | g << 8 | b


def lab(c):
    c = np.asarray(c, float) / 255; c = np.where(c > .04045, ((c + .055) / 1.055) ** 2.4, c / 12.92) @ np.array([[.4124, .2126, .0193], [.3576, .7152, .1192], [.1805, .0722, .9505]]); c = c / np.array([.9505, 1, 1.089]); c = np.where(c > .008856, np.cbrt(c), 7.787 * c + 16 / 116)
    return np.stack([116 * c[..., 1] - 16, 500 * (c[..., 0] - c[..., 1]), 200 * (c[..., 1] - c[..., 2])], -1)


LONA_LAB = lab(LONA)


def mediana(v, w, q=.5):
    o = np.argsort(v); c = np.cumsum(np.asarray(w)[o]); return float(np.asarray(v)[o][min(int(np.searchsorted(c, c[-1] * q)), len(v) - 1)])


class Calle:
    def __init__(self, f, rotulos):
        d = pickle.load(open(f, "rb")); self.P = d["paredes"]; self.puntos = d["puntos"]; self.rot = rotulos; self.autores = len(d["autores"])
        self.M = np.array([((w[1] + w[3]) / 2, (w[2] + w[4]) / 2) for w, _ in self.P]).reshape(-1, 2); self.arb = STRtree(shapely.points(self.M) if len(self.M) else [shapely.Point(9e9, 9e9)]); self.locales = self._locales(); self._tonos = None

    def edificio(self, p):
        """Lo que se sabe de un edificio: {"col": tono o -1, "est": estilo o -1, "tol": 0 no se sabe, 1-12 lona, 15 sin toldos}. None si no sale en ninguna foto."""
        ids = [i for i in self.arb.query(p.buffer(.9), predicate="intersects").tolist()] if len(self.P) else []
        return self._resume(ids) if ids else None

    def _resume(self, ids):
        C, W, est, ladr, tol, lon = [], [], defaultdict(float), [], [], defaultdict(float)
        for i in ids:
            w, l = self.P[i]
            for c, den, lib, r, sg, t, *tl in l:
                a = r.get("alto"); m = min(w[7], 20) ** .5 * lib * (1.0 if sg > 40 else .55) * (.6 if t < 1.45e12 else 1.0)      # las anteriores a 2016 cuentan menos
                if a and a[0] == "nada":
                    m *= max(0.0, .9 - a[1])
                elif not a:
                    m *= .6
                elif a[0] == "ciega":
                    m *= .65
                if a and a[0] in ESTILO:
                    est[ESTILO[a[0]]] += m * a[1]
                elif a:
                    est[-1] += m * a[1] * (1.0 if a[0] == "ciega" else .4)
                if a and a[0] != "nada":
                    ladr.append((r.get("ladrillo", 0), m)); tol.append((r.get("toldos", 0), m))
                    tl = tl[0] if tl else None
                    if tl and r.get("toldos", 0) > .4:
                        lon[int(np.argmin(np.linalg.norm((LONA_LAB - tl[0]) * [.5, 1, 1], axis=1))) + 1] += m * tl[1]
                # ni cielo ni copas de árbol: una pared casi nunca es azul clara o verde viva
                if c and not (c[0][2] < -14 and c[0][0] > 45) and not (c[0][1] < -11 and c[0][2] > 8):
                    C.append(c[0]); W.append(m * min(c[1], .8))
        s = {"col": -1, "est": -1, "tol": 0}
        if sum(W) > .55:
            C = np.array(C); cr = [mediana(C[:, k], W) for k in (1, 2)]; L = mediana(C[:, 0], W, .68); L = min(max(52 + (L - 46) * .84 + 2, 48), 94); cr = self.sombra(L, *cr); br = bool(ladr) and sum(a * b for a, b in ladr) > .5 * sum(b for _, b in ladr)
            l = a_rgb((L, cr[0] * 1.1, cr[1] * 1.1)); l = np.maximum(l, .012)
            # el juego dibuja hiladas de ladrillo cuando el verde no llega a la mitad del rojo
            if br:
                l[0] = max(l[0], .30); l[1] = min(l[1], l[0] * .44); l[2] = min(l[2], l[0] * .30)
            else:
                l[1] = max(l[1], l[0] * .53)
            s["col"] = hexa(l); s["ladrillo"] = br
        if est:
            k = max(est, key=est.get); s["est"] = k if est[k] > .45 * sum(est.values()) and est[k] > .3 else -1
        if tol and sum(b for _, b in tol) > .4:
            v = sum(a * b for a, b in tol) / sum(b for _, b in tol); s["tol"] = max(lon, key=lon.get) if v > .5 and lon else 15 if v < .25 else 0
        return s

    def entorno(self, x, z, dado):
        """Color para un edificio sin foto: el de uno de los medidos cerca, o -1. `dado` (0 a 1) elige cuál."""
        if self._tonos is None:
            l = [(m, self._resume([i])["col"]) for i, m in enumerate(self.M)]; l = [(m, c) for m, c in l if c >= 0]; self._tonos = (cKDTree([m for m, _ in l]) if l else None, [c for _, c in l])
        if self._tonos[0] is None:
            return -1
        d, j = self._tonos[0].query((x, z), k=18, distance_upper_bound=450); j = j[np.isfinite(d)]; return self._tonos[1][j[int(dado * len(j)) % len(j)]] if len(j) >= 5 else -1

    @staticmethod
    def sombra(L, a, b):
        """A la sombra todo tira a azul o a verde: se quita ese tinte de las paredes poco coloreadas."""
        b += 5 * min(max((88 - L) / 30, 0), 1); g = math.hypot(a, b)
        if g < 15:
            a, b = (a * .45 if a < 0 else a), (b * .3 if b < 0 else b)
        return a, b

    def _locales(self):
        """Huecos de los bajos vistos en las fotos: [(x, z, rótulo o tipo de hueco, seguridad)]."""
        out = []
        for w, l in self.P:
            q = defaultdict(list)
            for v in l:
                for m, cl, p, ra, pr in v[3]["bajo"]:
                    q[round(m / 4.5)].append((m, cl, p, ra, pr))
            for b in q.values():
                n = defaultdict(float)
                for _, cl, p, _, _ in b:
                    n[cl] += p / len(b)
                n["tienda"] += n.pop("bar", 0); k = max(n, key=n.get); m = sum(v[0] for v in b) / len(b); f = min(max(m / w[7], 0), 1); x, z = w[1] + (w[3] - w[1]) * f, w[2] + (w[4] - w[2]) * f
                if k == "tienda" and n[k] > .55:
                    ra = defaultdict(float)
                    for _, cl, p, r, pr in b:
                        ra[r] += pr * (cl in ("tienda", "bar"))
                    r = max(ra, key=ra.get); out.append((x, z, self.rot[NOMBRE.get(r, r)] if ra[r] / len(b) > .34 and NOMBRE.get(r, r) in self.rot else self.corriente(x, z), n[k]))
                elif k in HUECO and n[k] > (.8 if k == 'garaje' else .5):
                    out.append((x, z, HUECO[k], n[k] * .5))
        # un local cada tres metros como mucho: manda el más claro
        out.sort(key=lambda q: -q[3]); dado = defaultdict(list); bien = []
        for q in out:
            c = (int(q[0] // 3), int(q[1] // 3))
            if all(math.dist(q[:2], u) > 2.6 for i in (-1, 0, 1) for j in (-1, 0, 1) for u in dado[(c[0] + i, c[1] + j)]):
                dado[c].append(q[:2]); bien.append(q)
        return bien

    def corriente(self, x, z):
        """Hay tienda pero no se distingue de qué: un ramo corriente, siempre el mismo para el mismo sitio."""
        return self.rot[CORRIENTES[(int(x * 7) * 7919 + int(z * 7) * 104729) % len(CORRIENTES)]]

    def sitios(self, empieza, desde=1546300800, junta=3.0):
        """Posiciones de una clase de elemento vistas desde 2019, sin repetidos: [(x, z, clase)]."""
        q = [(x, z, v) for x, z, v, t in self.puntos if v.startswith(empieza) and t >= desde]; dado = defaultdict(list); out = []
        for x, z, v in q:
            c = (int(x // junta), int(z // junta))
            if all(math.dist((x, z), u) > junta for i in (-1, 0, 1) for j in (-1, 0, 1) for u in dado[(c[0] + i, c[1] + j)]):
                dado[c].append((x, z)); out.append((x, z, v))
        return out


# señal de Mapillary -> nombre de la ficha propia en provincia.py (o número); el límite lleva la velocidad aparte
SENAL = [("regulatory--stop--", 0), ("regulatory--yield--", 1), ("regulatory--no-entry--", 3), ("information--pedestrians-crossing--", 4), ("regulatory--roundabout--", 5), ("warning--roundabout--", "PROT"), ("warning--traffic-signals--", "PSEM"), ("warning--curve-left--", "CURI"), ("warning--curve-right--", "CURD"), ("warning--turn-left--", "CURI"), ("warning--turn-right--", "CURD"),
         ("warning--double-curve", "CURVAS"), ("warning--winding-road", "CURVAS"), ("warning--road-bump--", "RESALTO"), ("warning--uneven-road--", "RESALTO"), ("warning--steep-descent", "BAJA"), ("warning--steep-ascent", "SUBE_"), ("warning--road-narrows", "ESTRECHO"), ("warning--pedestrians-crossing--", "PPEAT"), ("warning--children--", "NINOS"), ("warning--school-zone", "NINOS"), ("warning--two-way-traffic--", "DOBLE"),
         ("warning--domestic-animals", "CIERVO"), ("warning--wild-animals", "CIERVO"), ("warning--crossroads", "CRUCE"), ("regulatory--no-right-turn--", "NOD"), ("regulatory--no-left-turn--", "NOI"), ("regulatory--no-overtaking--", "NOADEL"), ("regulatory--no-stopping--", "NOPARAR"), ("regulatory--no-parking--", "NOEST"), ("regulatory--turn-right--", "OBD"), ("regulatory--turn-right-ahead--", "OBD"), ("regulatory--turn-left--", "OBI"), ("regulatory--turn-left-ahead--", "OBI"),
         ("regulatory--keep-right--", "PASOD"), ("regulatory--one-way", "UNICO"), ("information--one-way", "UNICO"), ("information--parking--", "PARKING"), ("information--hospital", "HOSPITAL"), ("information--gas-station", "GASOLINA"), ("information--taxi", "TAXI"), ("information--dead-end--", "SINSALIDA"), ("information--motorway--", "AUTOVIA"), ("information--end-of-motorway", "FINAUT"), ("regulatory--end-of-prohibition", "FINPRO"), ("regulatory--road-closed", "CERRADA"),
         ("regulatory--bicycles-only", "BICI"), ("regulatory--no-heavy-goods", "CAMION"), ("information--tunnel", "TUNEL"), ("information--bus-stop", "BUS"), ("regulatory--buses-only", "BUS")]


def senal_de(v):
    """(ficha, valor) de una señal de Mapillary; None si el juego no la tiene."""
    if v.startswith("regulatory--maximum-speed-limit-"):
        n = v.split("-limit-")[1].split("--")[0]; return (2, int(n)) if n.isdigit() and int(n) in (10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120) else None
    k = next((b for a, b in SENAL if v.startswith(a)), None); return None if k is None else (k, 0)
