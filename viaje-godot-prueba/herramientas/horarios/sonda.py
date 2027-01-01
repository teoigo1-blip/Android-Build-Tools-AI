import io, zipfile, urllib.request, csv, sys
U = {"emt": ["https://datosabiertos.malaga.eu/recursos/transporte/EMT/lineasYHorarios/google_transit_txt.zip", "https://datosabiertos.malaga.eu/recursos/transporte/EMT/lineasYHorarios/google_transit.zip"],
     "cer": ["https://ssl.renfe.com/ftransit/Fichero_CER_FOMENTO/fomento_transit.zip"], "ld": ["https://ssl.renfe.com/gtransit/Fichero_AV_LD/google_transit.zip"]}
for k, l in U.items():
    for u in l:
        try:
            b = urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"}), timeout=120).read(); z = zipfile.ZipFile(io.BytesIO(b)); print("==", k, u, len(b))
            for n in z.namelist():
                t = z.read(n).decode("utf-8-sig", "replace").splitlines(); print("  ", n, len(t)); [print("      ", x[:230]) for x in t[:4]]
            if k == "cer":
                for n in z.namelist():
                    if n.endswith("routes.txt"):
                        print([x[:150] for x in z.read(n).decode("utf-8-sig", "replace").splitlines() if x.startswith("32")][:30])
            break
        except Exception as e:
            print("MAL", u, repr(e))
