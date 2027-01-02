"""Qué hay en una fachada enderezada: tipo, ladrillo, toldos y, en la planta baja, qué es cada tramo. Modelo CLIP ViT-B/32 de LAION (MIT)."""
import numpy as np
from PIL import Image

PM = 24; TRAMO = 4.5
ALTO = {"lisa": ["an apartment building facade with plain windows and roller shutters", "a simple painted house facade with small windows"], "balconera": ["an old building facade with small wrought iron balconies and tall windows with wooden shutters"],
        "terraza": ["an apartment block facade with rows of projecting terraces and balconies with railings"], "moderna": ["a modern white residential building with glass balcony railings"], "mirador": ["an old building facade with enclosed glazed wooden bay windows"],
        "oficina": ["an office building facade with continuous glass windows"], "ciega": ["a blank wall with no windows"], "nave": ["an industrial warehouse with corrugated metal walls"], "muro": ["a low garden wall with a fence and plants"],
        "nada": ["tree leaves blocking the view", "blue sky", "cars on a road", "a blurry photo", "people walking in the street"]}
BAJO = {"tienda": ["a shop front with a sign and a display window"], "bar": ["a bar or restaurant front with tables outside"], "persiana": ["a closed metal roller shutter with graffiti", "a closed metal shop shutter"], "garaje": ["a garage door for cars"], "portal": ["the entrance door of an apartment building", "the front door of a house"],
        "ventana": ["a ground floor window with iron bars"], "pared": ["a plain painted wall at street level", "a stone wall"], "obra": ["a construction site fence"], "verja": ["a garden fence with a gate"], "nada": ["parked cars", "people walking on the sidewalk", "a tree trunk and bushes", "a blurry photo", "an empty road"]}
# ramo -> descripción; los nombres son los de geo/rotulos.txt
RAMO = {"RESTAURANTE": "restaurant", "BAR": "tapas bar", "CAFETERÍA": "coffee shop", "FARMACIA": "pharmacy with a green cross", "PANADERÍA": "bakery", "SUPERMERCADO": "supermarket", "FRUTERÍA": "fruit and vegetable shop", "MODA": "clothing store", "ZAPATERÍA": "shoe store", "PELUQUERÍA": "hairdresser salon", "BANCO": "bank branch", "MÓVILES": "mobile phone store", "ÓPTICA": "optician", "JOYERÍA": "jewelry store",
        "LIBRERÍA": "bookshop", "FLORISTERÍA": "flower shop", "FERRETERÍA": "hardware store", "INMOBILIARIA": "real estate agency", "HOTEL": "hotel entrance", "BAZAR": "souvenir and bazaar shop", "CARNICERÍA": "butcher shop", "TALLER": "car repair garage", "DENTISTA": "dental clinic", "GIMNASIO": "gym", "ESTANCO": "tobacco shop", "MUEBLES": "furniture store", "HELADERÍA": "ice cream parlor", "PIZZERÍA": "pizzeria", "ACADEMIA": "language academy"}
PARES = {"ladrillo": ("a facade of exposed red bricks", "a painted plaster facade"), "toldos": ("a facade with fabric awnings hanging over the balconies", "a facade with no awnings")}


def recortes(im, ok, alto, largo, desde):
    """Piezas que se clasifican de una vista: la parte de arriba entera y la planta baja por tramos [(clase, metros desde el principio de la pared, imagen)]."""
    out = []; ny, nx = ok.shape
    if ok.any():
        im = im.copy(); im[~ok] = np.median(im[ok][::37], axis=0) if ok.sum() > 400 else 128
    h0 = ny - int(min(3.9, alto) * PM)
    if alto > 4.5 and ok[:h0].mean() > .35:
        k = (ok[:h0].mean(0) > .5).nonzero()[0]; k = k if len(k) > 30 else ok[:h0].any(0).nonzero()[0]; f = ok[:h0].any(1).nonzero()[0]; out.append(("alto", 0, Image.fromarray(im[f[0]:f[-1] + 1, k[0]:k[-1] + 1]).resize((224, 224), 2)))
    elif alto <= 4.5 and ok.mean() > .35:
        out.append(("alto", 0, Image.fromarray(im).resize((224, 224), 2)))
    n = max(1, round(largo / TRAMO))
    for k in range(n):
        a, b = int(k * nx / n), int((k + 1) * nx / n); q = ok[h0:, a:b]
        if q.size and q.mean() > .45:
            # la vista está vista desde la calle: su izquierda es el final de la pared
            out.append(("bajo", round(desde + largo * (1 - (k + .5) / n), 1), Image.fromarray(im[h0:, a:b]).resize((224, 224), 2)))
    return out


class Clasifica:
    def __init__(self):
        import open_clip, torch
        self.t = torch; torch.set_num_threads(4); self.m, _, _ = open_clip.create_model_and_transforms("ViT-B-32", pretrained="laion2b_s34b_b79k"); self.m.eval(); tk = open_clip.get_tokenizer("ViT-B-32")

        def cod(l):
            with torch.no_grad():
                e = self.m.encode_text(tk(["a photo of " + x for x in l])); return (e / e.norm(dim=-1, keepdim=True)).numpy()
        self.T = {n: (list(d), np.stack([cod(v).mean(0) for v in d.values()])) for n, d in (("alto", ALTO), ("bajo", BAJO), ("ramo", {k: ["a " + v + " storefront"] for k, v in RAMO.items()}))}; self.P = {k: cod(v) for k, v in PARES.items()}; self.cola = []

    def mete(self, lista, k):
        """`lista[k]` trae los recortes y acaba con el resultado en su sitio."""
        rec = lista[k] or []; lista[k] = {"bajo": []}
        for c, d, im in rec:
            self.cola.append((lista[k], c, d, np.asarray(im)))
        if len(self.cola) >= 128:
            self.acaba()

    def acaba(self):
        while self.cola:
            l, self.cola = self.cola[:128], self.cola[128:]; x = (np.stack([q[3] for q in l]).astype("f4") / 255 - [.48145466, .4578275, .40821073]) / [.26862954, .26130258, .27577711]
            with self.t.no_grad():
                e = self.m.encode_image(self.t.from_numpy(x.transpose(0, 3, 1, 2).astype("f4"))); e = (e / e.norm(dim=-1, keepdim=True)).numpy()
            pr = {n: self.suave(e @ v.T) for n, (_, v) in self.T.items()}; pp = {n: self.suave(e @ v.T)[:, 0] for n, v in self.P.items()}
            for k, (d, c, m, _) in enumerate(l):
                n = self.T[c][0]; q = pr[c][k]; j = int(q.argmax())
                if c == "alto":
                    d["alto"] = (n[j], round(float(q[j]), 2)); d.update({a: round(float(v[k]), 2) for a, v in pp.items()})
                else:
                    r = pr["ramo"][k]; i = int(r.argmax()); d["bajo"].append((m, n[j], round(float(q[j]), 2), self.T["ramo"][0][i], round(float(r[i]), 2)))

    @staticmethod
    def suave(s):
        s = np.exp(100 * (s - s.max(1, keepdims=True))); return s / s.sum(1, keepdims=True)

    @staticmethod
    def texto(d):
        return "\n".join(([f"{d['alto'][0]} {d['alto'][1]:.2f} lad {d['ladrillo']:.2f} tol {d['toldos']:.2f}"] if "alto" in d else []) + [f"{m:.0f}: {a} {p:.2f}" + (f" {r} {q:.2f}" if a in ("tienda", "bar") else "") for m, a, p, r, q in d["bajo"]])
