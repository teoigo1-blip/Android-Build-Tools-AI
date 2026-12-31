"""Find named landmarks and their surveyed parts in extracts of OpenStreetMap.

A plain name, such as Barcelona, is a city of BBBike. One with a slash, such as europe/spain, is a region of Geofabrik.
"""
import argparse
import concurrent.futures as futures
import json
import math
import re
import shutil
import sys
import threading
import urllib.request
from pathlib import Path

import osmium as osm
import shapely

# Keep data used for geometry and matching. Do not copy arbitrary OSM metadata.
FIELDS = set("""building building:part building:levels building:material building:colour
building:color building:min_level roof:levels roof:height roof:shape roof:angle
roof:orientation roof:direction roof:material roof:colour roof:color height min_height
layer location amenity tourism historic religion man_made tower:type""".split())
BUILDINGS = set("""cathedral church synagogue temple mosque castle palace museum
stadium train_station theatre opera_house civic townhall university tower""".split())
# Places that the map often draws without a building: the Prado is a museum with several inside.
SITES = {
    "tourism": {"museum", "gallery", "attraction", "zoo", "theme_park", "aquarium"},
    "historic": {"castle", "palace", "monastery", "fort", "monument", "archaeological_site", "city_gate", "ruins", "aqueduct"},
    "amenity": {"theatre", "arts_centre", "marketplace", "place_of_worship", "fountain"},
    "leisure": {"stadium"},
    "railway": {"station"},
    "man_made": {"bridge", "lighthouse", "tower", "pier"},
}
# A single point may be a plaque or a stop: only these are places to visit.
POINTS = {**SITES, "amenity": {"theatre", "arts_centre", "marketplace"}, "railway": set(), "man_made": {"lighthouse", "tower"}}


# Villages are only for places far from any town, and for those inside their boundary.
TOWNS = ("city", "town", "village")
LEVELS = ("4", "6", "7", "8", "9", "10")


def park(t):
    return t.get("place") == "square" or t.get("leisure") in ("park", "garden")


def one_of(kinds, t):
    return any(t.get(key) in values for key, values in kinds.items())


def extract(folder, source, refresh):
    """Each file is asked for once: both servers are free and shared. If one fails, run the command again later."""
    folder.mkdir(parents=True, exist_ok=True)
    city = source.split("/")[-1]
    file = folder / f"{city}.osm.pbf"
    if refresh or not file.exists():
        url = (f"https://download.geofabrik.de/{source}-latest.osm.pbf" if "/" in source
               else f"https://download.bbbike.org/osm/bbbike/{city}/{file.name}")
        req = urllib.request.Request(url, headers={"User-Agent": "City3D-landmarks/1.0"})
        temp = file.with_suffix(".partial")
        with urllib.request.urlopen(req, timeout=90) as response, temp.open("wb") as stream:
            shutil.copyfileobj(response, stream)
            expected = response.headers.get("Content-Length")
        if expected and temp.stat().st_size != int(expected):
            raise IOError(f"Incomplete download of {city}")
        temp.replace(file)
    return file


def reduce(file):
    """Keeps what discover() looks at, and the points and lines it is made of. A country gets some thirty times smaller."""
    small = file.with_suffix(".small.pbf")
    small.unlink(missing_ok=True)
    source = osm.FileProcessor(str(file)).with_filter(osm.filter.KeyFilter("building:part", "wikidata", "wikipedia", "heritage", "place", "boundary"))
    with osm.BackReferenceWriter(str(small), ref_src=str(file), overwrite=True) as out:
        for obj in source:
            t = obj.tags
            if obj.is_node():
                keep = "name" in t and (t.get("place") in TOWNS or ("wikipedia" in t and one_of(POINTS, t)))
            elif "building:part" in t:
                keep = True
            elif t.get("boundary") == "administrative":
                keep = t.get("admin_level") in LEVELS and "name" in t
            else:
                keep = "name" in t and ("wikidata" in t or "wikipedia" in t or "heritage" in t) and ("building" in t or park(t) or one_of(SITES, t))
            if keep:
                out.add(obj)
    return small


def names(t):
    local = t.get("name", "")
    return t.get("name:en") or local, t.get("name:es") or local


def important(t):
    return t.get("building") in BUILDINGS or t.get("amenity") == "townhall" or one_of(SITES, t)


def rank(t):
    q = re.fullmatch(r"Q[1-9][0-9]*", t.get("wikidata", ""))
    return 4 * bool(t.get("wikipedia")) + 3 * important(t) + bool(t.get("heritage")) + bool(q)


