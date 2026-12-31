"""Small extracts of Overture's buildings. Python 3.12, pyarrow, numpy, requests and shapely.
python3 tools/landmarks/fetch.py <work directory> [release]
python3 tools/landmarks/fetch.py <work directory> [release] --convert
bun tools/landmarks/bake.ts <work directory>/input

Download first (three connections, no query engine). Convert offline under the build lock.
Releases expire. Choose a replacement at https://stac.overturemaps.org/catalog.json.
Copy any local OSM JSON into input first. Use a fresh directory for a different list of places.
"""
import io
import json
import math
import sys
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import pyarrow.parquet as pq
import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

WORK = Path(sys.argv[1])
RELEASE = sys.argv[2] if len(sys.argv) > 2 and sys.argv[2] != "--convert" else "2026-12-16.0"
CACHE = WORK / RELEASE
CACHE.mkdir(parents=True, exist_ok=True)
places = json.loads(Path(__file__).with_name("places.json").read_text())
dy = 250 / 111320
boxes = []
for place in places:
    if "osm" in place:  # Built separately from city extracts.
        continue
    x, y = place["lon"], place["lat"]
    dx = dy / math.cos(math.radians(y))
    boxes.append((x - dx, y - dy, x + dx, y + dy))
local = threading.local()


def get(url, region=None):
    if not hasattr(local, "session"):
        session = local.session = requests.Session()
        session.headers.update({"User-Agent": "city-landmarks-builder/1.0 (offline data tool)"})
        session.mount("https://", HTTPAdapter(max_retries=Retry(total=3, backoff_factor=2, status_forcelist=[502, 504])))
    headers = {"Range": f"bytes={region[0]}-{region[1] - 1}"} if region else {}
    with local.session.get(url, headers=headers, timeout=60, stream=True) as response:
        response.raise_for_status()
        if region and response.status_code != 206:
            raise RuntimeError("Server does not support byte ranges")
        return response.content


def overlaps(bounds, candidates):
    a, b, c, d = bounds
    return [(x, y, u, v) for x, y, u, v in candidates if x <= c and y <= d and u >= a and v >= b]


def groups(item):
    asset = item["assets"]["aws"]
    size, url = asset["file:size"], asset["href"]
    nearby = overlaps(item["bbox"].values(), boxes)
    tail = get(url, (size - min(size, 1750000), size))
    length = int.from_bytes(tail[-8:-4], "little") + 8
    if length > len(tail):
        tail = get(url, (size - length, size - len(tail))) + tail
    meta = pq.read_metadata(io.BytesIO(tail))
    columns = [meta.row_group(0).column(i).path_in_schema for i in range(meta.num_columns)]
    indices = [columns.index("bbox." + k) for k in ("xmin", "ymin", "xmax", "ymax")]
    for i in range(meta.num_row_groups):
        group = meta.row_group(i)
        bounds = [getattr(group.column(k).statistics, which) for k, which in zip(indices, ["min", "min", "max", "max"])]
        hits = overlaps(bounds, nearby)
        if hits:
            yield url, meta, i, hits


class Chunk(io.BytesIO):
    """Expose just one downloaded row group at its original Parquet file offsets."""
    def __init__(self, data, offset):
        super().__init__(data)
        self.offset = offset

    def seek(self, pos, whence=0):
        return super().seek(pos if whence else pos - self.offset, whence) + self.offset

    def tell(self):
        return super().tell() + self.offset


def extract(job):
    url, meta, i, hits = job
    dest = CACHE / (Path(url).stem + f"-{i}.parquet")
    if dest.exists():
        return
    group = meta.row_group(i)
    cols = [group.column(j) for j in range(meta.num_columns)]
    starts = [c.dictionary_page_offset or c.data_page_offset for c in cols]
    start = min(starts)
    end = max(a + c.total_compressed_size for a, c in zip(starts, cols))
    chunk = Chunk(get(url, (start, end)), start)
    table = pq.ParquetFile(chunk, metadata=meta).read_row_group(i, use_threads=False)
    a, b, c, d = [col.to_numpy() for col in table["bbox"].flatten()]
    keep = np.zeros(len(table), dtype=bool)
    for x, y, u, v in hits:
        keep |= (x <= c) & (y <= d) & (u >= a) & (v >= b)
    pq.write_table(table.filter(keep), dest.with_suffix(".tmp"), compression="zstd")
    dest.with_suffix(".tmp").replace(dest)


def download():
    catalog = get(f"https://stac.overturemaps.org/{RELEASE}/collections.parquet")
    items = [r for r in pq.read_table(io.BytesIO(catalog)).to_pylist()
             if r["collection"] in ("building", "building_part") and overlaps(r["bbox"].values(), boxes)]
    print(len(items), "files with nearby buildings")
    with ThreadPoolExecutor(max_workers=3) as pool:
        for i, count in enumerate(pool.map(download_file, reversed(items))):
            print(i + 1, "/", len(items), count, "groups")


def download_file(item):
    jobs = list(groups(item))
    for job in jobs:
        extract(job)
    return len(jobs)


# Keep only OpenStreetMap features. IDs allow a richer local OSM extract to take
# precedence without drawing the same building twice.
FIELDS = {
    "height": "height", "min_height": "min_height", "num_floors": "building:levels",
    "min_floor": "building:min_level", "facade_color": "building:colour",
    "facade_material": "building:material", "roof_material": "roof:material",
    "roof_shape": "roof:shape", "roof_direction": "roof:direction",
    "roof_orientation": "roof:orientation", "roof_color": "roof:colour",
    "roof_height": "roof:height",
}


def element(row, geometry):
    source = row["sources"][0]["record_id"].split("@")[0]
    tags = {tag: str(row[field]) for field, tag in FIELDS.items() if row[field] is not None}
    if row["names"]:
        tags["name"] = row["names"]["primary"]
        common = dict(row["names"]["common"] or [])
        if "en" in common:
            tags["name:en"] = common["en"]
    if "building_id" in row:
        tags["building:part"] = "yes"
    else:
        tags["building"] = row["class"] or row["subtype"] or "yes"
    result = {"id": int(source[1:]), "type": "way" if source.startswith("w") else "relation",
              "tags": tags, "group": row.get("building_id") or row["id"]}

    def points(ring):
        return [{"lat": round(y, 7), "lon": round(x, 7)} for x, y in ring.coords]

    if result["type"] == "way" and geometry.geom_type == "Polygon":
        result["geometry"] = points(geometry.exterior)
    else:
        result["type"] = "relation"
        polygons = geometry.geoms if geometry.geom_type == "MultiPolygon" else [geometry]
        result["members"] = [{"role": role, "geometry": points(ring)} for p in polygons
                             for role, rings in (("outer", [p.exterior]), ("inner", p.interiors)) for ring in rings]
    return result


def convert():
    import shapely

    out = WORK / "input"
    out.mkdir(exist_ok=True)
    total = 0
    if not any(CACHE.glob("*.parquet")):
        raise RuntimeError("Run the download first")
    with (out / "overture.tmp").open("w") as stream:
        stream.write("[")
        for file in sorted(CACHE.glob("*.parquet")):
            table = pq.ParquetFile(file).read(use_threads=False)
            geometries = shapely.from_wkb(table["geometry"].to_numpy())
            for row, geometry in zip(table.drop(["geometry", "bbox"]).to_pylist(), geometries):
                if row["is_underground"] or not row["sources"] or geometry.is_empty:
                    continue
                first, *extra = row["sources"]
                if first["dataset"] != "OpenStreetMap" or first["property"]:
                    continue
                # A surveyed footprint can have a height supplied by another
                # dataset. Retain the OSM geometry without that enrichment.
                if extra:
                    if any(s["property"] != "/properties/height" for s in extra):
                        continue
                    row["height"] = None
                if total:
                    stream.write(",\n")
                stream.write(json.dumps(element(row, geometry), separators=(",", ":"), ensure_ascii=False))
                total += 1
        stream.write("]\n")
    (out / "overture.tmp").replace(out / "overture.json")
    print(total, "OSM features")


if __name__ == "__main__":
    if "--convert" in sys.argv:
        convert()
    else:
        download()