def fame(t):
    """The whole world has a name for the famous places: the Louvre has a hundred, and a parish church one."""
    return min(20, sum(1 for tag in t if tag.k.startswith("name:")) // 2)


def discover(file):
    # libosmium stitches multipolygons (including courtyards) before filtering.
    keys = ("building", "building:part", "place", "leisure", "boundary", "tourism", "historic", "amenity", "railway", "man_made")
    factory = osm.geom.WKBFactory()
    source = (osm.FileProcessor(str(file)).with_areas(osm.filter.KeyFilter(*keys))
              .with_filter(osm.filter.EntityFilter(osm.osm.AREA | osm.osm.NODE | osm.osm.WAY))
              .with_filter(osm.filter.KeyFilter("name", "building:part", "place")))
    towns, villages, boundaries, buildings, parts, points = [], [], [], [], [], []
    for obj in source:
        # Yielding ways regularly lets the area assembler flush its buffer.
        if obj.is_way():
            continue
        t = obj.tags
        if obj.is_node():
            if t.get("place") in TOWNS and t.get("name"):
                (villages if t["place"] == "village" else towns).append((obj.location.lon, obj.location.lat, names(t)[1], t["name"]))
            elif t.get("name") and t.get("wikipedia") and one_of(POINTS, t):
                q = t.get("wikidata", "")
                points.append((obj.location.lon, obj.location.lat, f"n{obj.id}", *names(t), q if re.fullmatch(r"Q[1-9][0-9]*", q) else "", rank(t) + fame(t), t.get("addr:city")))
            continue
        if t.get("boundary") == "administrative" and t.get("admin_level") in LEVELS:
            try:
                boundaries.append((t.get("name"), shapely.from_wkb(factory.create_multipolygon(obj))))
            except (RuntimeError, shapely.errors.GEOSException):
                pass
            continue
        if t.get("location") == "underground" or t.get("building") in ("no", "construction", "ruins"):
            continue
        if not (t.get("building") or t.get("building:part") or park(t) or one_of(SITES, t)):
            continue
        part = t.get("building:part", "no") != "no"
        if not part:
            if not t.get("name"):
                continue
            open_space = not t.get("building")
            q = t.get("wikidata", "")
            if not re.fullmatch(r"Q[1-9][0-9]*", q):
                q = ""
            if not (q or t.get("wikipedia") or t.get("heritage")):
                continue
            if not open_space and t.get("building") in ("house", "residential", "apartments", "detached") and not t.get("wikipedia"):
                continue
        try:
            geom = shapely.from_wkb(factory.create_multipolygon(obj))
        except (RuntimeError, shapely.errors.GEOSException):
            continue
        if geom.is_empty or not geom.is_valid:
            continue
        tags = {k: v for k, v in t if k in FIELDS}
        if not part:
            tags.pop("building:part", None)
        key = ("w" if obj.from_way() else "r") + str(obj.orig_id())
        if part:
            parts.append((geom, key, tags))
        else:
            en, name = names(t)
            buildings.append((geom, key, tags, en, name, q, open_space, park(t), rank(t), fame(t), t.get("addr:city")))

    if not towns and not villages:
        raise ValueError(f"No city, town or village in {file}")
    translated = {t[3]: t[2] for t in villages + towns}
    limits = sorted(((name, shape) for name, shape in boundaries if name in translated and shape.is_valid),
                    key=lambda pair: pair[1].area)
    districts = shapely.STRtree([shape for _, shape in limits])
    tree = shapely.STRtree([p[0] for p in parts])
    settled = [(places, shapely.STRtree([shapely.Point(t[0], t[1]) for t in places])) for places in (towns, villages) if places]

    def city_of(x, y, address):
        """The city in Spanish when the map has it, or nothing far from any town."""
        scale, reach = math.cos(math.radians(y)), 16000 / 111320
        def closest(places, tree):
            around = [places[i] for i in tree.query(shapely.box(x - reach / scale, y - reach, x + reach / scale, y + reach))]
            far, town = min(((math.hypot((t[0] - x)*scale, t[1] - y), t[3]) for t in around), default=(1, None))
            return town if far <= reach else None
        town = next(filter(None, (closest(*group) for group in settled)), None)
        if not town:
            return None
        inside = districts.query(shapely.Point(x, y), predicate="within")
        city = address or (limits[min(inside)][0] if len(inside) else town)
        return translated.get(city, city)

    for x, y, key, en, name, q, score, address in points:
        city = city_of(x, y, address)
        if city:
            yield dict(osm=key, en=en, name=name, city=city, lat=round(y, 5), lon=round(x, 5), score=score, **({"q": q} if q else {}), width=250, elements=[])

    # Buildings go first: a site only gets the parts that none of them has.
    used = set()
    for geom, key, tags, en, name, q, space, green, score, known, address in sorted(buildings, key=lambda b: b[6]):
        w, s, e, n = geom.bounds
        x, y = (w + e) / 2, (s + n) / 2
        scale = math.cos(math.radians(y))
        width = max((e-w)*scale, n-s)*111320
        area = geom.area * scale * 111320**2
        if not (50 < area and width < (2400 if space else 600)):
            continue
        city = city_of(x, y, address)
        if not city:
            continue
        entry = dict(osm=key, en=en, name=name, city=city, lat=round(y, 5), lon=round(x, 5), score=score + known)
        if q:
            entry["q"] = q
        if space and (score < 5 or (green and area <= 1500)):
            continue
        if green and space:
            yield dict(entry, width=round(width), elements=[])
            continue
        pieces = []
        for i in sorted(tree.query(geom)):
            shape, part_id, fields = parts[i]
            if space and (part_id in used or width >= 600):
                continue
            if geom.covers(shape.representative_point()) and shape.intersection(geom).area > shape.area * .85:
                pieces.append(element(shape, part_id, fields))
                used.add(part_id)
        if space:
            # Its parts have no building to say what they belong to.
            for piece in pieces:
                piece["tags"] = {**{k: tags[k] for k in ("historic", "religion") if k in tags}, **piece["tags"]}
            yield dict(entry, width=round(width), site=True, elements=pieces)
            continue
        # A well-known building can be searched for even if the map does not have enough detail for a model.
        if score >= 5:
            entry["width"] = round(width)
        if not pieces and (score < 4 or not any(k in tags for k in ("height", "building:levels", "roof:shape", "building:material"))):
            if score >= 5:
                yield dict(entry, elements=[])
            continue
        entry["score"] += min(4, len(pieces))
        yield dict(entry, elements=[element(geom, key, tags), *pieces])


def element(geom, key, tags):
    def points(ring):
        return [{"lat": y, "lon": x} for x, y in ring.coords]
    result = dict(id=int(key[1:]), tags=tags)
    if key.startswith("w"):
        return dict(result, type="way", geometry=points(geom.geoms[0].exterior))
    return dict(result, type="relation", members=[
        dict(role=role, geometry=points(ring)) for p in geom.geoms
        for role, rings in (("outer", [p.exterior]), ("inner", p.interiors)) for ring in rings])


def write(file, dest, region):
    """Finds the places of a downloaded file and writes them, one per line, the best known first."""
    source = file
    if region:
        source = reduce(file)
        # The whole country is not needed again, and a few of them fill a disk.
        file.unlink()
    entries = sorted(discover(source), key=lambda x: (-x["score"], x["osm"]))
    if region:
        source.unlink()
    temp = dest.with_suffix(".tmp")
    with temp.open("w") as out:
        for entry in entries:
            out.write(json.dumps(entry, ensure_ascii=False, separators=(",", ":")) + "\n")
    temp.replace(dest)
    file.unlink(missing_ok=True)
    return len(entries)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--refresh", action="store_true")
    parser.add_argument("--jobs", type=int, default=2, help="files read at the same time, while the next one downloads")
    parser.add_argument("folder", type=Path)
    parser.add_argument("sources", nargs="+")
    args = parser.parse_args()
    if not all(re.fullmatch(r"[a-zA-Z0-9_-]+(/[a-z0-9-]+)*", s) for s in args.sources):
        parser.error("Expected BBBike cities or Geofabrik regions")
    failed = []
    room = threading.Semaphore(args.jobs + 1)
    with futures.ProcessPoolExecutor(args.jobs, max_tasks_per_child=1) as pool:
        def finished(name, job):
            room.release()
            if job.exception():
                failed.append(name)
            print(name, f"failed: {job.exception()!r}" if job.exception() else f"{job.result()} candidates", file=sys.stderr, flush=True)
        for source in args.sources:
            name = source.split("/")[-1]
            dest = args.folder / f"{name}.jsonl"
            if dest.exists() and not args.refresh:
                continue
            room.acquire()
            try:
                file = extract(args.folder, source, args.refresh)
            except OSError as error:
                room.release()
                failed.append(name)
                print(name, f"failed: {error!r}", file=sys.stderr, flush=True)
                if getattr(error, "code", 0) in (403, 429):
                    break
                continue
            pool.submit(write, file, dest, "/" in source).add_done_callback(lambda job, name=name: finished(name, job))
    if failed:
        sys.exit(f"{len(failed)} extracts failed: {' '.join(failed)}. Run it again to try only those.")
